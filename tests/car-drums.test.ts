// Drum brakes in a whole car (stage BQ3), without WebGL. No car of the overview has them, but the car builder puts the
// brakes of any car of the site into any other, and the LuAZ has drums all round. The drum is drawn to the design's
// diameter and lining, goes into the wheel clear of its spokes, and nothing of the suspension stands in what turns; it
// costs the meshes of a disc and its calliper.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import type { BrakeDesign } from '../src/brake-designer/design.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import type { DrumBrake } from '../src/brakes/spec.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import type { CarId } from '../src/data/ids.ts';
import { SCENE_PER_MM } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { assemblyInputs } = await import('../src/car-designer/assembly-inputs.ts');
const { carDrumLayout } = await import('../src/scene/brakes/car-drum.ts');
const { chassisFrame } = await import('../src/scene/suspension/chassis-model.ts');
const { systemCards } = await import('../src/ui/car/cards.ts');

type Axle = 'front' | 'rear';
type Car = InstanceType<typeof CarAssembly>;
const AXLES = ['front', 'rear'] as const;
const LUAZ = factoryBrakes('luaz-969m');

const withBrakes = (donor: CarId, design: BrakeDesign): Car => new CarAssembly(assemblyInputs(evaluateBuild(resolveBuild({ ...factoryBuild(donor), brakes: { design } })))!);
const built = new Map(OVERVIEW_CARS.map((id) => [id, withBrakes(id, LUAZ)]));

/** The left corner's meshes by part, with the way from each into the hub's frame. */
function corner(car: Car, at: Axle): Map<string, Array<{ mesh: THREE.Mesh; to: THREE.Matrix4 }>> {
  const { left } = car.chassisModel[at] as unknown as { left: { group: THREE.Group; hubFrame: THREE.Object3D } };
  car.group.updateMatrixWorld(true);
  const hub = left.hubFrame.matrixWorld.clone().invert();
  const out = new Map<string, Array<{ mesh: THREE.Mesh; to: THREE.Matrix4 }>>();
  left.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || !o.userData.part) return;
    const mesh = o as THREE.Mesh;
    const key = (o.userData.part as string).replace(`susp.${at}.`, '');
    out.set(key, [...(out.get(key) ?? []), { mesh, to: new THREE.Matrix4().multiplyMatrices(hub, mesh.matrixWorld) }]);
  });
  return out;
}

/** Points spread over the triangles, `steps` to an edge: along the axis and out from it. */
function* points({ mesh, to }: { mesh: THREE.Mesh; to: THREE.Matrix4 }, steps: number): Generator<{ x: number; r: number }> {
  const { index, attributes } = mesh.geometry;
  const pos = attributes.position!;
  const [A, B, C, p] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    [A, B, C].forEach((v, k) => v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(to));
    for (let a = 0; a <= steps; a++) for (let b = 0; a + b <= steps; b++) {
      p.set(0, 0, 0).addScaledVector(A, a / steps).addScaledVector(B, b / steps).addScaledVector(C, (steps - a - b) / steps);
      yield { x: p.x, r: Math.hypot(p.y, p.z) };
    }
  }
}

describe.each(OVERVIEW_CARS)('the drums of the LuAZ in %s', (id) => {
  const car = built.get(id)!;
  const { spec } = car.brakes!;

  it.each(AXLES)('%s: have the design’s diameter and lining, inside the rim and behind the spokes', (at) => {
    const parts = corner(car, at);
    const brake = spec[at] as DrumBrake;
    const l = carDrumLayout(spec, at)!;
    const drum = [...points(parts.get('brake-disc')![0]!, 1)];
    // The rubbed surface is the innermost of the ring, off the face that closes it.
    const rubbed = Math.min(...drum.filter((p) => p.x < l.shift + l.x.half).map((p) => p.r));
    expect(rubbed / SCENE_PER_MM).toBeCloseTo(brake.radiusM * 1000, 0);
    expect(Math.max(...drum.map((p) => p.r))).toBeLessThan(car.chassisModel.chassis[at].wheel.rimRadiusM * 10);
    const linings = [...points(parts.get('caliper')![0]!, 1)].filter((p) => Math.abs(p.r / SCENE_PER_MM - brake.radiusM * 1000) < 0.2);
    expect((Math.max(...linings.map((p) => p.x)) - Math.min(...linings.map((p) => p.x))) / SCENE_PER_MM).toBeCloseTo(brake.widthM * 1000, 1);
    const reach = Math.max(...drum.map((p) => p.x));
    for (const mesh of parts.get('wheel')!) for (const p of points(mesh, 6)) if (p.r < l.outerR) expect(p.x).toBeGreaterThan(reach - 1e-6);
  });

  it.each(AXLES)('%s: keep the suspension out over the travel and the whole lock', (at) => {
    const l = carDrumLayout(spec, at)!;
    const [plate, open, outside] = [l.x.plate - 2.5 * l.layout.k * SCENE_PER_MM, l.x.open, l.x.outside].map((x) => x + l.shift) as [number, number, number];
    const { lock } = car.chassisModel.chassis[at];
    // The bearing's housing of the knuckle, or of an arm, goes through the plate's middle, inside the shoes, and the
    // halfshaft's joint through that.
    const middle = l.layout.webR * 10;
    let turning = { mm: -Infinity, where: '' };
    let standing = { mm: -Infinity, where: '' };
    for (const travel of [-0.06, 0, 0.06]) for (const share of lock ? [-1, 0, 1] : [0]) {
      const frame = chassisFrame();
      frame[at].travel = [travel, travel];
      frame[at].rack = share * (lock?.rackM ?? 0);
      car.chassisModel.update(frame);
      for (const [part, meshes] of corner(car, at)) {
        if (['brake-disc', 'caliper', 'wheel', 'tyre', 'hub'].includes(part)) continue;
        for (const mesh of meshes) for (const p of points(mesh, 3)) {
          const where = `${part}, travel ${travel} m, rack ${share}`;
          const inside = Math.min(outside - p.x, l.outerR - p.r, p.r - middle) / SCENE_PER_MM;
          const drum = Math.min(inside, (p.x - open) / SCENE_PER_MM);
          const plated = Math.min(inside, (p.x - plate) / SCENE_PER_MM);
          if (drum > turning.mm) turning = { mm: drum, where };
          if (plated > standing.mm) standing = { mm: plated, where };
        }
      }
    }
    car.chassisModel.update(chassisFrame());
    expect(turning.mm, turning.where).toBeLessThan(0);
    // The hardpoints are typical: a joint may touch the plate's sheet from behind.
    expect(standing.mm, standing.where).toBeLessThan(1);
  });

  it.each(AXLES)('%s: cost what a disc and its calliper do', (at) => {
    const parts = corner(car, at);
    const typical = corner(new CarAssembly(carInputs('civic-type-r-fk8')), 'front');
    for (const part of ['brake-disc', 'caliper']) expect(parts.get(part)!.length, part).toBe(typical.get(part)!.length);
    const triangles = ['brake-disc', 'caliper'].reduce((sum, part) => sum + parts.get(part)!.reduce((n, { mesh: { geometry: g } }) => n + (g.index?.count ?? g.attributes.position!.count) / 3, 0), 0);
    expect(triangles).toBeLessThan(9000);
  });

  it('have words of their own', () => {
    const card = systemCards(car.car, car).brakes;
    expect(card.rows).toHaveLength(4);
    expect(card.rows[0]![0]).toBe('Передні барабани');
    expect(card.text).not.toContain('диск');
    expect(card.note).toBeNull();
    car.setCards({}, 'brakes');
    expect(car.parts['susp.rear.brake-disc']!.name).toBe('Гальмівний барабан');
    expect(car.parts['susp.rear.caliper']!.text).toContain('Трос ручного гальма');
  });
});

describe('a drum in a car taken apart', () => {
  it('comes off along the axis, and its plate stays on it', () => {
    const car = built.get('bmw-m3-e30')!;
    const middle = (part: string): { x: number; off: number } => {
      const box = new THREE.Box3();
      for (const { mesh, to } of corner(car, 'front').get(part)!) box.union(new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(to));
      const at = box.getCenter(new THREE.Vector3());
      return { x: at.x, off: at.z };
    };
    const frame = chassisFrame();
    car.chassisModel.update(frame);
    const closed = { drum: middle('brake-disc'), plate: middle('caliper') };
    car.chassisModel.setExplode(1);
    car.chassisModel.update(frame);
    const apart = { drum: middle('brake-disc'), plate: middle('caliper') };
    car.chassisModel.setExplode(0);
    car.chassisModel.update(frame);
    expect(apart.drum.x - closed.drum.x).toBeGreaterThan(apart.plate.x - closed.plate.x + 1);
    expect(apart.plate.off).toBeCloseTo(closed.plate.off, 3);
  });

  it('goes into the wheel at the largest its designer allows', () => {
    const large = editBrakes(LUAZ, { drumMmF: 999, drumMmR: 999 });
    expect(large.drumMmF).toBeGreaterThan(LUAZ.drumMmF);
    expect(withBrakes('bmw-m3-e30', large).brakesFit).toBe(true);
  });

  it('stands beside discs on the other axle', () => {
    const mixed = editBrakes(factoryBrakes('bmw-m3-e30'), { brakeR: 'drum' });
    const car = withBrakes('bmw-m3-e30', mixed);
    expect(car.brakesFit).toBe(true);
    const card = systemCards(car.car, car).brakes;
    expect(card.rows.map(([label]) => label)).toEqual(['Передні диски', 'Передня скоба', 'Задні барабани', 'Задні колодки']);
    expect(card.text).toContain('На одній осі');
  });
});
