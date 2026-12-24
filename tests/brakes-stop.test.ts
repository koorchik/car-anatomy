// The page of the stopping distance (#/brakes/stop, src/ui/brakes/stop/): what it compares and how the address carries
// it, and what it writes of the runs. The runs themselves are tests/brake-abs.test.ts and tests/brake-hot-stop.test.ts.

import { describe, expect, it, vi } from 'vitest';
import { stopDuration, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { Kmh, S } from '../src/brakes/units.ts';
import { hotStopRunOf } from '../src/data/brake-hot-stops.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SURFACE_IDS, type SurfaceId } from '../src/vehicle/surface.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { tyreNote } from '../src/ui/brakes/words.ts';
import {
  allAlike, clampComparison, comparisonFromQuery, comparisonQuery, DEFAULT_COMPARISON, editLane, editShared, LANES, laneOf, lanesOf, laneTyres, measuredFor, optionsOf, PRESETS, presetOf, presetWalk, REACTION, REACTION_MARKS, requestOf, roughBrakingM, sharedTyres, SPEED, STOP_CARS, stopHref, withPreset,
  type Comparison, type Lane,
} from '../src/ui/brakes/stop/comparison.ts';
import { chartEnd } from '../src/ui/brakes/stop/curve-chart.ts';
import { publishedHtml, publishedShort } from '../src/ui/brakes/stop/published.ts';
import { curveM, heatEffect, laneAt, laneResult, newLaneMoment, reactionMetres, roadLoadShare, shownM, speedAt, standings, totalM, totalS, type LaneResult } from '../src/ui/brakes/stop/results.ts';
import { saysOf, tooFast } from '../src/ui/brakes/stop/says.ts';
import { stopKey } from '../src/ui/brakes/stop/runs.ts';
import { metresFrom } from '../src/ui/brakes/stop/stop-view.ts';

// The stops of the page are worked out here in full: seconds of a busy machine for those on ice.
vi.setConfig({ testTimeout: 120_000 });

const stops = new Map<string, StopRecord>();
/** The very stop the page's workers send. */
function stopFor(lane: Lane, speedKmh: number): StopRecord {
  const request = requestOf(lane, Kmh(speedKmh));
  const key = stopKey({ request, hot: lane.hot });
  let record = stops.get(key);
  if (!record) {
    const run = lane.hot ? hotStopRunOf(request) : stopRunOf(request);
    while (!run.advance(1e9));
    stops.set(key, (record = run.record()!));
  }
  return record;
}
const resultsOf = (c: Comparison): LaneResult[] => lanesOf(c).map((lane) => laneResult(lane, c.speedKmh, c.reactionS, stopFor(lane, c.speedKmh)));
const M3: Lane = laneOf(DEFAULT_COMPARISON, DEFAULT_COMPARISON.lanes.findIndex((l) => l.car === 'bmw-m3-e30'));
const queryOf = (c: Comparison): Record<string, string> => parseRoute(stopHref(c)).query;

describe('the address of the stopping distance', () => {
  it('is a page of its own under the brakes, a tool beside the catalogue', () => {
    const route = parseRoute('#/brakes/stop?t=semi&g=ice');
    expect(route).toMatchObject({ section: 'brakes', page: 'stop', path: [], query: { t: 'semi', g: 'ice' } });
    expect(formatRoute(route)).toBe('#/brakes/stop?t=semi&g=ice');
    const entry = SECTIONS.find((s) => s.id === 'brakes')!;
    expect(entry.kind!(route)).toBe('tool');
    expect(entry.pages!.map((p) => p.href)).toContain('#/brakes/stop');
  });

  it('carries every comparison there and back, and says nothing of the one the page opens with', () => {
    expect(stopHref(DEFAULT_COMPARISON)).toBe('#/brakes/stop');
    const some = [
      ...PRESETS.map((p) => withPreset(DEFAULT_COMPARISON, p)),
      editShared(DEFAULT_COMPARISON, { surface: 'ice', tyre: 'semi', abs: false, hot: true, speedKmh: Kmh(63), reactionS: S(0.95) }),
      editLane(editLane(DEFAULT_COMPARISON, 0, { tyre: 'street', surface: 'snow', option: optionsOf('porsche-718-cayman-gt4')[0]! }), 1, { abs: false, hot: true }),
    ];
    for (const c of some) expect(comparisonFromQuery(queryOf(c))).toEqual(c);
  });

  it('takes the tyres and the road from a link of another section, and the car the visitor came from', () => {
    expect(lanesOf(comparisonFromQuery({ t: 'semi' })).every((l) => l.tyre === 'semi')).toBe(true);
    expect(lanesOf(comparisonFromQuery({ g: 'wet' })).every((l) => l.surface === 'wet')).toBe(true);
    // A car that is among the lanes already leaves the page as it opens: its neighbours in the list stay reachable.
    expect(presetOf(comparisonFromQuery({ car: 'bmw-m3-e30' }))?.id).toBe('cars');
    expect(comparisonFromQuery({ car: 'no-such-car' })).toEqual(DEFAULT_COMPARISON);
  });

  it('keeps out of a link what the page cannot show, and settles it once', () => {
    for (const query of [{ c: 'nobody.semi,bmw-m3-e30.loud.semi', t: 'square', g: 'lava', b: 'garbage' }, { c: 'luaz-969m.abs.hot,luaz-969m', b: 'eyJ2Ijo5OTksInIiOi0xfQ' }] as Array<Record<string, string>>) {
      const c = comparisonFromQuery(query);
      expect(c.lanes).toHaveLength(LANES);
      expect(c.speedKmh).toBeLessThanOrEqual(SPEED.max);
      expect(c.reactionS).toBeGreaterThanOrEqual(REACTION.min);
      expect(SURFACE_IDS).toContain(c.surface);
      expect(clampComparison(c)).toEqual(c);
      expect(comparisonFromQuery(queryOf(c))).toEqual(c);
    }
    // No ABS to switch on.
    expect(lanesOf(comparisonFromQuery({ c: 'luaz-969m.abs' }))[0]!.abs).toBe(false);
  });
});

describe('what ItemNav and ← → walk', () => {
  it('leads round the prepared comparisons and back, under what the visitor has set', () => {
    let c = editShared(DEFAULT_COMPARISON, { surface: 'wet' });
    const seen: string[] = [];
    for (let i = 0; i < PRESETS.length; i++) {
      seen.push(presetOf(c)!.id);
      expect(presetWalk(withPreset(c, presetWalk(c).next)).prev.id).toBe(presetOf(c)!.id);
      c = comparisonFromQuery(queryOf(withPreset(c, presetWalk(c).next)));
      expect(c.surface).toBe('wet');
    }
    expect(seen).toEqual(PRESETS.map((p) => p.id));
    expect(presetOf(c)!.id).toBe('cars');
  });

  it('is of the page and not of the brakes’ types', async () => {
    const entry = SECTIONS.find((s) => s.id === 'brakes')!;
    const { prev, next } = presetWalk(DEFAULT_COMPARISON);
    const walk = { prev: { href: stopHref(withPreset(DEFAULT_COMPARISON, prev)), title: 'one' }, next: { href: stopHref(withPreset(DEFAULT_COMPARISON, next)), title: 'two' } };
    const nav = itemNavModel(entry, await entry.catalogue!(), parseRoute('#/brakes/stop'), undefined, walk).nav!;
    expect([nav.prev?.href, nav.next?.href]).toEqual([walk.prev.href, walk.next.href]);
    expect(nav.next!.href).toMatch(/^#\/brakes\/stop\?/);
  });

  it('shows four different lanes in every prepared comparison, whatever all four share', () => {
    for (const shared of [{}, { surface: 'wet' as const, tyre: 'semi' as const }, { abs: false }, { hot: true }]) {
      for (const p of PRESETS) {
        const c = withPreset(editShared(DEFAULT_COMPARISON, shared), p);
        expect(new Set(lanesOf(c).map((l) => JSON.stringify(l))).size, p.id).toBe(LANES);
        expect(presetOf(c)?.id).toBe(p.id);
      }
    }
  });
});

describe('the ways of the four', () => {
  it('spend v·t on the reaction, and only that', () => {
    expect(reactionMetres(Kmh(90), S(1))).toBeCloseTo(25, 9);
    for (const mark of REACTION_MARKS) {
      const c = editShared(DEFAULT_COMPARISON, { reactionS: S(mark.s) });
      for (const r of resultsOf(c)) {
        expect(r.reactionM).toBeCloseTo((c.speedKmh / 3.6) * mark.s, 9);
        expect(totalM(r)! - r.stop!.result.brakingM).toBeCloseTo(r.reactionM, 9);
        expect(totalS(r)! - stopDuration(r.stop!)).toBeCloseTo(mark.s, 9);
      }
    }
  });

  it.each(['dry', 'ice'] as const)('stand in the order of their distance on %s', (surface) => {
    const results = resultsOf(editShared(DEFAULT_COMPARISON, { surface }));
    const ways = standings(results).map((i) => totalM(results[i]!)!);
    expect(ways).toEqual([...ways].sort((a, b) => a - b));
    expect([...standings(results)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    if (surface === 'dry') expect(results[standings(results)[0]!]!.lane.car).toBe('porsche-718-cayman-gt4');
  });

  it('put the lanes still being worked out behind the others', () => {
    const [a, b, c, d] = resultsOf(DEFAULT_COMPARISON) as [LaneResult, LaneResult, LaneResult, LaneResult];
    expect(standings([{ ...a, stop: null }, b, c, d]).at(-1)).toBe(0);
  });

  it.each(['dry', 'wet'] as const)('brake four times as long from twice the speed on a %s road', (surface) => {
    for (const lane of [M3, laneOf(DEFAULT_COMPARISON, 0)]) {
      const on = { ...lane, surface };
      const ratio = stopFor(on, 120).result.brakingM / stopFor(on, 60).result.brakingM;
      // A little under four: from the higher speed the air holds the car back and the wing presses it to the road.
      expect(ratio, lane.car).toBeGreaterThan(3.5);
      expect(ratio, lane.car).toBeLessThan(4.4);
    }
  });

  it('grow in the chart as the runs at other speeds do', () => {
    for (const r of resultsOf(DEFAULT_COMPARISON)) {
      expect(curveM(r, 100)).toBeCloseTo(totalM(r)!, 6);
      for (const kmh of [50, 150]) {
        const run = (kmh / 3.6) * r.reactionS + stopFor(r.lane, kmh).result.brakingM;
        expect(Math.abs(curveM(r, kmh) / run - 1), `${r.lane.car} from ${kmh}`).toBeLessThan(0.05);
      }
    }
    // On ice the air does a part of the work that the square of the speed knows nothing of, the more the longer the slide.
    for (const r of resultsOf(editShared(DEFAULT_COMPARISON, { surface: 'ice' }))) {
      const run = (50 / 3.6) * r.reactionS + stopFor(r.lane, 50).result.brakingM;
      expect(Math.abs(curveM(r, 50) / run - 1), r.lane.car).toBeLessThan(0.16);
    }
    for (const kmh of [SPEED.min, 100, SPEED.max]) expect(chartEnd(kmh)).toBeGreaterThanOrEqual(kmh);
  });

  it('play from full speed to a standstill without a step', () => {
    const [r] = resultsOf(DEFAULT_COMPARISON);
    const m = newLaneMoment();
    let [x, v] = [0, r!.fromMs as number];
    for (let t = 0; t <= totalS(r!)! + 0.5; t += 0.01) {
      laneAt(r!, t, m);
      expect(m.x).toBeGreaterThanOrEqual(x - 1e-6);
      expect(m.x - x).toBeLessThan(0.01 * v + 0.05);
      expect(m.phase === 'reaction').toBe(t < r!.reactionS);
      [x, v] = [m.x, m.v];
    }
    expect(m).toMatchObject({ phase: 'stopped', v: 0 });
    expect(m.x).toBeCloseTo(totalM(r!)!, 6);
    expect(speedAt(r!, r!.reactionM - 1)).toBe(r!.fromMs);
    expect(speedAt(r!, totalM(r!)! + 1)).toBe(0);
  });

  it('wait where the foot meets the pedal while the run is worked out', () => {
    const m = laneAt(laneResult(M3, Kmh(100), S(1), null), 5, newLaneMoment());
    expect(m).toMatchObject({ phase: 'waiting', x: 100 / 3.6 });
  });
});

describe('the controls', () => {
  /** What the picture is made of: the runs asked for, and the reaction before them. */
  const shown = (c: Comparison): string => JSON.stringify([c.reactionS, ...lanesOf(c).map((lane) => stopKey({ request: requestOf(lane, c.speedKmh), hot: lane.hot }))]);
  const { min, max } = SPEED;

  it('none for all four is dead', () => {
    const d = DEFAULT_COMPARISON;
    const moved: Array<Partial<Omit<Comparison, 'lanes'>>> = [
      { speedKmh: Kmh(min) }, { speedKmh: Kmh(max) }, { reactionS: S(REACTION.min) }, { reactionS: S(REACTION.max) }, { abs: false }, { hot: true },
      ...SURFACE_IDS.filter((s) => s !== d.surface).map((surface) => ({ surface })), ...sharedTyres().map((tyre) => ({ tyre })),
    ];
    for (const change of moved) expect(shown(editShared(d, change)), JSON.stringify(change)).not.toBe(shown(d));
  });

  it('none of a lane is dead, and it touches its own lane only', () => {
    DEFAULT_COMPARISON.lanes.forEach(({ car }, i) => {
      const own = laneOf(DEFAULT_COMPARISON, i);
      const changes = [
        ...STOP_CARS.filter((x) => x !== car).map((x) => ({ car: x })), ...laneTyres(car).filter((x) => x !== own.tyre).map((tyre) => ({ tyre })),
        ...SURFACE_IDS.filter((s) => s !== 'dry').map((surface) => ({ surface })), { hot: true }, ...(own.abs ? [{ abs: false }] : []), ...optionsOf(car).map((option) => ({ option })),
      ];
      for (const change of changes) {
        const now = lanesOf(editLane(DEFAULT_COMPARISON, i, change));
        now.forEach((lane, k) => (k === i ? expect(lane, JSON.stringify(change)).not.toEqual(own) : expect(lane).toEqual(laneOf(DEFAULT_COMPARISON, k))));
      }
    });
  });

  it('a choice for all four takes the place of a lane’s own, and may leave nothing to compare', () => {
    const tyres = withPreset(DEFAULT_COMPARISON, PRESETS.find((p) => p.id === 'tyres')!);
    expect(allAlike(lanesOf(tyres))).toBe(false);
    expect(allAlike(lanesOf(editShared(tyres, { tyre: 'semi' })))).toBe(true);
  });

  it('move metres: tyres, road, ABS and heat', () => {
    const base = stopFor(M3, 100).result.brakingM;
    expect(stopFor({ ...M3, tyre: 'semi' }, 100).result.brakingM).toBeLessThan(0.9 * base);
    expect(stopFor({ ...M3, surface: 'wet' }, 100).result.brakingM).toBeGreaterThan(1.2 * base);
    expect(stopFor({ ...M3, abs: false }, 100).result.brakingM).toBeGreaterThan(1.05 * base);
  });

  it('the scale before the runs is about that of the runs', () => {
    for (const surface of ['dry', 'wet'] as const) {
      for (const lane of lanesOf(editShared(DEFAULT_COMPARISON, { surface }))) {
        const ratio = roughBrakingM(lane, Kmh(100)) / stopFor(lane, 100).result.brakingM;
        expect(ratio, lane.car).toBeGreaterThan(0.7);
        // The scale takes a tyre's μ for a whole car; the LuAZ's own tyres, large for its weight, slide with more.
        expect(ratio, lane.car).toBeLessThan(1.4);
      }
    }
  });
});

describe('what others measured', () => {
  const lane = (car: string): Lane => laneOf(DEFAULT_COMPARISON, DEFAULT_COMPARISON.lanes.findIndex((l) => l.car === car));

  it('stands beside a lane of the very conditions, with its source', () => {
    const gt4 = lane('porsche-718-cayman-gt4');
    expect(publishedHtml(gt4, Kmh(100))).toMatch(/34,4 м.*<a [^>]*href="https:/s);
    expect(publishedShort(gt4, Kmh(100))).toBe('замір 34,4 м');
    for (const other of [{ ...gt4, tyre: 'street' as const }, { ...gt4, surface: 'wet' as const }, { ...gt4, hot: true }, { ...gt4, abs: false }]) {
      expect(measuredFor(other, Kmh(100))).toEqual([]);
      expect(publishedShort(other, Kmh(100))).toBe('');
      expect(publishedHtml(other, Kmh(100))).toMatch(/^Замір є для інших умов: 34,4 м, 100–0 км\/год на сухому, шини напівсліки, Michelin/);
    }
    expect(measuredFor(gt4, Kmh(99))).toEqual([]);
    // What the source does not say, the page does not claim.
    const tesla = lane('tesla-model-3-lr-awd');
    expect(publishedHtml(tesla, Kmh(100))).toMatch(/^Замір гальмування: 34,1 м/);
    expect(publishedHtml(tesla, Kmh(90))).toMatch(/46,3 м, 97–0 км\/год на сухому, шини не вказано/);
    expect(measuredFor({ ...lane('bmw-m3-e30'), tyre: 'street' }, Kmh(100)).map((m) => m.metres)).toEqual([39.5]);
  });

  it('there is none for the LuAZ, and the page says so', () => {
    expect(publishedHtml(lane('luaz-969m'), Kmh(100))).toBe('без заводської цифри');
    expect(publishedShort(lane('luaz-969m'), Kmh(100))).toBe('без заводської цифри');
  });
});

describe('what the page says', () => {
  const text = (c: Comparison): string => {
    const cold = lanesOf(c).map((l) => (l.hot ? stopFor({ ...l, hot: false }, c.speedKmh) : null));
    return saysOf(resultsOf(c), cold, c.speedKmh).join('\n');
  };

  it('of the reaction, of the last car where the first stands, and of half the speed', () => {
    const said = text(DEFAULT_COMPARISON);
    expect(said).toMatch(/Доки водій реагує, авто проїжджає 35 м/);
    expect(said).toMatch(/Там, де Porsche 718 Cayman GT4 вже стоїть, ЛуАЗ-969М ще їде \d+ км\/год/);
    expect(said).toMatch(/На вдвічі меншій швидкості, 50 км\/год/);
    expect(said).not.toMatch(/На слизькому/);
  });

  it('that a car asked past its top speed does not go so fast', () => {
    expect(tooFast(['luaz-969m', 'bmw-m3-e30'], Kmh(100))).toEqual(['luaz-969m']);
    expect(text(DEFAULT_COMPARISON)).toMatch(/ЛуАЗ-969М так швидко не їде: найвища швидкість 85/);
  });

  it('that on ice the air stops a boxy car, not its brakes', () => {
    const c = editShared(DEFAULT_COMPARISON, { surface: 'ice' });
    expect(roadLoadShare(resultsOf(c).find((r) => r.lane.car === 'luaz-969m')!.stop!)).toBeGreaterThan(0.4);
    expect(text(c)).toMatch(/На слизькому.*ЛуАЗ-969М/);
  });

  it('that on snow and on ice a winter tyre stops shorter than a road one, and a studded one shorter still', () => {
    const metres = (tyre: TyreId, surface: SurfaceId): number => stopFor({ ...M3, tyre, surface }, 50).result.brakingM;
    // The tyres are tested so: 0.34 of the weight held on snow against 0.15, on ice 0.75 of a Nordic tyre's against 0.65 (src/tyres/types.ts).
    expect(metres('winter', 'snow')).toBeLessThan(0.6 * metres('street', 'snow'));
    expect(metres('winter', 'ice')).toBeLessThan(0.95 * metres('street', 'ice'));
    expect(metres('studded', 'ice')).toBeLessThan(0.7 * metres('winter', 'ice'));
    // In the warmth it is the other way round, as the page of the tyres has it.
    for (const surface of ['dry', 'wet'] as const) expect(metres('winter', surface)).toBeGreaterThan(metres('street', surface));
  });

  it('that a road other than a dry one asks for the type of tyre, under the choice of tyres', () => {
    expect(tyreNote('winter', ['snow'])).toMatch(/зимові тримають на снігу вдвічі краще за літні/);
    expect(tyreNote('winter', ['dry'])).not.toMatch(/на снігу/);
  });

  it('that on gravel an ABS makes the way longer, where there is one', () => {
    const c = editShared(DEFAULT_COMPARISON, { surface: 'gravel' });
    const [withAbs, without] = [c, editShared(c, { abs: false })].map((x) => stopFor(lanesOf(x).find((l) => l.car === 'bmw-m3-e30')!, 100).result.brakingM);
    expect(withAbs).toBeGreaterThan(without!);
    expect(text(c)).toMatch(/На гравії ABS подовжує шлях/);
    expect(text(editShared(c, { abs: false }))).not.toMatch(/На гравії/);
    expect(text(DEFAULT_COMPARISON)).not.toMatch(/На гравії/);
  });

  it('that hot brakes change nothing while the pedal has force left', () => {
    const c = { ...withPreset(DEFAULT_COMPARISON, PRESETS.find((p) => p.id === 'heat')!), speedKmh: Kmh(60) };
    const hot = stopFor({ ...M3, hot: true }, 60);
    const effect = heatEffect(stopFor(M3, 60), hot);
    expect(effect.kind).toBe('spare');
    expect(effect.pedalN).toBeLessThan(500);
    expect(effect.bulk[0]).toBeGreaterThan(200);
    expect(text(c)).toMatch(/BMW M3 \(E30\): передні гальма вже нагрілися до \d+ °C, а шлях майже той самий\. Нога ще має запас сили/);
  });

  it('why the heat changed the way or did not, as the run has it: with the ABS off, on drums, on tyres that ask all of the foot', () => {
    const line = (lane: Lane, kmh: number): string => {
      const result = laneResult({ ...lane, hot: true }, Kmh(kmh), S(1), stopFor({ ...lane, hot: true }, kmh));
      return saysOf([result], [stopFor(lane, kmh)], Kmh(kmh)).find((l) => l.includes('°C'))!;
    };
    const luaz = lanesOf(DEFAULT_COMPARISON).find((l) => l.car === 'luaz-969m')!;
    // Locked wheels slide alike whatever heats the brakes that hold them, and no ABS has a part in it.
    for (const lane of [{ ...luaz, surface: 'wet' as const }, { ...M3, abs: false }]) {
      const said = line(lane, 60);
      expect(said).toMatch(/Сили й досі вистачає, щоб заблокувати колеса/);
      expect(said).not.toMatch(/ABS|диск|запас/);
    }
    // On slicks the tenth stop took all 500 N: no force was left over.
    const slicks = line({ ...M3, tyre: 'slick' }, 150);
    expect(slicks).toMatch(/тепер шлях обмежують вони.*шлях довший на/);
    for (const kmh of [30, 60]) expect(line({ ...M3, tyre: 'slick' }, kmh)).not.toMatch(/запас сили|на 0,[0-4] м/);
  });

  it('that the air works at a high speed on a dry road without calling the road slippery', () => {
    const said = text(clampComparison({ ...DEFAULT_COMPARISON, speedKmh: SPEED.max }));
    expect(said).toMatch(/На такій швидкості багато роботи робить повітря: ЛуАЗ-969М/);
    expect(said).not.toMatch(/На слизькому/);
  });

  it('why the driver of a short tall car does not press with all he has, unless the heat asks for it', () => {
    const c = comparisonFromQuery({ t: 'semi' });
    for (const r of resultsOf(c)) expect(totalM(r)).toBeGreaterThan(r.reactionM);
    const line = /У ЛуАЗ-969М коротка база й високий центр мас.*вже за 1,0 g/;
    expect(text(c)).toMatch(line);
    expect(text(editShared(DEFAULT_COMPARISON, { surface: 'wet' }))).not.toMatch(line);
    expect(text(editShared(c, { hot: true }))).not.toMatch(line);
  });

  it('nothing but finite numbers, whatever tyres all four stand on', () => {
    for (const tyre of sharedTyres()) {
      const c = editShared(DEFAULT_COMPARISON, { tyre });
      for (const r of resultsOf(c)) expect(Number.isFinite(shownM(r)) && r.stop !== null === !r.failed, `${r.lane.car} ${tyre}`).toBe(true);
      expect(text(c)).not.toMatch(/NaN|не число|∞/);
    }
  });
});

it('keeps a stop’s key to what its run depends on', () => {
  expect(comparisonQuery(editShared(DEFAULT_COMPARISON, { reactionS: S(2) })).b).not.toBeNull();
  const key = (c: Comparison): string => stopKey({ request: requestOf(laneOf(c, 0), c.speedKmh), hot: false });
  expect(key(editShared(DEFAULT_COMPARISON, { reactionS: S(2) }))).toBe(key(DEFAULT_COMPARISON));
});

describe('the picture', () => {
  // The E30 on road tyres: 71 m beside a magazine's 74, whose mark went through the figure like a strike.
  it('writes the metres clear of the mark of the measured stop', () => {
    const [gap, length] = [7, 21];
    expect(metresFrom(100, null, gap, length)).toBe(107);
    for (let mark = 60; mark < 160; mark++) {
      const from = metresFrom(100, mark, gap, length);
      expect(from, `mark at ${mark}`).toBeGreaterThanOrEqual(100 + gap);
      expect(mark <= from - 6 || mark >= from + length, `mark at ${mark}`).toBe(true);
    }
  });
});
