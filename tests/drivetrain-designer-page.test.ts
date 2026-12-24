// The drivetrain designer's page (stage V9b) without a browser: every control, option, figure, finding and run has its
// words, every control moves a figure the visitor can read, the address brings the design back, and the runs the page
// asks for are the ones the model can drive. What the runs themselves say is tests/drivetrain-designer-run.test.ts's.

import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { drivelineName } from '../src/car-designer/driveline-words.ts';
import { encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { factoryDesign, isFlag, optionsOf, rangeOf, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { CONTROL_GROUPS, controlsOf, DRIVELINE_CONTROLS, triesOf } from '../src/drive-layout/designer/controls.ts';
import type { DrivelineDesign, NumberKey } from '../src/drive-layout/designer/design.ts';
import { diagnoseDriveline } from '../src/drive-layout/designer/diagnostics.ts';
import { DONOR_IDS } from '../src/drive-layout/designer/donors.ts';
import { turnEngine } from '../src/drive-layout/designer/engine-axis.ts';
import { editDesign } from '../src/drive-layout/designer/edit.ts';
import { evaluateDriveline, type DrivelinePerformance } from '../src/drive-layout/designer/evaluate.ts';
import { DRIVELINE_PRESETS, presetById } from '../src/drive-layout/designer/presets.ts';
import { randomDesign } from '../src/drive-layout/designer/random.ts';
import { DESIGN_RUNS } from '../src/drive-layout/designer/runnable.ts';
import { DRIVE_METRICS } from '../src/drive-layout/designer/sensitivity.ts';
import type { K2Record } from '../src/drive-layout/k2-record.ts';
import { NewtonMetres, Seconds } from '../src/shared/units.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { DRIVETRAIN_CATALOGUE } from '../src/ui/drivetrains/catalogue.ts';
import { numberText, stepOf, tryText } from '../src/ui/drivetrains/designer/controls.ts';
import { changeTone, effectsHtml, figureRows, readChanges, shownMetrics } from '../src/ui/drivetrains/designer/figures.ts';
import { findingHtml, splitHtml, tableHtml } from '../src/ui/drivetrains/designer/results.ts';
import { designFromPath, driveDesignerRoute, pairHref } from '../src/ui/drivetrains/designer/route.ts';
import { chartValues, circleKmh, outcomeText, runRequest } from '../src/ui/drivetrains/designer/run.ts';
import { designerTitle } from '../src/ui/drivetrains/designer/title.ts';
import { driveText, FIELD_HELP, FIELD_NAMES, fieldHelp, fieldName, GROUP_NAMES, METRICS, optionName, presetName, presetNote, PROBLEMS, RUN_NAMES, RUN_NOTES, runNote, turnNote } from '../src/ui/drivetrains/designer/words.ts';

/** A random number of a seed, for the same designs every run. */
function seeded(seed: number): () => number {
  let x = seed;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}

/** The own time to 100 km/h the site gives a design here, s: any one will do. */
const SITE_S = Seconds(6);
const presets = DRIVELINE_PRESETS.map((p) => p.design());
const random = seeded(11);
/** The devices of a front axle that push its outer wheel, with overspeed enough to do it: no random design has that. */
const pushing = (['twin-clutch', 'superposition'] as const).map((deviceF) =>
  resolveDriveline({ ...factoryDesign('bmw-m3-e30'), driven: 'both', cls: 'coupling', primary: 'rear', deviceF, overspeed: 0.02 }));
/** A fluid between two axles with no lock beside it, which the same goes for. */
const fluid = resolveDriveline({ ...factoryDesign('subaru-wrx-sti-va'), centreDevice: 'viscous', centreLock: false });
const designs: DrivelineDesign[] = [...presets, ...pushing, fluid, ...Array.from({ length: 60 }, () => randomDesign(random))];
const perfs = new Map<DrivelineDesign, DrivelinePerformance>();
const perfOf = (d: DrivelineDesign): DrivelinePerformance => perfs.get(d) ?? perfs.set(d, evaluateDriveline(d, { siteTo100S: SITE_S })).get(d)!;

describe('The words of the drivetrain designer', () => {
  it('name every group, control and option there is, and explain every control', () => {
    for (const group of CONTROL_GROUPS) expect(GROUP_NAMES[group](), group).not.toBe('');
    for (const { key } of DRIVELINE_CONTROLS) for (const words of [FIELD_NAMES, FIELD_HELP]) expect(words[key](), key).not.toBe('');
    for (const d of designs) {
      for (const { key } of controlsOf(d)) {
        const options = optionsOf(d, key);
        if (options) for (const names = options.map((o) => optionName(key, o)); names.length; ) expect(names.pop(), key).toBeTruthy();
        else if (key !== 'donor' && !isFlag(key)) expect(numberText(d, key as NumberKey), key).toMatch(/\d|немає/);
        for (const value of triesOf(d, key)) expect(tryText(d, key, value), key).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('give two options of one control two names', () => {
    for (const d of designs) for (const { key } of controlsOf(d)) {
      const names = (optionsOf(d, key) ?? []).map((o) => optionName(key, o));
      expect(new Set(names).size, `${key}: ${names.join()}`).toBe(names.length);
    }
  });

  it('name every donor and every starting design once, with a note', () => {
    const names = DRIVELINE_PRESETS.map(presetName);
    expect(new Set(names).size).toBe(names.length);
    for (const p of DRIVELINE_PRESETS) expect(presetNote(p), p.id).not.toBe('');
    // Three cars as made go by their drive among the starting designs, and by their names among the donors.
    const byDrive = { 'audi-q5-8r': 'Audi Q5 2008', 'audi-q5-fy': 'Як в Audi Q5 ultra', 'porsche-macan-95b': 'Як у Porsche Macan' } as Record<string, string>;
    for (const id of DONOR_IDS) expect(names).toContain(byDrive[id] ?? optionName('donor', id));
  });

  it('say in one sentence what turning the engine did', () => {
    const note = (id: string, axis: 'transverse' | 'longitudinal'): string => turnNote(factoryDesign(id), turnEngine(factoryDesign(id), axis));
    expect(note('bmw-m3-e30', 'transverse')).toContain('тепер тягнуть вони');
    expect(note('porsche-macan-95b', 'transverse')).toContain('головною стала передня вісь');
    expect(note('audi-q5-fy', 'transverse')).toContain(optionName('donor', 'toyota-gr-yaris'));
    expect(note('toyota-gr-yaris', 'longitudinal')).toMatch(/^Уздовж/);
    const yaris = factoryDesign('toyota-gr-yaris');
    expect(turnNote(turnEngine(yaris, 'longitudinal'), yaris, true)).toContain('знову');
  });

  it('call one field by what the chosen unit does with it: a clutch carries the drive of its wheel, a superposition a difference', () => {
    const c4 = factoryDesign('porsche-911-carrera-4-992');
    const twin = editDesign(factoryDesign('ford-focus-rs-mk3'), { deviceR: 'twin-clutch' });
    const stages = editDesign(c4, { deviceR: 'superposition' });
    expect(stages.deviceR).toBe('superposition');
    expect(fieldName(twin, 'clutchNmR')).toBe(FIELD_NAMES.clutchNmR());
    expect(fieldName(stages, 'clutchNmR')).not.toBe(fieldName(twin, 'clutchNmR'));
    expect(fieldHelp(stages, 'clutchNmR')).not.toBe(fieldHelp(twin, 'clutchNmR'));
    expect(fieldName(stages, 'hub')).toBe(FIELD_NAMES.hub());
  });

  it('say of the centre clutch what the figures and the run do with it', () => {
    const d = editDesign(factoryDesign('porsche-911-carrera-t-992'), { driven: 'both', cls: 'permanent', centreLock: false, centreClutchNm: NewtonMetres(500) });
    expect(runNote(d, 'launch', 50)).toContain('замкнена');
    expect(runNote(d, 'circle', 50)).toContain('розімкнена');
  });

  it('say every finding of any design, and the split, in whole sentences', () => {
    const seen = new Set<string>();
    for (const d of designs) {
      const p = perfOf(d);
      for (const f of diagnoseDriveline(p)) {
        seen.add(f.code);
        expect(findingHtml(f), f.code).not.toMatch(/undefined|NaN|\{\w+\}/);
      }
      expect(splitHtml(p)).not.toMatch(/undefined|NaN|\{\w+\}/);
      expect(splitHtml(p) === '').toBe(d.driven !== 'both');
    }
    // The random designs reach most of what the model can say.
    expect(seen.size).toBeGreaterThan(8);
  }, 60_000);

  it('call a centre differential’s lock by its name, not the driver’s dog', () => {
    const said = (id: string): string => diagnoseDriveline(evaluateDriveline(presetById(id)!.design())).map(findingHtml).join('');
    expect(said('luaz-969m')).toContain('постав міжосьовий диференціал');
    expect(said('luaz-full-time')).toContain('Замикай міжосьовий');
    expect(said('luaz-full-time')).not.toContain('постав міжосьовий диференціал');
  });
});

describe('The split of a drive in words', () => {
  it('is two parts of a hundred, at a half of a per cent too, here and in the car builder', () => {
    for (const centreSplit of [0.325, 0.5, 0.525]) {
      const design = { ...presetById('civic-awd-30-70')!.design(), centreSplit };
      for (const words of [driveText(design), drivelineName({ design })]) {
        const [, front, rear] = /(\d+):(\d+)/.exec(words)!;
        expect(Number(front) + Number(rear), words).toBe(100);
      }
    }
  });
});

describe('The panel of the drivetrain designer', () => {
  it('no control is dead: each moves a figure the visitor can read, or says why not', () => {
    const now = (d: DrivelineDesign) => shownMetrics(perfOf(d), SITE_S);
    for (const { key, only } of DRIVELINE_CONTROLS) {
      if (key === 'donor') continue;
      const shown = designs.filter((d) => controlsOf(d).some((c) => c.key === key));
      expect(shown.length, `${key} is never shown`).toBeGreaterThan(0);
      const moves = shown.some((d) => triesOf(d, key).some((value) => readChanges(now(d), shownMetrics(evaluateDriveline(editDesign(d, { [key]: value }), { siteTo100S: SITE_S }), SITE_S)).length > 0));
      expect(moves, key).toBe(!only);
    }
  }, 120_000);

  it('every step of a slider lands on another design, and its ends are within reach', () => {
    for (const d of presets) {
      for (const { key } of controlsOf(d)) {
        if (key === 'donor' || isFlag(key) || optionsOf(d, key)) continue;
        const n = key as NumberKey;
        const { min, max } = rangeOf(d, n);
        const step = stepOf(d, n);
        expect(step, key).toBeGreaterThan(0);
        if (max - min < step) continue;
        const value = d[n] + step <= max ? d[n] + step : d[n] - step;
        expect(editDesign(d, { [n]: value })[n], `${d.donor} ${key}`).toBeCloseTo(value, 6);
        for (const end of [min, max]) expect(resolveDriveline({ ...d, [n]: end })[n], `${d.donor} ${key}`).toBeCloseTo(end, 6);
      }
    }
  });

  it('shows no change the figures do not show', () => {
    const before = shownMetrics(perfOf(presets[0]!), SITE_S);
    expect(readChanges(before, before)).toEqual([]);
    const hair = before.map((m) => (m.id === 'gas' ? { ...m, value: m.value * 1.001 } : m));
    expect(readChanges(before, hair)).toEqual([]);
    expect(changeTone({ id: 'dry100', from: 6, to: 5 })).toBe('better');
    expect(changeTone({ id: 'mass', from: 1500, to: 1600 })).toBe('worse');
    expect(changeTone({ id: 'gas', from: 1, to: 2 })).toBeNull();
    expect(effectsHtml(readChanges(before, before.map((m) => (m.id === 'mass' ? { ...m, value: m.value + 100 } : m))))).toContain('data-tone="worse"');
  });
});

describe('The figures of the drivetrain designer', () => {
  it('hold the site’s 0–100 back until it is known, and then show it for the car as made', () => {
    const d = factoryDesign('bmw-m3-e30');
    expect(shownMetrics(evaluateDriveline(d), undefined).some((m) => m.id === 'dry100')).toBe(false);
    const p = evaluateDriveline(d, { siteTo100S: Seconds(7.5) });
    expect(shownMetrics(p, Seconds(7.5)).find((m) => m.id === 'dry100')!.value).toBe(7.5);
    expect(tableHtml(shownMetrics(p, Seconds(7.5)), null, '', 'ice', false)).toContain('7,5');
    expect(tableHtml(shownMetrics(p, undefined), null, '', 'ice', true)).toContain('…');
  });

  it('have a name and a unit each, and a row wherever the design or the compared one has the figure', () => {
    for (const id of DRIVE_METRICS) expect(METRICS[id].name, id).not.toBe('');
    const made = shownMetrics(perfOf(factoryDesign('civic-type-r-fk8')), SITE_S);
    const four = shownMetrics(perfOf(presetById('civic-awd-30-70')!.design()), SITE_S);
    const rows = figureRows(four, made);
    expect(rows.length).toBeGreaterThanOrEqual(Math.max(four.length, made.length));
    expect(rows.find((r) => r.id === 'mass')).toMatchObject({ moved: true });
    for (const r of rows) expect(r.now ?? r.was, r.id).toMatch(/\d/);
  });

  it('stand under the page’s name with the verdict', () => {
    for (const d of designs) {
      const { title, sub, figures } = designerTitle({ perf: perfOf(d), site: SITE_S, worst: null });
      expect(title).toBe('Конструктор приводу');
      expect(figures!.length).toBeGreaterThan(1);
      // A design without a remark is green, as in the other designers; a mere note has no colour.
      expect(figures!.at(-1)!.tone).toBe('ok');
      expect(designerTitle({ perf: perfOf(d), site: SITE_S, worst: 'note' }).figures!.at(-1)!.tone).toBeUndefined();
      expect(`${sub} ${figures!.map((f) => f.value).join(' ')}`).not.toMatch(/undefined|NaN|\{\w+\}/);
    }
  });

  it('says why nothing puts the drive into a car where the car builder has no such car', () => {
    const perf = perfOf(presetById('civic-awd-30-70')!.design());
    expect(designerTitle({ perf, site: SITE_S, worst: null }).sub).not.toContain('у конструкторі авто поки немає');
    expect(designerTitle({ perf, site: SITE_S, worst: null, homeless: true }).sub).toContain('у конструкторі авто поки немає');
  });
});

describe('The address of the drivetrain designer', () => {
  it('brings every design back, and a starting one by its name', () => {
    for (const d of designs) {
      const route = parseRoute(formatRoute({ section: 'drivetrains', page: 'designer', path: [...driveDesignerRoute(d).path], query: {} }));
      expect(route).toMatchObject({ section: 'drivetrains', page: 'designer' });
      expect(designFromPath(route.path)).toEqual(d);
    }
    for (const p of DRIVELINE_PRESETS) expect(designFromPath(['from', p.id])).toEqual(p.design());
  });

  it('is null where nobody can read a design', () => {
    for (const path of [[], ['from'], ['from', 'nothing'], ['%%%']]) expect(designFromPath(path), path.join('/')).toBeNull();
  });

  it('leads to two cars side by side from a car as made alone, once the site has that page', () => {
    const known = parseRoute('#/drivetrains/pair/audi-q5-fy/porsche-macan-95b').page === 'pair';
    const href = pairHref(factoryDesign('audi-q5-fy'));
    expect(href).toBe(known ? '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b' : null);
    expect(pairHref(editDesign(factoryDesign('audi-q5-fy'), { couplingNm: NewtonMetres(900) }))).toBeNull();
    expect(pairHref(factoryDesign('tesla-model-3-lr-awd'))).toBeNull();
  });

  it('is offered by the section on the car it shows', () => {
    const { designerHref } = DRIVETRAIN_CATALOGUE;
    const to = (hash: string) => designerHref!(parseRoute(hash));
    expect(to('#/drivetrains/mr')).toBe('#/drivetrains/designer/from/porsche-718-cayman-gt4');
    expect(to('#/drivetrains/designer')).toBeNull();
    for (const hash of ['#/drivetrains', '#/drivetrains?c=bmw-m3-e30', '#/drivetrains/fwd', '#/drivetrains/fr', '#/drivetrains/rr']) {
      const { path } = parseRoute(to(hash)!);
      if (path.length) expect(designFromPath(path), hash).not.toBeNull();
    }
  });
});

describe('A run of the drivetrain designer', () => {
  it('is asked for with the design itself, on a circle the donor can hold', () => {
    const d = presetById('gt4-fwd')!.design();
    expect(runRequest(d, 'launch', 'snow')).toMatchObject({ car: d.donor, lane: 'own', design: encodeDriveline(d), surfaceMu: [0.3, 0.3, 0.3, 0.3] });
    expect(circleKmh(d.donor, 'dry')).toBe(50);
    expect(circleKmh('luaz-969m', 'dry')).toBe(30);
    expect(runRequest(factoryDesign('luaz-969m'), 'circle', 'dry').run).toMatchObject({ kind: 'circle', speedKmh: 30 });
    for (const run of DESIGN_RUNS) for (const words of [RUN_NAMES[run](), RUN_NOTES[run](50)]) expect(words).not.toBe('');
    for (const words of Object.values(PROBLEMS)) expect(words()).not.toBe('');
    expect(runNote(presetById('luaz-full-time')!.design(), 'launch', 50)).toContain('Блокування міжосьового вимкнено');
    expect(runNote(factoryDesign('luaz-969m'), 'launch', 50)).toBe(RUN_NOTES.launch(50));
  });

  it('says only how much sooner or later than the car as made it gets there', () => {
    const run = (to100KmhS: number | null, more: Partial<K2Record> = {}): K2Record => ({ to100KmhS, overturned: false, spun: false, steady: true, ...more }) as K2Record;
    expect(outcomeText('launch', run(5.2), null, 50)).toBe('');
    const later = outcomeText('launch', run(8), run(5), 50);
    expect(later).toContain('+3,0 с');
    expect(later).not.toContain('8,0');
    expect(outcomeText('launch', run(5), run(5), 50)).toContain('нарівні');
    expect(outcomeText('launch', run(null), run(5), 50)).toContain('не розігналося');
    expect(outcomeText('launch', run(5, { overturned: true }), run(5), 50)).toContain('перекинулося');
    expect(outcomeText('launch', run(null, { spun: true }), run(5), 50)).toContain('розвернуло');
    expect(outcomeText('launch', run(5), run(null, { spun: true }), 50)).toContain('цей тримає');
    expect(outcomeText('circle', run(null, { steady: false }), null, 30)).toContain('30 км/год');
    expect(outcomeText('circle', run(null, { spun: true }), null, 50)).toContain('розвернуло');
    expect(outcomeText('circle', run(null), run(null, { spun: true }), 50)).toContain('цей тримає');
  });

  it('leaves the chart empty past the end of a shorter run', () => {
    const r = { samples: 0 } as K2Record;
    expect([...chartValues('launch', r, 3)].every(Number.isNaN)).toBe(true);
  });
});

describe('English of the drivetrain designer', () => {
  it('reads without a word of Ukrainian', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      const { withDictionaries } = await import('../src/i18n/dictionaries.ts');
      const host = readFileSync('src/ui/drivetrains/host.ts', 'utf8');
      const names = [...host.match(/designer: \(\) =>\s*withDictionaries\(\[([^\]]*)\]/)![1]!.matchAll(/'([\w-]+)'/g)].map((m) => m[1]!) as Parameters<typeof withDictionaries>[0];
      expect(names).toContain('drivetrains-designer');
      const [words, results, title] = await withDictionaries(['drivetrains', ...names], () => Promise.all([import('../src/ui/drivetrains/designer/words.ts'), import('../src/ui/drivetrains/designer/results.ts'), import('../src/ui/drivetrains/designer/title.ts')]));
      expect([words.metricText('ice', 7), words.valueText('centreSplit', 0.52), words.metricText('gas', 1.1)]).toEqual(['7%', '52%', '1.1°']);
      const texts: string[] = [];
      for (const { key } of DRIVELINE_CONTROLS) texts.push(words.FIELD_NAMES[key](), words.FIELD_HELP[key]());
      for (const id of DRIVE_METRICS) texts.push(words.metricText(id, 1.5), words.METRICS[id].name, words.METRIC_NOTES[id]?.() ?? '');
      for (const p of DRIVELINE_PRESETS) texts.push(words.presetName(p), words.presetNote(p));
      for (const d of designs) {
        texts.push(...diagnoseDriveline(perfOf(d)).map(results.findingHtml), results.splitHtml(perfOf(d)), title.designerTitle({ perf: perfOf(d), site: SITE_S, worst: null }).sub ?? '');
        for (const { key } of controlsOf(d)) texts.push(...(optionsOf(d, key) ?? []).map((o) => words.optionName(key, o)));
      }
      for (const text of texts) expect(text).not.toMatch(/[Ѐ-ӿ]/);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  }, 60_000);
});
