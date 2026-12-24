// The brakes in the panel 'Setup' of the types' pages (stage B8b, src/ui/brakes/page-brakes.ts, brakes-panel.ts): every row a
// scene offers moves what that scene shows, on every page; the address carries the brakes and the remembered A and brings
// back the same; a foreign link asks for nothing the page cannot build; and a set the car came with is one tap away.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { isNumericKey, choicesOf, paramRange } from '../src/brake-designer/constraints.ts';
import { controlsFor } from '../src/brake-designer/controls.ts';
import { sameDesign, type BrakeDesign, type DesignKey } from '../src/brake-designer/design.ts';
import { brakesToSpec } from '../src/brake-designer/to-spec.ts';
import { lockPoints } from '../src/brakes/balance.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { newPedalState, PedalChain } from '../src/brakes/press.ts';
import { noFaults } from '../src/brakes/hydraulics.ts';
import { Kmh, M, N } from '../src/brakes/units.ts';
import { blendRunOf } from '../src/data/brake-blend.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import type { EspRecord } from '../src/brakes/runs/esp-record.ts';
import { espSceneRunOf } from '../src/data/brake-esp-scene.ts';
import { heatRunOf } from '../src/data/brake-heat.ts';
import { BRAKE_PAGE_IDS, type BrakePageId } from '../src/data/brake-links.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { brakePage, type BrakeSceneId } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { AbsScene } from '../src/ui/brakes/abs-scene.ts';
import { absFactory, absStop } from '../src/ui/brakes/abs-setup.ts';
import { BalanceScene } from '../src/ui/brakes/balance-scene.ts';
import { changesText, optionText, valueText } from '../src/ui/brakes/brakes-panel.ts';
import { comparedHtml } from '../src/ui/brakes/compare.ts';
import { fieldName } from '../src/ui/brakes/designer/words.ts';
import { HeatScene } from '../src/ui/brakes/heat-scene.ts';
import { factoryHeat, heatRequest, type HeatPage } from '../src/ui/brakes/heat-setup.ts';
import {
  aQuery, asMadeQuery, BY_WIRE_OPTION, brakesB, brakesFromQuery, brakesOn, brakesPatch, comparedB, editOnPage, elsewhere, forgottenB, isAsMade, optionOf, pageBase, pageOptions, rememberedB,
  rememberedIn, sceneControls, withOption, type Query,
} from '../src/ui/brakes/page-brakes.ts';
import { PressScene } from '../src/ui/brakes/press-scene.ts';
import { factoryPress, writeFaults } from '../src/ui/brakes/press-setup.ts';
import { Rebuild } from '../src/ui/brakes/rebuild.ts';
import { RegenScene } from '../src/ui/brakes/regen-scene.ts';
import { footN } from '../src/ui/brakes/regen-figures.ts';
import { factoryRegen, regenRequest } from '../src/ui/brakes/regen-setup.ts';
import { scenesHere } from '../src/ui/brakes/section.ts';
import { ServoScene } from '../src/ui/brakes/servo-scene.ts';
import { servoFactory, clampServo, servoResult, servoRig } from '../src/ui/brakes/servo-setup.ts';
import { readChanges, writeB } from '../src/ui/brakes/changes.ts';
import { editPage, pageShare, SHARE_RANGE, shareRange, splitOf, withPageShare } from '../src/ui/brakes/setup.ts';
import { EspScene } from '../src/ui/brakes/esp-scene.ts';
import { espFactory, espRequest } from '../src/ui/brakes/esp-setup.ts';
import { SplitScene } from '../src/ui/brakes/split-scene.ts';
import { splitFactory, splitRequest } from '../src/ui/brakes/split-setup.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';

vi.setConfig({ testTimeout: 240_000 });

const pageOf = (id: BrakePageId) => {
  const page = brakePage(id)!;
  const body = carBodyById(page.car)!;
  const radii = tyreRadiiM(body);
  return { id, page, balance: page.balance!, body, car: brakeCarOf(body), radii: { front: M(radii.front), rear: M(radii.rear) } };
};
type Page = ReturnType<typeof pageOf>;

/** The figures a scene shows of the page's car with these brakes, in the scene's own run, a short one where there is a choice. */
const FIGURES: Readonly<Record<BrakeSceneId, (p: Page, d: BrakeDesign) => unknown>> = {
  balance: ({ balance, body, car }, brakes) => {
    const split = splitOf({ brakes }, balance);
    return [split, lockPoints(car, split, tyreGrip(body, balance.tyre, 'dry'), 1.8)];
  },
  press: ({ car, radii, balance, body, page }, brakes) => {
    const chain = new PedalChain(brakesToSpec(brakes), { ...car, radii, mu: tyreGrip(body, balance.tyre, 'dry').mu });
    // How the circuits go is seen once one of them is broken, and what is behind a pedal by wire once its pump has failed:
    // the buttons for both stand beside.
    // A light foot and a heavy one: a booster gives its gain up to its knee.
    return ([['none', 120, false], ['none', 400, false], ['first', 400, false], ['none', 400, true]] as const).map(([broken, foot, boosterFailed]) => {
      const { askedG, line, torqueNm } = chain.solve(N(foot), writeFaults({ ...factoryPress(page.car), brakes, broken, boosterFailed }, noFaults()), newPedalState());
      return [askedG, line.pedalTravelM, ...torqueNm];
    });
  },
  heat: ({ page, body, balance }, brakes) => {
    const heat: HeatPage = { car: page.car, tyre: balance.tyre, laps: page.id === 'fixed', geared: 'engine' in body, vmaxKmh: body.published.vmaxKmh };
    const request = heatRequest({ ...factoryHeat(heat), brakes }, heat);
    const { result } = heatRunOf({ ...request, run: { kind: 'stops', stops: 3 } }).finish();
    // The boiling point is a line of the scene's chart and card.
    return [result, brakesToSpec(brakes).fluid];
  },
  abs: ({ page, balance }, brakes) => stopRunOf(absStop({ ...absFactory(page.car, balance.tyre), brakes })).finish().result,
  'mu-split': ({ page, balance }, brakes) => stopRunOf(splitRequest({ ...splitFactory(page.car, balance.tyre), brakes })).finish().result,
  servo: ({ page, car, radii }, brakes) => {
    const other = brakesOf('bmw-m3-e30')!.spec;
    const setup = clampServo({ brakes }, servoFactory(page.car, servoRig(pageBase(page.car), other)));
    const { now, pushN, hold } = servoResult(servoRig(brakes, other), setup, car, 0.9, radii.rear);
    return [now, pushN, hold];
  },
  regen: ({ page }, brakes) => {
    const record = blendRunOf({ ...regenRequest({ ...factoryRegen(page.car), brakes, scheme: brakes.booster === 'by-wire' ? 'by-wire' : 'accelerator' }), fromKmh: Kmh(60) }).finish();
    // A booster of another strength leaves the stop as it is and changes the foot.
    return [record.result, footN(record)];
  },
  esp: ({ page, body }, brakes) => {
    const run = espSceneRunOf(espRequest({ ...espFactory(page.id, page.car, page.balance?.tyre ?? body.tyre.id), brakes }));
    while (!run.advance(1000));
    return (run.finish() as EspRecord).result;
  },
};

/** Another value of a control: the farther end of its range, or another choice. */
function moved(d: BrakeDesign, key: DesignKey): BrakeDesign[DesignKey] {
  if (isNumericKey(key)) {
    const { min, max } = paramRange(d, key);
    return d[key] - min > max - d[key] ? min : max;
  }
  return typeof d[key] === 'boolean' ? !d[key] : choicesOf(d, key).find((v) => v !== d[key])! as BrakeDesign[DesignKey];
}

const SCENES = BRAKE_PAGE_IDS.flatMap((id) => scenesHere(id).map((scene) => [id, scene] as const));

describe.each(SCENES)('the brakes in the panel of %s, the scene %s', (id, scene) => {
  const p = pageOf(id);
  const base = pageBase(p.page.car);
  // A valve has a pressure to set once it is there, and the other pedal has settings of its own.
  const bases = [base, ...pageOptions(p.page.car).map((option) => withOption(base, option)), ...(sceneControls(scene, base).some((c) => c.key === 'limiter') && !base.limiter ? [editPage(base, 'limiter', true, p.balance)] : [])];

  it('has no dead row', () => {
    const tried = new Set<string>();
    for (const d of bases) {
      const own = JSON.stringify(FIGURES[scene](p, d));
      for (const { key } of sceneControls(scene, d)) {
        if (tried.has(key)) continue;
        tried.add(key);
        const other = editPage(d, key, moved(d, key), p.balance);
        expect(sameDesign(other, d), key).toBe(false);
        expect(JSON.stringify(FIGURES[scene](p, other)), key).not.toBe(own);
      }
    }
    expect(tried.size).toBeGreaterThan(0);
  });

  it('offers only what brakes of its type have', () => {
    const has = new Set(controlsFor(base).map((c) => c.key));
    for (const { key } of sceneControls(scene, base)) expect(has, key).toContain(key);
    const kinds = sceneControls(scene, base).map((c) => c.key);
    expect(kinds).not.toContain('brakeF');
    expect(kinds).not.toContain('brakeR');
    // Ducts blow on a disc: a closed drum has nothing for them.
    if (base.brakeF === 'drum' && base.brakeR === 'drum') expect(kinds).not.toContain('ducts');
    if (base.brakeF === 'disc') expect(kinds.filter((key) => /^(drumMm|shoes|lining|cylinderMm|pivotMm)F$/.test(key))).toEqual([]);
    if (base.brakeR === 'drum') expect(kinds.filter((key) => /^(outerMm|calliper|pad|vanes|face|material|thicknessMm)R$/.test(key))).toEqual([]);
  });
});

describe('the car as made', () => {
  it.each(BRAKE_PAGE_IDS)('of %s is the record itself, whose address says nothing of its brakes', (id) => {
    const { page } = pageOf(id);
    const base = pageBase(page.car);
    expect(brakesToSpec(base)).toEqual(brakesOf(page.car)!.spec);
    expect(brakesPatch(base)).toEqual({});
    expect(brakesB(base, undefined)).toBeNull();
    expect(isAsMade({})).toBe(true);
    expect(changesText(base)).toBe('');
  });
});

describe('the address', () => {
  it.each(SCENES)('of %s brings back whatever a row of %s made, beside the scenes’ fields', (id, scene) => {
    const { page, balance } = pageOf(id);
    const base = pageBase(page.car);
    for (const { key } of sceneControls(scene, base)) {
      const d = editPage(base, key, moved(base, key), balance);
      const b = brakesB(d, writeB(undefined, { bootKg: 100, servo: { mu: 0.3 } })!)!;
      expect(sameDesign(brakesFromQuery({ b }, page.car), d), key).toBe(true);
      expect(readChanges(b)).toMatchObject({ bootKg: 100, servo: { mu: 0.3 } });
      expect(readChanges(brakesB(base, b)!)).toEqual({ bootKg: 100, servo: { mu: 0.3 } });
      expect(changesText(d), key).not.toMatch(/undefined|NaN|\{\w+\}/);
      expect(valueText(d, key)).toBeTruthy();
    }
  });

  it.each(BRAKE_PAGE_IDS)('of %s takes from a foreign code only what the page can build', (id) => {
    const { car } = pageOf(id).page;
    const base = pageBase(car);
    for (const junk of [null, 7, 'brakes', [], {}, { padF: 'cheese', outerMmF: 'wide', circuits: 3, abs: 'yes', nothing: 1 }]) expect(brakesOn(car, junk), JSON.stringify(junk)).toBe(base);
    const wild = brakesOn(car, { car: 'nobody', brakeF: 'drum', brakeR: 'disc', outerMmF: 1e9, boreMmF: -5, cylinderMmR: 1e6, limiterBar: Number.NaN, waterPct: 400 });
    expect([wild.car, wild.brakeF, wild.brakeR]).toEqual([car, base.brakeF, base.brakeR]);
    for (const key of ['outerMmF', 'boreMmF', 'waterPct'] as const) {
      const { min, max } = paramRange(wild, key);
      expect(wild[key], key).toBeGreaterThanOrEqual(min);
      expect(wild[key], key).toBeLessThanOrEqual(max);
    }
    expect(sameDesign(brakesOn(car, { ...wild }), wild)).toBe(true);
    for (const b of ['', '%%%', 'bnVsbA', 'WzFd']) expect(brakesFromQuery({ b }, car)).toBe(base);
  });
});

describe('A', () => {
  const car = 'porsche-718-cayman-gt4';
  const raced = brakesOn(car, { ...pageBase(car), padF: 'race' });
  const set = (query: Query, b: string | null): Query => {
    const { b: _b, ...rest } = query;
    return b ? { ...rest, b } : rest;
  };
  const start: Query = { b: brakesB(raced, writeB(undefined, { bootKg: 150, run: 'laps', servo: { mu: 0.3 } })!)!, t: 'slick', g: 'wet', s: 'heat' };

  it('is the car with its load and its tyres, on the road and the run of the page', () => {
    expect(aQuery(start)).toBeNull();
    const kept = set(start, rememberedB(start));
    expect(rememberedIn(kept)).toEqual({ has: true, compared: true });
    expect(sameDesign(brakesFromQuery(kept, car), raced)).toBe(true);
    // The visitor goes on: other brakes, another road and run, no load, other tyres.
    const now: Query = { ...set(kept, brakesB(pageBase(car), writeB(kept.b, { run: 'descent', bootKg: undefined })!)), g: 'dry', t: 'semi' };
    const a = aQuery(now)!;
    expect(sameDesign(brakesFromQuery(a, car), raced)).toBe(true);
    expect(readChanges(a.b)).toEqual({ brakes: { padF: 'race' }, bootKg: 150, run: 'descent', servo: { mu: 0.3 } });
    expect([a.t, a.g, a.s]).toEqual(['slick', 'dry', 'heat']);
  });

  it('is put away and shown again, and forgotten', () => {
    const kept = set(start, rememberedB(start));
    const away = set(kept, comparedB(kept, false));
    expect(rememberedIn(away)).toEqual({ has: true, compared: false });
    expect(aQuery(away)).toBeNull();
    expect(set(away, comparedB(away, true))).toEqual(kept);
    expect(set(kept, forgottenB(kept))).toEqual(start);
  });

  it('is the car as made when nothing was remembered', () => {
    const now = set(start, comparedB(start, true));
    const a = aQuery(now)!;
    expect(brakesFromQuery(a, car)).toBe(pageBase(car));
    expect(a.t).toBeUndefined();
    expect(readChanges(a.b)).toEqual({ run: 'laps', servo: { mu: 0.3 } });
  });

  it('stays when the car goes back as made, with the run', () => {
    const kept = set(start, rememberedB(start));
    const { b, t } = asMadeQuery(kept);
    const made = set({ s: 'heat', g: 'wet' }, b);
    expect(t).toBeNull();
    expect(isAsMade(made)).toBe(true);
    expect(isAsMade(kept)).toBe(false);
    expect(readChanges(made.b)).toMatchObject({ run: 'laps', a: { bootKg: 150, t: 'slick' } });
  });

  it('is taken from a foreign link by the same rules', () => {
    const b = writeB(undefined, { a: { brakes: { padF: 'cheese' }, run: 'laps', flatKmh: 300, bootKg: 100, t: 7 } })!;
    const a = aQuery({ b })!;
    expect(brakesFromQuery(a, car)).toBe(pageBase(car));
    // What belongs to the run cannot come in with it.
    expect(readChanges(a.b)).toEqual({ brakes: { padF: 'cheese' }, bootKg: 100 });
    expect(a.t).toBeUndefined();
    for (const junk of [[], 5, 'a', null]) expect(aQuery({ b: writeB(undefined, { a: junk })! })).toBeNull();
  });

  it('marks in its table the figures that differ', () => {
    const html = comparedHtml([{ label: 'x', a: '1', now: '1' }, { label: 'y', a: '1', now: '2' }]);
    expect(html.match(/class="changed"/g)).toHaveLength(1);
  });
});

describe('the sets a car came with', () => {
  it('are the discs of the GT4 and the pedal of the Tesla, and no choice elsewhere', () => {
    const names = (id: BrakePageId): string[] => pageOptions(pageOf(id).page.car).map(optionText);
    expect(names('fixed')).toEqual(['Кераміка PCCB', 'Чавун']);
    expect(names('blended')).toEqual(['Через гідравліку', 'За проводом']);
    expect([names('floating'), names('drum')]).toEqual([[], []]);
  });

  it('go on at one tap to the record’s own option, back again, and leave the rest of the car alone', () => {
    const { car } = pageOf('fixed').page;
    const base = pageBase(car);
    const [own, iron] = pageOptions(car);
    const { options } = brakesOf(car)!;
    const worn = withOption(base, iron!);
    expect(brakesToSpec(worn)).toEqual(options.find((o) => o.id === iron!.id)!.spec);
    expect(optionOf(worn)?.id).toBe('iron');
    expect(withOption(worn, own!)).toBe(base);
    const wet = editOnPage(base, 'waterPct', 3);
    expect(withOption(wet, iron!).waterPct).toBe(3);
    expect(optionOf(editOnPage(base, 'outerMmF', base.outerMmF - 20))).toBeUndefined();
  });

  it('are told by their name, and what was changed besides by its own', () => {
    const { car } = pageOf('fixed').page;
    const worn = withOption(pageBase(car), pageOptions(car).find((o) => o.id === 'iron')!);
    expect(changesText(worn)).toBe('Чавун');
    expect(changesText(editOnPage(worn, 'waterPct', 3))).toMatch(/^Чавун; Води в рідині: 3,0/);
    // Once one of its own fields is another, it is that set no more.
    expect(changesText(editOnPage(worn, 'thicknessMmF', 30))).not.toMatch(/Чавун;/);
  });

  it('by wire ask with the pressure the page of the motors tells of', () => {
    const { car } = pageOf('blended').page;
    const wire = withOption(pageBase(car), pageOptions(car).find((o) => o.id === BY_WIRE_OPTION)!);
    expect(brakesToSpec(wire).booster.kind).toBe('by-wire');
    expect(sameDesign(editOnPage(pageBase(car), 'booster', 'by-wire'), wire)).toBe(true);
  });
});

describe('the share on the slider', () => {
  it.each(BRAKE_PAGE_IDS)('of %s goes where it is put within its ends, by pistons that can be built', (id) => {
    const { balance, page } = pageOf(id);
    const base = pageBase(page.car);
    const { min, max } = shareRange(base, balance);
    expect(min).toBeGreaterThanOrEqual(SHARE_RANGE.min);
    expect(max).toBeLessThanOrEqual(SHARE_RANGE.max);
    expect(min).toBeLessThan(balance.frontForceShare);
    expect(max).toBeGreaterThan(balance.frontForceShare);
    for (const part of [0.1, 0.5, 0.9]) {
      const share = min + part * (max - min);
      const d = withPageShare(base, balance, share);
      expect(pageShare(d, balance)).toBeCloseTo(share, 2);
      expect(sameDesign(brakesFromQuery({ b: brakesB(d, undefined) ?? '' }, page.car), d)).toBe(true);
    }
  });
});

describe('what another scene says nothing of', () => {
  it('is named with a scene that does', () => {
    const { car } = pageOf('fixed').page;
    const d = editOnPage(pageBase(car), 'ducts', !pageBase(car).ducts);
    expect(elsewhere(d, 'balance', scenesHere('fixed'))).toEqual([{ key: 'ducts', scene: 'heat' }]);
    expect(elsewhere(d, 'heat', scenesHere('fixed'))).toEqual([]);
  });
});

describe('the model under a slider', () => {
  it('waits for the slider to rest, and is not built for a step already left', () => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
    try {
      const rebuild = new Rebuild();
      const built: string[] = [];
      const want = (key: string, atOnce = false): void => rebuild.want(key, () => built.push(key), atOnce);
      // The first has nothing to stand in for it.
      want('a');
      expect(built).toEqual(['a']);
      for (const key of ['b', 'c', 'd']) {
        want(key);
        vi.advanceTimersByTime(50);
      }
      expect(built).toEqual(['a']);
      vi.advanceTimersByTime(1000);
      expect(built).toEqual(['a', 'd']);
      // Back to what stands: nothing is built for the step between.
      want('e');
      want('d');
      vi.advanceTimersByTime(1000);
      expect(built).toEqual(['a', 'd']);
      want('f', true);
      want('g');
      rebuild.forget();
      vi.advanceTimersByTime(1000);
      expect(built).toEqual(['a', 'd', 'f']);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('the frame of the panel', () => {
  const source = readFileSync(new URL('../src/ui/brakes/section.ts', import.meta.url), 'utf8');

  it('has the brakes once, under the tab of the settings and above what the scenes add', () => {
    const body = /<div class="panel-scroll" id="brk-setup" data-panel-tab="settings"[^>]*>(.*)/.exec(source)?.[1] ?? '';
    expect(body.startsWith('<div id="brk-brakes"></div>')).toBe(true);
    expect(source.match(/id="brk-brakes"/g)).toHaveLength(1);
    expect(source).toContain('id="brk-about" data-panel-tab="about"');
  });

  it('gets from the scenes no control of the brakes a second time', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    const scenes = [new BalanceScene(), new PressScene(), new ServoScene(), new HeatScene(), new AbsScene(), new SplitScene(), new RegenScene(), new EspScene()];
    vi.unstubAllGlobals();
    const rows = new Set(BRAKE_PAGE_IDS.flatMap((id) => controlsFor(pageBase(pageOf(id).page.car)).map((c) => fieldName(c.key))));
    for (const scene of scenes) {
      const html = scene.panel();
      const words = html.split(/<[^>]*>/).map((w) => w.trim());
      expect(words.filter((w) => rows.has(w))).toEqual([]);
      // What the page does for all of them.
      expect(html).not.toMatch(/Заводські|Запам’ятати як A|Порівняти/);
    }
  });
});
