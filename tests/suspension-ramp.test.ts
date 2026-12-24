// Uneven ground under the free car (drivetrains plan, stage V2d; its test 13): a ramp under one side and a ditch crossed
// at an angle, what they do to the four loads, the ramp wheel's force leaning back, and a flat road staying the flat road.

import { describe, expect, it } from 'vitest';
import { G, Newtons, NewtonS2PerM2, NewtonSecondsPerMetre, RAD_PER_DEG, Seconds } from '../src/shared/units.ts';
import { CHASSIS_CATALOGUE, catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { TYPICAL_RWD } from '../src/suspension-designer/page-cars.ts';
import { ROLL_HOT_HATCH, rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { CreepRun, rampIndex } from '../src/suspension/articulation.ts';
import { chassisCore } from '../src/suspension/chassis-core.ts';
import { buildChassis, CORNERS, type Chassis } from '../src/suspension/chassis.ts';
import type { FreeCar } from '../src/suspension/free-car.ts';
import { freeCarOf } from '../src/suspension/own-tyres.ts';
import { CREEP_MS } from '../src/suspension/driver.ts';
import { diagonalDitchPaths, DITCH, EventRoad, pathRoads, RAMP_RAD, rampPaths, type PathEvents } from '../src/suspension/road.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { RoadChassis, type RoadSpec } from '../src/vehicle/road-chassis.ts';
import { stepWheels } from '../src/vehicle/wheel.ts';

/** Without the road load: the rolling resistance would hold a part of the slope beside the tyres. */
function frictionless(c: Chassis): Chassis {
  const lon = c.spec.longitudinal;
  return { ...c, spec: { ...c.spec, longitudinal: { ...lon, roadLoad: { ...lon.roadLoad, a: Newtons(0), b: NewtonSecondsPerMetre(0), c: NewtonS2PerM2(0), aeroC: NewtonS2PerM2(0) } } } };
}
const rwd = frictionless(rollChassis(rollSpec(TYPICAL_RWD, null)));
const hotHatch = frictionless(rollChassis(rollSpec(ROLL_HOT_HATCH, null)));
const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((s, x) => s + x, 0);
const staticOf = (c: Chassis): number[] => c.corners.map((k) => k.staticN);

/** Creeps the front axle to `stopAtM`, holds it there on the brakes and lets the body settle. */
function held(chassis: Chassis, paths: PathEvents, stopAtM: number, dt = 0.001, settleS = 3): CreepRun {
  const run = new CreepRun(chassis, paths, { stopAtM, dt });
  while (!run.driver.holding && run.car.t < 60) run.step();
  run.advance(settleS);
  expect(run.driver.holding).toBe(true);
  expect(Math.abs(run.car.u)).toBeLessThan(1e-3);
  return run;
}

describe('the ramp and the ditch as profiles', () => {
  it('draws a 20° ramp under one side, level from its top on, and nothing under the other', () => {
    const p = pathRoads(structuredClone(rampPaths(3, { heightM: 0.5 })));
    expect(p.right).toBeNull();
    const road = p.left!;
    expect(road.heightAt(2.9)).toBe(0);
    expect(road.heightAt(4)).toBeCloseTo(Math.tan(20 * RAD_PER_DEG), 12);
    expect(road.heightAt(10)).toBe(0.5);
    expect(pathRoads(rampPaths(3, { side: 'right' })).left).toBeNull();
  });

  it('draws a ditch that the front left and the rear right wheel meet at the same moment, and the other two do not', () => {
    const [L, t] = [2.7, 1.55];
    const p = pathRoads(diagonalDitchPaths(10, L, t));
    expect(p.left!.heightAt(10)).toBeCloseTo(-DITCH.depthM, 12);
    expect(p.right!.heightAt(10 - L)).toBeCloseTo(-DITCH.depthM, 12);
    expect(p.right!.heightAt(10)).toBe(0);
    expect(p.left!.heightAt(10 - L)).toBe(0);
    // Between its edges on the path, square across the ditch: the width it was dug to.
    let length = 0;
    for (let x = 8; x < 12; x += 0.001) if (p.left!.heightAt(x) < 0) length += 0.001;
    expect(length * Math.sin(Math.atan(t / L))).toBeCloseTo(DITCH.widthM, 2);
  });
});

describe('a flat road', () => {
  it('gives the free car bit for bit what it does without profiles', () => {
    const flat = new EventRoad([]);
    const a = freeCarOf(rwd);
    const b = freeCarOf(rwd, { paths: { left: flat, right: flat } });
    for (const car of [a, b]) car.place(0, 0, 0, 20, 0);
    const [sa, sb] = [new Float64Array(a.snapshotSize()), new Float64Array(b.snapshotSize())];
    for (let k = 0; k < 4000; k++) {
      for (const car of [a, b]) {
        car.steer = 0.05 * Math.sin(k / 400);
        car.setDrive(k < 2000 ? 2 : -4);
        car.step(0.001);
      }
    }
    a.snapshot(sa, 0);
    b.snapshot(sb, 0);
    expect(Array.from(sb)).toEqual(Array.from(sa));
    expect(Array.from(b.sim.out.fz)).toEqual(Array.from(a.sim.out.fz));
  });

  it('carries the car the same way when all of it stands higher', () => {
    const high = held(rwd, { left: [{ kind: 'step', atM: -50, heightM: 0.3 }], right: [{ kind: 'step', atM: -50, heightM: 0.3 }] }, 3);
    const low = held(rwd, { left: [], right: [] }, 3);
    for (let i = 0; i < 4; i++) {
      expect(high.car.sim.road[i]).toBeCloseTo(0.3, 6);
      expect(Math.abs(high.car.sim.out.fz[i]! / low.car.sim.out.fz[i]! - 1)).toBeLessThan(1e-3);
    }
  });

  it('brakes and turns at speed the same way 0.3 m up, the drag and the patches with it', () => {
    const c = rollChassis(rollSpec(TYPICAL_RWD, null));
    const up: PathEvents['left'] = [{ kind: 'step', atM: -50, heightM: 0.3 }];
    const cars = [freeCarOf(c), freeCarOf(c, { paths: pathRoads({ left: up, right: up }) })];
    for (const car of cars) {
      car.place(0, 0, 0, 40, 0);
      car.steer = 0.01;
      car.setDrive(-3);
      for (let k = 0; k < 1500; k++) car.step(0.001);
    }
    const [low, high] = cars as [FreeCar, FreeCar];
    for (let i = 0; i < 4; i++) expect(high.sim.out.fz[i]! / low.sim.out.fz[i]!).toBeCloseTo(1, 5);
  });
});

describe('the creeping driver', () => {
  const both = rampPaths(3, { heightM: 0.5 }).left;
  const track = rwd.corners[0].y - rwd.corners[1].y;
  it.each<[string, PathEvents, number]>([
    ['one wheel up a ramp and off its top', rampPaths(3, { heightM: 0.3 }), 9],
    ['both front wheels up a ramp', { left: both, right: both }, 9],
    ['through the diagonal ditch', diagonalDitchPaths(6, rwd.wheelbaseM, track), 12],
  ])('keeps its walking pace and stops where it was told: %s', (_, paths, stopAtM) => {
    const run = new CreepRun(rwd, paths, { stopAtM });
    // Neither stalled at the foot of a slope nor run away over its top, until it slows for the stop.
    while (run.frontX < stopAtM - 0.4) {
      run.step();
      if (run.car.t < 2) continue;
      expect(run.car.u).toBeGreaterThan(0.5 * CREEP_MS);
      expect(run.car.u).toBeLessThan(2 * CREEP_MS);
    }
    while (!run.driver.holding && run.car.t < 60) run.step();
    run.advance(1);
    expect(Math.abs(run.frontX - stopAtM)).toBeLessThan(0.02);
  });
});

describe('the work of a climb', () => {
  it.each<[string, PathEvents, number]>([
    ['the whole car onto a step up of 0.5 m', { left: rampPaths(3, { heightM: 0.5 }).left, right: rampPaths(3, { heightM: 0.5 }).left }, 0.5],
    ['one side onto 0.15 m, the centre of mass half of it', rampPaths(3, { heightM: 0.15 }), 0.075],
  ])('is the weight times the height: %s', (_, paths, riseM) => {
    // What the hubs put in, from rest to rest and with the springs back where they were, went into the height and
    // nothing else: the tyres hardly slip at this pace. Without the lean of the tyre's force it would be nothing.
    const run = new CreepRun(rwd, paths, { stopAtM: 10 });
    const { bus } = run.car;
    let work = 0;
    while (!run.driver.holding && run.car.t < 60) {
      run.step();
      for (let i = 0; i < 4; i++) work += (bus.driveNm[i]! - Math.sign(bus.omega[i]!) * bus.brakeNm[i]!) * bus.omega[i]! * run.dt;
    }
    expect(run.driver.holding).toBe(true);
    expect(Math.abs(work / (rwd.massKg * G * riseM) - 1)).toBeLessThan(0.025);
  });
});

describe('one wheel on a 20° ramp', () => {
  const FOOT = 3;
  const cars: [string, Chassis][] = [['the typical rear-driven car', rwd], ['the hot hatch', hotHatch]];
  const runs = new Map(cars.map(([name, c]) => [name, held(c, rampPaths(FOOT), FOOT + 0.3)]));

  it.each(cars)('%s: twists between the axles: the ramp wheel and the one across from it take load, the other two lose it', (name, c) => {
    // Four supports whose sum and whose moments about both axes stay: only a load that goes up on one diagonal and down
    // on the other can be added, so the wheel across from the raised one gains with it. (The plan's first text had it
    // losing load, which the balance of moments does not allow.)
    const o = runs.get(name)!.car.sim.out;
    const rest = staticOf(c);
    const gain = Array.from(o.fz, (x, i) => x - rest[i]!);
    expect(gain[0]).toBeGreaterThan(0.1 * rest[0]!);
    expect(gain[3]).toBeGreaterThan(0.1 * rest[3]!);
    expect(gain[1]).toBeLessThan(-0.1 * rest[1]!);
    expect(gain[2]).toBeLessThan(-0.1 * rest[2]!);
  });

  it.each(cars)('%s: the four vertical loads add up to m·g, not m·g·cos θ: the body stands on no slope', (name, c) => {
    const fz = sum(runs.get(name)!.car.sim.out.fz);
    expect(Math.abs(fz / (c.massKg * G) - 1)).toBeLessThan(0.01);
  });

  it.each(cars)('%s: the ramp wheel is pushed back with F_z·tan θ, and the brakes hold just that', (name, c) => {
    const { car } = runs.get(name)!;
    const o = car.sim.out;
    expect(car.tanSlope[0]).toBeCloseTo(Math.tan(RAMP_RAD), 3);
    expect(Array.from(car.tanSlope.subarray(1))).toEqual([0, 0, 0]);
    // The force of the ramp on the car less what the tyre holds along the slope, seen from above.
    const held = (car.bus.fx[0]! * Math.cos(car.delta[0]!)) / Math.cos(RAMP_RAD) - car.bus.fy[0]! * Math.sin(car.delta[0]!);
    const back = held - o.fx[0]!;
    expect(back / (car.bus.fz[0]! * Math.tan(RAMP_RAD))).toBeCloseTo(1, 2);
    // At rest nothing is left over, so the four tyres hold what the ramp pushes back with.
    expect(Math.abs(sum(o.fx))).toBeLessThan(0.002 * c.massKg * G);
    const brakes = car.bus.fx[0]! / Math.cos(RAMP_RAD) + car.bus.fx[1]! + car.bus.fx[2]! + car.bus.fx[3]!;
    expect(brakes / back).toBeGreaterThan(0.98);
    expect(brakes / back).toBeLessThan(1.02);
  });

  it.each(cars)('%s: the forces hold the car in balance where the wheels touch the road', (name, c) => {
    // Moments about the centre of mass from the drawn geometry, not the model's own arms: each wheel centre where the
    // pitched body holds it, its contact point ahead of it by r·tan θ on the slope, each patch at its road's height.
    const { car } = runs.get(name)!;
    const o = car.sim.out;
    const cg = c.cgHeightM + o.z;
    let moment = 0;
    for (let i = 0; i < 4; i++) {
      const e = car.sim.road[i]!;
      const x = c.corners[i]!.x - o.pitch * (cg - o.wheelZ[i]!) + (o.wheelZ[i]! - e) * car.tanSlope[i]!;
      moment += o.fz[i]! * x + o.fx[i]! * (cg - e);
    }
    // Of the weight on the wheelbase; leaving out the contact point ahead of the ramp wheel alone makes it 0.014.
    expect(Math.abs(moment / (c.massKg * G * c.wheelbaseM))).toBeLessThan(0.002);
  });

  it('is the mirror image with the ramp under the right wheels', () => {
    const left = runs.get('the typical rear-driven car')!.car.sim.out;
    const right = held(rwd, rampPaths(FOOT, { side: 'right' }), FOOT + 0.3).car.sim.out;
    for (const [l, r] of [[0, 1], [1, 0], [2, 3], [3, 2]] as const) expect(right.fz[r]! / left.fz[l]!).toBeCloseTo(1, 6);
  });

  it('stands the same at a third of the step', () => {
    const fine = held(rwd, rampPaths(FOOT), FOOT + 0.3, 1 / 3000);
    const coarse = runs.get('the typical rear-driven car')!;
    for (let i = 0; i < 4; i++) expect(Math.abs(fine.car.sim.out.fz[i]! / coarse.car.sim.out.fz[i]! - 1)).toBeLessThan(0.02);
  });
});

describe('the whole car on a slope', () => {
  it('needs m·g·sin θ along it and presses on its axles as a body on an incline does', () => {
    // The closed forms of a body on an incline θ, which the model's tilted tyre force, raised arms and the contact point ahead of the wheel must add up to:
    // Σ T = m·g·sin θ, N_f = m·g·(b·cos θ − h·sin θ)/L.
    const theta = 8 * RAD_PER_DEG;
    const slope = rampPaths(2, { angleRad: theta, heightM: 3 }).left;
    const { car } = held(rwd, { left: slope, right: slope }, 8);
    const fz = car.sim.out.fz;
    const fx = car.bus.fx;
    const W = rwd.massKg * G;
    expect(sum(fz) / W).toBeCloseTo(1, 2);
    expect(Math.abs(sum(fx) / (W * Math.sin(theta)) - 1)).toBeLessThan(0.02);
    const normal = (i: number): number => (fz[i]! - fx[i]! * Math.sin(theta)) / Math.cos(theta);
    const h = rwd.cgHeightM;
    const front = (W * (rwd.b * Math.cos(theta) - h * Math.sin(theta))) / rwd.wheelbaseM;
    expect(Math.abs((normal(0) + normal(1)) / front - 1)).toBeLessThan(0.005);
    expect(Math.abs(fz[0]! / fz[1]! - 1)).toBeLessThan(0.02);
  });
});

describe('the diagonal ditch', () => {
  it('takes the load off the diagonal that hangs over it and stands the car on the other', () => {
    const track = rwd.corners[0].y - rwd.corners[1].y;
    // One wheel hangs free, so the body rocks on the other diagonal for a while.
    const { car } = held(rwd, diagonalDitchPaths(6, rwd.wheelbaseM, track), 6, 0.001, 8);
    const fz = car.sim.out.fz;
    const rest = staticOf(rwd);
    for (const i of [0, 3]) expect(fz[i]!).toBeLessThan(0.4 * rest[i]!);
    for (const i of [1, 2]) expect(fz[i]!).toBeGreaterThan(1.5 * rest[i]!);
    expect(sum(fz) / (rwd.massKg * G)).toBeCloseTo(1, 2);
  });
});

describe('RoadChassis over a ramp', () => {
  const wheel = 0.33;
  const spec: RoadSpec = {
    chassis: chassisCore(rwd), tyre: chassisTyres(rwd), radius: [wheel, wheel, wheel, wheel], paths: rampPaths(rwd.a + 1),
  };
  const drive = (road: RoadChassis, seconds: number): void => {
    const bus = road.bus;
    for (let i = 0; i < Math.round(seconds * 1000); i++) {
      road.preStep(bus);
      road.tyrePass(bus, 0.001);
      bus.driveNm[2] = bus.driveNm[3] = road.v < 1 ? 450 : 0;
      stepWheels(bus, road.car.wheelInertia, Seconds(0.001));
      road.postStep(bus, 0.001);
    }
  };
  const state = (road: RoadChassis): number[] => {
    const s = new Float64Array(road.snapshotSize());
    road.snapshot(s, 0);
    return Array.from(s);
  };

  it('takes the ramp as plain data, and a copy restored on it goes on bit for bit', () => {
    const a = new RoadChassis(structuredClone(spec));
    drive(a, 2.2);
    expect(a.car.tanSlope[0]).toBeGreaterThan(0.3);
    const b = new RoadChassis(structuredClone(spec));
    b.restore(Float64Array.from(state(a)), 0);
    expect(state(b)).toEqual(state(a));
    drive(a, 0.5);
    drive(b, 0.5);
    expect(state(b)).toEqual(state(a));
  });

  it('does not take road events on a track', () => {
    const track = { ds: 1, length: 1 } as unknown as RoadSpec['track'];
    expect(() => new RoadChassis({ ...spec, track })).toThrow(/straight/);
  });
});

describe('the ramp travel index', () => {
  it('lifts one of the two wheels beside the ramp wheel, never the one across from it', () => {
    const rows: string[] = [];
    for (const e of CHASSIS_CATALOGUE) {
      const r = rampIndex(buildChassis(catalogueChassis(e)));
      expect([1, 2], e.id).toContain(r.lifted);
      rows.push(`${e.id}: RTI ${r.rti.toFixed(0)}, ${CORNERS[r.lifted!]} lifts with the front wheel ${(1000 * r.heightM).toFixed(0)} mm up`);
    }
    // A sanity check to read, not a requirement: stock off-roaders are quoted at 400–550 (docs/research/drivetrains.md).
    console.info(rows.join('\n'));
  });
});
