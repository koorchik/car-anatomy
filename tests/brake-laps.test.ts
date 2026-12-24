// Hot laps (stage B7b): the site's lap planned anew by what the heat has left of the brakes (src/brakes/lap-limit.ts,
// src/brakes/runs/laps.ts). The GT4 on iron and on its ceramic discs; the laps of the other tests keep their trace.

import { describe, expect, it } from 'vitest';
import { withBrakeLimit, type BrakeLimit } from '../src/brakes/lap-limit.ts';
import { cornersOf, hotLaps } from '../src/brakes/runs/laps.ts';
import type { HeatRecord, LapFigures } from '../src/brakes/runs/heat-record.ts';
import { PEDAL_MAX } from '../src/brakes/pedal.ts';
import { DUCT_FACTOR } from '../src/brakes/thermal.ts';
import { Ms2, S } from '../src/brakes/units.ts';
import { brakeSpecOf, heatLapOf, heatRunOf, lapCarOf, replanOf, type HeatRequest } from '../src/data/brake-heat.ts';
import { carById } from '../src/data/cars.ts';
import { testTrack } from '../src/lubrication/scenario.ts';
import { gripChassisFor, gripModel } from '../src/suspension/lap.ts';
import type { LapTrace } from '../src/vehicle/lap.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { Metres, MetresPerS, MetresPerS2 } from '../src/shared/units.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { encodeBrakes } from '../src/brake-designer/codec.ts';
import { optionBrakes } from '../src/brake-designer/presets.ts';
import { designRunOf } from '../src/data/brake-design-runs.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { cornerLosses, lapsLossHtml, lapsTableHtml, lapTime, lostSeconds } from '../src/ui/brakes/heat-laps.ts';
import { heatFromQuery, type HeatPage } from '../src/ui/brakes/heat-setup.ts';
import { heatFigures } from '../src/ui/brakes/heat-words.ts';
import { pageBase } from '../src/ui/brakes/page-brakes.ts';
import { discsText } from '../src/ui/car/lap-brakes.ts';
import { discAt, heatLapTarget, HOT_LAP, lapDiscs, lapDiscsRequest } from '../src/ui/car/lap-discs.ts';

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
          const [own, capped] = [0, 1].map(() => ({ ayMax: Ms2(0), brakeMax: Ms2(0), driveMax: Ms2(0) }));
          grip.limit(MetresPerS(v), MetresPerS2(ax), MetresPerS2(ay), MetresPerS2(9.81), own!);
          under.limit(MetresPerS(v), MetresPerS2(ax), MetresPerS2(ay), MetresPerS2(9.81), capped!);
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
    expect(Math.max(...laps.map((lap) => lap.missing))).toBeGreaterThan(0.5);
    expect(laps.at(-1)!.missing).toBeLessThan(0.01);
    expect(laps.at(-1)!.pedalN).toBe(PEDAL_MAX);
  });

  // The plan has its accelerations at the tyres' limit and the weight of the empty car; the run has neither.
  it.each([[1, 200], [0.95, 0], [0.95, 200]])('ask for no more than that at a pace of %f with %f kg in the boot either', (pace, rearLoadKg) => {
    const laps = lapsOf(request(IRON, 'slick', { run: { kind: 'laps', laps: 8, pace }, rearLoadKg, change: { solid: true } }));
    expect(grown(laps)).toBeGreaterThan(0.1);
    expect(laps.at(-1)!.pedalN).toBe(PEDAL_MAX);
    expect(laps.at(-1)!.missing).toBeLessThan(0.05);
  });

  it('are the designer’s laps of the same brakes too', () => {
    const laps = 5;
    const page = heatRunOf(request(IRON, 'slick', { run: { kind: 'laps', laps, pace: 1 } })).finish().result;
    const designer = (designRunOf({ code: encodeBrakes(optionBrakes(GT4, IRON)), run: 'laps', tyre: 'slick' }).finish() as HeatRecord).result;
    expect(designer.laps).toHaveLength(laps);
    expect(designer.laps.at(-1)!.seconds).toBeCloseTo(page.laps.at(-1)!.seconds, 1);
    // The designer's disc is described by fewer figures than the record's.
    expect(Math.abs(designer.laps.at(-1)!.hottest[0] - page.laps.at(-1)!.hottest[0])).toBeLessThan(15);
  });

  it('are the laps of the given trace to the bit while the brakes have enough', () => {
    const asked = request(null, 'semi');
    const planned = heatRunOf(asked).finish();
    const trace = heatLapOf(GT4, 'semi');
    const car = lapCarOf(GT4, 'semi');
    const given = hotLaps(car, brakeSpecOf(GT4), Object.assign(() => trace, { massKg: car.grip.massKg }), { laps: LAPS, pace: 1 }, asked.heat).finish();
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

describe('the laps on the page of the scene', () => {
  const { sectors } = testTrack();
  const iron = heatRunOf(request(IRON, 'slick')).finish();
  const ceramic = heatRunOf(request(null, 'semi')).finish();

  it('have a row each, with what it lost', () => {
    const html = lapsTableHtml(iron, null, 0);
    expect(html.match(/<tr>/g)).toHaveLength(LAPS + 1);
    expect(html).toContain('1:02,72');
    expect(html).toContain('+0,26');
    // Beside each other both sets have a column of losses.
    expect(lapsTableHtml(iron, ceramic, 0).match(/втрата, с/g)).toHaveLength(2);
    expect(lapTime(59.996)).toBe('1:00,00');
    // On other tyres the first laps differ, and the rows of the run say so.
    const first = (r: HeatRecord): string => heatFigures(r, 'laps', 'front', 230).find((f) => f.id === 'first')!.value;
    expect([first(iron), first(ceramic)]).toEqual(['1:02,72', '1:04,48']);
  });

  it('say where the seconds went, or that none did and why', () => {
    const losses = cornerLosses(iron, sectors);
    expect(losses.reduce((sum, loss) => sum + loss.seconds, 0)).toBeCloseTo(lostSeconds(iron), 1);
    expect(lapsLossHtml(iron, sectors, { tyre: 'slick', pace: 1, laps: LAPS })).toContain('Шпилька');
    const none = lapsLossHtml(ceramic, sectors, { tyre: 'semi', pace: 1, laps: LAPS });
    expect(none).toContain('Час кола не росте');
    // The way to a loss is offered while there is one left.
    expect(none).toContain('brk-h-harder');
    expect(lapsLossHtml(ceramic, sectors, { tyre: 'slick', pace: 1, laps: LAPS })).not.toContain('brk-h-harder');
  });
});

describe('the discs on the car’s lap', () => {
  const tyre = carById(GT4)!.tyre.id;
  const track = testTrack();
  const record = heatRunOf(lapDiscsRequest(GT4, tyre)!).finish();
  const discs = lapDiscs(record, track.length);

  it('are the run’s own along the first lap and the last', () => {
    const [first, hot] = [record.result.laps[0]!, record.result.laps[HOT_LAP - 1]!];
    expect(discs.cold.front[0]).toBeCloseTo(20, 0);
    expect(Math.max(...discs.cold.front)).toBeCloseTo(first.hottest[0], -1);
    expect(Math.max(...discs.hot.front)).toBeCloseTo(hot.hottest[0], -1);
    expect(Math.min(...discs.hot.rear)).toBeCloseTo(hot.coldest[1], -1);
    for (const s of [0, 333, track.length]) expect(discAt(discs.hot.front, discs, s)).toBeGreaterThan(discAt(discs.cold.front, discs, s));
  });

  it('cost this lap nothing on its own tyres, and the words say so', () => {
    expect(discs.lostS).toBeCloseTo(0, 9);
    expect(discs.pedalN).toBeLessThan(PEDAL_MAX);
    const text = discsText(discs, brakesOf(GT4));
    expect(text).toContain('на час кола нагрів не впливає');
    // The car stands on an option, and the page says so.
    expect(text).toContain('PCCB. Це опція');
    expect(discsText(discs, brakesOf('bmw-m3-e30'))).not.toContain('PCCB');
    expect(discsText({ ...discs, lostS: 0.4 }, brakesOf(GT4))).toContain('0,40');
  });

  it('are none for a car whose brakes nobody has written down', () => {
    expect(lapDiscsRequest('civic-type-r-fk8', 'street')).toBeNull();
    expect(heatLapTarget('civic-type-r-fk8', Metres(10), 'street')).toBeNull();
  });

  it('lead to the scene at the same metre, laps and tyres', () => {
    const route = parseRoute(formatRoute(heatLapTarget(GT4, Metres(620.3), tyre)! as never));
    expect(route.path).toEqual(['fixed']);
    expect(route.query).toMatchObject({ s: 'heat', ls: '620', car: GT4 });
    const page: HeatPage = { car: GT4, tyre: 'semi', laps: true, geared: true, vmaxKmh: 300 };
    expect(heatFromQuery(route.query, page)).toMatchObject({ run: 'laps', laps: HOT_LAP, pace: 1, tyre, brakes: pageBase(GT4) });
  });
});
