import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, DRIVE_LAYOUTS, factorySetup, factorySplitOf, layoutOfCar } from '../src/data/drive-layouts.ts';
import { engineFacts } from '../src/data/engines.ts';
import {
  idealFrontShare,
  LAUNCH_LANES,
  launch,
  launchAt,
  laneLimit,
  limitG,
  newLaunchMoment,
  powerCrossover,
  textbookIdealShare,
  textbookLimitG,
  tractionLimit,
  type LaunchCar,
} from '../src/drive-layout/launch-bound.ts';
import { clampSetup, launchCarOf, type LaunchSetup } from '../src/drive-layout/launch-car.ts';
import { FrictionCoefficient, G, Kilograms, Metres, MetresPerS, MetricHp, Newtons, Seconds, Watts } from '../src/shared/units.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import type { BodyCarId } from '../src/data/ids.ts';

// docs/research/drivetrains.md §3.2: thrust over weight for front drive, rear drive, 50:50, 41:59 and s_f*.
const TABLE: Record<string, { dry: number[]; snow: number[] }> = {
  'civic-type-r-fk8': { dry: [0.52, 0.47, 0.9, 0.96, 0.43], snow: [0.18, 0.12, 0.26, 0.21, 0.56] },
  'bmw-m3-e30': { dry: [0.44, 0.59, 0.75, 0.86, 0.32], snow: [0.15, 0.15, 0.28, 0.27, 0.47] },
  'porsche-718-cayman-gt4': { dry: [0.36, 0.72, 0.61, 0.69, 0.22], snow: [0.12, 0.18, 0.23, 0.27, 0.37] },
  'porsche-911-carrera-t-992': { dry: [0.31, 0.79, 0.53, 0.61, 0.17], snow: [0.11, 0.2, 0.2, 0.24, 0.32] },
  'subaru-wrx-sti-va': { dry: [0.5, 0.5, 0.86, 0.99, 0.4], snow: [0.17, 0.13, 0.27, 0.23, 0.54] },
  'toyota-land-cruiser-100': { dry: [0.48, 0.53, 0.83, 0.95, 0.38], snow: [0.16, 0.14, 0.29, 0.24, 0.51] },
};

const carOf = (id: BodyCarId, change: Partial<LaunchSetup> = {}): LaunchCar => launchCarOf(carById(id)!, MetricHp(layoutOfCar(id)!.powerHp), { ...factorySetup(carById(id)!), ...change });
const own = (id: BodyCarId) => (carById(id)!.drive === 'awd' ? 'split' : (carById(id)!.drive as 'fwd' | 'rwd'));

describe('the textbook bound', () => {
  it('gives the research table at one friction for every tyre', () => {
    expect(Object.keys(TABLE).sort()).toEqual(DRIVE_LAYOUTS.map((r) => r.car).sort());
    for (const [id, row] of Object.entries(TABLE)) {
      const body = carById(id)!.body;
      // The research took one height, 0.52 m, for every car without a measurement of its own (drivetrains.md §3.2).
      const car = { frontShare: body.frontShare, wheelbaseM: body.wheelbaseM, cgHeightM: body.cgKnown!.method === 'measured' ? body.cgHeightM : Metres(0.52) };
      for (const [mu, want] of [
        [1, row.dry],
        [0.3, row.snow],
      ] as const) {
        const got = [...[1, 0, 0.5, 0.41].map((s) => textbookLimitG(car, FrictionCoefficient(mu), s)), textbookIdealShare(car, FrictionCoefficient(mu))];
        got.forEach((g, i) => expect(Math.abs(g - want[i]!), `${id} μ=${mu} column ${i}: ${g}`).toBeLessThanOrEqual(0.01));
      }
    }
  });

  it('caps every drive at the friction coefficient, which only the ideal split reaches', () => {
    const car = { frontShare: 0.5, wheelbaseM: Metres(2.6), cgHeightM: Metres(0.52) };
    expect(textbookLimitG(car, FrictionCoefficient(0.8), null)).toBeCloseTo(0.8, 12);
    expect(textbookLimitG(car, FrictionCoefficient(0.8), textbookIdealShare(car, FrictionCoefficient(0.8)))).toBeCloseTo(0.8, 12);
    for (const s of [0, 0.2, 0.5, 0.8, 1]) expect(textbookLimitG(car, FrictionCoefficient(0.8), s)).toBeLessThanOrEqual(0.8 + 1e-12);
  });
});

describe('the bound on the tyres of the model', () => {
  it('settles in under 20 steps, on every car, surface and drive', () => {
    for (const { car: id } of DRIVE_LAYOUTS)
      for (const surface of ROAD_SURFACE_IDS)
        for (const h of [0.4, 0.55, 0.9])
          for (const s of [null, 0, 0.1, 0.41, 0.5, 0.9, 1]) {
            const limit = tractionLimit(carOf(id, { surface, cgHeightM: Metres(h) }), s);
            expect(limit.iterations, `${id} ${surface} h=${h} s=${s}`).toBeLessThan(20);
            expect(limit.thrustN).toBeGreaterThan(0);
          }
  });

  it('equals the closed form for a tyre whose friction does not fall with load', () => {
    for (const { car: id } of DRIVE_LAYOUTS) {
      const base = carOf(id);
      const car: LaunchCar = { ...base, peakMu: () => FrictionCoefficient(0.7) };
      for (const s of [null, 0, 0.41, 0.5, 1]) expect(limitG(car, tractionLimit(car, s))).toBeCloseTo(textbookLimitG(car, FrictionCoefficient(0.7), s), 9);
      expect(idealFrontShare(car)).toBeCloseTo(textbookIdealShare(car, FrictionCoefficient(0.7)), 9);
    }
  });

  it('holds both axles exactly on their friction at the limit of the axle that stops it', () => {
    const car = carOf('porsche-718-cayman-gt4');
    const rear = tractionLimit(car, 0);
    expect(rear.thrustN).toBeCloseTo(car.peakMu(Newtons(rear.loadRN / 2)) * rear.loadRN, 3);
    expect(rear.loadFN + rear.loadRN).toBeCloseTo(car.massKg * G, 6);
    const ideal = tractionLimit(car, null);
    expect(ideal.thrustN).toBeCloseTo(car.peakMu(Newtons(ideal.loadFN / 2)) * ideal.loadFN + car.peakMu(Newtons(ideal.loadRN / 2)) * ideal.loadRN, 3);
  });

  it('gives the ideal drive the most, and a fixed split as much only at s_f*', () => {
    for (const { car: id } of DRIVE_LAYOUTS) {
      const car = carOf(id);
      const ideal = laneLimit(car, 'ideal', 0.5).thrustN;
      for (const s of [0, 0.25, 0.5, 0.75, 1]) expect(tractionLimit(car, s).thrustN).toBeLessThanOrEqual(ideal * (1 + 1e-9));
      expect(tractionLimit(car, idealFrontShare(car)).thrustN / ideal).toBeCloseTo(1, 6);
    }
  });

  it('prefers 50:50 to the factory 41:59 for the WRX STI on snow, and the other way round on asphalt', () => {
    const id = 'subaru-wrx-sti-va';
    expect(factorySplitOf(id)).toBeCloseTo(0.41, 6);
    const on = (surface: 'dry' | 'snow', s: number) => tractionLimit(carOf(id, { surface }), s).thrustN;
    expect(on('snow', 0.5)).toBeGreaterThan(on('snow', 0.41));
    expect(on('dry', 0.41)).toBeGreaterThan(on('dry', 0.5));
  });

  it('ends the lead of the all-wheel drive at v*_own, past v*_awd', () => {
    for (const id of ['porsche-718-cayman-gt4', 'civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const) {
      const car = carOf(id);
      const vOwn = powerCrossover(car, laneLimit(car, own(id), 0.5).thrustN);
      const vAwd = powerCrossover(car, laneLimit(car, 'ideal', 0.5).thrustN);
      expect(vOwn, id).toBeGreaterThan(vAwd);
      // Below v*_own the ideal drive still pulls harder; from there on the power sets both.
      const a = (lane: 'ideal' | 'fwd' | 'rwd', v: number) => Math.min(laneLimit(car, lane, 0.5).thrustN, car.wheelPowerW / v);
      expect(a('ideal', vOwn * 0.98)).toBeGreaterThan(a(own(id) as 'fwd' | 'rwd', vOwn * 0.98));
      expect(a('ideal', vOwn * 1.02)).toBeCloseTo(a(own(id) as 'fwd' | 'rwd', vOwn * 1.02), 6);
    }
  });
});

describe('a lane with less grip than the own drive', () => {
  it('still sits on its tyres at v*_own, where the ideal and the own drive already pull alike', () => {
    // The front-driven GT4 carries less on its driven axle, so it needs more speed before the power is the smaller limit.
    const car = carOf('porsche-718-cayman-gt4');
    const front = laneLimit(car, 'fwd', 0.5).thrustN;
    const vOwn = powerCrossover(car, laneLimit(car, 'rwd', 0.5).thrustN);
    expect(front).toBeLessThan(car.wheelPowerW / (vOwn * 1.2));
    expect(powerCrossover(car, front)).toBeGreaterThan(vOwn * 1.2);
  });
});

describe('the launch', () => {
  const id = 'porsche-718-cayman-gt4';
  const car = carOf(id);

  it('covers a constant acceleration exactly', () => {
    const plain: LaunchCar = { ...car, peakMu: () => FrictionCoefficient(0.5), resistanceN: () => Newtons(0), wheelPowerW: Watts(1e9) };
    const run = launch(plain, 'ideal', 0.5);
    const a = 0.5 * G;
    expect(run.toSpeedS!).toBeCloseTo(100 / 3.6 / a, 3);
    expect(run.toDistanceS!).toBeCloseTo(Math.sqrt(200 / a), 3);
  });

  it('puts the lanes in the order of their limits', () => {
    const time = Object.fromEntries(LAUNCH_LANES.map((lane) => [lane, launch(car, lane, 0.5).toSpeedS!]));
    expect(time.ideal!).toBeLessThan(time.rwd!);
    expect(time.rwd!).toBeLessThan(time.fwd!);
  });

  it('says a car never gets to 100 exactly when its thrust there is no more than its resistance', () => {
    let never = 0;
    for (const { car: each } of DRIVE_LAYOUTS)
      for (const surface of ROAD_SURFACE_IDS)
        for (const massKg of [800, 1600, 3000]) {
          const c = carOf(each, { surface, massKg: Kilograms(massKg) });
          const v = 100 / 3.6;
          for (const lane of LAUNCH_LANES) {
            const run = launch(c, lane, 0.5);
            const spare = Math.min(run.limit.thrustN, c.wheelPowerW / v) - c.resistanceN(MetresPerS(v));
            expect(run.toSpeedS === null, `${each} ${surface} ${massKg} ${lane}`).toBe(spare <= 0);
            if (run.toSpeedS === null) never++;
          }
        }
    expect(never).toBeGreaterThan(0);
  });

  it('moves the load back by T·h/L and keeps the weight whole', () => {
    const run = launch(car, 'rwd', 0.5);
    const at = launchAt(car, run, 0.5, Seconds(0.5), newLaunchMoment());
    expect(at.onLimit).toBe(true);
    expect(at.driveF).toBe(0);
    expect(at.driveR).toBeCloseTo(at.capR, 3);
    expect(at.loadF + at.loadR).toBeCloseTo(car.massKg * G, 6);
    expect(at.loadF).toBeCloseTo(car.frontShare * car.massKg * G - (at.driveR * car.cgHeightM) / car.wheelbaseM, 6);
    const rest = launchAt(car, run, 0.5, Seconds(-1), newLaunchMoment());
    expect(rest.v).toBe(0);
    expect(rest.loadF).toBeCloseTo(car.frontShare * car.massKg * G, 6);
  });

  it('never asks an axle for more than its tyres carry', () => {
    const at = newLaunchMoment();
    for (const lane of LAUNCH_LANES) {
      const run = launch(car, lane, 0.41);
      for (let s = 0; s < run.x.length * run.dt; s += 0.1) {
        launchAt(car, run, 0.41, Seconds(s), at);
        expect(at.driveF).toBeLessThanOrEqual(at.capF * (1 + 1e-6) + 1e-6);
        expect(at.driveR).toBeLessThanOrEqual(at.capR * (1 + 1e-6) + 1e-6);
      }
    }
  });
});

describe("the section's cars", () => {
  it('have a record, a published power and a height of the centre of mass with its method', () => {
    for (const { car: id } of DRIVE_LAYOUTS) {
      const record = carById(id)!;
      expect(record, id).toBeDefined();
      const h = cgHeightOf(record);
      expect(h.m).toBe(record.body.cgHeightM);
      expect(h.m).toBeGreaterThan(0.4);
      expect(h.m).toBeLessThan(0.8);
      expect(layoutOfCar(id)!.powerHp, id).toBe(engineFacts(record.engine)?.powerHp);
    }
  });

  it('take a setup from an address only within its ranges', () => {
    const factory = factorySetup(carById('porsche-718-cayman-gt4')!);
    expect(clampSetup(factory, factory)).toEqual(factory);
    const odd = clampSetup({ surface: 'mud' as never, massKg: Kilograms(Number.NaN), frontShare: 9, cgHeightM: Metres(-1), splitFront: 2 }, factory);
    expect(odd).toEqual({ surface: 'dry', massKg: factory.massKg, frontShare: 0.7, cgHeightM: 0.35, splitFront: 1 });
  });
});
