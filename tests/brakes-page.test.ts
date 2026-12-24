// The brakes section's pages (src/ui/brakes/, src/data/brakes.ts): its addresses, the scenes of each page, the address
// that carries the visitor's changes, and that no control of the panel is dead: each moves a figure or the picture.

import { describe, expect, it } from 'vitest';
import { axleLoads, brakeForces, brakingState, criticalDecelG, idealFrontShare, lockPoints } from '../src/brakes/balance.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { BLENDED_ARTICLE, calmPowerKw } from '../src/data/brake-articles/blended.ts';
import { DRUM_ARTICLE, leadingOverTrailing } from '../src/data/brake-articles/drum.ts';
import { FIXED_ARTICLE } from '../src/data/brake-articles/fixed.ts';
import { FLOATING_ARTICLE } from '../src/data/brake-articles/floating.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, OPEN_BRAKE_PAGES, type BrakePageId } from '../src/data/brake-links.ts';
import { brakeCarOf, ownForceShare } from '../src/data/brake-cars.ts';
import { BRAKE_PAGES, brakePage, scenesOfPage, type BrakeArticle } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { engineById } from '../src/data/engines.ts';
import { formatRoute, parseRoute, QUERY_KEYS } from '../src/shell/routes.ts';
import { pageHasCar, pageShown } from '../src/shell/registry.ts';
import { brakeArticleHtml, brakeSources } from '../src/ui/brakes/article.ts';
import { carPages } from '../src/ui/brakes/article-links.ts';
import { balanceNotesHtml, rearShareAt } from '../src/ui/brakes/balance-notes.ts';
import { BRAKE_CATALOGUE } from '../src/ui/brakes/catalogue.ts';
import { chartLines } from '../src/ui/brakes/balance-chart.ts';
import { brakesB, editOnPage } from '../src/ui/brakes/page-brakes.ts';
import { brakesHref, brakesOfRoute } from '../src/ui/brakes/pages.ts';
import { clampSetup, editPage, factorySetup, loadedCar, pageShare, setupFromQuery, setupQuery, splitOf, withPageShare, type BrakeSetup } from '../src/ui/brakes/setup.ts';
import { tyresOf } from '../src/ui/brakes/tyre-list.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { SURFACE_IDS } from '../src/vehicle/surface.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';

const page = brakePage('fixed')!;
const record = carBodyById(page.car)!;
const car = brakeCarOf(record);
const factory = factorySetup(page.car, page.balance!);
const share = (of: number): BrakeSetup => ({ ...factory, brakes: withPageShare(factory.brakes, page.balance!, of) });
/** The rear held back from that pressure on, as the panel's valve does it. */
const limited = (bar?: number): BrakeSetup => {
  const brakes = editPage(factory.brakes, 'limiter', true, page.balance);
  return { ...factory, brakes: bar === undefined ? brakes : editOnPage(brakes, 'limiterBar', bar) };
};
/** The pedal at the floor in the scene (FULL_PEDAL_G). */
const FLOOR = 1.8;

/** Everything the scene shows for a setup at a pedal, as numbers. */
function shown(setup: BrakeSetup, demandG: number): number[] {
  const c = loadedCar(car, setup);
  const split = splitOf(setup, page.balance!);
  const grip = tyreGrip(record, setup.tyre, setup.surface);
  const points = lockPoints(c, split, grip, FLOOR);
  const { front, rear } = brakeForces(c, split, demandG);
  const s = brakingState(c, split, grip, points, demandG);
  return [criticalDecelG(c, split.frontShare), points.first === 'front' ? 0 : 1, points.bestG, front, rear, s.z, s.frontLoadN, s.rearLoadN, s.frontPeakN, s.rearPeakN];
}

describe('the pages of the brakes', () => {
  it('opens the first page on #/brakes and each open one on its own address', () => {
    expect(brakesOfRoute(parseRoute('#/brakes'))).toBe('fixed');
    for (const id of OPEN_BRAKE_PAGES) {
      const route = parseRoute(brakesHref(id));
      expect(route).toEqual({ section: 'brakes', page: 'catalogue', path: [id], query: {} });
      expect(brakesOfRoute(route)).toBe(id);
      expect(BRAKE_CATALOGUE.locate(route)).toEqual({ item: id });
    }
    expect(brakesOfRoute(parseRoute('#/brakes/no-such-brake'))).toBeNull();
    expect(BRAKE_CATALOGUE.locate(parseRoute('#/drivetrains'))).toBeNull();
  });

  it('keeps every key of a scene in the address', () => {
    const hash = '#/brakes/fixed?s=balance&b=eyJ9&t=slick&g=wet';
    expect(formatRoute(parseRoute(hash))).toBe(hash);
    const scenes = QUERY_KEYS.find((k) => k.key === 's')!.values!.brakes!;
    for (const id of BRAKE_PAGE_IDS) for (const scene of scenesOfPage(id)) expect(scenes, scene).toContain(scene);
    expect(QUERY_KEYS.find((k) => k.key === 'g')!.values!.brakes).toEqual(SURFACE_IDS);
  });

  it('stands every page on a car of the site, and opens each on its own scene', () => {
    for (const p of BRAKE_PAGES) expect(carBodyById(BRAKE_PAGE_CAR[p.id]), p.car).toBeDefined();
    expect(Object.fromEntries(BRAKE_PAGE_IDS.map((id) => [id, scenesOfPage(id)[0]]))).toEqual({ fixed: 'balance', floating: 'press', drum: 'servo', blended: 'press' });
  });

  it('lists every type in the table, a link only to those open', async () => {
    const { cards } = await BRAKE_CATALOGUE.table();
    expect(cards.map((c) => c.id)).toEqual([...BRAKE_PAGE_IDS]);
    expect(cards.filter((c) => c.href !== null).map((c) => c.id)).toEqual([...OPEN_BRAKE_PAGES]);
    expect(cards.map((c) => c.numbers!.map((n) => n.value))).toEqual([
      ['63:37', '1,05 g', 'задня вісь'],
      ['67:33', '0,65 g', 'задня вісь'],
      ['86:14', '0,61 g', 'задня вісь'],
      ['65:35', '0,96 g', 'задня вісь'],
    ]);
    // A drawing of its own on each card.
    expect(new Set(cards.map((c) => c.glyph)).size).toBe(BRAKE_PAGE_IDS.length);
  });

  it('opens all four, each with a split, its own tyres and words about its own car', () => {
    expect([...OPEN_BRAKE_PAGES]).toEqual([...BRAKE_PAGE_IDS]);
    expect(BRAKE_PAGES.map((p) => p.balance!.tyre)).toEqual(['semi', 'classic', 'classic', 'street']);
    const notes = BRAKE_PAGES.map((p) => balanceNotesHtml(p.id, p.balance!, brakeCarOf(carBodyById(p.car)!), carBodyById(p.car)!));
    expect(new Set(notes).size).toBe(4);
    for (const note of notes) expect(note).not.toMatch(/\{\w+\}|NaN|undefined/);
  });
});

describe('the split of the GT4', () => {
  it('is the 991.2 GT3’s ideal one at 1.25 g, and ideal for the GT4 at 1.05 g', () => {
    const { twin, frontForceShare } = page.balance!;
    expect(frontForceShare).toBeCloseTo(0.629, 3);
    expect(idealFrontShare(brakeCarOf(carBodyById(twin!.car)!), twin!.idealAtG)).toBe(frontForceShare);
    expect(criticalDecelG(car, frontForceShare)).toBeCloseTo(1.052, 2);
  });

  it('locks the rear first on the page’s own tyres in the dry, and the front first on every slippery road', () => {
    const first = (setup: BrakeSetup): string | null => lockPoints(car, splitOf(setup, page.balance!), tyreGrip(record, setup.tyre, setup.surface), FLOOR).first;
    expect(first(factory)).toBe('rear');
    for (const surface of SURFACE_IDS.filter((s) => s !== 'dry')) expect(first({ ...factory, surface }), surface).toBe('front');
  });
});

describe('the split of the other pages', () => {
  const at = (id: BrakePageId) => {
    const p = brakePage(id)!;
    const body = carBodyById(p.car)!;
    return { balance: p.balance!, body, car: brakeCarOf(body) };
  };

  it('of the M3 is its pistons’ own: 54² to 38²', () => {
    const { balance, car } = at('floating');
    expect(balance.frontForceShare).toBeCloseTo(54 ** 2 / (54 ** 2 + 38 ** 2), 6);
    expect(criticalDecelG(car, balance.frontForceShare)).toBeCloseTo(0.65, 2);
  });

  it('of the LuAZ leans on its front brakes, and at the limit of its tyres a twentieth of its weight is left at the back', () => {
    const { balance, car, body } = at('drum');
    expect(balance.frontForceShare).toBeGreaterThan(0.8);
    expect(balance.frontForceShare).toBe(ownForceShare('luaz-969m'));
    expect(rearShareAt(car, 0)).toBeCloseTo(0.365, 9);
    // Tyres hold more along the road than the μ of a skidpad, the same as in the stops of the free car.
    const { mu } = tyreGrip(body, balance.tyre, 'dry');
    expect(mu).toBeCloseTo(TYRE_MU.classic * BRAKING_OVER_CORNERING.classic, 6);
    // 1 − f − z·h/L, of its published share, wheelbase and height.
    expect(rearShareAt(car, mu)).toBeCloseTo(0.365 - (mu * car.cgHeightM) / car.wheelbaseM, 6);
    expect(rearShareAt(car, mu)).toBeGreaterThan(0.03);
    expect(rearShareAt(car, mu)).toBeLessThan(0.06);
  });

  it('of the Tesla crosses later than the others’, for its centre of mass is low', () => {
    const { balance, car } = at('blended');
    expect(criticalDecelG(car, balance.frontForceShare)).toBeGreaterThan(0.9);
    expect(rearShareAt(car, 0.8)).toBeGreaterThan(0.35);
  });

  it('offers the car’s own tyres beside the shared ones, and takes them from a link', () => {
    expect(tyresOf('rain')).toEqual(['rain', ...TYRE_IDS]);
    expect(tyresOf('classic')).toEqual(TYRE_IDS);
    expect(tyresOf('semi')).toEqual(TYRE_IDS);
    const { balance } = at('drum');
    const own = factorySetup('luaz-969m', balance);
    expect(clampSetup({ tyre: 'classic' }, { ...own, tyre: 'classic' }).tyre).toBe('classic');
    expect(clampSetup({ tyre: 'street' }, own).tyre).toBe('street');
    expect(clampSetup({ tyre: 'classic' }, factory).tyre).toBe('classic');
    // A page whose car does not wear them does not.
    expect(clampSetup({ tyre: 'rain' }, factory).tyre).toBe('semi');
  });
});

const ARTICLES: Readonly<Record<BrakePageId, BrakeArticle>> = { fixed: FIXED_ARTICLE, floating: FLOATING_ARTICLE, drum: DRUM_ARTICLE, blended: BLENDED_ARTICLE };

describe.each(BRAKE_PAGE_IDS)('the article of %s', (id) => {
  const p = brakePage(id)!;
  const kept = brakesOf(p.car)!;
  const body = carBodyById(p.car)!;
  const html = brakeArticleHtml(p, ARTICLES[id], body);

  it('names every estimate of the record', () => {
    expect(kept.unverified.length).toBeGreaterThan(0);
    // No word missing, no value without one, nothing left of a template.
    expect(html).toContain('Оцінки в моделі: ');
    expect(html).not.toMatch(/\{\w+\}|NaN|undefined|null/);
  });

  it('names a site for every source, each its own', () => {
    const { primary, secondary } = brakeSources(id, p.car);
    expect(primary.length + secondary.length).toBeGreaterThan(0);
    const names = [...html.matchAll(/<p class="note small">.*?<\/p>/g)].flatMap(([line]) => [...line.matchAll(/rel="noopener">([^<]*)</g)].map((m) => m[1]!));
    expect(names).toHaveLength(primary.length + secondary.length);
    expect(new Set(names).size).toBe(names.length);
  });

  it('links only to pages that open', () => {
    for (const { href } of [...carPages(body), ...ARTICLES[id].seeAlso]) {
      const route = parseRoute(href);
      expect(formatRoute(route), href).toBe(href);
      const [page, own] = route.path;
      // An unknown engine, car or suspension quietly opens another one, so the address alone proves nothing.
      if (route.section === 'engines') expect(route.page === 'designer' || engineById(route.path.join('/')) !== undefined, href).toBe(true);
      else if (route.section === 'car') expect(OVERVIEW_CARS, href).toContain(page);
      else if (route.section === 'home' || route.section === 'not-found') throw new Error(`${href} leads to no page`);
      else {
        expect(pageShown(route.section, page!), href).toBe(true);
        if (own) expect(pageHasCar(route.section, page!, own), href).toBe(true);
      }
    }
  });
});

describe('the figures of the articles', () => {
  const html = (id: BrakePageId): string => brakeArticleHtml(brakePage(id)!, ARTICLES[id], carBodyById(brakePage(id)!.car)!);

  it('put the GT4 on its ceramic discs, say that they are an option, and keep the iron ones beside them', () => {
    expect(html('fixed')).toContain('<dd>410 × 36 мм, вентильовані</dd>');
    expect(html('fixed')).toContain('<dd>380 × 34 мм спереду, 380 × 30 мм ззаду</dd>');
    expect(html('fixed')).toContain('за доплату');
    expect(html('fixed')).toContain('перше гальмування однакове');
    expect(html('fixed')).toContain('скоба</dt><dd>нерухома, 6 поршнів по 30 мм</dd>');
    expect(html('fixed')).toContain('скоба</dt><dd>нерухома, 4 поршні по 34 мм</dd>');
  });

  it('call the width of the LuAZ’s drums an estimate, and the discs of the M3 and the Tesla not', () => {
    expect(html('drum')).toContain('<dd>230 × 40 мм (оцінка)</dd>');
    expect(html('floating')).toContain('<dd>280 × 25 мм, вентильовані</dd>');
    expect(html('floating')).toContain('<dd>282 × 12 мм, суцільні</dd>');
    expect(html('floating')).toContain('плаваюча, 1 поршень 54 мм');
    expect(html('blended')).toContain('<dd>320 × 25 мм, вентильовані</dd>');
    // What a car has is not a quantity to estimate: without a source it is said to be unchecked.
    expect(html('blended')).toContain('по діагоналі (не звірено)');
    expect(html('blended')).toContain('<dd>електромеханічний</dd>');
    expect(html('floating')).toContain('<dd>ABS</dd>');
    expect(html('floating')).toContain('<dd>205/55 R15</dd>');
    expect(html('fixed')).toContain('<dd>ABS, ESP</dd>');
  });

  it('say who measured a stop that has no address to lead to', () => {
    for (const id of BRAKE_PAGE_IDS) {
      for (const stop of brakesOf(brakePage(id)!.car)!.measured) {
        expect(stop.source ?? stop.by, id).toBeTruthy();
        if (stop.by) expect(html(id)).toContain(stop.by);
      }
    }
  });

  it('take what a sentence counts from the core', () => {
    expect(leadingOverTrailing()).toBeCloseTo(2.7, 1);
    // 0.2 g of 1975 kg at 100 km/h is 108 kW, and the drag of the car takes a tenth of it or so off the motors.
    const whole = (1975 * 9.81 * 0.2 * (100 / 3.6)) / 1000;
    expect(calmPowerKw()).toBeLessThan(0.93 * whole);
    expect(calmPowerKw()).toBeGreaterThan(0.85 * whole);
  });

  it('lead to the whole car, the engine and the suspension the site has', () => {
    const hrefs = (id: string): string[] => carPages(carBodyById(id)!).map((l) => l.href);
    expect(hrefs('porsche-718-cayman-gt4')).toEqual(expect.arrayContaining(['#/car/porsche-718-cayman-gt4', '#/engines/b6/porsche-718-gt4-4-0-pdk', '#/suspensions/macpherson/porsche-718-cayman-gt4?axle=front', '#/suspensions/macpherson/porsche-718-cayman-gt4?axle=rear', '#/drivetrains/mr']));
    expect(hrefs('bmw-m3-e30')).toEqual(expect.arrayContaining(['#/car/bmw-m3-e30', '#/engines/i4/bmw-m3-e30-s14', '#/suspensions/semi-trailing', '#/drivetrains/fr']));
    expect(hrefs('luaz-969m')[0]).toMatch(/^#\/designer\//);
    // The Tesla has neither an engine nor an overview: only its layout's page may join, once it opens.
    expect(hrefs('tesla-model-3-lr-awd').filter((h) => !h.startsWith('#/drivetrains/'))).toEqual([]);
  });
});

describe('what the visitor sets', () => {
  const changes: ReadonlyArray<readonly [string, BrakeSetup]> = [
    ['the share', share(0.75)],
    ['the valve', limited()],
    ['the valve set low', limited(15)],
    ['EBD', { ...factory, ebd: true }],
    ['the load', { ...factory, bootKg: 150 }],
    ...TYRE_IDS.filter((tyre) => tyre !== factory.tyre).map((tyre) => [tyre, { ...factory, tyre }] as const),
    ...SURFACE_IDS.filter((surface) => surface !== 'dry').map((surface) => [surface, { ...factory, surface }] as const),
  ];

  it.each(changes)('%s moves what the scene shows', (_, setup) => {
    const at = 1.22;
    expect(shown(setup, at)).not.toEqual(shown(factory, at));
  });

  it('puts the valve in before the split’s own crossing, so that the front locks first', () => {
    const { valve } = splitOf(limited(), page.balance!);
    expect(valve.kind === 'limiter' && valve.kneeG).toBeLessThan(criticalDecelG(car, page.balance!.frontForceShare));
    expect(lockPoints(car, splitOf(limited(), page.balance!), tyreGrip(record, 'semi', 'dry'), FLOOR).first).toBe('front');
  });

  it('makes the share asked for with pistons that can be built, and the page’s own at the start', () => {
    expect(pageShare(factory.brakes, page.balance!)).toBe(page.balance!.frontForceShare);
    for (const of of [0.55, 0.7, 0.8]) expect(pageShare(share(of).brakes, page.balance!)).toBeCloseTo(of, 3);
  });

  it('comes back from the address as it was set, and leaves a car as made without a key', () => {
    expect(setupQuery(factory, factory)).toEqual({ b: null, t: null, g: null });
    for (const [what, setup] of changes) {
      const query = Object.fromEntries(Object.entries(setupQuery(setup, factory, brakesB(setup.brakes, undefined) ?? undefined)).filter((e): e is [string, string] => e[1] !== null));
      expect(setupFromQuery(query, factory), what).toEqual(setup);
    }
  });

  it('takes nothing impossible from a link', () => {
    expect(setupFromQuery({ b: 'not-a-code', t: 'square', g: 'lava' }, factory)).toEqual(factory);
    const wild = clampSetup({ brakes: { car: 'bmw-m3-e30', brakeR: 'drum', padF: 'cheese' }, bootKg: Number.NaN, ebd: 'yes', extra: 1 }, factory);
    expect(wild).toEqual(factory);
  });
});

describe('the chart', () => {
  const lines = (setup: BrakeSetup) => chartLines(loadedCar(car, setup), splitOf(setup, page.balance!), tyreGrip(record, setup.tyre, setup.surface).mu, null, FLOOR);

  it('marks the crossing on both the parabola and the line of the split', () => {
    const { at, g } = lines(factory).crossing!;
    expect(at[0] + at[1]).toBeCloseTo(g, 9);
    expect(at[0] / g).toBeCloseTo(page.balance!.frontForceShare, 9);
    expect(idealFrontShare(car, g)).toBeCloseTo(page.balance!.frontForceShare, 9);
  });

  it('has the tyres’ edges meet on the parabola at the friction of the road', () => {
    const { mu } = tyreGrip(record, factory.tyre, 'dry');
    const { frontEdge, rearEdge } = lines(factory);
    const load = axleLoads(car, mu);
    const total = load.front + load.rear;
    const meet = [(mu * load.front) / total, (mu * load.rear) / total] as const;
    const on = ([a, b]: typeof frontEdge, [px, py]: readonly [number, number]): number => (b![0] - a![0]) * (py - a![1]) - (b![1] - a![1]) * (px - a![0]);
    expect(on(frontEdge, meet)).toBeCloseTo(0, 9);
    expect(on(rearEdge, meet)).toBeCloseTo(0, 9);
  });

  it('has no crossing to mark where the split is never ideal', () => {
    expect(lines(share(0.42)).crossing).toBeNull();
    expect(lines({ ...factory, ebd: true }).crossing).toBeNull();
  });

  it('marks the crossing on the line as the limiter bends it, not on the split’s own', () => {
    const { split, crossing } = lines(limited());
    const { at, g } = crossing!;
    expect(g).toBeGreaterThan(criticalDecelG(car, page.balance!.frontForceShare));
    // Between two points of the drawn line that stand on either side of it.
    const i = split.findIndex((p) => p[0] >= at[0]);
    const [a, b] = [split[i - 1]!, split[i]!];
    expect(a[1] + ((b[1] - a[1]) * (at[0] - a[0])) / (b[0] - a[0])).toBeCloseTo(at[1], 6);
  });
});
