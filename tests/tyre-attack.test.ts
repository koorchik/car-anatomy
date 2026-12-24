// Laps on tyres that warm (src/tyres/lap-heat.ts, attack.ts): tyres that hold their own friction give the canonical lap
// to the bit, cold ones lose time and hot ones fade, and neither the order of the grip's wrappers nor the slicing of the
// run changes anything.

import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { attackSpec, type AttackChoice } from '../src/lubrication/attack-scenario.ts';
import { lapFor, lapPowertrain } from '../src/lubrication/scenario.ts';
import { BarGauge, Celsius } from '../src/shared/units.ts';
import { axleUsage, gripChassisFor, gripModel, onSurface } from '../src/suspension/lap.ts';
import { AttackRun, bestLap, lapOnShares, runAttack, type AttackLap, type AttackSpec } from '../src/tyres/attack.ts';
import { evenShares, withTyreHeat, type AxleShares } from '../src/tyres/lap-heat.ts';
import { coldPressure, hotPressure } from '../src/tyres/thermal.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { G } from '../src/vehicle/constants.ts';
import { newGripLimit, type GripModel, type LapTrace } from '../src/vehicle/lap.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { WHEELS } from '../src/vehicle/wheel-bus.ts';

const GT4 = 'porsche-718-cayman-gt4';
const scene = SUMP_CARS.find((c) => c.vehicle.carId === GT4)!;
const design = designFromSpec(engineById(scene.engineId)!);
const published = engineFacts(scene.engineId) ?? null;
const powertrain = lapPowertrain(design, published, scene.vehicle);
const COLD = BarGauge(2.3);

const spec = (tyre: TyreId, change: Partial<AttackChoice> = {}): AttackSpec =>
  attackSpec(CARS[GT4]!, scene.vehicle, powertrain, {
    tyre, sizes: null, pressures: [COLD, COLD], air: Celsius(20), road: Celsius(30), laps: 1, pace: 'flat-out', resetAfter: null, ...change,
  });
const COLD_DAY = { air: Celsius(5), road: Celsius(5) };
const timesOf = (laps: readonly AttackLap[]): number[] => laps.map((lap) => lap.trace.lapTime);
/** The numbers of a trace, for a comparison to the bit. */
const numbersOf = ({ track: _track, tyre: _tyre, ...numbers }: LapTrace) => numbers;
const RECORDED = ['surface', 'bulk', 'pressure', 'share', 'tread', 'slide'] as const;

/** The brakes section's withBrakeLimit until it is here: brakes that can slow the car by no more than `cap`, m/s². */
const withBrakeCap = <M extends GripModel>(grip: M, cap: number): M => ({
  ...grip,
  limit(v, ax, ay, n, out) {
    grip.limit(v, ax, ay, n, out);
    out.brakeMax = Math.min(out.brakeMax, cap);
  },
});

describe('the grip of a warm tyre on the lap', () => {
  const { car } = spec('semi');
  const { n } = car.track;
  /** Shares that change at every sample, and otherwise in front than in the rear. */
  const wavy: AxleShares = { front: Float64Array.from({ length: n }, (_, i) => 0.9 + 0.1 * Math.sin(i / 7)), rear: Float64Array.from({ length: n }, (_, i) => 0.95 + 0.1 * Math.cos(i / 11)) };

  it('is the canonical lap to the bit when every tyre holds its own friction', () => {
    for (const tyre of ['street', 'semi'] as const) {
      const lap = lapOnShares(spec(tyre).car, evenShares(n, 1));
      expect(numbersOf(lap)).toEqual(numbersOf(lapFor(design, published, scene.vehicle, tyre)));
    }
  });

  it('is each axle’s own: the axle that lets go first sets the cornering, the driven one the drive', () => {
    const limitAt = (shares: AxleShares) => {
      const out = newGripLimit();
      const grip = withTyreHeat(gripModel(car.chassis), shares);
      grip.at!(0);
      grip.limit(30, 0, 5, G, out);
      return out;
    };
    const own = limitAt(evenShares(n, 1));
    const both = limitAt(evenShares(n, 0.8));
    const front = limitAt({ ...evenShares(n, 1), front: new Float64Array(n).fill(0.8) });
    expect(both.ayMax / own.ayMax).toBeCloseTo(0.8, 12);
    expect(both.brakeMax).toBeLessThan(0.8 * own.brakeMax);
    expect(front.ayMax).toBeLessThan(own.ayMax);
    expect(front.driveMax).toBe(own.driveMax);
    expect(front.brakeMax).toBeGreaterThan(both.brakeMax);
    expect(front.brakeMax).toBeLessThan(own.brakeMax);
  });

  it('is asked of the very sample the car is at, where the road changes from one metre to the next', () => {
    const patches = Float64Array.from({ length: n }, (_, i) => (Math.floor(i / 25) % 2 ? 0.7 : 1));
    const lap = lapOnShares(car, { front: patches, rear: patches });
    const on = { 1: car.chassis, 0.7: onSurface(car.chassis, 0.7) };
    /** Samples at the limit of their own patch: driving or steady, and braking, on each of the two. */
    const atLimit = { 1: [0, 0], 0.7: [0, 0] };
    for (let i = 0; i < n; i++) {
      const patch = patches[i] as 1 | 0.7;
      const { worst } = axleUsage(on[patch], lap.v[i]!, lap.ax[i]!, lap.ay[i]!, G + lap.av[i]!);
      expect(worst, `sample ${i}`).toBeLessThan(1.01);
      if (worst > 0.98) atLimit[patch][lap.ax[i]! < -5 ? 1 : 0]!++;
    }
    for (const samples of [...atLimit[1], ...atLimit[0.7]]) expect(samples).toBeGreaterThan(40);
  });

  it('stands with fading brakes in either order', () => {
    const one = withTyreHeat(withBrakeCap(gripModel(car.chassis), 9), wavy);
    const other = withBrakeCap(withTyreHeat(gripModel(car.chassis), wavy), 9);
    const [a, b] = [newGripLimit(), newGripLimit()];
    let capped = 0;
    for (let i = 0; i < n; i += 13) for (const v of [15, 40]) for (const ax of [-10, 0, 4]) for (const ay of [-9, 0, 5, 11]) {
      for (const [grip, out] of [[one, a], [other, b]] as const) {
        grip.at!(i);
        grip.limit(v, ax, ay, G, out);
      }
      if (a.brakeMax === 9) capped++;
      for (const key of ['ayMax', 'brakeMax', 'driveMax'] as const) expect(Math.abs(a[key] - b[key]), `${key} at ${i}`).toBeLessThan(1e-9);
    }
    expect(capped).toBeGreaterThan(100);
  });

  it('puts two states of the rubber together, whichever stands outside', () => {
    const half = evenShares(n, 0.5);
    const [a, b] = [newGripLimit(), newGripLimit()];
    for (const [grip, out] of [[withTyreHeat(withTyreHeat(gripModel(car.chassis), wavy), half), a], [withTyreHeat(withTyreHeat(gripModel(car.chassis), half), wavy), b]] as const) {
      grip.at!(40);
      grip.limit(30, 0, 0, G, out);
    }
    expect(a.ayMax).toBeCloseTo(b.ayMax, 12);
    expect(a.ayMax).toBeLessThan(0.6 * car.tyre.mu * G);
  });
});

describe('laps from cold tyres', () => {
  const semi = runAttack(spec('semi', { laps: 3 })).laps;

  it('get faster on the semi-slick while it warms', () => {
    const [first, , third] = timesOf(semi);
    expect(third).toBeLessThan(first!);
  });

  it('begin at the friction of a tread as cold as the air, and lose time by it', () => {
    const [first] = semi;
    const { window, reference } = TYRE_TYPES.semi.dry;
    const g = (at: number): number => 1 - ((at - window.value!.optimum) / window.value!.halfWidth) ** 2;
    expect(first!.share[0]).toBeCloseTo(g(20) / g(reference), 6);
    expect(first!.surface[0]).toBe(20);
    expect(first!.pressure[0]).toBeCloseTo(COLD, 6);
    expect(first!.trace.lapTime).toBeGreaterThan(lapFor(design, published, scene.vehicle, 'semi').lapTime);
  });

  it('go on from the state the lap before left', () => {
    const end = WHEELS * (semi[0]!.trace.t.length - 1);
    for (const key of ['bulk', 'pressure', 'tread'] as const) for (let w = 0; w < WHEELS; w++) {
      expect(Math.abs(semi[1]![key][w]! - semi[0]![key][end + w]!), key).toBeLessThan(0.05);
    }
  });

  it('raise the pressure and take the tread', () => {
    const last = semi.at(-1)!;
    const end = last.pressure.length - WHEELS;
    for (let w = 0; w < WHEELS; w++) {
      expect(last.pressure[end + w]).toBeGreaterThan(COLD + 0.05);
      expect(last.tread[end + w]).toBeLessThan(semi[0]!.tread[w]!);
    }
  });

  it('fade on the road tyre before ten are over', () => {
    const run = runAttack(spec('street', { laps: 10 }));
    expect(bestLap(run.laps)!.number).toBeLessThan(10);
    expect(timesOf(run.laps).at(-1)).toBeGreaterThan(bestLap(run.laps)!.trace.lapTime + 0.2);
  }, 30_000);

  it('cost the slick more than the semi-slick at 5 °C', () => {
    const lost = (tyre: TyreId): number => runAttack(spec(tyre, COLD_DAY)).laps[0]!.trace.lapTime / lapFor(design, published, scene.vehicle, tyre).lapTime;
    expect(lost('slick')).toBeGreaterThan(lost('semi') + 0.02);
  });

  // The slick's 1.35 is what lap tests give next to the semi-slick's 1.25 (docs/research/tyres.md, §8), and stage T6 puts
  // it in the table. The 1.6 there now is 28 % over the semi-slick, more than any cold takes, so with it the slick wins.
  const slickBehind = (mu: number | null): boolean => {
    const own = spec('slick', COLD_DAY);
    const tyre = { ...own.car.tyre, mu: mu ?? own.car.tyre.mu };
    const [slick] = runAttack({ ...own, car: { ...own.car, tyre, chassis: gripChassisFor(CARS[GT4]!, tyre) } }).laps;
    const [road] = runAttack(spec('semi', COLD_DAY)).laps;
    return slick!.trace.lapTime > road!.trace.lapTime;
  };
  it('put the slick behind the semi-slick on the first one at 5 °C, with the friction lap tests give it', () => {
    expect(slickBehind(1.35)).toBe(true);
  });
  it.fails('do so with the friction the table still has: make this the plain test when T6 has moved it', () => {
    expect(slickBehind(null)).toBe(true);
  });
});

describe('the run', () => {
  it('comes out the same from single passes as at one go', () => {
    const choice = { laps: 1, pace: 'warm', resetAfter: 0 } as const;
    const whole = runAttack(spec('track200', choice));
    const sliced = new AttackRun(spec('track200', choice));
    let calls = 1;
    while (!sliced.advance(1)) calls++;
    expect(calls).toBe(6);
    expect(sliced.laps.length).toBe(3);
    sliced.laps.forEach((lap, i) => {
      const other = whole.laps[i]!;
      expect(numbersOf(lap.trace)).toEqual(numbersOf(other.trace));
      for (const key of RECORDED) expect(lap[key], key).toEqual(other[key]);
    });
  }, 30_000);

  it('warms the tyres for two slower laps, and the first against the clock is the faster for it', () => {
    const { laps } = runAttack(spec('semi', { ...COLD_DAY, pace: 'warm' }));
    expect(laps.map((lap) => [lap.warming, lap.number])).toEqual([[true, 1], [true, 2], [false, 1]]);
    const [first] = runAttack(spec('semi', COLD_DAY)).laps;
    expect(laps[0]!.trace.lapTime).toBeGreaterThan(first!.trace.lapTime + 2);
    expect(laps[2]!.trace.lapTime).toBeLessThan(first!.trace.lapTime - 0.3);
    expect(bestLap(laps)).toBe(laps[2]);
    expect(bestLap(laps.slice(0, 2))).toBeNull();
  });

  it('lets air out of the hot tyres down to the pressure they were set to', () => {
    const [, second] = runAttack(spec('semi', { laps: 2, resetAfter: 1 })).laps;
    for (let w = 0; w < WHEELS; w++) expect(second!.pressure[w]).toBeCloseTo(COLD, 6);
    expect(second!.pressure.at(-1)).toBeGreaterThan(COLD);
    const gas = Celsius(63);
    expect(hotPressure(coldPressure(COLD, gas, Celsius(20)), gas, Celsius(20))).toBeCloseTo(COLD, 12);
  });

  it('takes the sizes the visitor puts on', () => {
    const own = spec('semi');
    const wide = spec('semi', { sizes: [{ widthMm: 265, aspect: 35, rimIn: 20 }, null] });
    expect(own.tyres.map((tyre) => tyre.width)).toEqual([245, 295]);
    expect(wide.tyres.map((tyre) => tyre.width)).toEqual([265, 295]);
    expect(wide.car.chassis.tyres[0].set.PDY1).toBeGreaterThan(own.car.chassis.tyres[0].set.PDY1);
  });
});
