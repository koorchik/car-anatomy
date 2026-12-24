// Traction control (src/brakes/traction.ts) in the car's own load, engine and driveline: a start on a slippery road,
// the gas floored in a bend, and the car that has no need of it.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { AntiLockControl } from '../src/brakes/abs.ts';
import { newBrakeDemand, type BrakeSense } from '../src/brakes/control.ts';
import type { LiveBrakes } from '../src/brakes/live.ts';
import { unitCarOf } from '../src/brakes/runs/free-car-unit.ts';
import { tractionSpecOf } from '../src/brakes/traction-spec.ts';
import { CRAWL_MS, engineBound, TractionControl, withTraction } from '../src/brakes/traction.ts';
import { Nm, S } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { carOnBrakes, droppedStart, TRACTION_BEND, TRACTION_START, tractionCarOf, tractionRunOf, underWheels, type TractionRequest } from '../src/data/brake-traction.ts';
import { carById } from '../src/data/cars.ts';
import { ownDriveline } from '../src/data/k2-car.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { K2Run, type K2Car } from '../src/drive-layout/k2-runs.ts';
import { brakeControlSpec, edlOnAxle } from '../src/drivetrain/control/brakes.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { DEG_PER_RAD, Metres, Radians, Seconds } from '../src/shared/units.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';
import type { VehicleLoad, VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';
import { STI, YARIS } from './awd-load.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';
const CARS = [GT4, E30] as const;
const DT = 1 / 1000;
const RUNS_MS = 60_000;
/** The left wheels on ice, the right ones on a dry road. */
const SPLIT: TractionRequest['surface'] = ['ice', 'dry', 'ice', 'dry'];

const at = (r: K2Record, t: number) => sampleK2(r, Seconds(t), newK2Moment());
const atEnd = (r: K2Record) => at(r, k2Duration(r));
const start = (car: BodyCarId, surface: TractionRequest['surface'], traction: boolean): K2Record => tractionRunOf({ car, surface, traction }).finish();
/** Mean over the run after `from` s of what `of` reads. */
function mean(r: K2Record, from: number, of: (m: ReturnType<typeof newK2Moment>) => number): number {
  const m = newK2Moment();
  let [sum, n] = [0, 0];
  for (let t = from; t <= k2Duration(r); t += r.sampleS) {
    sum += of(sampleK2(r, Seconds(t), m));
    n++;
  }
  return sum / n;
}
const unitCar = (load: VehicleLoad) => unitCarOf((load.chassis as RoadChassis).car);

/** The car on a crank of its own, on one surface or on four, as Drive has it on either thread. */
function onCrank(id: BodyCarId, car: K2Car, surface: TractionRequest['surface'], spec: VehicleLoadSpec = car.load) {
  const sim = new EngineSim(car.engine);
  const load = createLoad(structuredClone(spec)) as VehicleLoad;
  sim.attach(new LoadedCrank(car.map, load));
  load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: underWheels(id, surface) });
  return { sim, load };
}

describe('a start on a road that is slippery all over', () => {
  it.each(CARS)('%s: on ice the driven wheels stay near the slip of the peak, and the car gets away quicker', (car) => {
    const { load } = new K2Run(tractionCarOf(car, true), { ...TRACTION_START, surfaceMu: underWheels(car, 'ice') });
    const peak = unitCar(load).peakSlip[RL]! * underWheels(car, 'ice')[RL];
    const [spun, held] = [start(car, 'ice', false), start(car, 'ice', true)];
    const slip = (r: K2Record): number => mean(r, 1, (m) => (m.kappa[RL]! * m.v) / Math.max(CRAWL_MS, m.v));
    expect(slip(held)).toBeGreaterThan(0.4 * peak);
    expect(slip(held)).toBeLessThan(1.6 * peak);
    expect(slip(spun)).toBeGreaterThan(50 * peak);
    expect(atEnd(held).x / atEnd(spun).x).toBeGreaterThan(1.03);
    expect(atEnd(held).v / atEnd(spun).v).toBeGreaterThan(1.05);
    expect(Math.abs(atEnd(held).beta)).toBeLessThan(1 / DEG_PER_RAD);
  }, RUNS_MS);

  it.each(CARS)('%s: on snow and wet it gets further too, and on a dry road loses nothing', (car) => {
    // On its semi-slicks the GT4 is at the limiter in first gear on a dry road with it and without: nothing to win.
    for (const [surface, gain] of [['snow', 1.25], ['wet', 1.2], ['dry', car === GT4 ? 0.99 : 1.05]] as const)
      expect(atEnd(start(car, surface, true)).x / atEnd(start(car, surface, false)).x, surface).toBeGreaterThan(gain);
  }, RUNS_MS);

  it('with four driven wheels it holds them by the estimated speed, and is no slower for it', () => {
    const { spec } = brakesOf(GT4)!;
    for (const car of [STI, YARIS] as const) {
      for (const surface of ['ice', 'snow'] as const) {
        const [spun, held] = [false, true].map((on) => new K2Run(carOnBrakes(car, spec, on), { ...TRACTION_START, surfaceMu: underWheels(car, surface) }).finish());
        expect(atEnd(held!).x / atEnd(spun!).x, `${car}, ${surface}`).toBeGreaterThan(1.03);
        expect(atEnd(held!).v / atEnd(spun!).v, `${car}, ${surface}`).toBeGreaterThan(1.05);
        // The engine is held back for an axle whose wheels slip both; one that spins alone is the brake's, past its threshold.
        const slip = (r: K2Record): number => mean(r, 1, ({ kappa: k }) => Math.max(Math.min(k[FL]!, k[FR]!), Math.min(k[RL]!, k[RR]!)));
        expect(slip(held!), `${car}, ${surface}`).toBeLessThan(0.2);
        expect(slip(spun!), `${car}, ${surface}`).toBeGreaterThan(1);
      }
    }
  }, RUNS_MS);
});

describe('wheels that the flywheel spins', () => {
  /** The gas down before the clutch bites (droppedStart). */
  const dropped = (id: BodyCarId, traction: boolean, road: (t: number) => SurfaceId) => droppedStart(id, carOnBrakes(id, (brakesOf(id) ?? brakesOf(GT4)!).spec, traction), road);

  it.each([[E30, 1.1, 1.15, 1.05], [GT4, 1, 1.05, 1.02], [STI, 0.97, 1.05, 1.05]] as const)('%s: a clutch that bites an engine at its limit costs no way against spinning wheels', (id, dry, wet, snow) => {
    for (const [road, gain] of [['dry', dry], ['wet', wet], ['snow', snow]] as const) {
      const [spun, held] = [false, true].map((on) => dropped(id, on, () => road));
      expect(held!.x / spun!.x, road).toBeGreaterThan(gain);
    }
  }, RUNS_MS);

  it.each([[E30, 1.02], [GT4, 0.99]] as const)('%s: after a patch of ice on a wet road the car is as fast at the least, and the engine is not dragged to a stall', (id, faster) => {
    const patch = (t: number): SurfaceId => (t >= 2 && t < 2.7 ? 'ice' : 'wet');
    const [spun, held] = [false, true].map((on) => dropped(id, on, patch));
    expect(held!.v / spun!.v).toBeGreaterThan(faster);
    // The bound comes back over about a second, as the car's gain shows the better road: that costs some way (docs/brake-model.md).
    expect(held!.x / spun!.x).toBeGreaterThan(0.9);
    expect(held!.rpm).toBeGreaterThan(900);
  }, RUNS_MS);

  it('four driven wheels: at half gas past the ice the error of the estimated speed is not taken for a spin', () => {
    const patch = (t: number): SurfaceId => (t >= 2 && t < 2.7 ? 'ice' : 'wet');
    // Without a way back the engine stays at a few N·m for a second or two, and the car ends at 11.5 m/s.
    expect(droppedStart(STI, carOnBrakes(STI, brakesOf(GT4)!.spec, true), patch, 0.5).v).toBeGreaterThan(14);
  }, RUNS_MS);

  it('the bound gives way to an engine about to stall', () => {
    expect(engineBound(Nm(20), 2000, 900)).toBe(20);
    expect(engineBound(Nm(20), 900 * 1.15, 900)).toBeCloseTo(40, 9);
    expect(engineBound(Nm(20), 900, 900)).toBe(Infinity);
    expect(engineBound(Nm(20), 0, 900)).toBe(Infinity);
  });
});

describe('a start with one side on ice', () => {
  it.each(CARS)('%s: the brake of the spinning wheel lets the dry one carry the car', (car) => {
    const [spun, held] = [start(car, SPLIT, false), start(car, SPLIT, true)];
    expect(atEnd(held).x / atEnd(spun).x).toBeGreaterThan(2.5);
    const run = tractionRunOf({ car, surface: SPLIT, traction: true });
    const axle = run.load.spec.brakes!.traction!.axles[0]!;
    // Full, and no more: the ice wheel is held as hard as the law allows, the dry one not at all, and it does not spin.
    expect(mean(held, 3, (m) => m.brakeNm[RL]!) / axle.edlNm).toBeGreaterThan(0.95);
    expect(mean(held, 3, (m) => m.brakeNm[RL]!) / axle.edlNm).toBeLessThan(1.1);
    expect(mean(held, 1, (m) => m.brakeNm[RR]!)).toBeLessThan(1);
    expect(mean(held, 3, (m) => m.kappa[RR]!)).toBeLessThan(0.08);
  }, RUNS_MS);

  it.each(CARS)('%s: the engine is held back once the brake gives all it may, and the dry wheel loses nothing by it', (car) => {
    const run = tractionRunOf({ car, surface: SPLIT, traction: true });
    const { traction } = run.load;
    const held = run.finish();
    const free = tractionRunOf({ car, surface: SPLIT, traction: true });
    // The same unit with its hands off the engine: the wheel on ice goes up to the limiter.
    const step = free.load.traction!.step.bind(free.load.traction);
    free.load.traction!.step = (sense, demand, dt) => {
      step(sense, demand, dt);
      demand.engineNm = Infinity as typeof demand.engineNm;
    };
    const spun = free.finish();
    const { radius } = unitCar(run.load);
    const spin = (r: K2Record): number => mean(r, 1.5, (m) => m.omega[RL]! * radius[RL]! - m.v);
    expect(traction!.cuts).toBe(true);
    expect(3.6 * spin(held)).toBeLessThan(35);
    expect(spin(spun)).toBeGreaterThan(2 * spin(held));
    // A differential passes on what the brake holds, whatever the braked wheel's speed.
    expect(atEnd(held).x / atEnd(spun).x).toBeCloseTo(1, 1);
  }, RUNS_MS);

  it("asks for the torque the driveline's own EDL asks for", () => {
    const car = tractionCarOf(E30, true);
    const { load } = onCrank(E30, car, 'dry');
    const spec = car.load.brakes!.spec;
    const traction = car.load.brakes!.traction!;
    const unit = new TractionControl(unitCar(load), traction, spec);
    const { radius } = unitCar(load);
    const axle = { ...traction.axles[0]!, radiusM: Metres(radius[RL]!) };
    // 4 m/s; the left wheel spins 40 rad/s ahead of the road, the right one rolls.
    const speeds = [4, 4, 4 + 40 * radius[RL]!, 4];
    const none = (): Float64Array => new Float64Array(WHEELS);
    const sense: BrakeSense = {
      speed: 4, wheel: Float64Array.from(speeds), ground: none().fill(4), accel: none(), driveNm: none(), steer: 0, yawRate: 0, ax: 0, ay: 0, engineNm: 0, passedNm: 0, driver: none(),
    } as never;
    const [integral, asked] = [none(), none()];
    const omega = speeds.map((v, w) => v / radius[w]!);
    const demand = newBrakeDemand();
    const nm = none();
    for (let i = 0; i < 200; i++) {
      demand.raise.fill(0);
      unit.step(sense, demand, S(DT));
      edlOnAxle(axle, omega, sense.ground, Seconds(DT), integral, asked);
      new ColdBrakes(spec).torques(demand.raise, none(), nm);
      expect(nm[RL]! / asked[RL]!).toBeCloseTo(1, 6);
    }
    expect(asked[RL]).toBeGreaterThan(100);
    expect(nm[RR]).toBe(0);
    expect(demand.engineNm).toBe(Infinity);
  });

  it('leaves the brake to an EDL the car has already, and never adds to it', () => {
    const car = tractionCarOf(E30, true);
    const own = brakeControlSpec(carById(E30)!, { edl: true, vectoring: false, bias: 1 });
    const { load, sim } = onCrank(E30, car, SPLIT, { ...car.load, driveline: { ...car.load.driveline!, brake: own } });
    sim.startImmediately();
    sim.pedal = 1;
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    let most = 0;
    for (let i = 0; i < 4000; i++) {
      sim.step(Seconds(DT));
      expect(load.brakes!.pedalNm[RL]).toBe(0);
      most = Math.max(most, load.vehicle.bus.brakeNm[RL]!);
    }
    expect(load.traction!.locks).toBe(false);
    expect(most).toBeGreaterThan(0.9 * own.axles[0]!.edlNm);
    expect(most).toBeLessThanOrEqual(own.axles[0]!.edlNm);
    // Switched off, it hands the wheel over.
    load.driveline!.brakes!.edl = false;
    for (let i = 0; i < 2000; i++) sim.step(Seconds(DT));
    expect(load.brakes!.pedalNm[RL]).toBeGreaterThan(0.8 * car.load.brakes!.traction!.axles[0]!.edlNm);
  }, RUNS_MS);
});

describe('the gas floored in a wet bend', () => {
  it.each(CARS)('%s turns far further without it, and spins', (car) => {
    const [without, held] = [false, true].map((traction) => tractionRunOf({ car, surface: 'wet', traction }, TRACTION_BEND).finish());
    expect(without!.spun).toBe(true);
    expect(held!.spun).toBe(false);
    const t = k2Duration(without!);
    const from = at(without!, TRACTION_BEND.step!.atS).yaw;
    const turned = (r: K2Record): number => (at(r, t).yaw - from) * DEG_PER_RAD;
    expect(turned(without!)).toBeGreaterThan(turned(held!) + 20);
    const nose = (r: K2Record): number => {
      const m = newK2Moment();
      let most = 0;
      for (let s = 0; s <= k2Duration(r); s += r.sampleS) most = Math.max(most, Math.abs(sampleK2(r, Seconds(s), m).beta) * DEG_PER_RAD);
      return most;
    };
    expect(nose(held!)).toBeLessThan(10);
    // And it does go: the engine is held back, not shut.
    expect(atEnd(held!).v * 3.6).toBeGreaterThan(TRACTION_BEND.speedKmh + 5);
  }, RUNS_MS);

  it('four driven wheels keep the tail in too: a bend takes away what the estimate is allowed to be off by', () => {
    const runOn = (mu: number, traction: boolean): { spun: boolean; nose: number } => {
      const r = new K2Run(carOnBrakes(STI, brakesOf(GT4)!.spec, traction), { ...TRACTION_BEND, surfaceMu: [mu, mu, mu, mu] }).finish();
      const m = newK2Moment();
      let nose = 0;
      for (let s = 0; s <= k2Duration(r); s += r.sampleS) nose = Math.max(nose, Math.abs(sampleK2(r, Seconds(s), m).beta) * DEG_PER_RAD);
      return { spun: r.spun, nose };
    };
    for (const mu of [0.55, 0.6, 0.65]) {
      expect(runOn(mu, false).spun, String(mu)).toBe(true);
      expect(runOn(mu, true).nose, String(mu)).toBeLessThan(20);
    }
    // Where the road holds a little more the slide only grows slowly: to turn the car back is what stability control is for.
    expect([runOn(SURFACE_MU.wet, false).spun, runOn(SURFACE_MU.wet, true).spun]).toEqual([true, false]);
  }, RUNS_MS);
});

describe('a car that has no need of it', () => {
  it.each<BodyCarId>([...CARS, STI, YARIS])('%s: a dry road at part throttle is the same to the bit', (car) => {
    const [plain, own] = [false, true].map((on) => {
      const run = onCrank(car, carOnBrakes(car, (brakesOf(car) ?? brakesOf(GT4)!).spec, on), 'dry');
      run.sim.startImmediately();
      run.sim.pedal = 0.3;
      run.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
      return run;
    });
    const step = Math.min(DT, own!.load.maxStepS());
    for (let i = 0; i * step < 6; i++) {
      for (const { sim } of [plain!, own!]) sim.step(Seconds(step));
      if (plain!.load.chassis.v !== own!.load.chassis.v || plain!.sim.rpm !== own!.sim.rpm) throw new Error(`the cars part at step ${i}`);
      if (own!.load.traction!.cuts || own!.load.brakes!.engineMax !== Infinity) throw new Error(`it held the engine at step ${i}`);
    }
    expect(own!.load.chassis.v).toBeGreaterThan(4);
    expect(own!.load.vehicle.bus.omega).toEqual(plain!.load.vehicle.bus.omega);
  }, RUNS_MS);

  it.each(CARS)("%s: the site's 0–100 km/h is what it was: its cars go without, and with it the start is within 0.15 s", (id) => {
    const d = withOwnBrakes(driveOf(factoryBuild(id)));
    expect(d.spec.brakes).toBeDefined();
    expect(d.spec.brakes!.traction).toBeUndefined();
    const driveline = ownDriveline(id)!;
    const traction = tractionSpecOf(carById(id)!, { front: driveline.front?.device ?? null, rear: driveline.rear?.device ?? null });
    const times = [d.spec, { ...d.spec, brakes: { ...d.spec.brakes!, traction } }].map((spec) => {
      const sim = new EngineSim(synthConfig(d.engine).sim);
      const load = createLoad(structuredClone(spec)) as VehicleLoad;
      sim.attach(new LoadedCrank(d.map, load));
      sim.startImmediately();
      load.command({ kind: 'vehicle', action: 'launch', on: true });
      for (let t = 0; t < 15 && load.launch!.phase !== 'brake'; t += DT) sim.step(Seconds(DT));
      return load.clock!.to100;
    });
    expect(times[0]).toBeGreaterThan(3);
    // The driver of that start holds the tyres at their peak himself; at the most a clutch that closes after a shift is cushioned.
    expect(times[1]! - times[0]!).toBeGreaterThan(-0.02);
    expect(times[1]! - times[0]!).toBeLessThan(0.15);
  }, RUNS_MS);
});

describe('as one of the electronics', () => {
  it('lets go at a foot on the brake, and is not there without an anti-lock', () => {
    const { load, sim } = onCrank(E30, tractionCarOf(E30, true), 'ice');
    sim.startImmediately();
    sim.pedal = 1;
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let i = 0; i < 1500; i++) sim.step(Seconds(DT));
    expect(load.traction!.cuts).toBe(true);
    expect(load.traction!.roadShare).toBeLessThan(0.2);
    expect(load.engineRequest()!.maxNm).toBe(load.brakes!.engineMax);
    load.command({ kind: 'vehicle', action: 'brake', value: 0.5 });
    for (let i = 0; i < 100; i++) sim.step(Seconds(DT));
    expect(load.traction!.cuts).toBe(false);
    expect(load.brakes!.engineMax).toBe(Infinity);
    expect(() => tractionCarOf('luaz-969m', true)).toThrow();
    const unit = unitCar(load);
    const { spec, traction } = load.spec.brakes!;
    expect(withTraction([], spec, unit, traction!)).toEqual([]);
    // The anti-lock keeps the last word.
    expect(withTraction([new AntiLockControl(unit)], spec, unit, traction!).at(-1)).toBeInstanceOf(AntiLockControl);
  });

  it.each([
    ['on ice, the engine held back', GT4, 'ice', (b: LiveBrakes) => b.engineMax < 100],
    ['on split ground, a wheel braked', E30, SPLIT, (b: LiveBrakes) => b.pedalNm[RL]! > 200],
    ['with four driven wheels', STI, 'snow', (b: LiveBrakes) => b.engineMax < 200],
  ] as const)('goes on bit for bit on the other thread, %s', (_, id, surface, busy) => {
    const car = carOnBrakes(id, brakesOf(id === STI ? GT4 : id)!.spec, true);
    const a = onCrank(id, car, surface);
    // The shafts of a car with two driven axles ask for a finer step than a millisecond (maxStepS).
    const step = Math.min(DT, a.load.maxStepS());
    a.sim.startImmediately();
    a.sim.pedal = 1;
    a.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let i = 0; i * step < 1.2 || (i * step < 6 && !busy(a.load.brakes!)); i++) a.sim.step(Seconds(step));
    expect(busy(a.load.brakes!)).toBe(true);
    const b = onCrank(id, car, 'dry');
    b.sim.start();
    b.sim.pedal = 1;
    b.sim.restore(structuredClone(a.sim.snapshot()));
    for (let i = 0; i < 2500; i++) {
      a.sim.step(Seconds(step));
      b.sim.step(Seconds(step));
      if (a.load.chassis.v !== b.load.chassis.v) throw new Error(`the copy parts at step ${i}`);
    }
    expect(b.load.snapshot().values).toEqual(a.load.snapshot().values);
    expect(([FL, FR, RL, RR] as const).map((w) => b.load.vehicle.bus.omega[w])).toEqual([FL, FR, RL, RR].map((w) => a.load.vehicle.bus.omega[w]));
  }, RUNS_MS);
});
