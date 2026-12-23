// Everything the overview's 3D reads for each of its cars (stage C1a), held still: the record's sizes, mass and tyre
// radii, where every model stands, the exhaust line, the bay check and the canonical circuit's length. If this fails,
// visitors get another car. Update it (vitest -u) only for a change meant to be seen, and say so in the commit; each
// car has a file of its own, so stages adding cars do not meet in one snapshot. The canonical lap's time joins it with
// the car's lap (stage C3a).

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { drivingMassKg, tyreRadiiM, type Vec3 } from '../src/vehicle/car.ts';
import { buildTrack, TEST_CIRCUIT } from '../src/vehicle/track.ts';
import { engineBoxInCar } from '../src/vehicle/packaging.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { brakesOf } from '../src/data/brake-records.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');

/** Metres to a tenth of a millimetre. */
const r = (v: number): number => Math.round(v * 1e4) / 1e4;
const rv = (p: readonly number[]): number[] => p.map(r);

/**
 * The brake of one axle as drawn, mm, in its hub's frame: the disc's diameter, how thick it is at its edge, and the
 * calliper from its inboard to its outboard end and out from the axle.
 */
function drawnBrake(axle: THREE.Object3D, which: string): { disc: number[]; calliper: number[] } {
  const span = (part: string, from = 0): [x0: number, x1: number, reach: number] => {
    let mesh: THREE.Mesh | undefined;
    axle.traverse((o) => {
      if (!mesh && o.userData.part === `susp.${which}.${part}`) mesh = o as THREE.Mesh;
    });
    const at = mesh!.geometry.attributes.position!;
    const out: [number, number, number] = [Infinity, -Infinity, 0];
    for (let i = 0; i < at.count; i++) {
      const reach = Math.hypot(at.getY(i), at.getZ(i));
      if (reach < from) continue;
      out[0] = Math.min(out[0], at.getX(i));
      out[1] = Math.max(out[1], at.getX(i));
      out[2] = Math.max(out[2], reach);
    }
    return out;
  };
  const mm = (v: number): number => Math.round(v * 1000) / 10;
  const reach = span('brake-disc')[2];
  const [x0, x1] = span('brake-disc', reach - 0.001);
  return { disc: [mm(2 * reach), mm(x1 - x0)], calliper: span('caliper').map(mm) };
}
const fromScene = (v: THREE.Vector3): Vec3 => [v.z / 10, v.x / 10, v.y / 10];

describe('the cars of the overview', () => {
  for (const id of OVERVIEW_CARS) {
    it(`${id} stands as before`, async () => {
      const assembly = new CarAssembly(carInputs(id));
      const { car, engine } = assembly;
      const anchors = Object.fromEntries(
        Object.entries(assembly.anchors())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => [k, rv(fromScene(v))]),
      );
      const route = assembly.exhaust.route;
      const box = engineBoxInCar(car, engine);
      const snapshot = {
        car: { id: car.id, name: car.name, engine: car.engine, gearbox: car.gearbox, suspension: car.suspension, mount: car.mount, drive: car.drive },
        massKg: car.massKg,
        drivingMassKg: drivingMassKg(car),
        body: car.body,
        tyreRadiiM: Object.fromEntries(Object.entries(tyreRadiiM(car)).map(([k, v]) => [k, r(v)])),
        dimensions: car.dimensions,
        packaging: car.packaging,
        engineBox: { min: rv(box.min), max: rv(box.max) },
        overflow: assembly.overflow,
        anchors,
        exhaust: {
          points: route.points.map(rv),
          lengthM: r(route.lengthM),
          catalyst: { s: r(route.catalyst.s), at: rv(route.catalyst.at) },
          muffler: { s: r(route.muffler.s), at: rv(route.muffler.at), alongPipe: route.muffler.alongPipe },
        },
        // A car behind a propshaft (stage C8a): where its joints stand; absent for a transaxle, so its file is as before.
        propshaft: assembly.axleModel
          ? (({ flange, bearing, centreJoint, rearJoint, pinionFlange, angles }) => ({
              points: [flange, bearing, centreJoint, rearJoint, pinionFlange].map(rv),
              anglesDeg: angles.map((a) => r((a * 180) / Math.PI)),
            }))(assembly.axleModel.layout)
          : undefined,
        // A four-wheel-drive car (stage C8b): its centre unit behind the transaxle and the propshaft from there to the
        // rear pinion; absent for one driven axle, so the other files are as before.
        awd: assembly.awdModel
          ? (() => {
              const awd = awdCarById(car.id)!;
              return { centre: rv(assembly.awdCentrePoint()), propshaft: awd.driveline.propshaft!.points.slice(1).map(rv), diffOutputs: awd.driveline.diffOutputs };
            })()
          : undefined,
        // A car with a record of its own brakes (stage B7c); absent for the typical ones, so the other files are as before.
        brakes: brakesOf(car.id)
          ? { front: drawnBrake(assembly.chassisModel.front.group, 'front'), rear: drawnBrake(assembly.chassisModel.rear.group, 'rear') }
          : undefined,
        systems: Object.keys(assembly.systems).sort(),
        trackLengthM: r(buildTrack(TEST_CIRCUIT).length),
      };
      await expect(`${JSON.stringify(snapshot, null, 2)}\n`).toMatchFileSnapshot(`./__snapshots__/car-snapshot/${id}.json`);
      assembly.dispose();
    });
  }
});
