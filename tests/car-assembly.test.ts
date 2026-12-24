// The whole car in 3D (stage C1a), without WebGL: the engine placed by mountMatrix exactly as large as on its page,
// the gearbox's bellhousing on the engine's flywheel plane, the gearbox's stubs ending where the chassis's halfshafts
// start, the wheels on the record's wheelbase and tracks, the engine inside the body, the bonnet built from the bay
// saying what the bay check says (and cut open exactly where an engine too tall for the bay comes through), the
// exhaust ending at the tailpipe point, the renderOrder bands, and a system for every part.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { Metres, Millimetres, SCENE_PER_MM } from '../src/shared/units.ts';
import { carPoint, cgPoint, type Vec3 } from '../src/vehicle/car.ts';
import { transaxleStubs } from '../src/vehicle/gearbox-place.ts';
import { carToEngine, mountMatrix } from '../src/vehicle/mount.ts';
import { bayOverflow, bodyBox, crankFrontZMm, engineBoxInCar, engineToCar, fitsBay, wheelCentre } from '../src/vehicle/packaging.ts';
import type { EngineMount } from '../src/vehicle/vehicle.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, CAR_BANDS, awdCentrePoint, carFrame, carInputs, drivelineOf } = await import('../src/scene/car/assembly.ts');
const { lidZ } = await import('../src/scene/car/body-shell.ts');
const { SYSTEM_CARDS } = await import('../src/scene/car/parts.ts');
const { PistonEngineModel } = await import('../src/scene/piston-engine.ts');
const { MM } = await import('../src/scene/geometry.ts');
const { FUEL_LINE_R, fuelLineRoute, roundedPath } = await import('../src/scene/car/fuel-line.ts');
const { ANCILLARY, FuelTankModel } = await import('../src/scene/car/ancillaries.ts');
const { fuelPlan } = await import('../src/scene/systems/routes-fuel.ts');
const { systemsOf } = await import('../src/engine/systems-spec.ts');

const fromScene = (v: THREE.Vector3): Vec3 => [v.z / 10, v.x / 10, v.y / 10];
const toSceneV = (p: Vec3): THREE.Vector3 => new THREE.Vector3(p[1] * 10, p[2] * 10, p[0] * 10);
const near = (a: Vec3, b: Vec3, tol: number, label: string): void => {
  for (let k = 0; k < 3; k++) expect(Math.abs(a[k]! - b[k]!), `${label} [${k}]: ${a.join(', ')} against ${b.join(', ')}`).toBeLessThan(tol);
};

const built = new Map(OVERVIEW_CARS.map((id) => [id, new CarAssembly(carInputs(id))]));
const civic = built.get('civic-type-r-fk8')!;
/**
 * A deliberately oversize engine in the Civic: the catalogue's tall diesel six with its stroke 30 % longer. Its core
 * stands above the Civic's bay and leaves it nowhere else (packaging.ts), and high enough to come through the bonnet.
 */
const tallSix = engineById('i6d')!;
const oversize = new CarAssembly(carInputs('civic-type-r-fk8', buildEngine({ ...tallSix, stroke: Millimetres(tallSix.stroke * 1.3) })));

/** The first mesh under `root` with this part key. */
function partMesh(root: THREE.Object3D, key: string): THREE.Object3D {
  let found: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (!found && (o as THREE.Mesh).isMesh && o.userData.part === key) found = o;
  });
  if (!found) throw new Error(`no ${key}`);
  return found;
}

/** Every vertex of the shown meshes under `root`, in the front-axle frame. */
function eachVertex(assembly: InstanceType<typeof CarAssembly>, root: THREE.Object3D, visit: (p: Vec3, mesh: THREE.Mesh) => void): void {
  assembly.group.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) visit(fromScene(mesh.localToWorld(v.fromBufferAttribute(pos, i))), mesh);
  });
}

describe('mountMatrix', () => {
  const MOUNTS: EngineMount['front'][] = ['forward', 'rearward', 'left', 'right'];

  it('turns the engine without mirroring or scaling it, the inverse of carToEngine, and puts its front at crankFront', () => {
    for (const front of MOUNTS) {
      const mount: EngineMount = { axis: front === 'forward' || front === 'rearward' ? 'longitudinal' : 'transverse', front, position: 'front' };
      const m = new THREE.Matrix4().fromArray(mountMatrix(mount, { crankFront: carPoint(Metres(0.3), Metres(-0.2), Metres(0.45)) }, Metres(0.25)));
      expect(m.determinant(), front).toBeCloseTo(1, 12);
      // A car-frame direction into the engine frame and back through the matrix's turn comes back unchanged.
      const turn = new THREE.Matrix3().setFromMatrix4(m);
      const e = { x: 0, y: 0, z: 0 };
      for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.3, -0.5, 0.8]] as Vec3[]) {
        carToEngine(mount, d[0], d[1], d[2], e);
        const back = new THREE.Vector3(e.x, e.y, e.z).applyMatrix3(turn);
        near([back.x, back.y, back.z], d, 1e-12, front);
        near(engineToCar(mount, [e.x, e.y, e.z]), d, 1e-12, front);
      }
      const front3 = new THREE.Vector3(0, 0, 0.25).applyMatrix4(m);
      near([front3.x, front3.y, front3.z], [0.3, -0.2, 0.45], 1e-12, front);
    }
  });
});

describe('the car as the overview assembles it', () => {
  for (const [id, assembly] of built) {
    const car = CARS[id];

    it(`${id}: bolts the gearbox's bellhousing to the engine's flywheel plane within 1 mm`, () => {
      const a = assembly.anchors();
      expect(a.flywheel!.distanceTo(a.bellhousing!)).toBeLessThan(SCENE_PER_MM);
    });

    it(`${id}: draws the engine exactly as large as its page does, with its crank's front end at the record's crankFront`, () => {
      assembly.group.updateMatrixWorld(true);
      const m = assembly.engineModel.group.matrixWorld;
      expect(m.determinant()).toBeCloseTo(1, 9);
      const e = m.elements;
      for (const c of [0, 4, 8]) expect(Math.hypot(e[c]!, e[c + 1]!, e[c + 2]!)).toBeCloseTo(1, 9);
      // The same engine on its own, as its page shows it: the same distance between two of its anchors.
      const alone = new PistonEngineModel(assembly.engine);
      const own = alone.anchors();
      const inCar = assembly.anchors();
      expect(inCar.crankFront!.distanceTo(inCar.flywheel!)).toBeCloseTo(own.crankFront!.distanceTo(own.flywheel!), 9);
      alone.dispose();
      near(fromScene(inCar.crankFront!), car.packaging!.crankFront, 0.001, 'crankFront');
      expect(assembly.group.scale.toArray()).toEqual([1, 1, 1]);
    });

    it(`${id}: stands its wheels on the record's wheelbase and tracks`, () => {
      const a = assembly.anchors();
      for (const axle of ['front', 'rear'] as const) {
        for (const side of ['left', 'right'] as const) {
          // A track is measured on the road: a wheel that leans in a degree carries its centre a few millimetres inboard.
          const at = fromScene(a[`${axle}.${side}.wheelCentre`]!);
          const record = wheelCentre(car, axle, side);
          near([at[0], 0, at[2]], [record[0], 0, record[2]], 0.001, `${axle} ${side}`);
          const inboard = Math.abs(record[1]) - Math.abs(at[1]);
          expect(inboard, `${axle} ${side}`).toBeGreaterThan(0.002);
          expect(inboard, `${axle} ${side}`).toBeLessThan(0.008);
        }
      }
      near(fromScene(assembly.chassisModel.group.position), [cgPoint(car)[0], 0, 0], 1e-9, 'centre of mass on the road');
    });

    it(`${id}: ends the gearbox's stubs (or the rear axle's outputs) where the chassis's halfshafts start`, () => {
      const drive = { driveline: drivelineOf(car)! };
      const joint = (drive.driveline.diffOutputs.front ?? drive.driveline.diffOutputs.rear)!;
      const axle = drive.driveline.diffOutputs.front ? 'front' : 'rear';
      const a = assembly.anchors();
      // Four-wheel drive: the rear axle's halfshafts start on the AWD record's rear joints too.
      if (assembly.awdModel) {
        const rear = drive.driveline.diffOutputs.rear!;
        near(fromScene(a['rear.left.diffOutput']!), rear, 0.001, 'rear left inner joint');
        near(fromScene(a['rear.right.diffOutput']!), [rear[0], -rear[1], rear[2]], 0.001, 'rear right inner joint');
      }
      near(fromScene(a[`${axle}.left.diffOutput`]!), joint, 0.001, 'left inner joint');
      near(fromScene(a[`${axle}.right.diffOutput`]!), [joint[0], -joint[1], joint[2]], 0.001, 'right inner joint');
      // A gearbox without a final drive leaves the halfshafts to the rear axle, which stands on the same joints.
      if (assembly.axleModel) {
        expect(assembly.gearboxModel.box.spec.finalDrive).toBeFalsy();
        expect(drive.driveline.diffOutputs.rear).toEqual(joint);
        return;
      }
      const stubs = transaxleStubs(car, assembly.engine, assembly.gearboxModel.box.spec, joint);
      const ends = stubs.map(([x, y, z]) => fromScene(assembly.gearboxModel.mounted.localToWorld(new THREE.Vector3(x * MM, y * MM, -z * MM))));
      const left = ends.reduce((p, q) => (q[1] > p[1] ? q : p));
      near(left, joint, 0.001, 'gearbox stub');
    });

    it(`${id}: joins the gearbox's output flange to the final drive's pinion with the propshaft, the record's own`, () => {
      const axle = assembly.axleModel;
      if (!axle) {
        if (!assembly.awdModel) expect(DRIVE_CARS[id]!.driveline.propshaft).toBeNull();
        return;
      }
      assembly.group.updateMatrixWorld(true);
      const box = assembly.gearboxModel.anchors();
      const flange = fromScene(assembly.gearboxModel.group.localToWorld(box.output!.clone()));
      const input = fromScene(assembly.gearboxModel.group.localToWorld(box.input!.clone()));
      const L = axle.layout;
      near(L.flange, flange, 0.001, 'flange');
      // The front tube runs on the gearbox's axis, which the flex disc and its centering sleeve keep it on.
      const axis = [flange[0] - input[0], flange[1] - input[1], flange[2] - input[2]];
      const n = Math.hypot(...axis);
      for (let k = 0; k < 3; k++) expect(L.axes[0][k]).toBeCloseTo(axis[k]! / n, 9);
      // The pinion's flange is the record's, and the pinion's axis passes over the axle's line under the crown wheel.
      const record = DRIVE_CARS[id]!.driveline.propshaft!.points;
      near(L.pinionFlange, record[record.length - 1]!, 1e-9, 'pinion flange');
      const joint = DRIVE_CARS[id]!.driveline.diffOutputs.rear!;
      const crown = new THREE.Box3().setFromObject(partMesh(axle.group, 'gbx-axle-crown'));
      const middle = fromScene(crown.getCenter(new THREE.Vector3()));
      const along = (joint[0] - L.pinionFlange[0]) / L.axes[2][0];
      near([middle[0], 0, middle[2]], [joint[0], 0, L.pinionFlange[2] + along * L.axes[2][2]], 0.02, 'crown wheel on the pinion\'s axis at the axle');
      // The drivetrain's propshaft (its length, the differential page's joint angles) is the one drawn, to 5 mm.
      record.forEach((p, i) => near(p, [L.flange, L.bearing, L.pinionFlange][i]!, 0.005, `record point ${i}`));
      // The drawn parts follow it: the gearbox's flange and the pinion's in the scene where the layout puts them.
      const drawnFlange = new THREE.Box3().setFromObject(partMesh(axle.group, 'gbx-axle-flex-disc'));
      expect(Math.abs(fromScene(drawnFlange.getCenter(new THREE.Vector3()))[0] - flange[0])).toBeLessThan(0.05);
    });

    it(`${id}: puts a four-wheel-drive car's centre unit right behind its transaxle and runs the propshaft to the rear pinion`, () => {
      const awdModel = assembly.awdModel;
      if (!awdModel) {
        expect(car.drive === 'awd').toBe(false);
        return;
      }
      const awd = awdCarById(id)!;
      assembly.group.updateMatrixWorld(true);
      // The gearbox keeps the front final drive: three differentials in all, the front one in the transaxle's case.
      expect(assembly.gearboxModel.box.spec.finalDrive).toBeTruthy();
      const box = (key: string): THREE.Box3 => {
        const b = new THREE.Box3();
        awdModel.group.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.userData.part === key) b.union(new THREE.Box3().setFromObject(o));
        });
        if (b.isEmpty()) throw new Error(`no ${key}`);
        return b;
      };
      // The centre unit's housing starts where the gearbox's case ends, on its output axis.
      const gearboxBox = new THREE.Box3().setFromObject(assembly.gearboxModel.group);
      const housing = box('gbx-awd-centre-housing');
      const caseBack = fromScene(gearboxBox.min)[0];
      expect(Math.abs(fromScene(housing.max)[0] - caseBack), 'housing against the case').toBeLessThan(0.03);
      // Where the housing is hidden (the mechanism view) a stub on the centre gears meets the gearbox's output shaft.
      const output = new THREE.Box3();
      assembly.gearboxModel.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData.part === 'gbx-ta-output') output.union(new THREE.Box3().setFromObject(o));
      });
      expect(fromScene(box('gbx-awd-centre-gears').max)[0], 'centre gears reach the output shaft').toBeGreaterThanOrEqual(fromScene(output.min)[0]);
      const centre = awdCentrePoint(car, assembly.engine, assembly.gearboxModel.box.spec);
      // The record's propshaft starts at that centre unit (to 5 mm), so the page and the car draw one shaft.
      near(awd.driveline.propshaft!.points[0]!, centre, 0.005, 'record centre');
      // The propshaft reaches from the centre unit to the rear final drive, whose case stands on the rear joints' axle.
      const prop = box('gbx-awd-prop-rear');
      const [pf, pr] = [fromScene(prop.max), fromScene(prop.min)];
      expect(pf[0]).toBeGreaterThan(centre[0] - 0.01);
      const rearCase = box('gbx-awd-diff-case');
      const rearJoint = awd.driveline.diffOutputs.rear!;
      const middle = fromScene(rearCase.getCenter(new THREE.Vector3()));
      near([middle[0], middle[1], middle[2]], [rearJoint[0], 0, rearJoint[2]], 0.01, 'rear case on the axle');
      expect(pr[0]).toBeLessThan(rearJoint[0] + 0.25);
      // Each differential once: the front in the transaxle, the centre unit and the rear in the awd model.
      expect(() => box('gbx-awd-front-diff')).toThrow();
      expect(() => box('gbx-awd-halfshaft')).toThrow();
      expect(() => box('gbx-awd-wheel')).toThrow();
      expect(assembly.partSystems.get('gbx-awd-centre')).toBe('final-drive');
      expect(assembly.partSystems.get('gbx-awd-rear-diff')).toBe('final-drive');
      expect(assembly.partSystems.get('gbx-diff-case')).toBe('final-drive');
      expect(assembly.partSystems.get('gbx-awd-prop-rear')).toBe('halfshafts');
    });

    it(`${id}: turns the crown wheel by the pinion through its teeth, whatever the wheels' angles say`, () => {
      const axle = assembly.axleModel;
      if (!axle) return;
      // The world turn of a part from the car at rest, as a rotation vector in the car's frame.
      const turn = (key: string, rest: THREE.Quaternion): Vec3 => {
        assembly.group.updateMatrixWorld(true);
        const q = partMesh(axle.group, key).getWorldQuaternion(new THREE.Quaternion()).multiply(rest.clone().invert());
        const angle = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
        const v = new THREE.Vector3(q.x, q.y, q.z).normalize().multiplyScalar(angle * Math.sign(q.w || 1));
        return [v.z, v.x, v.y];
      };
      const frame = carFrame();
      const angles = assembly.gearboxModel.box.members.map(() => 0);
      frame.gearbox = { angles, sleeves: {}, meshPower: [] };
      assembly.update(frame);
      assembly.group.updateMatrixWorld(true);
      const rest = (key: string) => partMesh(axle.group, key).getWorldQuaternion(new THREE.Quaternion());
      const [crown0, pinion0] = [rest('gbx-axle-crown'), rest('gbx-axle-pinion')];
      // The wheels reach the frame a little off the gearbox's angles (each continued on its own), and one turns faster.
      const out = 0.6;
      angles[assembly.gearboxModel.box.members.indexOf(assembly.gearboxModel.box.spec.output)] = out;
      frame.chassis.rear.spin[0] = out / axle.ratio + 0.03;
      frame.chassis.rear.spin[1] = out / axle.ratio + 0.01;
      assembly.update(frame);
      // The pinion turns with the gearbox output, clockwise from the front as the crank; the crown wheel forward with the
      // wheels, by the pinion over the teeth ratio exactly.
      near(turn('gbx-axle-pinion', pinion0), [-out, 0, 0], 1e-6, 'pinion');
      near(turn('gbx-axle-crown', crown0), [0, out / axle.ratio, 0], 1e-6, 'crown wheel');
      assembly.update(carFrame());
    });

    it(`${id}: lets the centre device part the axles: the propshaft turns with the rear wheels, not the gearbox`, () => {
      const model = assembly.awdModel;
      if (!model) return;
      const share = awdCarById(id)!.centre.frontShare;
      const { members, spec } = assembly.gearboxModel.box;
      // The angle of the rear case when the shaft into the centre device would turn wheels by `turned` rad.
      const rearCase = (turned: number, front: number, left: number, right: number): number => {
        const frame = carFrame();
        const angles = members.map(() => 0);
        angles[members.indexOf(spec.output)] = turned;
        frame.gearbox = { angles, sleeves: {}, meshPower: [] };
        frame.chassis.front.spin.fill(front);
        frame.chassis.rear.spin[0] = left;
        frame.chassis.rear.spin[1] = right;
        assembly.update(frame);
        const cases = model.caseAngles();
        // The model wraps its angles: back into −π…π.
        const a = cases[cases.length - 1]!;
        return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
      };
      // Straight ahead both axles turn with the gearbox.
      expect(rearCase(0.5, 0.5, 0.5, 0.5)).toBeCloseTo(0.5, 9);
      // One rear wheel held, the other at 0.4: the rear case at their mean, and the front axle makes up the gears' mean.
      const front = (0.5 - (1 - share) * 0.2) / share;
      expect(front).toBeGreaterThan(0.5);
      expect(rearCase(0.5, front, 0, 0.4)).toBeCloseTo(0.2, 9);
      // The whole rear axle held: the propshaft stands while the gearbox turns the front wheels.
      expect(rearCase(0.5, 0.5 / share, 0, 0)).toBeCloseTo(0, 9);
      assembly.update(carFrame());
    });

    it(`${id}: keeps the propshaft and the rear axle above the floor and inside the body`, () => {
      const axle = assembly.axleModel ?? assembly.awdModel;
      if (!axle) return;
      const shape = assembly.chassisModel.shell!.shape;
      let points = 0;
      eachVertex(assembly, axle.group, (p, mesh) => {
        points++;
        const part = String(mesh.userData.part);
        // Nothing of the axle hangs under the car's ground clearance, and the propshaft clears the body's floor.
        expect(p[2], `${part} at ${p.join(', ')}`).toBeGreaterThan(car.dimensions!.groundClearanceM);
        if (/prop|ujoint|flex|centre-bearing/.test(part)) {
          expect(p[2] - shape.floorZ(p[0]), `${part} at ${p.join(', ')}`).toBeGreaterThan(0.05);
          expect(shape.contains(p), `${part} at ${p.join(', ')}`).toBe(true);
        }
      });
      expect(points).toBeGreaterThan(1000);
    });

    it(`${id}: keeps the engine inside the body and under its bonnet, with the bay check saying the same`, () => {
      const shape = assembly.chassisModel.shell!.shape;
      const box = engineBoxInCar(car, assembly.engine);
      for (let i = 0; i < 8; i++) {
        const p: Vec3 = [(i & 1 ? box.max : box.min)[0], (i & 2 ? box.max : box.min)[1], (i & 4 ? box.max : box.min)[2]];
        expect(shape.contains(p), p.join(', ')).toBe(true);
      }
      expect(fitsBay(car, assembly.engine)).toBe(true);
      expect(assembly.overflow.throughLid).toBeNull();
      expect(assembly.chassisModel.shell!.lidCutouts).toEqual([]);
      // Everything the engine draws (manifolds and turbo too) stays under the lid.
      let worst = -Infinity;
      eachVertex(assembly, assembly.engineModel.group, ([x, y, z]) => {
        if (x >= shape.lid.x0 && x <= shape.lid.x1 && Math.abs(y) <= shape.lid.halfY) worst = Math.max(worst, z - lidZ(shape, x, y));
      });
      expect(worst).toBeLessThan(0);
      // So do the radiator and the intercooler with their hoses (the WRX STI's intercooler lies on the engine under the
      // bonnet's scoop, which the body does not draw), and their cores' flat tops between the vertices too: the lid
      // dips between the wings.
      const underLid = (x: number, y: number): boolean => x >= shape.lid.x0 && x <= shape.lid.x1 && Math.abs(y) <= shape.lid.halfY;
      for (const model of [assembly.radiator, assembly.intercooler]) {
        if (!model) continue;
        let over = -Infinity;
        eachVertex(assembly, model.group, ([x, y, z]) => {
          if (underLid(x, y)) over = Math.max(over, z - lidZ(shape, x, y));
        });
        for (const core of model.boxes) {
          for (let i = 0; i <= 10; i++) {
            for (let j = 0; j <= 10; j++) {
              const x = core.min[0] + ((core.max[0] - core.min[0]) * i) / 10;
              const y = core.min[1] + ((core.max[1] - core.min[1]) * j) / 10;
              if (underLid(x, y)) over = Math.max(over, core.max[2] - lidZ(shape, x, y));
            }
          }
        }
        expect(over, model === assembly.radiator ? 'radiator' : 'intercooler').toBeLessThan(0);
      }
      // Nowhere does the lid dip under the bay's top: an engine that fits the bay never comes through it.
      for (let i = 0; i <= 40; i++) {
        for (let j = -40; j <= 40; j++) {
          const x = shape.lid.x0 + ((shape.lid.x1 - shape.lid.x0) * i) / 40;
          expect(lidZ(shape, x, (shape.lid.halfY * j) / 40)).toBeGreaterThan(car.packaging!.bay.max[2]);
        }
      }
    });

    it(`${id}: ends the exhaust at the tailpipe point and starts it at the engine's down-pipe`, () => {
      const a = assembly.anchors();
      near(fromScene(a.exhaustEnd!), car.packaging!.exhaustExit.at, 0.001, 'tailpipe');
      assembly.group.updateMatrixWorld(true);
      const start = fromScene(assembly.engineModel.group.localToWorld(assembly.engineModel.anchors().exhaust!.clone()));
      near(assembly.exhaust.route.points[0]!, start, 1e-9, 'down-pipe');
      near(fromScene(assembly.exhaust.route.curve.getPointAt(0)), start, 0.001, 'drawn start');
      const route = assembly.exhaust.route;
      // The muffler at the synthesis's length along the line, when the line has room for it there.
      if (route.muffler.alongPipe) expect(route.muffler.s).toBe(assembly.engine.spec.exhaust.pipeM);
      expect(route.muffler.s).toBeLessThan(route.lengthM);
      expect(route.catalyst.s).toBeLessThan(route.muffler.s);
    });

    it(`${id}: gives each axle's arches its own wheels' sweep`, () => {
      // The front wheels steer, so they reach farther in than the rear ones; equal numbers mean one axle got the other's.
      const { front, rear } = assembly.chassisModel.chassis;
      expect(front.sweep.reachM).not.toBe(rear.sweep.reachM);
      expect(front.sweep.innerY).toBeLessThan(rear.sweep.innerY);
    });

    it(`${id}: keeps the radiators and the intercoolers inside the body`, () => {
      const shape = assembly.chassisModel.shell!.shape;
      for (const b of [...(assembly.radiator?.boxes ?? []), ...(assembly.intercooler?.boxes ?? [])]) {
        for (let i = 0; i < 8; i++) {
          const p: Vec3 = [(i & 1 ? b.max : b.min)[0], (i & 2 ? b.max : b.min)[1], (i & 4 ? b.max : b.min)[2]];
          expect(shape.contains(p), p.join(', ')).toBe(true);
        }
      }
    });

    it(`${id}: keeps the exhaust within the body's length, its muffler clear of the engine`, () => {
      let front = -Infinity;
      let rear = Infinity;
      eachVertex(assembly, assembly.exhaust.group, ([x]) => {
        front = Math.max(front, x);
        rear = Math.min(rear, x);
      });
      const d = car.dimensions!;
      expect(rear).toBeGreaterThanOrEqual(-car.body.wheelbaseM - d.rearOverhangM);
      expect(front).toBeLessThanOrEqual(d.frontOverhangM);
      const engine = engineBoxInCar(car, assembly.engine);
      const muffler = assembly.exhaust.group.children.find((o) => o.userData.part === 'car.muffler') as THREE.Mesh;
      const box = new THREE.Box3().setFromObject(muffler);
      const [lo, hi] = [fromScene(box.min), fromScene(box.max)];
      const apart = [0, 1, 2].some((k) => hi[k]! <= engine.min[k]! || lo[k]! >= engine.max[k]!);
      expect(apart, `muffler ${lo.join(', ')} to ${hi.join(', ')}`).toBe(true);
    });

    it(`${id}: runs no hose or charge pipe through the fins of a radiator or an intercooler`, () => {
      const cores = [...(assembly.radiator?.boxes ?? []), ...(assembly.intercooler?.boxes ?? [])];
      // A pipe ends on its own core's face; a millimetre in, it would be inside the fins.
      const inside = (p: Vec3): boolean => cores.some((b) => [0, 1, 2].every((k) => p[k]! > b.min[k]! + 0.001 && p[k]! < b.max[k]! - 0.001));
      let pipes = 0;
      for (const model of [assembly.radiator, assembly.intercooler]) {
        if (!model) continue;
        eachVertex(assembly, model.group, (p, mesh) => {
          if (!/hose|pipe/.test(mesh.userData.part as string)) return;
          pipes++;
          expect(inside(p), `${mesh.userData.part} at ${p.join(', ')}`).toBe(false);
        });
      }
      expect(pipes).toBeGreaterThan(0);
    });

    it(`${id}: runs no coolant hose through the suspension, the gearbox or the engine`, () => {
      // Inside a closed mesh a ray crosses its surface an odd number of times, both upward and downward.
      assembly.group.updateMatrixWorld(true);
      const solids: THREE.Mesh[] = [];
      for (const root of [assembly.chassisModel.group, assembly.gearboxModel.group, assembly.engineModel.group, assembly.axleModel?.group, assembly.awdModel?.group]) {
        root?.traverse((o) => {
          const m = o as THREE.Mesh;
          const key = (o.userData.part ?? o.userData.partOf?.[0]) as string | undefined;
          // The body, its lid and the bulkhead are shells the hoses run inside of; instanced valve gear is far above.
          if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && key && !key.startsWith('car.')) solids.push(m);
        });
      }
      const boxes = solids.map((m) => new THREE.Box3().setFromObject(m));
      const ray = new THREE.Raycaster();
      const crossings = (m: THREE.Mesh, p: THREE.Vector3, dir: THREE.Vector3): number => {
        ray.set(p, dir);
        const sides = [m.material].flat().map((mat) => mat.side);
        for (const mat of [m.material].flat()) mat.side = THREE.DoubleSide;
        const n = ray.intersectObject(m, false).length;
        [m.material].flat().forEach((mat, i) => (mat.side = sides[i]!));
        return n;
      };
      const up = new THREE.Vector3(0, 1, 0);
      const down = new THREE.Vector3(0, -1, 0);
      let hoses = 0;
      assembly.radiator?.group.traverse((o) => {
        const hose = o as THREE.Mesh;
        if (!hose.isMesh || hose.userData.part !== 'car.coolant-hose') return;
        hoses++;
        const pos = hose.geometry.getAttribute('position') as THREE.BufferAttribute;
        const p = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 7) {
          hose.localToWorld(p.fromBufferAttribute(pos, i));
          solids.forEach((m, k) => {
            if (!boxes[k]!.containsPoint(p)) return;
            const inside = crossings(m, p, up) % 2 === 1 && crossings(m, p, down) % 2 === 1;
            expect(inside, `hose in ${(m.userData.part ?? m.userData.partOf?.[0]) as string} at ${fromScene(p).join(', ')}`).toBe(false);
          });
        }
      });
      expect(hoses).toBeGreaterThan(0);
    });

    it(`${id}: hangs nothing of the exhaust, the coolers or the tank under the car's ground clearance`, () => {
      const floor = car.dimensions!.groundClearanceM;
      for (const model of [assembly.exhaust, assembly.radiator, assembly.intercooler, assembly.fuelTank]) {
        if (!model) continue;
        let lowest = Infinity;
        eachVertex(assembly, model.group, (p) => (lowest = Math.min(lowest, p[2])));
        expect(lowest, model.group.userData.system).toBeGreaterThanOrEqual(floor);
      }
    });

    it(`${id}: runs the exhaust and the propshaft under the fuel tank, not through it`, () => {
      const tank = assembly.fuelTank;
      if (!tank) return;
      // A rear engine's line ends behind the rear axle and never comes near a tank in the front.
      const xs = assembly.exhaust.route.points.map((p) => p[0]);
      if (Math.max(...xs) < car.packaging!.fuelTank![0] - 0.4) return;
      // Inside a closed mesh, a ray upward crosses its surface an odd number of times.
      assembly.group.updateMatrixWorld(true);
      const solids = tank.group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh).map((m) => {
        const copy = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        copy.matrixWorld.copy(m.matrixWorld);
        copy.matrixAutoUpdate = false;
        return copy;
      });
      const ray = new THREE.Raycaster();
      const up = new THREE.Vector3(0, 1, 0);
      const v = new THREE.Vector3();
      let near = 0;
      const under = [assembly.exhaust.group, ...(assembly.axleModel ? [assembly.axleModel.group] : []), ...(assembly.awdModel ? [assembly.awdModel.group] : [])];
      for (const root of under) root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || (root !== assembly.exhaust.group && !/prop|ujoint|flex|centre-bearing/.test(String(mesh.userData.part)))) return;
        const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          mesh.localToWorld(v.fromBufferAttribute(pos, i));
          const p = fromScene(v);
          if (Math.abs(p[0] - car.packaging!.fuelTank![0]) > 0.4) continue;
          near++;
          ray.set(v, up);
          expect(ray.intersectObjects(solids, false).length % 2, `${mesh.userData.part} at ${p.join(', ')}`).toBe(0);
        }
      });
      expect(near).toBeGreaterThan(0);
    });

    it(`${id}: starts the fuel line on the tank's top and ends it at the engine's fuel inlet, the end of the fuel layer's feed`, () => {
      const tank = assembly.fuelTank!;
      const route = tank.route;
      const at = car.packaging!.fuelTank!;
      const { width, height, depth } = ANCILLARY.fuelTank;
      const start = route[0]!;
      expect(start[2]).toBeCloseTo(at[2] + height / 2, 9);
      expect(Math.abs(start[0] - at[0])).toBeLessThan(depth / 2);
      expect(Math.abs(start[1] - at[1])).toBeLessThan(width / 2);
      // The engine's fuel anchor is where the layer's feed meets the engine's own fuel system, placed with the engine.
      const plan = fuelPlan(assembly.engine, systemsOf(assembly.engine.spec), assembly.engineModel.systemsAnchors() as never);
      const feed = plan.routes.find((r) => r.part === 'fuel-line' && r.channel === 'feed')!;
      assembly.group.updateMatrixWorld(true);
      const inlet = fromScene(assembly.engineModel.mounted.localToWorld(feed.points[feed.points.length - 1]!.clone()));
      near(assembly.fuelAnchor.at, inlet, 1e-9, 'fuel anchor');
      near(route[route.length - 1]!, inlet, 1e-9, 'line end');
      // The tube drawn is the route: its ends are the route's, in the scene.
      const path = (tank.line.geometry as THREE.TubeGeometry).parameters.path;
      near(fromScene(path.getPoint(0)), start, 1e-6, 'tube start');
      near(fromScene(path.getPoint(1)), inlet, 1e-6, 'tube end');
    });

    it(`${id}: runs the fuel line through no other part and keeps it off their surfaces`, () => {
      // Its centreline every centimetre or so, hashed into 2 cm cells for the proximity check.
      const centre = roundedPath(assembly.fuelTank!.route);
      const samples: Vec3[] = [];
      for (let i = 1; i < centre.length; i++) {
        const a = centre[i - 1]!;
        const b = centre[i]!;
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.008));
        for (let k = 0; k < n; k++) samples.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n]);
      }
      const CELL = 0.02;
      const cell = (p: Vec3): string => p.map((x) => Math.floor(x / CELL)).join(',');
      const grid = new Map<string, Vec3[]>();
      for (const p of samples) grid.set(cell(p), [...(grid.get(cell(p)) ?? []), p]);
      const closest = (p: Vec3): number => {
        let best = Infinity;
        const [i, j, k] = p.map((x) => Math.floor(x / CELL));
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          for (const q of grid.get(`${i! + a},${j! + b},${k! + c}`) ?? []) best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
        }
        return best;
      };
      // Nothing comes within 2 mm of the line's wall: no surface it could fight with. The tank is left out near the
      // outlet the line leaves it by; the body shell is a glass skin round everything.
      const start = samples[0]!;
      const others = [assembly.engineModel.group, assembly.gearboxModel.group, assembly.axleModel?.group, assembly.awdModel?.group, assembly.chassisModel.front.group, assembly.chassisModel.rear.group, assembly.exhaust.group, assembly.radiator?.group, assembly.intercooler?.group];
      let checked = 0;
      for (const root of others) {
        if (!root) continue;
        eachVertex(assembly, root, (p, mesh) => {
          if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;
          checked++;
          const d = closest(p);
          expect(d, `${mesh.userData.part ?? mesh.userData.partOf?.[0]} at ${p.join(', ')}`).toBeGreaterThan(FUEL_LINE_R + 0.002);
        });
      }
      eachVertex(assembly, assembly.fuelTank!.group, (p, mesh) => {
        if (mesh === assembly.fuelTank!.line || Math.hypot(p[0] - start[0], p[1] - start[1]) < 0.1) return;
        expect(closest(p), `tank at ${p.join(', ')}`).toBeGreaterThan(FUEL_LINE_R + 0.002);
      });
      expect(checked).toBeGreaterThan(1000);
      // Inside a closed mesh a ray crosses its surface an odd number of times, both upward and downward.
      const solids: THREE.Mesh[] = [];
      for (const root of others) {
        root?.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !String(o.userData.part ?? o.userData.partOf?.[0] ?? '').startsWith('car.body')) solids.push(m);
        });
      }
      const boxes = solids.map((m) => new THREE.Box3().setFromObject(m));
      const ray = new THREE.Raycaster();
      const crossings = (m: THREE.Mesh, p: THREE.Vector3, dir: THREE.Vector3): number => {
        ray.set(p, dir);
        const sides = [m.material].flat().map((mat) => mat.side);
        for (const mat of [m.material].flat()) mat.side = THREE.DoubleSide;
        const n = ray.intersectObject(m, false).length;
        [m.material].flat().forEach((mat, i) => (mat.side = sides[i]!));
        return n;
      };
      const up = new THREE.Vector3(0, 1, 0);
      const down = new THREE.Vector3(0, -1, 0);
      for (const q of samples) {
        const p = toSceneV(q);
        solids.forEach((m, k) => {
          if (!boxes[k]!.containsPoint(p)) return;
          const inside = crossings(m, p, up) % 2 === 1 && crossings(m, p, down) % 2 === 1;
          expect(inside, `fuel line in ${(m.userData.part ?? m.userData.partOf?.[0]) as string} at ${q.join(', ')}`).toBe(false);
        });
      }
    }, 300_000);

    it(`${id}: keeps the fuel line inside the body`, () => {
      const box = bodyBox(car);
      for (const p of roundedPath(assembly.fuelTank!.route)) {
        for (let k = 0; k < 3; k++) {
          expect(p[k]!, `${k} at ${p.join(', ')}`).toBeGreaterThan(box.min[k]! + FUEL_LINE_R);
          expect(p[k]!, `${k} at ${p.join(', ')}`).toBeLessThan(box.max[k]! - FUEL_LINE_R);
        }
      }
    });

    it(`${id}: climbs to the engine inside its bay, not up through the cabin`, () => {
      // Once off the tank and down at its floor run, the line rises well above the floor only in the engine's bay: a
      // feed line comes up through the bay to the engine, it does not climb the cabin's side of the bulkhead.
      const path = roundedPath(assembly.fuelTank!.route);
      const floor = Math.min(...path.map((p) => p[2]));
      const bay = car.packaging!.bay;
      let climbed = 0;
      for (const p of path.slice(path.findIndex((p) => p[2] < floor + 1e-9))) {
        if (p[2] < floor + 0.25) continue;
        climbed++;
        expect(p[0], `${p.join(', ')} against the bay's ${bay.min[0]}..${bay.max[0]}`).toBeGreaterThan(bay.min[0] + FUEL_LINE_R);
        expect(p[0], `${p.join(', ')} against the bay's ${bay.min[0]}..${bay.max[0]}`).toBeLessThan(bay.max[0] - FUEL_LINE_R);
      }
      expect(climbed).toBeGreaterThan(0);
    });

    it(`${id}: dashes the fuel line in the fuel layer's colour while the engine or the fuel is in focus, and keeps it whole`, () => {
      const tank = assembly.fuelTank!;
      const plain = tank.line.material;
      for (const [focus, dashed] of [[null, false], ['engine', true], ['gearbox', false], ['fuel', true], [null, false]] as const) {
        assembly.focusSystem(focus);
        expect(tank.showingFlow, String(focus)).toBe(dashed);
        expect(tank.line.material === plain, String(focus)).toBe(!dashed);
      }
      // With the engine in focus the tank fades with the rest of the car, the dashed line does not.
      assembly.focusSystem('engine');
      const line = tank.line.material as THREE.MeshStandardMaterial;
      expect(line.transparent).toBe(false);
      expect(line.opacity).toBe(1);
      expect((line.customProgramCacheKey as () => string)()).toMatch(/^systems-flow/);
      assembly.focusSystem(null);
    });

    it(`${id}: draws each model in its own renderOrder band, the body last`, () => {
      const bands: Array<[THREE.Object3D, number, number]> = [
        [assembly.engineModel.group, CAR_BANDS.engine, CAR_BANDS.engine + 9],
        [assembly.gearboxModel.group, CAR_BANDS.gearbox, CAR_BANDS.gearbox + 9],
        [assembly.chassisModel.front.group, CAR_BANDS.chassis, CAR_BANDS.chassis + 9],
        [assembly.chassisModel.rear.group, CAR_BANDS.chassis, CAR_BANDS.chassis + 9],
        [assembly.exhaust.group, CAR_BANDS.ancillary, CAR_BANDS.ancillary + 9],
        [assembly.chassisModel.shell!.group, 90, 99],
      ];
      for (const m of [assembly.radiator, assembly.intercooler, assembly.fuelTank]) if (m) bands.push([m.group, CAR_BANDS.ancillary, CAR_BANDS.ancillary + 9]);
      for (const [root, lo, hi] of bands) {
        root.traverse((o) => {
          if (!(o as THREE.Mesh).isMesh && !(o as THREE.LineSegments).isLineSegments) return;
          // Overlays a section draws on top of everything (the suspension's forces) are not shown in a car.
          for (let q: THREE.Object3D | null = o; q; q = q.parent) if (!q.visible) return;
          expect(o.renderOrder, `${root.userData.system} ${o.userData.part}`).toBeGreaterThanOrEqual(lo);
          expect(o.renderOrder, `${root.userData.system} ${o.userData.part}`).toBeLessThanOrEqual(hi);
        });
      }
    });

    it(`${id}: gives every part a system, and every system its card`, () => {
      const own = [...(assembly.intercooler ? ['air'] : []), ...(assembly.axleModel || assembly.awdModel ? ['final-drive'] : [])];
      expect(Object.keys(assembly.systems).sort()).toEqual([...own, 'body', 'cooling', 'engine', 'exhaust', 'front-suspension', 'fuel', 'gearbox', 'rear-suspension'].sort());
      for (const [system, root] of Object.entries(assembly.systems)) {
        expect(root.userData.system).toBe(system);
        root.traverse((o) => {
          const key = o.userData.part as string | undefined;
          if (key) expect(assembly.parts[key], key).toBeDefined();
        });
      }
      for (const card of Object.values(assembly.parts)) expect(Object.values(SYSTEM_CARDS)).toContain(card);
      // Only the body wraps the rest, so only it answers a click last.
      assembly.group.traverse((o) => {
        if (o.userData.pickLast) expect(assembly.systems.body!.getObjectById(o.id)).toBeDefined();
      });
    });

    it(`${id}: tints only the system clicked`, () => {
      const emissive = (root: THREE.Object3D): number => {
        let sum = 0;
        root.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m?.emissive) sum += m.emissive.r + m.emissive.g + m.emissive.b;
        });
        return sum;
      };
      const before = { engine: emissive(assembly.systems.engine!), gearbox: emissive(assembly.systems.gearbox!) };
      assembly.highlightSystem('engine');
      expect(emissive(assembly.systems.engine!)).toBeGreaterThan(before.engine);
      expect(emissive(assembly.systems.gearbox!)).toBeCloseTo(before.gearbox, 9);
      assembly.highlightSystem(null);
      expect(emissive(assembly.systems.engine!)).toBeCloseTo(before.engine, 9);
    });
  }
});

describe('the overview\'s framing', () => {
  it('frames every car for one sphere, so cars opened one after another show true size, and the sphere holds each car', async () => {
    const { overviewFrameRadius, overviewFrameScale, ownFrameRadius } = await import('../src/ui/car/frame.ts');
    const radius = overviewFrameRadius();
    let largest = 0;
    for (const [id, assembly] of built) {
      const own = ownFrameRadius(assembly.group);
      expect(own * overviewFrameScale(assembly.group), id).toBeCloseTo(radius, 9);
      // The common sphere holds every car: nothing is cut off.
      expect(own, id).toBeLessThanOrEqual(radius);
      largest = Math.max(largest, own);
    }
    // And it is not much larger than the largest car, so the cars are not drawn smaller than they need be. A smaller car
    // is meant to look smaller: that is what true size means.
    expect(largest).toBeGreaterThan(radius * 0.95);
  });
});

describe('the bonnet against an engine too tall for the bay', () => {
  const car = CARS['civic-type-r-fk8'];
  const overflow = bayOverflow(car, oversize.engine);
  const shape = oversize.chassisModel.shell!.shape;

  it('is an engine the bay check refuses for its height alone', () => {
    expect(fitsBay(car, oversize.engine)).toBe(false);
    expect(overflow.past.top).toBeGreaterThan(0);
    expect(overflow.throughLid).not.toBeNull();
  });

  it('is cut open exactly where the diagnosis says the engine comes through, and nowhere else', () => {
    const cut = overflow.throughLid!;
    expect(oversize.chassisModel.shell!.lidCutouts).toEqual([cut]);
    const lid = oversize.chassisModel.shell!.group.children.find((o) => o.userData.part === 'car.bonnet') as THREE.Mesh;
    const pos = lid.geometry.getAttribute('position') as THREE.BufferAttribute;
    const index = lid.geometry.getIndex()!;
    const v = new THREE.Vector3();
    let inside = 0;
    let besideCut = 0;
    for (let t = 0; t < index.count; t += 3) {
      let x = 0;
      let y = 0;
      for (let k = 0; k < 3; k++) {
        const p = fromScene(v.fromBufferAttribute(pos, index.getX(t + k)));
        x += p[0] / 3;
        y += p[1] / 3;
      }
      if (x > cut.x0 && x < cut.x1 && y > cut.y0 && y < cut.y1) inside++;
      // The lid is whole right up to the hole's edges.
      if (x > cut.x0 - 0.08 && x < cut.x1 + 0.08 && y > cut.y0 - 0.08 && y < cut.y1 + 0.08) besideCut++;
    }
    expect(inside).toBe(0);
    expect(besideCut).toBeGreaterThan(0);
    // The hole's edges are those of the engine's core within the bay.
    const box = engineBoxInCar(car, oversize.engine);
    const bay = car.packaging!.bay;
    expect([cut.x0, cut.x1, cut.y0, cut.y1]).toEqual([Math.max(box.min[0], bay.min[0]), Math.min(box.max[0], bay.max[0]), Math.max(box.min[1], bay.min[1]), Math.min(box.max[1], bay.max[1])]);
    // Wherever over the lid the engine's core rises above the lid's surface, it is inside the hole, and it does somewhere.
    let through = 0;
    for (let i = 0; i <= 60; i++) {
      for (let j = 0; j <= 60; j++) {
        const x = shape.lid.x0 + ((shape.lid.x1 - shape.lid.x0) * i) / 60;
        const y = -shape.lid.halfY + (2 * shape.lid.halfY * j) / 60;
        const under = x >= box.min[0] && x <= box.max[0] && y >= box.min[1] && y <= box.max[1];
        if (!under || box.max[2] <= lidZ(shape, x, y)) continue;
        through++;
        expect(x >= cut.x0 && x <= cut.x1 && y >= cut.y0 && y <= cut.y1, `${x}, ${y}`).toBe(true);
      }
    }
    expect(through).toBeGreaterThan(0);
  });

  it('leaves the Civic’s own bonnet whole', () => {
    expect(civic.chassisModel.shell!.lidCutouts).toEqual([]);
    expect(crankFrontZMm(civic.engine)).toBeGreaterThan(civic.engine.zMax);
  });
});

describe('the fuel tank over what runs under it', () => {
  /** The area of the tank's cross-section across the car, m². */
  const sectionArea = (tunnels: ConstructorParameters<typeof FuelTankModel>[2]): number => {
    const tank = new FuelTankModel([0, 0, 0.4], '#fff', tunnels);
    let area = 0;
    tank.group.traverse((o) => {
      const shapes = ((o as THREE.Mesh).geometry as THREE.ExtrudeGeometry | undefined)?.parameters?.shapes;
      if (!area && shapes) area = Math.abs(THREE.ShapeUtils.area((shapes as THREE.Shape).getPoints())) / 100;
    });
    return area;
  };
  const { width, height } = ANCILLARY.fuelTank;
  const gap = 0.02;
  const bottom = 0.4 - height / 2;

  it('cuts one notch over each tunnel, and over two that overlap the higher one wherever it is', () => {
    // A wide pipe tunnel and a narrow, higher one inside it (a propshaft over a muffler, say).
    const wide = { y: 0, halfWidth: 0.1, top: bottom + 0.02 };
    const narrow = { y: 0.03, halfWidth: 0.02, top: bottom + 0.06 };
    const notch = (t: typeof wide) => 2 * (t.halfWidth + gap) * (t.top + gap - bottom);
    expect(sectionArea([wide])).toBeCloseTo(width * height - notch(wide), 9);
    const inner = 2 * (narrow.halfWidth + gap) * (narrow.top - wide.top);
    expect(sectionArea([wide, narrow])).toBeCloseTo(width * height - notch(wide) - inner, 9);
    expect(sectionArea([narrow, wide])).toBeCloseTo(sectionArea([wide, narrow]), 9);
  });
});

describe('the fuel line of an engine between the axles', () => {
  it('runs back from a front tank to a mid engine without turning to the front axle', () => {
    // A mid engine (the 718 Cayman's layout) and its tank ahead of the cabin: the line runs rearward all the way, so
    // nothing of the climb behind the front axle (an inlet ahead of it, the WRX STI's) applies.
    const tank: Vec3 = [0.35, 0, 0.32];
    const route = fuelLineRoute(tank, { at: [-1.55, 0.3, 0.6], out: [0, 0, 1] }, {
      engine: { min: [-2.1, -0.4, 0.2], max: [-1.3, 0.4, 0.7] },
      laneZ: 0.15,
      tunnelY: 0,
      bulkheadX: null,
      axle: null,
      coolantY: null,
    });
    // Off the pump module and over the tank's rear edge, then never forward again until the inlet.
    const edge = route.findIndex((p) => p[0] < tank[0] - ANCILLARY.fuelTank.depth / 2);
    expect(edge).toBeGreaterThan(0);
    for (let i = edge + 1; i < route.length; i++) expect(route[i]![0], `point ${i}`).toBeLessThanOrEqual(route[i - 1]![0] + 1e-9);
    expect(route.at(-1)).toEqual([-1.55, 0.3, 0.6]);
  });
});
