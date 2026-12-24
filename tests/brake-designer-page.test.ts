// The brake designer's page (stage B8c) without a browser: every control, option, figure, finding and run has its words,
// every control moves a figure the visitor can read, the address brings the design back, the runs are the ones the model
// can drive, and the two brakes stand in 3D within what a phone draws.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { type StopRecord, newStopMoment, sampleStop, stopDuration } from '../src/brakes/runs/stop-record.ts';
import { heatDuration } from '../src/brakes/runs/heat-record.ts';
import { PEDAL_MAX } from '../src/brakes/runs/quasi.ts';
import { decodeBrakes, encodeBrakes } from '../src/brake-designer/codec.ts';
import { choicesOf, isNumericKey, paramRange, resolveBrakes } from '../src/brake-designer/constraints.ts';
import { controlsFor, controlTries } from '../src/brake-designer/controls.ts';
import { donorIds, factoryBrakes } from '../src/brake-designer/defaults.ts';
import { DESIGN_KEYS, sameDesign, type BrakeDesign } from '../src/brake-designer/design.ts';
import { diagnoseBrakes, type BrakeDiagnosis } from '../src/brake-designer/diagnostics.ts';
import { donorOf } from '../src/brake-designer/donor.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import { evaluateBrakes, trackOf, type BrakePerformance } from '../src/brake-designer/evaluate.ts';
import { modelKey } from '../src/brake-designer/model-key.ts';
import { brakePresets, shareOf, withFrontShare } from '../src/brake-designer/presets.ts';
import { randomBrakes } from '../src/brake-designer/random.ts';
import { METRIC_IDS } from '../src/brake-designer/sensitivity.ts';
import { ColdStatics } from '../src/brake-designer/statics.ts';
import { brakesToSpec } from '../src/brake-designer/to-spec.ts';
import { Celsius, Kmh } from '../src/brakes/units.ts';
import { canLap, canStop, designRunOf, HEAT_RUNS } from '../src/data/brake-design-runs.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { wheelSizeOf } from '../src/data/brake-wheels.ts';
import { BrakePairModel, coldCorner } from '../src/scene/brakes/brake-pair.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import { compareMetrics } from '../src/shared/sensitivity-core.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { BRAKE_CATALOGUE } from '../src/ui/brakes/catalogue.ts';
import { limitText, slid, stepOf } from '../src/ui/brakes/designer/controls.ts';
import { effectsHtml, figureRows, metricsOf, tone } from '../src/ui/brakes/designer/figures.ts';
import { busyLines, firstLock, footState, gripOf, newFootState } from '../src/ui/brakes/designer/foot.ts';
import { BrakeRunner } from '../src/ui/brakes/designer/runner.ts';
import { findingHtml, tableHtml } from '../src/ui/brakes/designer/results.ts';
import { tableText } from '../src/ui/brakes/designer/table-gap.ts';
import { brakeDesignerRoute, designFromPath, DESIGNER_SCENES, ownTyre, presetFromPath, stateFromQuery, type PageState } from '../src/ui/brakes/designer/route.ts';
import { designerTitle } from '../src/ui/brakes/designer/title.ts';
import { brakeLine, donorName, fieldHelp, fieldName, FINDINGS, fullName, GROUP_NAMES, GROUPS, groupOf, lawText, madeNote, METRICS, noMetric, numberText, ONLY, optionName, presetName, presetNote, REASONS, RUN_NAMES, runNote, SCENE_NAMES, tryText } from '../src/ui/brakes/designer/words.ts';
import type { BodyCarId } from '../src/data/ids.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

/** A random number of a seed, for the same designs every run. */
function seeded(seed: number): () => number {
  let x = seed;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

const BROKEN = /undefined|NaN|\{\w+\}/;
const presets = brakePresets().map((p) => p.design);
const random = seeded(7);
const designs: BrakeDesign[] = [...presets, ...Array.from({ length: 40 }, () => randomBrakes(random))];
const perfs = new Map<BrakeDesign, BrakePerformance>();
const perfOf = (d: BrakeDesign): BrakePerformance => perfs.get(d) ?? perfs.set(d, evaluateBrakes(d, donorOf(d.car))).get(d)!;
/** Laps that leave every finding of the track to say. */
const HOT = { ring: [Celsius(900), Celsius(900)], fluid: Celsius(300), laps: 5 } as const;
const drums = brakePresets().find((p) => p.id === 'gt4-drums')!.design;
const usual = (car: BodyCarId): PageState => ({ scene: 'heat', tyre: ownTyre(car), surface: 'dry' });

describe('The words of the brake designer', () => {
  it('name and explain every control, and every option of it differently', () => {
    for (const group of GROUPS) expect(GROUP_NAMES[group]()).not.toBe('');
    for (const key of DESIGN_KEYS) {
      if (key === 'car') continue;
      expect(GROUPS, key).toContain(groupOf(key));
      for (const text of [fieldName(key), fieldHelp(key), fullName(key)]) expect(text, key).not.toMatch(/^$|undefined|\{\w+\}/);
    }
    for (const d of designs) {
      for (const c of controlsFor(d)) {
        if (isNumericKey(c.key)) expect(numberText(d, c.key), c.key).toMatch(/\d|суцільний/);
        else if (c.kind === 'choice') {
          const names = choicesOf(d, c.key).map((v) => optionName(d, c.key, v));
          for (const name of names) expect(name, c.key).not.toMatch(/^$|undefined/);
          expect(new Set(names).size, `${c.key}: ${names.join()}`).toBe(names.length);
        }
        for (const { value, label } of controlTries(d, c)) expect(tryText(d, c.key, label, value), c.key).not.toMatch(/^$|undefined|NaN/);
      }
    }
  });

  it('give two controls of one group two names', () => {
    for (const d of designs) {
      for (const group of GROUPS) {
        const names = controlsFor(d).filter((c) => groupOf(c.key) === group).map((c) => fieldName(c.key));
        expect(new Set(names).size, `${group}: ${names.join()}`).toBe(names.length);
      }
    }
  });

  it('name every donor and every starting design once, with a note, and say how the car’s brakes are known', () => {
    const names = brakePresets().map(presetName);
    expect(new Set(names).size).toBe(names.length);
    for (const p of brakePresets()) expect(presetNote(p), p.id).not.toBe('');
    for (const id of donorIds()) for (const text of [donorName(id), madeNote(id)]) expect(text, id).not.toMatch(/^$|undefined/);
    // The site has no record of the LuAZ's brakes with a source; the note of a car without one calls them an estimate.
    expect(donorIds().map(madeNote).filter((x) => x.includes('Це оцінка')).length).toBeGreaterThan(0);
  });

  it('say every finding of any design in whole sentences, and every limit', () => {
    const seen = new Set<string>();
    for (const d of designs) {
      for (const f of diagnoseBrakes(d, perfOf(d), HOT)) {
        seen.add(f.id);
        expect(findingHtml(f), f.id).not.toMatch(BROKEN);
      }
    }
    expect(seen.size).toBeGreaterThan(9);
    // What no design here reaches still has its words.
    const values = new Proxy({}, { get: () => 1 }) as BrakeDiagnosis['values'];
    for (const f of Object.values(FINDINGS)) for (const text of [f.title(values), f.text(values), f.fix?.(values) ?? '—']) expect(text).not.toMatch(/^$|undefined|\{\w+\}/);
    for (const words of [...Object.values(REASONS), ...Object.values(ONLY), lawText]) expect(words()).not.toMatch(/^$|undefined|\{\w+\}/);
  });
});

describe('The panel of the brake designer', () => {
  it('no control is dead: each moves a figure the table shows, or says why not', { timeout: 300_000 }, () => {
    const pool = [...designs, resolveBrakes({ ...factoryBrakes('porsche-718-cayman-gt4'), parking: 'calliper' })];
    const all = new Map(pool.flatMap((d) => controlsFor(d).map((c) => [c.key, c] as const)));
    for (const { key, only } of all.values()) {
      const shown = pool.filter((d) => controlsFor(d).some((c) => c.key === key));
      const moves = shown.some((d) => {
        const before = metricsOf(perfOf(d));
        return controlTries(d, controlsFor(d).find((c) => c.key === key)!).some(({ value }) => {
          const next = editBrakes(d, { [key]: value });
          return effectsHtml(compareMetrics(before, metricsOf(evaluateBrakes(next, donorOf(d.car)))), before, null).includes('<li>');
        });
      });
      expect(moves, key).toBe(!only);
    }
  });

  it('every step of a slider lands on another design, and its ends are within reach', () => {
    for (const d of presets) {
      for (const { key } of controlsFor(d)) {
        if (!isNumericKey(key)) continue;
        const { min, max } = paramRange(d, key);
        const step = stepOf(d, key);
        expect(step, key).toBeGreaterThan(0);
        const at = d[key] as number;
        for (const to of [at + step, at - step]) if (to <= max && to >= min) expect(numberText(editBrakes(d, { [key]: slid(d, key, to) }), key), `${d.car} ${key}`).not.toBe(numberText(d, key));
        for (const end of [min, max]) {
          const to = editBrakes(d, { [key]: end });
          expect(to[key] as number, `${d.car} ${key}`).toBeCloseTo(end, 6);
          expect(limitText(to, key)).not.toMatch(BROKEN);
        }
      }
    }
  });

  it('rolls random brakes that stand as they are, on any donor and on one asked for', () => {
    for (const d of designs) expect(sameDesign(resolveBrakes(d), d)).toBe(true);
    expect(randomBrakes(seeded(3), 'luaz-969m').car).toBe('luaz-969m');
  });
});

describe('The figures of the brake designer', () => {
  it('have a name and a text each, compared or not', () => {
    for (const id of METRIC_IDS) {
      expect(METRICS[id].name(), id).not.toBe('');
      expect(noMetric(id)).not.toBe('');
    }
    for (const d of designs) {
      const rows = figureRows(metricsOf(perfOf(d)), metricsOf(perfOf(factoryBrakes(d.car))));
      expect(rows.map((r) => r.id)).toEqual([...METRIC_IDS]);
      for (const r of rows) for (const text of [r.now, r.was!]) expect(text, r.id).not.toMatch(BROKEN);
    }
  });

  it('call a longer stop worse, and a rear that never locks first better', () => {
    expect(tone('tenthStop', 35, 62)).toBe('worse');
    expect(tone('critical', Number.NaN, 0.9)).toBe('worse');
    expect(tone('critical', 0.9, Number.NaN)).toBe('better');
    const [now, was] = [metricsOf(perfOf(drums)), metricsOf(perfOf(factoryBrakes(drums.car)))];
    expect(tableHtml(now, was, 'Заводські', 'tenthStop', true)).toMatch(/data-metric="tenthStop".*?data-tone="worse"/);
  });

  it('stand under the page’s name with the verdict and the three scenes', () => {
    for (const d of designs) {
      const perf = perfOf(d);
      const state = designerTitle({ design: d, perf, worst: diagnoseBrakes(d, perf)[0]?.severity ?? null, scene: 'balance', sceneHref: (s) => `#${s}`, noStop: canStop(d.car) ? undefined : 'why' });
      expect(state.title).toBe('Конструктор гальм');
      expect(state.sub).not.toMatch(BROKEN);
      expect(state.modes!.map((m) => m.key)).toEqual([...DESIGNER_SCENES]);
      expect(state.modes!.find((m) => m.current)!.key).toBe('balance');
      expect(state.modes!.every((m) => m.replace)).toBe(true);
      expect('disabled' in state.modes!.at(-1)!).toBe(!canStop(d.car));
      for (const end of ['F', 'R'] as const) expect(brakeLine(d, end)).toMatch(/\d/);
    }
  });
});

describe('The address of the brake designer', () => {
  it('brings every design back with its scene, its tyres and its road', () => {
    for (const d of designs) {
      const state: PageState = { scene: 'stop', tyre: ownTyre(d.car), surface: 'wet' };
      const { path, query } = brakeDesignerRoute(d, state);
      const route = parseRoute(formatRoute({ section: 'brakes', page: 'designer', path: [...path!], query: Object.fromEntries(Object.entries(query!).filter((x): x is [string, string] => typeof x[1] === 'string')) }));
      expect(route).toMatchObject({ section: 'brakes', page: 'designer', query: { s: 'stop', g: 'wet' } });
      expect(designFromPath(route.path)).toEqual(d);
      expect(stateFromQuery(route.query, d.car)).toEqual(state);
    }
  });

  it('leaves out what is usual, and keeps the page’s road where a link names none', () => {
    const car = 'porsche-718-cayman-gt4';
    expect(Object.values(brakeDesignerRoute(factoryBrakes(car), usual(car)).query!)).toEqual([null, null, null]);
    expect(stateFromQuery({}, car)).toEqual(usual(car));
    expect(stateFromQuery({ s: 'balance' }, car, { ...usual(car), surface: 'snow' })).toEqual({ ...usual(car), scene: 'balance', surface: 'snow' });
    expect(stateFromQuery({ s: 'press', t: 'wooden', g: 'lava' }, car)).toEqual(usual(car));
  });

  it('opens a starting design by its name, also one with a car’s option, and any donor', () => {
    for (const p of brakePresets()) {
      const { path } = parseRoute(`#/brakes/designer/from/${p.id}`);
      expect(presetFromPath(path)?.id).toBe(p.id);
      expect(sameDesign(designFromPath(path)!, p.design)).toBe(true);
    }
    expect(brakePresets().some((p) => p.id.includes('/'))).toBe(true);
    for (const id of donorIds()) expect(designFromPath(['from', id])!.car).toBe(id);
    for (const path of [[], ['from'], ['from', 'nothing'], ['%%%'], ['from', 'gt4-drums', 'iron']]) expect(designFromPath(path), path.join('/')).toBeNull();
  });

  it('is offered by every page of the section on the car it shows', () => {
    const to = (hash: string) => BRAKE_CATALOGUE.designerHref!(parseRoute(hash));
    expect(to('#/brakes/designer')).toBeNull();
    for (const { href } of BRAKE_CATALOGUE.items()) expect(designFromPath(parseRoute(to(href)!).path), href).not.toBeNull();
    expect(to('#/brakes/fixed')).toBe('#/brakes/designer/from/porsche-718-cayman-gt4');
    // The tyres and the road go along, the scene of that page does not.
    expect(to('#/brakes/fixed?s=balance&t=semi&g=wet')).toBe('#/brakes/designer/from/porsche-718-cayman-gt4?t=semi&g=wet');
  });
});

describe('The foot of the brake designer', () => {
  const at = (d: BrakeDesign, surface: 'dry' | 'wet' = 'dry') => {
    const donor = donorOf(d.car, undefined, surface);
    return { statics: new ColdStatics(brakesToSpec(d), donor.body, donor.radii), body: donor.body, grip: gripOf(donor, d.car, ownTyre(d.car), surface) };
  };

  it('locks the axle that is asked for more than its tyres hold, at the pedal that was named', () => {
    let locked = 0;
    for (const d of designs) {
      const { statics, body, grip } = at(d, 'wet');
      const lock = firstLock(statics, body, grip);
      if (!lock) continue;
      locked++;
      const state = newFootState();
      footState(statics, body, grip, lock.footN * 0.97, state);
      expect(state.locked, encodeBrakes(d)).toEqual([false, false]);
      const z = state.z;
      footState(statics, body, grip, Math.min(PEDAL_MAX, lock.footN * 1.02), state);
      if (lock.footN * 1.02 < PEDAL_MAX) expect(state.locked[lock.axle], encodeBrakes(d)).toBe(true);
      expect(lock.z).toBeGreaterThanOrEqual(z * 0.98);
    }
    expect(locked).toBeGreaterThan(designs.length / 2);
  });

  it('locks the axle first that the findings name', () => {
    const { statics, body, grip } = at(brakePresets().find((p) => p.id === 'gt4-gt3-split')!.design);
    expect(firstLock(statics, body, grip)!.axle).toBe(1);
    let compared = 0;
    for (const d of designs) {
      const { statics, body, grip } = at(d);
      const lock = firstLock(statics, body, grip);
      const critical = statics.criticalG();
      // Close to the point where both lock at once either is right, and a split that bends has two such points.
      if (!lock || critical === null || Math.abs(critical - grip.mu) < 0.02 || shareOf(d) === null) continue;
      compared++;
      expect(lock.axle, encodeBrakes(d)).toBe(critical < grip.mu ? 1 : 0);
    }
    expect(compared).toBeGreaterThan(3);
  });

  it('carries the weight, and gives the road what the brakes ask for until a wheel locks', () => {
    const { statics, body, grip } = at(factoryBrakes('porsche-718-cayman-gt4'));
    const s = footState(statics, body, grip, 60, newFootState());
    expect(s.load[0] + s.load[1]).toBeCloseTo(body.massKg * 9.81, -2);
    expect(s.force).toEqual(s.asked);
    expect(s.z).toBeGreaterThan(0.2);
  });

  it('draws both axles from nothing to past the tyres', () => {
    const { statics, body, grip } = at(factoryBrakes('porsche-718-cayman-gt4'));
    const { front, rear } = busyLines(statics, body, grip.mu, 1.1 * grip.mu, 60);
    expect(front[0]).toBeCloseTo(0, 6);
    const most = Math.max(...[...front, ...rear].filter(Number.isFinite));
    expect(most).toBeGreaterThan(100);
  });
});

describe('The runs of the brake designer', { timeout: 120_000 }, () => {
  it('have words, and are the design’s own: the GT4 on drums fades where the made one does not', () => {
    for (const run of [...HEAT_RUNS, 'stop'] as const) for (const text of [RUN_NAMES[run](), runNote(run, 100)]) expect(text).not.toMatch(/^$|undefined|\{\w+\}/);
    for (const scene of DESIGNER_SCENES) expect(SCENE_NAMES[scene]()).not.toBe('');
    const run = (d: BrakeDesign) => designRunOf({ code: encodeBrakes(d), run: 'stops' }).finish() as Extract<ReturnType<ReturnType<typeof designRunOf>['finish']>, { result: { stops: unknown } }>;
    const own = run(drums).result.stops;
    expect(own.at(-1)!.metres).toBeGreaterThan(1.5 * own[0]!.metres);
    // What the table says of the design is what its run shows.
    expect(own.at(-1)!.metres).toBeCloseTo(perfOf(drums).tenth.metres, 1);
    expect(heatDuration(run(factoryBrakes(drums.car)))).toBeGreaterThan(30);
  });

  it('stop the whole car near the table’s first stop, and come out the same in portions', () => {
    const request = { code: encodeBrakes(drums), run: 'stop' } as const;
    const record = designRunOf(request).finish() as StopRecord;
    expect(record.result.end).toBe('stopped');
    expect(Math.abs(record.result.brakingM / perfOf(drums).first.metres - 1)).toBeLessThan(0.12);
    const m = sampleStop(record, stopDuration(record), newStopMoment());
    expect(m.u).toBeLessThan(0.6);
    const portions = designRunOf(request);
    while (!portions.advance(4));
    expect((portions.finish() as typeof record).result).toEqual(record.result);
  });

  it('stop the cars as made as the page of the stopping distance does, the LuAZ too', () => {
    for (const { car } of BRAKE_RECORDS) {
      const { from } = donorOf(car);
      const page = stopRunOf({ car, fromKmh: Kmh(from * 3.6) }).finish().result;
      const own = designRunOf({ code: encodeBrakes(factoryBrakes(car)), run: 'stop' }).finish().result;
      expect([own.end, page.end], car).toEqual(['stopped', 'stopped']);
      // The pads of the designer's stop warm while it lasts, the page's stay cold.
      expect(Math.abs(own.brakingM / page.brakingM - 1), car).toBeLessThan(0.02);
    }
  }, 60_000);

  it('say beside the way of the whole car what the table has, and why it is another', () => {
    const luaz = factoryBrakes('luaz-969m');
    const said = (d: BrakeDesign, surface: SurfaceId): string => {
      const record = designRunOf({ code: encodeBrakes(d), run: 'stop', surface }).finish();
      return tableText(record, evaluateBrakes(d, donorOf(d.car, undefined, surface)).first.metres, d.abs, surface);
    };
    // On a dry road the two agree; on ice the valves of the anti-lock and the locked wheels of a car without one cost metres.
    expect(said(luaz, 'dry')).toMatch(/майже стільки ж/);
    expect(said(factoryBrakes(drums.car), 'dry')).toMatch(/майже стільки ж|на 3 % довший/);
    expect(said(factoryBrakes(drums.car), 'ice')).toMatch(/клапани .* на 1\d % довший/);
    expect(said(luaz, 'ice')).toMatch(/на самій межі блокування/);
    expect(said(luaz, 'gravel')).toMatch(/гравій/);
    // A design whose rear axle locks far too early: the table's driver stops there, and the whole car's foot goes on.
    expect(said(withFrontShare(luaz, 0.35), 'dry')).toMatch(/друга вісь гальмує сильніше/);
  }, 60_000);

  it('lap only cars with an engine, and stop whole only those with a suspension', () => {
    expect(donorIds().filter((id) => !canLap(id)).length).toBeLessThan(donorIds().length);
    expect(canLap(drums.car) && canStop(drums.car)).toBe(true);
    const laps = designRunOf({ code: encodeBrakes(factoryBrakes(drums.car)), run: 'laps' }).finish();
    const track = trackOf((laps as { result: Parameters<typeof trackOf>[0] }).result);
    expect(track.ring[0]).toBeGreaterThan(track.ring[1]);
    expect(track.fluid).toBeGreaterThan(25);
  });

  it('are worked out as long as anybody waits for them', async () => {
    const sent: { id?: number; drop?: number }[] = [];
    let answer: (e: { data: unknown }) => void = () => {};
    vi.stubGlobal('Worker', class {
      set onmessage(f: typeof answer) { answer = f; }
      postMessage(m: { id?: number; drop?: number }): void { sent.push(m); }
    });
    const runner = new BrakeRunner();
    const request = { code: 'x', run: 'laps' } as const;
    // The findings want the laps, and the scene shows the same ones until the visitor picks another run.
    const findings = runner.get(request);
    void runner.get(request);
    runner.drop(request);
    expect(sent).toHaveLength(1);
    answer({ data: { id: sent[0]!.id, record: 'laps' } });
    expect(await findings).toBe('laps');
    // One nobody waits for is dropped, and asked for anew.
    const other = { code: 'y', run: 'laps' } as const;
    void runner.get(other);
    runner.drop(other);
    expect(sent.at(-1)).toEqual({ drop: sent[1]!.id });
    void runner.get(other);
    expect(sent).toHaveLength(4);
  });

  it('refuse a code that holds no brakes', () => {
    expect(decodeBrakes('nonsense')).toBeNull();
    expect(() => designRunOf({ code: 'nonsense', run: 'stops' })).toThrow();
  });
});

describe('The two brakes in 3D', () => {
  const pair = (d: BrakeDesign, detail: 'high' | 'low'): BrakePairModel => {
    return new BrakePairModel(brakesToSpec(d), [wheelSizeOf(d.car, 'front'), wheelSizeOf(d.car, 'rear')], detail);
  };

  it('are built of every starting design, stand on the ground apart from each other, and let their geometry go', () => {
    for (const d of presets) {
      const model = pair(d, 'high');
      model.update([coldCorner(), coldCorner()]);
      model.setView('mechanism');
      model.setView('solid');
      model.setCut(true);
      model.setHeatMode('scale');
      expect(model.caption(0).z, d.car).toBeGreaterThan(0);
      expect(model.caption(1).z, d.car).toBeLessThan(0);
      model.dispose();
    }
  });

  it('take no more draw calls than a phone has', () => {
    for (const d of presets) {
      const model = pair(d, 'low');
      expect(drawCalls(model.group), d.car).toBeLessThan(250);
      model.dispose();
    }
  });

  it('are built anew only when what they draw has changed', () => {
    const d = factoryBrakes('porsche-718-cayman-gt4');
    const [brake] = controlsFor(d).filter((c) => c.key === 'outerMmF');
    expect(brake).toBeDefined();
    const smaller = editBrakes(d, { outerMmF: d.outerMmF - 20 });
    expect(modelKey(smaller)).not.toBe(modelKey(d));
    for (const patch of [{ abs: !d.abs }, { pedalRatio: d.pedalRatio + 0.3 }] as Array<Partial<BrakeDesign>>) expect(modelKey(editBrakes(d, patch)), JSON.stringify(patch)).toBe(modelKey(d));
  });
});

describe('English of the brake designer', () => {
  it('reads without a word of Ukrainian', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      const { withDictionaries } = await import('../src/i18n/dictionaries.ts');
      const host = readFileSync('src/ui/brakes/host.ts', 'utf8');
      const names = [...host.match(/designer: \(\) =>\s*withDictionaries\(\[([^\]]*)\]/)![1]!.matchAll(/'([\w-]+)'/g)].map((m) => m[1]!) as Parameters<typeof withDictionaries>[0];
      expect(names).toContain('brakes-designer');
      const [words, results, title, figures, heat, balance, stop] = await withDictionaries(names, () =>
        Promise.all([
          import('../src/ui/brakes/designer/words.ts'),
          import('../src/ui/brakes/designer/results.ts'),
          import('../src/ui/brakes/designer/title.ts'),
          import('../src/ui/brakes/designer/figures.ts'),
          import('../src/ui/brakes/designer/heat-deck.ts'),
          import('../src/ui/brakes/designer/balance-deck.ts'),
          import('../src/ui/brakes/designer/stop-deck.ts'),
        ]),
      );
      const texts: string[] = [new heat.HeatDeck().html(), new balance.BalanceDeck().html(), new stop.StopDeck().html(), words.lawText()];
      for (const key of DESIGN_KEYS) if (key !== 'car') texts.push(words.fieldName(key), words.fieldHelp(key), words.fullName(key));
      for (const p of brakePresets()) texts.push(words.presetName(p), words.presetNote(p));
      for (const id of donorIds()) texts.push(words.madeNote(id));
      for (const w of [words.REASONS, words.ONLY, words.VERDICTS, words.GROUP_NAMES, words.SCENE_NAMES]) for (const f of Object.values(w)) texts.push(f());
      for (const d of designs) {
        const perf = perfOf(d);
        const findings = diagnoseBrakes(d, perf, HOT);
        texts.push(...findings.map(results.findingHtml), results.tableHtml(figures.metricsOf(perf), null, '', 'tenthStop', true));
        texts.push(title.designerTitle({ design: d, perf, worst: null, scene: 'heat', sceneHref: () => '#' }).sub!);
      }
      for (const text of texts) expect(text).not.toMatch(/[\u0400-\u04FF]/);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
