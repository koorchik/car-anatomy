// Hot laps (stage B7b): the site's lap planned anew by what the heat has left of the brakes (src/brakes/lap-limit.ts,
// src/brakes/runs/laps.ts). The GT4 on iron and on its ceramic discs; the laps of the other tests keep their trace.

import { describe, expect, it } from 'vitest';
import { withBrakeLimit, type BrakeLimit } from '../src/brakes/lap-limit.ts';
import { cornersOf, lapsRun } from '../src/brakes/runs/laps.ts';
import type { LapFigures } from '../src/brakes/runs/heat-record.ts';
import { PEDAL_MAX } from '../src/brakes/pedal.ts';
import { DUCT_FACTOR } from '../src/brakes/thermal.ts';
import { Ms2, S } from '../src/brakes/units.ts';
import { brakeSpecOf, heatLapOf, heatRunOf, lapCarOf, replanOf, type HeatRequest } from '../src/data/brake-heat.ts';
import { carById } from '../src/data/cars.ts';
import { testTrack } from '../src/lubrication/scenario.ts';
import { gripChassisFor, gripModel } from '../src/suspension/lap.ts';
import type { LapTrace } from '../src/vehicle/lap.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const GT4 = 'porsche-718-cayman-gt4';
const IRON = 'iron';
const LAPS = 10;

const request = (option: string | null, tyre: TyreId, change: Partial<HeatRequest> = {}): HeatRequest => ({
  car: GT4, option, tyre, run: { kind: 'laps', laps: LAPS, pace: 1 }, heat: { stand: S(0) }, ...change,
});
const DUCTS = { heat: { stand: S(0), airflow: DUCT_FACTOR } };
const lapsOf = (asked: HeatRequest): readonly LapFigures[] => heatRunOf(asked).finish().result.laps;
const grown = (laps: readonly LapFigures[]): number => laps.at(-1)!.seconds - laps[0]!.seconds;

const same = (a: LapTrace, b: LapTrace): void => {
  for (const key of ['v', 'ax', 'ay', 'av', 't', 'rpm'] as const) expect(Array.from(a[key]), key).toEqual(Array.from(b[key]));
  expect(a.lapTime).toBe(b.lapTime);
};

describe('the lap under a limit of the brakes', () => {
  // (1)
  it('is the canonical one to the bit where the brakes limit nothing', () => {
    const canonical = heatLapOf(GT4, 'semi');
    expect(replanOf(GT4, 'semi')(null)).toBe(canonical);
    same(replanOf(GT4, 'semi')(() => Ms2(Infinity)), canonical);
  });

  it('is slower the less they give, and brakes no harder than that', () => {
    const replan = replanOf(GT4, 'semi');
    const times = [Infinity, 11, 9, 7, 5].map((a) => replan(() => Ms2(a)).lapTime);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]!);
  });

  // (4)
  it('lowers the braking alone, and never raises it', () => {
    const grip = gripModel(gripChassisFor(carById(GT4)!, TYRES.semi));
    for (const limit of [() => Ms2(6), () => Ms2(100), ((v) => Ms2(14 - 0.1 * v)) as BrakeLimit]) {
      const under = withBrakeLimit(grip, limit);
      for (const v of [10, 25, 40, 60]) {
        for (const [ax, ay] of [[0, 0], [-8, 3], [3, 8], [-4, 9]] as const) {
          const [own, capped] = [0, 1].map(() => ({ ayMax: 0, brakeMax: 0, driveMax: 0 }));
          grip.limit(v, ax, ay, 9.81, own!);
          under.limit(v, ax, ay, 9.81, capped!);
          expect(capped!.ayMax).toBe(own!.ayMax);
          expect(capped!.driveMax).toBe(own!.driveMax);
          expect(capped!.brakeMax).toBe(Math.min(own!.brakeMax, limit(v as never)));
        }
      }
    }
  });

  it('keeps what else a grip model has, and gives it nothing it has not', () => {
    const plain = { limit(): void {} };
    expect('at' in withBrakeLimit(plain, () => Ms2(5))).toBe(false);
    const at = (): void => {};
    expect(withBrakeLimit({ ...plain, at }, () => Ms2(5)).at).toBe(at);
  });
});

describe('hot laps', () => {
  const cases: ReadonlyArray<readonly [string, HeatRequest]> = [
    ['iron', request(IRON, 'semi')],
    ['ceramic', request(null, 'semi')],
    ['iron on slicks', request(IRON, 'slick')],
    ['ceramic on slicks', request(null, 'slick')],
    ['iron on slicks at 80 %', request(IRON, 'slick', { run: { kind: 'laps', laps: LAPS, pace: 0.8 } })],
    ['a car without an anti-lock', { car: 'luaz-969m', run: { kind: 'laps', laps: 6 }, heat: { stand: S(0) } }],
  ];
  // (2)
  it.each(cases)('of %s start with the canonical lap and never get faster', (_, asked) => {
    const laps = lapsOf(asked);
    const pace = asked.run.kind === 'laps' ? (asked.run.pace ?? 1) : 1;
    expect(laps[0]!.seconds).toBeCloseTo(heatLapOf(asked.car, asked.tyre).lapTime / Math.sqrt(pace), 9);
    for (let i = 1; i < laps.length; i++) expect(laps[i]!.seconds, String(i)).toBeGreaterThanOrEqual(laps[i - 1]!.seconds - 1e-9);
  });

  // (3)
  it('lose time on iron without ducts, and none in ten laps on ceramic discs with them', () => {
    expect(grown(lapsOf(request(IRON, 'semi')))).toBeGreaterThan(0.02);
    expect(grown(lapsOf(request(null, 'semi', DUCTS)))).toBeCloseTo(0, 9);
    // Nor on slicks, which ask the most of them.
    expect(grown(lapsOf(request(null, 'slick', DUCTS)))).toBeCloseTo(0, 9);
  });

  it('cost iron more the more the tyres hold, and nothing where the leg has force to spare', () => {
    const [street, semi, slick] = (['street', 'semi', 'slick'] as const).map((tyre) => lapsOf(request(IRON, tyre)));
    expect(street!.at(-1)!.pedalN).toBeLessThan(PEDAL_MAX);
    expect(grown(street!)).toBeCloseTo(0, 9);
    expect(grown(slick!)).toBeGreaterThan(grown(semi!));
    // Ducts put it off.
    expect(grown(lapsOf(request(IRON, 'semi', DUCTS)))).toBeLessThan(grown(semi!));
  });

  it('ask in the end for just what the brakes still give', () => {
    const laps = lapsOf(request(IRON, 'slick'));
    expect(Math.max(...laps.map((lap) => lap.missing))).toBeGreaterThan(1);
    expect(laps.at(-1)!.missing).toBeLessThan(0.01);
    expect(laps.at(-1)!.pedalN).toBe(PEDAL_MAX);
  });

  it('are the laps of the given trace to the bit while the brakes have enough', () => {
    const asked = request(null, 'semi');
    const planned = heatRunOf(asked).finish();
    const given = lapsRun(lapCarOf(GT4, 'semi'), brakeSpecOf(GT4), heatLapOf(GT4, 'semi'), { laps: LAPS, pace: 1 }, asked.heat).finish();
    expect(planned.samples).toBe(given.samples);
    expect(Array.from(planned.data)).toEqual(Array.from(given.data));
    expect(planned.result).toEqual(given.result);
  });

  it('give the same bits in portions', () => {
    const asked = request(IRON, 'slick', { run: { kind: 'laps', laps: 4, pace: 1 } });
    const whole = heatRunOf(asked).finish();
    const run = heatRunOf(asked);
    while (!run.advance(0)) { /* one step at a time */ }
    expect(run.finish()).toEqual(whole);
  });
});

describe('the corners a lap loses its time at', () => {
  it('have every sample of the circuit: a straight belongs to the bend it leads to', () => {
    const track = testTrack();
    const corners = cornersOf(track);
    const id = (s: number): string => track.sectors[corners[Math.round(s / track.ds) % track.n]!]!.id;
    expect(corners.every((k) => k >= 0)).toBe(true);
    // The straight that the lap starts on leads to the hairpin.
    expect(id(0)).toBe('hairpin');
    expect(id((track.n - 1) * track.ds)).toBe('right-hander');
    const straight = track.sectors.find((s) => s.id === 'back-straight')!;
    expect(id((straight.s0 + straight.s1) / 2)).toBe('carousel');
  });

  it('add up to the lap, and to what it has lost', () => {
    const laps = lapsOf(request(IRON, 'slick'));
    for (const lap of laps) expect(lap.corners.reduce((a, b) => a + b, 0)).toBeCloseTo(lap.seconds, 9);
    const lost = laps.at(-1)!.corners.map((s, k) => s - laps[0]!.corners[k]!);
    // No bend is driven faster for the brakes being weaker.
    for (const s of lost) expect(s).toBeGreaterThan(-1e-3);
    // The most goes where the car comes the fastest to the slowest bend.
    const { sectors } = heatLapOf(GT4, 'slick').track;
    expect(sectors[lost.indexOf(Math.max(...lost))]!.id).toBe('hairpin');
  });
});
