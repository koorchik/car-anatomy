// The driveline of a car with a motor on each axle (stage V6c-electric): src/scene/driveline/electric-plan.ts and
// motor-unit.ts. Checked on the drawn geometry: nothing runs from one axle to the other, both pairs of each reduction
// mesh and turn the rotor by the record's ratio, the glow follows the electric power and its sign, and every part has a
// card.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ELECTRIC_DEMO, withOneMotor } from '../dev/electric-demo.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { THROUGH_SHAFT, type DrivenAxle, type Driveline, type ElectricAxles, type MotorAxleDef } from '../src/drivetrain/driveline-record.ts';
import { motorPowerShare, newDrivelineFrame, type DrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { BODY_PARTS } from '../src/scene/car/parts.ts';
import { electricGeometryKey, LAMINATIONS, planElectric, reductionTeeth, type ElectricInputs } from '../src/scene/driveline/electric-plan.ts';
import { DrivelineModel, type DrivelineModelOptions } from '../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { planDriveline, type DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { geometryCacheStats } from '../src/scene/gearbox/geometry-cache.ts';
import { MOTOR_POWER } from '../src/scene/palette.ts';
import { KilogramSquareMetres, Kilowatts, Metres, NewtonMetres, Radians, RadPerS, Rpm, Seconds } from '../src/shared/units.ts';
import type { Vec3 } from '../src/vehicle/car.ts';
import { insideShare } from './gear-inside.ts';
import { partIn } from '../src/scene/parts-registry.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const build = (options: DrivelineModelOptions = {}, inputs: ElectricInputs = ELECTRIC_DEMO): DrivelineModel =>
  new DrivelineModel(inputs, { quality: 'low', body: false, ...options });

const meshesOf = (model: DrivelineModel, part?: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (!part || o.userData.part === part)) found.push(o as THREE.Mesh);
  });
  return found;
};

/** Vertices of a mesh as drawn, back in the car's front-axle frame, m. */
function points(model: DrivelineModel, mesh: THREE.Mesh): Vec3[] {
  const v = new THREE.Vector3();
  const p = mesh.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i): Vec3 => {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    return [-v.z / 10 + model.plan.midX, -v.x / 10, v.y / 10];
  });
}
const range = (list: readonly Vec3[], k: 0 | 1 | 2): [number, number] =>
  list.reduce<[number, number]>(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity]);
const isFront = (model: DrivelineModel, mesh: THREE.Mesh): boolean => {
  const [a, b] = range(points(model, mesh), 0);
  return (a + b) / 2 > model.plan.midX;
};
const on = (model: DrivelineModel, part: string, axle: 'front' | 'rear'): THREE.Mesh[] =>
  meshesOf(model, part).filter((m) => isFront(model, m) === (axle === 'front'));

/** The car rolling `metres` with every wheel at its road's speed. */
function rolled(model: DrivelineModel, metres: number): DrivelineFrame {
  const frame = newDrivelineFrame();
  [model.plan.front, model.plan.rear].forEach((axle, a) => {
    const out = frame.angles.axles[a]!;
    for (const s of [0, 1] as const) {
      frame.angles.wheels[2 * a + s] = out.sides[s] = Radians((metres * 1000) / axle.tyre.radiusMm);
      frame.angles.roads[2 * a + s] = Metres(metres);
    }
    out.diffCase = out.sides[0];
  });
  return frame;
}

const AXLES = ['front', 'rear'] as const;
const ROAD = new Set(['drv.road', 'drv.ice', 'drv.snow', 'drv.ramp']);

describe('a car with a motor on each axle', () => {
  const model = build();
  model.update(newDrivelineFrame());

  it('has no shaft between its axles, and nothing else that joins them', () => {
    expect(model.plan.shafts).toEqual([]);
    expect(model.plan.centre).toBeNull();
    expect(AXLES.map((axle) => model.shaftTo(axle))).toEqual([null, null]);
    const between = ['drv.prop-front', 'drv.prop-rear', 'drv.centre-bearing', 'drv.transfer', 'drv.engine', 'drv.gearbox'];
    for (const part of between) expect(meshesOf(model, part), part).toHaveLength(0);
    for (const mesh of meshesOf(model)) {
      if (ROAD.has(String(mesh.userData.part))) continue;
      const [a, b] = range(points(model, mesh), 0);
      // Everything of an axle stays within half a metre of it: the middle of the car is empty.
      const axleX = isFront(model, mesh) ? 0 : 2 * model.plan.midX;
      expect(Math.max(Math.abs(a - axleX), Math.abs(b - axleX)), String(mesh.userData.part)).toBeLessThan(0.5);
    }
  });

  it('has a card for every part, and one motor with an inverter at each axle', () => {
    const cards = { ...DRIVELINE_PARTS, ...BODY_PARTS };
    for (const mesh of meshesOf(model)) expect(partIn(cards, String(mesh.userData.part)), String(mesh.userData.part)).toBeDefined();
    for (const axle of AXLES) {
      for (const part of ['drv.stator', 'drv.inverter', 'drv.motor-case', 'drv.hv-cable']) expect(on(model, part, axle), `${axle} ${part}`).toHaveLength(1);
      expect(on(model, 'drv.motor-gears', axle)).toHaveLength(2);
      expect(on(model, 'drv.halfshaft', axle)).toHaveLength(2);
    }
    // Each axle shows the kind of rotor its record states.
    expect([on(model, 'drv.rotor-induction', 'front').length, on(model, 'drv.rotor-induction', 'rear').length]).toEqual([3, 0]);
    expect([on(model, 'drv.rotor-magnet', 'front').length, on(model, 'drv.rotor-magnet', 'rear').length]).toEqual([0, 3]);
    expect(Object.keys(model.anchors()).sort()).toEqual(['diff-front', 'diff-rear', 'motor-front', 'motor-rear', 'wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']);
  });

  it('turns each rotor by the drawn teeth, nine turns to one of the wheels, the way the car goes', () => {
    for (const axle of AXLES) {
      const motor = model.motorOn(axle)!;
      expect(motor.ratio).toBeCloseTo(9, 1);
      model.update(rolled(model, 0));
      const [rotor] = on(model, axle === 'front' ? 'drv.rotor-induction' : 'drv.rotor-magnet', axle);
      const pose = (metres: number): THREE.Quaternion => {
        model.update(rolled(model, metres));
        model.group.updateMatrixWorld(true);
        return rotor!.getWorldQuaternion(new THREE.Quaternion());
      };
      const before = pose(0.2);
      const q = pose(0.202).multiply(before.invert());
      // Two pairs of gears turn the rotor the way the wheels go: about the car's left, −X in the scene.
      const speed = (Math.sign(q.w) * 2 * q.x) / 0.002;
      expect(speed * (model.plan[axle].tyre.radiusMm / 1000)).toBeCloseTo(-motor.ratio, 1);
    }
    model.update(newDrivelineFrame());
  });

  it('glows with the electric power: one colour while it draws, another while it gives back, none at rest', () => {
    const winding = (axle: 'front' | 'rear'): THREE.Color => {
      const { emissive, emissiveIntensity } = on(model, 'drv.winding', axle)[0]!.material as THREE.MeshStandardMaterial;
      return emissive.clone().multiplyScalar(emissiveIntensity);
    };
    const show = (front: number, rear: number): THREE.Color[] => {
      model.update({ ...newDrivelineFrame(), motors: [front, rear] });
      return AXLES.map(winding);
    };
    const hue = (c: THREE.Color): number => c.getHSL({ h: 0, s: 0, l: 0 }).h;
    const [drive, regen] = [hue(new THREE.Color(MOTOR_POWER.drive)), hue(new THREE.Color(MOTOR_POWER.regen))];
    expect(Math.abs(drive - regen)).toBeGreaterThan(0.1);
    const [front, rear] = show(0.8, -0.4);
    expect(hue(front!)).toBeCloseTo(drive, 3);
    expect(hue(rear!)).toBeCloseTo(regen, 3);
    const luminance = (c: THREE.Color): number => c.r + c.g + c.b;
    expect(luminance(show(0.4, 0)[0]!)).toBeLessThan(luminance(front!));
    for (const c of show(0, 0)) expect(luminance(c)).toBe(0);
    model.update(newDrivelineFrame());
    for (const c of AXLES.map(winding)) expect(luminance(c)).toBe(0);
  });

  it('keeps to a phone’s draw calls, and shows the bare train in the mechanism', () => {
    expect(drawCalls(model.group)).toBeLessThan(170);
    model.setView('mechanism');
    const seen = new Set<string>();
    model.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) seen.add(String(o.userData.part));
    });
    for (const part of ['drv.motor-case', 'drv.stator', 'drv.winding', 'drv.inverter', 'drv.hv-cable']) expect(seen.has(part), part).toBe(false);
    for (const part of ['drv.motor-gears', 'drv.rotor-magnet', 'drv.crown', 'drv.halfshaft']) expect(seen.has(part), part).toBe(true);
    model.setView('xray');
  });

  it('takes a motor apart: the inverter over the case, the case over the gears, the stator off its rotor', () => {
    const at = (part: string, k: 0 | 1 | 2): number => {
      const [a, b] = range(points(model, on(model, part, 'rear')[0]!), k);
      return (a + b) / 2;
    };
    const rest = { stator: at('drv.stator', 1), rotor: at('drv.rotor-magnet', 1) };
    model.setExplode(1);
    expect(at('drv.inverter', 2)).toBeGreaterThan(at('drv.motor-case', 2) + 0.2);
    expect(at('drv.motor-case', 2)).toBeGreaterThan(at('drv.crown', 2) + 0.2);
    expect(Math.abs(at('drv.stator', 1) - at('drv.rotor-magnet', 1))).toBeGreaterThan(0.12);
    model.setExplode(0);
    expect(at('drv.stator', 1)).toBeCloseTo(rest.stator, 9);
    expect(at('drv.rotor-magnet', 1)).toBeCloseTo(rest.rotor, 9);
  });

  it('stands clear of the road and of its own halfshafts, and holds the rotor inside the stator', () => {
    for (const mesh of meshesOf(model)) {
      const part = String(mesh.userData.part);
      if (!ROAD.has(part) && part !== 'drv.wheel') expect(range(points(model, mesh), 2)[0], part).toBeGreaterThan(0.1);
    }
    for (const plan of planElectric(ELECTRIC_DEMO).motors) {
      const [x, z] = plan!.rotor;
      // The halfshaft and its joint pass beside the motor, along the axle.
      expect(Math.hypot(x, z) - LAMINATIONS.statorOuter).toBeGreaterThan(55);
    }
    expect(LAMINATIONS.rotorOuter).toBeLessThan(LAMINATIONS.statorInner);
  });

  it('gives its cached gears back without disposing them under another model', () => {
    const other = build();
    let disposed = 0;
    for (const mesh of meshesOf(model, 'drv.motor-gears')) mesh.geometry.addEventListener('dispose', () => disposed++);
    expect(meshesOf(other, 'drv.motor-gears')[0]!.geometry.userData.cached).toBe(true);
    other.dispose();
    other.dispose();
    expect(disposed).toBe(0);
    const { built } = geometryCacheStats;
    build().dispose();
    expect(geometryCacheStats.built).toBe(built);
  });
});

it.each(AXLES)('meshes both pairs of the %s reduction: no tooth stands in the other gear’s', (axle) => {
  const model = build({ quality: 'high' });
  const [plan] = planElectric(ELECTRIC_DEMO).motors.filter((m) => m!.which === axle);
  model.update(newDrivelineFrame());
  const height = (m: THREE.Mesh): number => range(points(model, m), 2)[1] - range(points(model, m), 2)[0];
  const bySize = on(model, 'drv.motor-gears', axle).sort((a, b) => height(a) - height(b));
  const pairs: Array<[string, THREE.Mesh, THREE.Mesh, number]> = [
    ['first', bySize[0]!, bySize[1]!, plan!.first.teeth[0]],
    ['second', on(model, 'drv.pinion', axle)[0]!, on(model, 'drv.crown', axle)[0]!, plan!.second.teeth[0]],
  ];
  for (const [name, small, big, teeth] of pairs) {
    const share = (metres: number): number => {
      model.update(rolled(model, metres));
      model.group.updateMatrixWorld(true);
      return insideShare(points(model, small), big, model);
    };
    for (const metres of [0, 0.237]) expect(share(metres), `${name} at ${metres} m`).toBeLessThan(0.004);
    // The control: the same gears with the small one half a tooth round stand in each other.
    small.geometry = small.geometry.clone().rotateZ(Math.PI / teeth);
    expect(share(0.237), `${name} half a tooth out`).toBeGreaterThan(0.02);
  }
});

it('draws a car with one motor: the other axle has no shafts', () => {
  for (const axle of AXLES) {
    const model = build({}, withOneMotor(axle));
    model.update({ ...newDrivelineFrame(), motors: [0.5, 0.5] });
    const other = axle === 'front' ? 'rear' : 'front';
    expect(model.motorOn(other)).toBeNull();
    expect(on(model, 'drv.halfshaft', other)).toHaveLength(0);
    expect(on(model, 'drv.stator', axle)).toHaveLength(1);
    model.dispose();
  }
});

// The Model 3 with its own driveline, and another measured body: what is under a bonnet is what the shell is told.
it.each(['tesla-model-3-lr-awd', 'civic-type-r-fk8'])('gives %s, a car with dimensions, its own body, with room for luggage under the bonnet', (car) => {
  const { id, body, tyre, dimensions } = carBodyById(car)!;
  const model = build({ body: true }, { driveline: electricCarById(car) ? drivelineById(car)! : ELECTRIC_DEMO.driveline, car: { id, body, tyre, dimensions } });
  model.update(newDrivelineFrame());
  expect(model.simplifiedBody).toBe(false);
  const parts = new Set(meshesOf(model).map((m) => String(m.userData.part)));
  expect(parts.has('drv.frunk')).toBe(true);
  expect(parts.has('car.bonnet') || parts.has('car.bulkhead')).toBe(false);
  for (const part of parts) expect({ ...DRIVELINE_PARTS, ...BODY_PARTS }[part], part).toBeDefined();
  expect(build({ body: true }).simplifiedBody).toBe(true);
  // The bulkhead goes behind the front motor and its inverter, not through them, and all of it stands under the bonnet.
  const wall = range(points(model, meshesOf(model, 'drv.bulkhead')[0]!), 0)[1];
  const lid = points(model, meshesOf(model, 'drv.frunk')[0]!);
  for (const part of ['drv.motor-case', 'drv.inverter']) {
    const drawn = points(model, on(model, part, 'front')[0]!);
    expect(range(drawn, 0)[0], part).toBeGreaterThan(wall);
    expect(range(drawn, 2)[1], part).toBeLessThan(range(lid, 2)[0]);
  }
});

describe('the electric plan', () => {
  it('picks two pairs whose product is the ratio, sharing no divisor', () => {
    const shared = (a: number, b: number): number => (b ? shared(b, a % b) : a);
    for (const ratio of [7.05, 9, 9.73, 11.5]) {
      const [one, two] = reductionTeeth(ratio);
      expect((one[1] * two[1]) / (one[0] * two[0]) / ratio).toBeCloseTo(1, 2);
      for (const [a, b] of [one, two]) expect(shared(a, b)).toBe(1);
    }
    expect(() => reductionTeeth(3)).toThrow(/not drawn/);
  });

  it('makes the stack longer for the motor with more torque, and says what is estimated', () => {
    const plan = planElectric(ELECTRIC_DEMO);
    const [front, rear] = plan.motors.map((m) => m!.stack[1] - m!.stack[0]);
    expect(rear! / front!).toBeCloseTo(326 / 219, 9);
    expect(plan.estimated).toEqual(['motors', 'front-joints', 'rear-joints']);
  });

  it('is asked for by its own records only', () => {
    expect(() => planDriveline(ELECTRIC_DEMO as unknown as DrivelineInputs)).toThrow(/electric-plan/);
    const axle = { ...ELECTRIC_DEMO.driveline.rear!, hubRatio: 1.2 };
    expect(() => planElectric({ ...ELECTRIC_DEMO, driveline: { ...ELECTRIC_DEMO.driveline, rear: axle } })).toThrow(/not drawn/);
  });

  it('refuses what the core refuses, instead of drawing another car', () => {
    const { driveline } = ELECTRIC_DEMO;
    const plan = (change: Partial<Driveline>) => () => planElectric({ ...ELECTRIC_DEMO, driveline: { ...driveline, ...change } });
    const twin: DrivenAxle['device'] = { kind: 'twin-clutch', overspeed: 0.018, maxNm: NewtonMetres(1500), lagS: Seconds(0.1) };
    expect(plan({ rear: { ...driveline.rear!, device: twin } })).toThrow(/twin-clutch/);
    expect(plan({ rear: null })).toThrow(/turns no axle/);
    expect(plan({ link: THROUGH_SHAFT })).toThrow(/nothing joins/);
  });

  it('has a key that changes with the shape and with nothing else', () => {
    const { car, driveline } = ELECTRIC_DEMO;
    const own = electricGeometryKey(ELECTRIC_DEMO);
    const withCar = (change: Partial<ElectricInputs['car']>): string => electricGeometryKey({ driveline, car: { ...car, ...change } });
    const withRear = (motor: Partial<MotorAxleDef>, axle: Partial<DrivenAxle> = {}): string => {
      const { motors } = driveline.power as { motors: ElectricAxles };
      return electricGeometryKey({ car, driveline: { ...driveline, rear: { ...driveline.rear!, ...axle }, power: { motors: { ...motors, rear: { ...motors.rear!, ...motor } } } } });
    };
    const other = [
      withRear({ maxNm: NewtonMetres(404) }), withRear({ machine: 'induction' }), withRear({}, { finalDrive: { ...driveline.rear!.finalDrive, ratio: 9.73 } }),
      withRear({}, { device: { kind: 'locked' } }), withCar({ tyre: { ...car.tyre, size: '235/35 R20' } }), withCar({ body: { ...car.body, wheelbaseM: Metres(2.9) } }),
      withCar({ dimensions: carById('civic-type-r-fk8')!.dimensions }), electricGeometryKey(withOneMotor('rear')), electricGeometryKey(withOneMotor('front')),
    ];
    expect(new Set([own, ...other]).size).toBe(other.length + 1);
    expect(withRear({ maxKw: Kilowatts(202), maxRpm: Rpm(18000), rotorInertia: KilogramSquareMetres(0.05) })).toBe(own);
    expect(withCar({ body: { ...car.body, frontShare: 0.46, cgHeightM: Metres(0.45) } })).toBe(own);
  });
});

it('reads a motor’s share of its power from its torque and speed: negative while it gives back', () => {
  const omega = 600;
  const peakNm = (1000 * 180) / omega;
  expect(motorPowerShare(NewtonMetres(peakNm), RadPerS(omega), Kilowatts(180))).toBeCloseTo(1, 9);
  expect(motorPowerShare(NewtonMetres(peakNm / 2), RadPerS(omega), Kilowatts(180))).toBeCloseTo(0.5, 9);
  const back = motorPowerShare(NewtonMetres(-peakNm / 2), RadPerS(omega), Kilowatts(180));
  // The losses take from what reaches the battery, so less comes back than was drawn.
  expect(back).toBeLessThan(0);
  expect(back).toBeGreaterThan(-0.5);
  expect(motorPowerShare(NewtonMetres(200), RadPerS(0), Kilowatts(180))).toBe(0);
});
