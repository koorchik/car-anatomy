// The drive's straight at top speed: the car's driver holds it on its line for as long as the visitor keeps the pedal
// down, and a gust or a knock of the wheel dies out. Before, the driver's integral of the distance off the line made every
// car weave from 60 km/h on, growing from a rounding error, and the 718 Cayman GT4 spun after 45 s.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf, type DriveBuild } from '../src/car-designer/drive.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { withStability } from '../src/car-designer/drive-stability.ts';
import { onTyres } from '../src/car-designer/drive-tyres.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { G, KMH_PER_MPS, type MetresPerS, RAD_PER_DEG, type Radians, Seconds } from '../src/shared/units.ts';
import { DEFAULT_DRIVER, KNOWN_ACC, PathFollower, StraightPath } from '../src/suspension/driver.ts';
import type { FreeCar } from '../src/suspension/free-car.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { RoadChassis, STRAIGHT_DRIVER } from '../src/vehicle/road-chassis.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { stepWheels } from '../src/vehicle/wheel.ts';

/** How far off its line the car may go, m. */
const LINE_M = 0.3;
/** The gust: it changes the car's speed sideways by this, m/s, within this long, s: some 450 N·s, or 2 kN, about what
 *  10 m/s of wind across does to a car at 300 km/h. */
const GUST_MS = 0.3;
const GUST_S = 0.2;
/** The knock of the steering, rad at the road wheels, held as long as the gust: some 7° at the steering wheel. */
const KNOCK = 0.5 * RAD_PER_DEG;

/** The most the car is off its line in each of the periods after a push, under `step`: `s` is a swing about the line, 6 s. */
function swings(car: FreeCar, step: () => number, s = 6, periods = 3): number[] {
  return Array.from({ length: periods }, () => {
    let most = 0;
    for (let t = 0; t < s;) {
      t += step();
      most = Math.max(most, Math.abs(car.y));
    }
    return most;
  });
}

const dying = (most: readonly number[], what: string): void => {
  expect(most[0], what).toBeGreaterThan(0.01);
  expect(most[0], what).toBeLessThan(LINE_M);
  for (let k = 1; k < most.length; k++) expect(most[k]!, `${what}, period ${k}`).toBeLessThan(Math.max(0.5 * most[k - 1]!, 0.005));
};

/** The car flat out from a standstill, and whether its stability control is on. */
class FlatOut {
  readonly car: FreeCar;
  t = 0;
  private readonly sim: EngineSim;
  private readonly load: VehicleLoad;
  private readonly dt: number;
  private readonly upRpm: number;
  private shiftedAt = 0;

  constructor(drive: DriveBuild, esp: boolean) {
    this.sim = new EngineSim(synthConfig(drive.engine).sim);
    this.load = new VehicleLoad(structuredClone(drive.spec));
    this.sim.attach(new LoadedCrank(drive.map, this.load));
    this.sim.startImmediately();
    this.dt = Math.min(1 / 3000, this.load.maxStepS());
    this.upRpm = drive.map.limitRpm - 250;
    this.car = (this.load.chassis as RoadChassis).car;
    this.load.command({ kind: 'vehicle', action: 'esp', on: esp });
    this.load.command({ kind: 'vehicle', action: 'launch', on: true });
  }

  /** One step: the straight's own run gets the car away, the visitor's foot takes it from 90 km/h and shifts up. */
  step(): number {
    const { load, sim } = this;
    if (load.launch!.on && this.car.u > 90 / KMH_PER_MPS) {
      load.command({ kind: 'vehicle', action: 'launch', on: false });
      sim.pedal = 1;
    }
    sim.step(this.dt as Seconds);
    this.t += this.dt;
    const { spec, target } = load.control;
    const next = spec.gears[target + 1];
    if (!load.launch!.on && !load.dct && next && this.t > this.shiftedAt + 1.5 && sim.rpm > this.upRpm) {
      load.command({ kind: 'vehicle', action: 'gear', gear: next.name });
      this.shiftedAt = this.t;
    }
    return this.dt;
  }
}

describe('flat out on the straight', () => {
  const drives = OVERVIEW_CARS.map((id) => [id, withStability(withOwnBrakes(driveOf(factoryBuild(id))))] as const);
  const aided = drives.filter(([, d]) => d.spec.brakes?.stability);
  const cases = [...drives.map(([id, d]) => [id, 'without ESP', d] as const), ...aided.map(([id, d]) => [id, 'with ESP', d] as const)];

  it('has a car with a stability control to try', () => expect(aided.length).toBeGreaterThan(0));

  it.each(cases)('%s %s holds its line for two minutes at top speed, through a gust and a knock of the wheel', (_id, esp, drive) => {
    const run = new FlatOut(drive, esp === 'with ESP');
    const { car } = run;
    let most = 0;
    const go = (s: number): void => {
      for (const until = run.t + s; run.t < until;) {
        run.step();
        most = Math.max(most, Math.abs(car.y));
      }
    };
    // To the top speed; the weave used to grow out of rounding on the way there already.
    go(75);
    const top = car.u;
    expect(top * KMH_PER_MPS / drive.perf.vmaxKmh).toBeGreaterThan(0.97);
    go(60);
    expect(most).toBeLessThan(1e-6);

    for (const until = run.t + GUST_S; run.t < until;) car.v += (GUST_MS / GUST_S) * run.step();
    dying(swings(car, () => run.step()), 'gust');
    go(10);
    for (const until = run.t + GUST_S; run.t < until;) {
      car.steer = KNOCK;
      run.step();
    }
    dying(swings(car, () => run.step()), 'knock');
    go(15);
    expect(most).toBeLessThan(LINE_M);
    expect(Math.abs(car.y)).toBeLessThan(0.002);
    expect(car.u).toBeGreaterThan(top - 1);
  }, 120_000);

  it.each(OVERVIEW_CARS.flatMap((id) => (['slick', 'winter'] as const).map((tyre) => [id, tyre] as const)))('%s on %s tyres lets a gust die out at any speed', (id, tyre) => {
    const drive = driveOf(onTyres(factoryBuild(id), { id: tyre }));
    if (drive.spec.chassis.kind !== 'road') throw new Error('no whole chassis');
    for (const kmh of [60, 150, Math.min(300, drive.perf.vmaxKmh)]) {
      const chassis = new RoadChassis(drive.spec.chassis.core);
      const { car } = chassis;
      const dt = Seconds(1 / 1000);
      const u = kmh / KMH_PER_MPS;
      car.place(0, 0, 0, u, 0);
      const holds = roadLoadN(car.chassis.spec.longitudinal.roadLoad, u as MetresPerS, 0 as Radians) / car.chassis.massKg;
      car.v = GUST_MS;
      dying(swings(car, () => {
        car.setDrive(holds + (u - car.u));
        chassis.preStep(car.bus);
        chassis.tyrePass(car.bus, dt);
        stepWheels(car.bus, car.wheelInertia, dt);
        chassis.postStep(car.bus, dt);
        return dt;
      }), `${kmh} km/h`);
    }
  }, 60_000);
});

describe('a driver who knows the car', () => {
  const K = 0.004;
  const L = 2.5;
  const after = (u: number, y: number, understeer: number): number => {
    const driver = new PathFollower(L, 1.2, { ...STRAIGHT_DRIVER, steerRateRad: Infinity, yawIntegral: 0 }, understeer);
    return driver.update(new StraightPath(), 1.2, y, 0, u, 0, 1e-3);
  };

  it('adds the steer of the understeer to the kinematic one, as far as the gradient was taken', () => {
    const u = 80;
    const kappa = (y: number): number => (-2 * y) / (u * u + y * y);
    expect(after(u, -1, 0)).toBeCloseTo(Math.atan(L * kappa(-1)), 12);
    expect(after(u, -1, K) - after(u, -1, 0)).toBeCloseTo(K * u * u * kappa(-1), 12);
    expect(after(u, -20, K) - after(u, -20, 0)).toBeCloseTo(K * KNOWN_ACC, 12);
    expect(after(u, 20, K)).toBeCloseTo(-after(u, -20, K), 12);
    expect(KNOWN_ACC).toBeCloseTo(0.4 * G, 12);
  });

  it('is asked for by the straight alone: the scenes drive as they did', () => {
    expect(STRAIGHT_DRIVER).toEqual({ ...DEFAULT_DRIVER, pathIntegral: 0 });
    const scenes = new PathFollower(L, 1.2);
    expect(scenes.understeer).toBe(0);
    expect(scenes.params).toBe(DEFAULT_DRIVER);
  });
});
