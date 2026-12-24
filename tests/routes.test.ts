import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CAR, OVERVIEW_CARS, overviewCarId } from '../src/ui/car/overview-cars.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { CATALOGUE, engineById, pageChoices } from '../src/data/engines.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { DEFAULT_DESIGN, type Design } from '../src/designer/design.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { CONTEXT_KEYS, formatRoute, HOME, parseRoute, PATTERNS, QUERY_KEYS, RESERVED, type Route, type SectionId } from '../src/shell/routes.ts';
import { designerAddress, designerRoute, DesignerPage } from '../src/ui/designer/designer-page.ts';
import { catalogueEngineId, enginesPage, featureQuery, routeForces, routeLayers } from '../src/ui/engines/routes.ts';
import { SumpPage } from '../src/ui/sump/sump-page.ts';
import { suspensionLapTarget } from '../src/ui/sump/lap-links.ts';
import { carLapTarget } from '../src/ui/car/lap-cars.ts';
import { carLapData } from '../src/ui/car/lap-job.ts';
import { lapSceneData } from '../src/ui/suspensions/lap-job.ts';
import { engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { OPEN_TYRE_PAGES } from '../src/data/tyres.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { newLapSample, sampleLap, type LapTrace } from '../src/vehicle/lap.ts';
import { Metres, Seconds } from '../src/shared/units.ts';
import { lapDistanceOf, lapDistanceParam, lapMomentTime } from '../src/vehicle/lap-moment.ts';

const ROOT = join(import.meta.dirname, '..');
const DEFAULT_ENGINE = 'v8-cross';
const PAGE_IDS = CATALOGUE.map((entry) => entry.id);
/** Every page of the catalogue and every real engine on it, as `page` and `page/variant`. */
const ENGINE_IDS = PAGE_IDS.flatMap((id) => pageChoices(id).map((choice) => choice.id));
const CODES = PAGE_IDS.map((id) => encodeDesign(designFromSpec(engineById(id)!)));

// What main.ts, DesignerPage and SumpPage did with the address before the router, kept as the reference.
const legacy = {
  opens(hash: string): 'catalogue' | 'designer' | 'sump' {
    if (hash.startsWith('#/sump')) return 'sump';
    if (hash.startsWith('#/designer')) return 'designer';
    return 'catalogue';
  },
  engine(hash: string): string {
    const match = /^#\/engines\/([\w-]+(?:\/[\w-]+)?)/.exec(hash);
    const wanted = match?.[1];
    return ((wanted && (engineById(wanted) ?? engineById(wanted.split('/')[0]!))) || engineById(DEFAULT_ENGINE)!).id;
  },
  /** Local storage is the fallback; Node has none, so that branch gives null here and in the new code alike. */
  design(hash: string): Design | null {
    const rest = hash.replace(/^#\/designer\/?/, '');
    if (rest.startsWith('from/')) {
      const spec = engineById(rest.slice(5));
      return spec ? designFromSpec(spec) : null;
    }
    return rest ? decodeDesign(rest) : null;
  },
  sump(hash: string): { path: string; params: Array<[string, string]> } {
    const [path, query] = hash.replace(/^#\/sump\/?/, '').split('?');
    return { path: path ?? '', params: [...new URLSearchParams(query ?? '')] };
  },
};

/** How main.ts picks the catalogue engine from a route, with the fallbacks it always had. */
const engineOf = (route: Route): string => {
  const wanted = catalogueEngineId(route);
  return ((wanted && (engineById(wanted) ?? engineById(wanted.split('/')[0]!))) || engineById(DEFAULT_ENGINE)!).id;
};

const HASHES = [
  '',
  '#',
  '#/',
  '#/engines',
  '#/engines/',
  '#/engines/no-such-engine',
  `#/engines/${DEFAULT_ENGINE}/no-such-variant`,
  ...ENGINE_IDS.map((id) => `#/engines/${id}`),
  ...ENGINE_IDS.map((id) => `#/engines/${id}?car=civic-type-r-fk8`),
  '#/designer',
  '#/designer/',
  '#/designer/from/no-such-engine',
  ...ENGINE_IDS.map((id) => `#/designer/from/${id}`),
  ...CODES.map((code) => `#/designer/${code}`),
  '#/designer/not-a-design',
  '#/sump',
  ...ENGINE_IDS.map((id) => `#/sump/${id}`),
  ...ENGINE_IDS.slice(0, 8).map((id) => `#/sump/${id}?k=dry&t=slick&o=-1&a=1&w=rear`),
  `#/sump/design/${CODES[0]}`,
  `#/sump/design/${CODES[1]}?k=baffled&t=semi&o=0&a=0&w=front`,
  // Sections without pages yet: the engines read them as their catalogue, and the shell covers them with its card.
  '#/gearboxes',
  '#/gearboxes/manual-rwd',
  '#/suspensions/macpherson/civic-type-r-fk8',
  '#/car/civic-type-r-fk8?focus=gearbox',
  '#/no-such-section/x',
];

/** A browser address bar for the router, with a log of what was written. */
function fakeWindow(hash: string): RouterWindow & { writes: string[] } {
  const writes: string[] = [];
  const win = {
    writes,
    location: {
      hash,
      origin: 'https://example.org',
      pathname: '/car-anatomy/',
      search: '?lang=en',
      replace(url: string): void {
        win.location.hash = url;
        writes.push(`swap ${url}`);
      },
    },
    history: {
      replaceState(_data: unknown, _unused: string, url?: string | null): void {
        win.location.hash = url ?? '';
        writes.push(`replace ${url}`);
      },
    },
  };
  return win;
}

describe('routes', () => {
  it('opens every address on the page it opened before the router', () => {
    for (const hash of HASHES) {
      const route = parseRoute(hash);
      const page = legacy.opens(hash);
      expect(enginesPage(route), hash).toBe(page);
      if (page === 'catalogue') expect(engineOf(route), hash).toBe(legacy.engine(hash));
      if (page === 'designer') expect(DesignerPage.designFromRoute(route), hash).toEqual(legacy.design(hash));
      if (page === 'sump') {
        const was = legacy.sump(hash);
        expect(route.path.join('/'), hash).toBe(was.path);
        expect(Object.entries(route.query), hash).toEqual(was.params);
      }
    }
  });

  it('finds every engine and variant of the catalogue on the oil page and in the designer', () => {
    for (const id of ENGINE_IDS) {
      expect(engineOf(parseRoute(`#/engines/${id}`)), id).toBe(id);
      expect(DesignerPage.designFromRoute(parseRoute(`#/designer/from/${id}`)), id).toEqual(designFromSpec(engineById(id)!));
      const { source } = SumpPage.parse(parseRoute(`#/sump/${id}`));
      // A rotary has no wet sump to slosh: the oil page never took one.
      if (engineById(id)!.layout.kind === 'wankel') expect(source, id).toBeNull();
      else expect(source?.kind === 'car' && source.car.engineId, id).toBe(id);
    }
    const { source } = SumpPage.parse(parseRoute(`#/sump/design/${CODES[0]}?k=dry`));
    expect(source?.kind === 'design' && source.code).toBe(CODES[0]);
  });

  it('keeps a design code clear of the query', () => {
    const code = CODES[2]!;
    const plain = DesignerPage.designFromRoute(parseRoute(`#/designer/${code}`));
    expect(plain).not.toBeNull();
    expect(DesignerPage.designFromRoute(parseRoute(`#/designer/${code}?car=civic-type-r-fk8&ret=car`))).toEqual(plain);
  });

  it('formats what it parses and parses what it formats', () => {
    for (const hash of HASHES) {
      const route = parseRoute(hash);
      expect(parseRoute(formatRoute(route)), hash).toEqual(route);
    }
    for (const pattern of PATTERNS) {
      // A bare pattern has no path: a word after it is another page's, and that page has no address without one.
      const words = pattern.prefix.join('/');
      const paths = [[], ['some-page'], ['some-page', 'some-variant']];
      const own = pattern.bare ? paths.slice(0, 1) : PATTERNS.some((p) => p.bare && p.prefix.join('/') === words) ? paths.slice(1) : paths;
      for (const path of own) {
        const route: Route = { section: pattern.section, page: pattern.page, path, query: { m: 'drive', ls: '1250.5', car: 'civic-type-r-fk8', note: 'a b&c' } };
        expect(parseRoute(formatRoute(route))).toEqual(route);
      }
    }
  });

  it('tells the comparison of drives from the layouts’ own pages', () => {
    expect(parseRoute('#/drivetrains')).toEqual({ section: 'drivetrains', page: 'compare', path: [], query: {} });
    expect(parseRoute('#/drivetrains?c=bmw-m3-e30')).toMatchObject({ page: 'compare', query: { c: 'bmw-m3-e30' } });
    expect(parseRoute('#/drivetrains/mr')).toEqual({ section: 'drivetrains', page: 'catalogue', path: ['mr'], query: {} });
    const car = '#/drivetrains/mr/porsche-718-cayman-gt4?s=flow';
    expect(parseRoute(car)).toEqual({ section: 'drivetrains', page: 'catalogue', path: ['mr', 'porsche-718-cayman-gt4'], query: { s: 'flow' } });
    expect(formatRoute(parseRoute(car))).toBe(car);
  });

  it('takes the drivetrain designer before the layouts’ pages', () => {
    expect(parseRoute('#/drivetrains/designer')).toEqual({ section: 'drivetrains', page: 'designer', path: [], query: {} });
    const preset = '#/drivetrains/designer/from/gt4-fwd?ret=car';
    expect(parseRoute(preset)).toMatchObject({ page: 'designer', path: ['from', 'gt4-fwd'], query: { ret: 'car' } });
    expect(formatRoute(parseRoute(preset))).toBe(preset);
    expect(RESERVED.drivetrains).toContain('designer');
  });

  it('takes the brake designer before the types of brake', () => {
    expect(parseRoute('#/brakes/designer')).toEqual({ section: 'brakes', page: 'designer', path: [], query: {} });
    const option = '#/brakes/designer/from/porsche-718-cayman-gt4/iron?s=stop&g=wet';
    expect(parseRoute(option)).toMatchObject({ page: 'designer', path: ['from', 'porsche-718-cayman-gt4', 'iron'], query: { s: 'stop', g: 'wet' } });
    expect(formatRoute(parseRoute(option))).toBe(option);
    expect(RESERVED.brakes).toContain('designer');
  });

  it('writes the addresses the pages wrote before the router', () => {
    const design = designFromSpec(engineById('i4')!);
    expect(formatRoute({ ...designerRoute(design), query: {} })).toBe(`#/designer/${encodeDesign(design)}`);
    // The designer wrote its code alone, so a stray key goes; the visitor's context stays.
    const win = fakeWindow(`#/designer/from/i4?stray=1&ret=car`);
    new Router(() => win).replace(designerRoute(design));
    expect(win.location.hash).toBe(`#/designer/${encodeDesign(design)}?ret=car`);
    const q = new URLSearchParams({ k: 'wet', t: 'street', o: '-1', a: '0', w: 'middle' });
    expect(formatRoute({ section: 'engines', page: 'sump', path: ['b6', 'porsche-cayman-981-3-4'], query: Object.fromEntries(q) })).toBe(`#/sump/b6/porsche-cayman-981-3-4?${q}`);
    expect(formatRoute({ section: 'engines', page: 'catalogue', path: ['i4'], query: {} })).toBe('#/engines/i4');
  });

  it('opens the home page on the empty address and nothing on an unknown one', () => {
    for (const hash of ['', '#', '#/', '#?lang=en']) expect(parseRoute(hash)).toMatchObject({ section: 'home', page: 'home', path: [] });
    expect(HOME).toEqual({ section: 'home', page: 'home' });
    expect(parseRoute('#/no-such-section/x?y=1')).toEqual({ section: 'not-found', page: '', path: ['no-such-section', 'x'], query: { y: '1' } });
    expect(parseRoute('#/gearboxes/designer/abc')).toMatchObject({ section: 'gearboxes', page: 'designer', path: ['abc'] });
    expect(parseRoute('#/suspensions/designer')).toMatchObject({ section: 'suspensions', page: 'designer', path: [] });
    expect(parseRoute('#/car')).toMatchObject({ section: 'car', page: 'overview', path: [] });
  });

  it('keeps ids clear of the words the addresses use', () => {
    for (const id of ENGINE_IDS) {
      for (const word of id.split('/')) expect(RESERVED.engines, id).not.toContain(word);
    }
    // #/car/designer is the car designer and #/car/<id> a car, which ?car=<id> names as well.
    for (const car of CAR_LIST) expect(RESERVED.car, car.id).not.toContain(car.id);
    // #/gearboxes/designer is the gearbox designer and #/gearboxes/<page>[/<variant>] a page of the catalogue.
    for (const page of GEARBOX_PAGES) {
      for (const id of [page.id, ...page.variants.map((v) => v.id)]) {
        for (const word of id.split('/')) expect(RESERVED.gearboxes, id).not.toContain(word);
      }
    }
  });

  it('opens a car, a gearbox page and its variants where the scheme puts them', () => {
    for (const car of CAR_LIST) {
      expect(parseRoute(`#/car/${car.id}`), car.id).toMatchObject({ section: 'car', page: 'overview', path: [car.id] });
      expect(parseRoute(`#/engines/v8-cross?car=${car.id}`).query.car, car.id).toBe(car.id);
    }
    for (const page of GEARBOX_PAGES) {
      expect(parseRoute(`#/gearboxes/${page.id}`), page.id).toMatchObject({ section: 'gearboxes', page: 'catalogue', path: [page.id] });
      for (const v of page.variants) expect(parseRoute(`#/gearboxes/${page.id}/${v.id}`), v.id).toMatchObject({ section: 'gearboxes', page: 'catalogue' });
    }
  });

  it('opens the car section on every car of the overview, and its first car on any other car address', async () => {
    const { sectionEntry } = await import('../src/shell/registry.ts');
    for (const id of OVERVIEW_CARS) {
      const route = parseRoute(`#/car/${id}`);
      expect(sectionEntry(route).id, id).toBe('car');
      expect(overviewCarId(route.path), id).toBe(id);
      expect(CAR_LIST.some((car) => car.id === id), id).toBe(true);
    }
    for (const hash of ['#/car', '#/car/no-such-car', '#/car/toyota-gr-supra-a90', '#/car/__proto__']) {
      const route = parseRoute(hash);
      expect(sectionEntry(route).id, hash).toBe('car');
      expect(overviewCarId(route.path), hash).toBe(DEFAULT_CAR);
    }
    for (const id of OVERVIEW_CARS) expect(RESERVED.car, id).not.toContain(id);
  });

  it('reads the dyno and the layers from an address', () => {
    expect(parseRoute('#/engines/i4?m=dyno').query.m).toBe('dyno');
    expect(enginesPage(parseRoute('#/engines/i4?m=dyno'))).toBe('catalogue');
    expect(routeLayers(parseRoute('#/engines/i4'))).toBeNull();
    expect(routeLayers(parseRoute('#/engines/i4?l=air,oil,nonsense'))).toEqual(['oil', 'air']);
    expect(routeLayers(parseRoute('#/engines/i4?l=oil%2Cfuel'))).toEqual(['oil', 'fuel']);
    expect(routeLayers(parseRoute('#/engines/i4?l='))).toEqual([]);
    // The arrows of the inertia forces are a word of the same list, after the layers.
    expect(routeForces(parseRoute('#/engines/i4'))).toBeNull();
    expect(routeForces(parseRoute('#/engines/i4?l=oil'))).toBe(false);
    expect(routeForces(parseRoute('#/engines/i4?l=oil,forces'))).toBe(true);
    expect(featureQuery(false, [], true)).toEqual({ m: null, l: 'forces' });
    expect(featureQuery(false, ['air', 'oil'], true)).toEqual({ m: null, l: 'oil,air,forces' });
    for (const [key, value] of Object.entries(featureQuery(true, ['air', 'fuel', 'coolant', 'oil']))) {
      const known = QUERY_KEYS.find((k) => k.key === key)!;
      expect(known.sections, key).toContain('engines');
      if (known.values?.engines) expect(known.values.engines, key).toContain(value);
    }
  });

  it('has one table of query keys without two meanings for one key', () => {
    const keys = QUERY_KEYS.map((k) => k.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of CONTEXT_KEYS) expect(keys).toContain(key);
    const sections: SectionId[] = ['car', 'engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'];
    for (const k of QUERY_KEYS) {
      expect(k.sections.length, k.key).toBeGreaterThan(0);
      for (const s of k.sections) expect(sections, k.key).toContain(s);
      for (const s of Object.keys(k.values ?? {})) expect(k.sections, k.key).toContain(s);
    }
  });

  it('takes the suspensions’ scene of one tyre to the page of that tyre (stage T3b)', () => {
    const at = (hash: string) => formatRoute(parseRoute(hash));
    expect(at('#/suspensions/macpherson?s=tyre')).toBe('#/tyres/street?s=patch');
    for (const id of OPEN_TYRE_PAGES) expect(at(`#/suspensions/macpherson?s=tyre&t=${id}`), id).toBe(`#/tyres/${id}?s=patch`);
    // Whatever page or car it stood on, and whatever keys of its own the page had.
    expect(at('#/suspensions?s=tyre&t=slick')).toBe('#/tyres/slick?s=patch');
    expect(at('#/suspensions/twist-beam/vw-golf-3?s=tyre&t=semi&v=xray&m=x')).toBe('#/tyres/semi?s=patch');
    // The racing wet has no page, and a list names more than one: the first with a page opens.
    expect(at('#/suspensions/macpherson?s=tyre&t=rain')).toBe('#/tyres/street?s=patch');
    expect(at('#/suspensions/macpherson?s=tyre&t=nothing,classic,semi')).toBe('#/tyres/classic?s=patch');
    // The way back stays.
    expect(at('#/suspensions/macpherson/civic-type-r-fk8?s=tyre&t=semi&car=civic-type-r-fk8&ret=car')).toBe('#/tyres/semi?s=patch&car=civic-type-r-fk8&ret=car');
    expect(at('#/suspensions/macpherson?ret=how-tyre&s=tyre')).toBe('#/tyres/street?s=patch&ret=how-tyre');
    // The other scenes and the designer keep their addresses, and no scene of the suspensions has the old name.
    for (const hash of ['#/suspensions/macpherson?s=lap&t=semi', '#/suspensions/designer?s=tyre', '#/suspensions/tyre']) expect(parseRoute(hash).section, hash).toBe('suspensions');
    expect(QUERY_KEYS.find((k) => k.key === 's')!.values!.suspensions).not.toContain('tyre');
  });
});

describe('router', () => {
  it("keeps a page's late write off the address of the page the visitor has gone on to", () => {
    const win = fakeWindow('#/designer');
    const router = new Router(() => win);
    router.replaceOwn({ section: 'engines', page: 'designer', path: ['code'] });
    expect(win.location.hash).toBe('#/designer/code');
    for (const next of ['#/brakes', '#/engines/v8-cross', '#/gearboxes/designer', '#/']) {
      win.location.hash = next;
      router.replaceOwn({ section: 'engines', page: 'designer', path: ['code'] });
      expect(win.location.hash).toBe(next);
    }
  });

  it('writes the present address of a page that has moved, without a line in the history', () => {
    const win = fakeWindow('#/suspensions/macpherson?s=tyre&t=semi&car=bmw-m3-e30');
    const router = new Router(() => win);
    expect(router.arrived()).toBe(true);
    expect(win.location.hash).toBe('#/tyres/semi?s=patch&car=bmw-m3-e30');
    expect(win.writes).toEqual(['replace #/tyres/semi?s=patch&car=bmw-m3-e30']);
    expect(router.current).toMatchObject({ section: 'tyres', path: ['semi'] });
    // An address of the present stays as it was written.
    const other = fakeWindow('#/suspensions/macpherson?s=lap');
    new Router(() => other).arrived();
    expect(other.writes).toEqual([]);
  });

  it('keeps car= and ret= through several edits in the designer', () => {
    const start = encodeDesign(DEFAULT_DESIGN);
    const win = fakeWindow(`#/designer/${start}?car=civic-type-r-fk8&ret=car`);
    const router = new Router(() => win);
    for (const cylinders of [6, 8, 3]) {
      const design: Design = { ...DEFAULT_DESIGN, cylinders };
      router.replace(designerRoute(design));
      const code = encodeDesign(design);
      expect(win.location.hash).toBe(`#/designer/${code}?car=civic-type-r-fk8&ret=car`);
      expect(router.current.path).toEqual([code]);
      expect(encodeDesign(DesignerPage.designFromRoute(router.current)!)).toBe(code);
    }
    // The same address again writes nothing.
    const writes = win.writes.length;
    router.replace(designerRoute({ ...DEFAULT_DESIGN, cylinders: 3 }));
    expect(win.writes.length).toBe(writes);
  });

  it('keeps the context on the oil page and when going to another engine', () => {
    const win = fakeWindow('#/sump/v8-cross?car=civic-type-r-fk8&k=wet');
    const router = new Router(() => win);
    router.replace({ section: 'engines', page: 'sump', path: ['v8-cross'], query: { k: 'dry', t: 'slick', o: '0', a: '1', w: 'rear' } });
    expect(win.location.hash).toBe('#/sump/v8-cross?k=dry&t=slick&o=0&a=1&w=rear&car=civic-type-r-fk8');
    router.push({ section: 'engines', page: 'catalogue', path: ['i4'] });
    expect(win.location.hash).toBe('#/engines/i4?car=civic-type-r-fk8');
    expect(win.writes).toHaveLength(1);
  });

  it('keeps the context, the dyno and the layers through several edits in the designer', () => {
    const start = encodeDesign(DEFAULT_DESIGN);
    const win = fakeWindow(`#/designer/${start}?m=dyno&l=oil,coolant&car=civic-type-r-fk8&ret=car`);
    const router = new Router(() => win);
    for (const cylinders of [6, 8, 3]) {
      const design: Design = { ...DEFAULT_DESIGN, cylinders };
      router.replace(designerAddress(design, router.current));
      expect(win.location.hash).toBe(`#/designer/${encodeDesign(design)}?m=dyno&l=oil,coolant&car=civic-type-r-fk8&ret=car`);
    }
    // Without them the designer writes its code and the context alone, as it always did.
    const plain = fakeWindow(`#/designer/${start}?car=civic-type-r-fk8`);
    new Router(() => plain).replace(designerAddress(DEFAULT_DESIGN, parseRoute(plain.location.hash)));
    expect(plain.location.hash).toBe(`#/designer/${start}?car=civic-type-r-fk8`);
  });

  it('writes the dyno and the layers into the address in place, with the context kept', () => {
    const win = fakeWindow('#/engines/i4?car=civic-type-r-fk8');
    const router = new Router(() => win);
    router.replace({ query: { ...router.current.query, ...featureQuery(true, ['coolant', 'oil']) } });
    expect(win.location.hash).toBe('#/engines/i4?car=civic-type-r-fk8&m=dyno&l=oil,coolant');
    expect(parseRoute(win.location.hash).query).toMatchObject({ m: 'dyno', l: 'oil,coolant', car: 'civic-type-r-fk8' });
    router.replace({ query: { ...router.current.query, ...featureQuery(false, []) } });
    expect(win.location.hash).toBe('#/engines/i4?car=civic-type-r-fk8');
    expect(win.writes).toHaveLength(2);
  });

  it("goes to a designer's mode in place of the current entry, with the context kept", () => {
    const win = fakeWindow('#/designer/abc?car=civic-type-r-fk8&ret=car');
    new Router(() => win).swap(parseRoute('#/designer?m=dyno'));
    expect(win.writes).toEqual(['swap #/designer?m=dyno&car=civic-type-r-fk8&ret=car']);
  });

  it('drops the context only when asked, and never shares it', () => {
    const design: Design = { ...DEFAULT_DESIGN, cylinders: 6 };
    const code = encodeDesign(design);
    const win = fakeWindow(`#/designer/${code}?car=civic-type-r-fk8&ret=car`);
    const router = new Router(() => win);
    expect(router.shareUrl(designerRoute(design))).toBe(`https://example.org/car-anatomy/?lang=en#/designer/${code}`);
    expect(router.href({ section: 'engines', page: 'catalogue', path: ['i4'] })).toBe('#/engines/i4?car=civic-type-r-fk8&ret=car');
    router.replace({ ...designerRoute(design), query: { car: null, ret: null } });
    expect(win.location.hash).toBe(`#/designer/${code}`);
  });

  it("puts the visitor's context on the pages' own links, except where it leads back to", () => {
    const win = fakeWindow('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8');
    const router = new Router(() => win);
    // «Змінити в конструкторі» and a variant are plain hrefs in the page's markup.
    expect(router.link('#/designer/from/i4/civic-type-r-k20c1')).toBe('#/designer/from/i4/civic-type-r-k20c1?car=civic-type-r-fk8');
    expect(router.link('#/engines/i4?l=oil')).toBe('#/engines/i4?l=oil&car=civic-type-r-fk8');
    // A link that names its own car keeps it; the car's pages are where the context leads and carry none.
    expect(router.link('#/sump/i4?car=other')).toBe('#/sump/i4?car=other');
    expect(router.link('#/car/civic-type-r-fk8?focus=engine')).toBe('#/car/civic-type-r-fk8?focus=engine');
    // Without a context every link opens as it is written.
    win.location.hash = '#/engines/i4';
    for (const hash of ['#/', '#/designer', '#/no/such/page']) expect(router.link(hash)).toBe(hash);
  });

  it('is the only code that writes the address', () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.ts$/.test(entry.name)) files.push(path);
      }
    };
    walk(join(ROOT, 'src'));
    const offenders = files
      .filter((file) => relative(ROOT, file) !== join('src', 'shell', 'router.ts'))
      .filter((file) => /history\.(replaceState|pushState)\s*\(|location\.hash\s*=(?!=)/.test(readFileSync(file, 'utf8')))
      .map((file) => relative(ROOT, file));
    expect(offenders).toEqual([]);
  });
});

describe('the moment of the lap between pages (ls=)', () => {
  const CIVIC = SUMP_CARS.find((c) => c.car === 'civic-type-r-fk8')!;
  const design = designFromSpec(engineById(CIVIC.engineId)!);
  const published = engineFacts(CIVIC.engineId) ?? null;
  const smp = newLapSample();
  const distanceAt = (trace: LapTrace, time: number): number => {
    sampleLap(trace, Seconds(time), smp);
    return smp.s;
  };
  /** Metres between two distances on the lap, the short way round. */
  const apart = (trace: LapTrace, a: number, b: number): number => {
    const length = trace.t.length * trace.track.ds;
    const d = Math.abs(a - b) % length;
    return Math.min(d, length - d);
  };
  const moments = (trace: LapTrace): number[] => [3.2, 11.7, 24.9, 38.4, 51.3, trace.lapTime - 0.4];

  it('leads from the oil page on semi-slicks to the same corner of the lap scene on semi-slicks', () => {
    // The oil page's lap; its sump and oil level do not move the car, its tyres do.
    const oil = lapFor(design, published, CIVIC.vehicle, 'semi');
    const scene = lapSceneData('civic-type-r-fk8', 'semi');
    for (const time of moments(oil)) {
      const s = distanceAt(oil, time);
      const target = suspensionLapTarget('civic-type-r-fk8', Metres(s), 'semi')!;
      const route = parseRoute(formatRoute({ ...target, query: Object.fromEntries(Object.entries(target.query!).map(([k, v]) => [k, v!])) }));
      expect(route.section).toBe('suspensions');
      expect(route.path).toEqual(['macpherson', 'civic-type-r-fk8']);
      expect(route.query.s).toBe('lap');
      expect(route.query.t).toBe('semi');
      // Both of the scene's laps, the canonical one and the point lap, land within a metre of the oil page's place.
      for (const lap of [scene.transfer.trace, scene.point.trace]) {
        const at = lapMomentTime(lap, route.query)!;
        expect(apart(lap, distanceAt(lap, at), s), `${time} s`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('leads from the lap scene\'s point lap back to the oil page at the same place, at another time', () => {
    // The point lap is not the canonical lap: the same time would be another place of the track.
    const scene = lapSceneData('civic-type-r-fk8', 'street');
    const oil = lapFor(design, published, CIVIC.vehicle, 'street');
    let moved = 0;
    for (const time of moments(scene.point.trace)) {
      const s = distanceAt(scene.point.trace, time);
      const hash = formatRoute({ section: 'engines', page: 'sump', path: CIVIC.engineId.split('/'), query: { ls: lapDistanceParam(Metres(s)), t: 'street' } });
      const route = parseRoute(hash);
      expect(SumpPage.parse(route).params.get('t')).toBe('street');
      const at = lapMomentTime(oil, route.query)!;
      expect(apart(oil, distanceAt(oil, at), s), `${time} s`).toBeLessThanOrEqual(1);
      moved = Math.max(moved, Math.abs(at - time));
    }
    expect(moved).toBeGreaterThan(0.2);
  });

  it('opens the oil page at its own time with lt=, and ls= wins over it', () => {
    const oil = lapFor(design, published, CIVIC.vehicle, 'street');
    expect(lapMomentTime(oil, { lt: '12.5' })).toBeCloseTo(12.5, 9);
    expect(lapMomentTime(oil, { lt: String(oil.lapTime + 2) })).toBeCloseTo(2, 9);
    expect(lapMomentTime(oil, { ls: '500', lt: '12.5' })).toBe(lapMomentTime(oil, { ls: '500' }));
    expect(apart(oil, distanceAt(oil, lapMomentTime(oil, { ls: '500' })!), 500)).toBeLessThan(1e-6);
    expect(lapMomentTime(oil, {})).toBeNull();
    expect(lapMomentTime(oil, { ls: 'x' })).toBeNull();
    // The lap scene reads ls= the same way: an empty or broken value is no distance, not the start.
    expect(lapDistanceOf({ ls: '' })).toBeNull();
    expect(lapDistanceOf({ ls: 'x' })).toBeNull();
    expect(lapDistanceOf({ ls: '1200' })).toBe(1200);
  });

  it('leads from the oil page on semi-slicks to the same place of the car\'s lap on its own tyres, and back', () => {
    const oil = lapFor(design, published, CIVIC.vehicle, 'semi');
    const car = carLapData('civic-type-r-fk8');
    expect(car.tyre).toBe('street');
    for (const time of moments(oil)) {
      const s = distanceAt(oil, time);
      const target = carLapTarget('civic-type-r-fk8', Metres(s))!;
      const route = parseRoute(formatRoute({ ...target, query: Object.fromEntries(Object.entries(target.query!).map(([k, v]) => [k, v!])) }));
      expect(route.section).toBe('car');
      expect(route.path).toEqual(['civic-type-r-fk8']);
      expect(route.query.m).toBe('lap');
      const at = lapMomentTime(car.trace, route.query)!;
      expect(apart(car.trace, distanceAt(car.trace, at), s), `${time} s`).toBeLessThanOrEqual(1);
      // The car's lap sends that place on to the oil page (its own tyres) and the lap scene.
      const back = distanceAt(car.trace, at);
      const hash = formatRoute({ section: 'engines', page: 'sump', path: car.engineId.split('/'), query: { ls: lapDistanceParam(Metres(back)), t: car.tyre } });
      const street = lapFor(design, published, CIVIC.vehicle, 'street');
      const oilAt = lapMomentTime(street, parseRoute(hash).query)!;
      expect(apart(street, distanceAt(street, oilAt), s), `${time} s`).toBeLessThanOrEqual(1);
      const scene = suspensionLapTarget(car.car, Metres(back), car.tyre)!;
      const sceneLap = lapSceneData('civic-type-r-fk8', 'street').transfer.trace;
      expect(apart(sceneLap, distanceAt(sceneLap, lapMomentTime(sceneLap, { ls: scene.query!.ls! })!), s)).toBeLessThanOrEqual(1);
    }
    expect(carLapTarget('chevrolet-camaro-ss-gen6', Metres(100))).toBeNull();
    expect(carLapTarget('porsche-911-carrera-t-992')!.query).toEqual({ m: 'lap' });
  });

  it('offers the suspension only for a car the suspension pages show', () => {
    expect(suspensionLapTarget('chevrolet-camaro-ss-gen6', Metres(100), 'street')).toBeNull();
    expect(suspensionLapTarget(undefined, Metres(100), 'street')).toBeNull();
    expect(suspensionLapTarget('chevrolet-corvette-z06-c8', Metres(100.4), 'slick')!.query).toEqual({ s: 'lap', ls: '100', t: 'slick' });
  });
});

describe('the car builder, there and back', async () => {
  const { evaluateBuild } = await import('../src/car-designer/evaluate.ts');
  const { resolveBuild, resolveBuildWithNotes } = await import('../src/car-designer/resolve.ts');
  const { factoryBuild } = await import('../src/car-designer/build.ts');
  const { encodeBuild } = await import('../src/car-designer/codec.ts');
  const { buildFromRoute, carDesignerRoute, engineJump, gearboxJump, suspensionJump } = await import('../src/car-designer/routes.ts');
  const store = await import('../src/car-designer/store.ts');
  const { decodeGearboxDesign } = await import('../src/gearbox-designer/codec.ts');
  const { decodeChassis } = await import('../src/suspension-designer/codec.ts');
  const { backToCar } = await import('../src/shell/menu-model.ts');

  /** Local storage as a page has it, so the kept build outlives the page's memory. */
  const fakeStorage = (): { items: Map<string, string>; getItem(key: string): string | null; setItem(key: string, value: string): void } => {
    const items = new Map<string, string>();
    return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
  };
  const w16 = resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'w16' } });
  const w16Perf = evaluateBuild(w16);
  /** What the builder opens on #/car/designer, resolved as the page does. */
  const opened = (): ReturnType<typeof resolveBuild> => resolveBuild(buildFromRoute(parseRoute('#/car/designer')).raw);

  it('keeps ret=car and car= through several edits in the engine designer, and «Поставити в авто» brings the new engine', () => {
    const storage = fakeStorage();
    store.resetBuildStore(() => storage);
    store.keepBuild(w16);
    // «Змінити двигун у конструкторі»: the build's engine, a catalogue one by its id, with the context.
    const jump = engineJump(w16Perf);
    expect(jump.path).toEqual(['from', 'w16']);
    const win = fakeWindow('#/car/designer');
    const router = new Router(() => win);
    router.push(jump);
    expect(parseRoute(win.location.hash).query).toEqual({ car: 'civic-type-r-fk8', ret: 'car' });
    const from = DesignerPage.designFromRoute(router.current)!;
    expect(from.name).toBe(engineById('w16')!.example);
    let design: Design = from;
    for (const cylinders of [12, 8, 10]) {
      design = { ...design, cylinders, factory: null };
      router.replace(designerRoute(design));
      expect(router.current.query).toEqual({ car: 'civic-type-r-fk8', ret: 'car' });
      expect(store.cameFromCar(router.current)).toBe(true);
    }
    // The shell's "back" leads to the builder, not to the overview.
    expect(backToCar(router.current)).toBe('#/car/designer');
    // «Поставити в авто»: the unit into the kept build, then the builder without the visitor's context.
    store.putInCar({ engine: design });
    router.push(store.BACK_TO_BUILD);
    expect(win.location.hash).toBe('#/car/designer');
    const back = opened();
    expect(back.donor).toBe('civic-type-r-fk8');
    expect('design' in back.engine && encodeDesign(back.engine.design)).toBe(encodeDesign(DesignerPage.designFromRoute(parseRoute(`#/designer/${encodeDesign(design)}`))!));
    // From local storage too, as after a reload or in a new tab.
    store.forgetHeldBuild();
    expect(opened()).toEqual(back);
    expect(storage.items.has(store.BUILD_STORAGE_KEY)).toBe(true);
  });

  it('puts a gearbox and a suspension back the same way, each taking along what it implies', () => {
    const storage = fakeStorage();
    store.resetBuildStore(() => storage);
    const start = resolveBuild({ ...w16, finalDrive: 4.1, differential: 'plate' });
    store.keepBuild(start);
    const perf = evaluateBuild(start);
    const gearbox = gearboxJump(perf);
    expect(gearbox).toMatchObject({ section: 'gearboxes', page: 'designer', query: { car: 'civic-type-r-fk8', ret: 'car' } });
    const box = decodeGearboxDesign(gearbox.path[0]!)!;
    expect(box.engine).toBe('w16');
    store.putInCar({ gearbox: { ...box, gears: 5 } });
    store.forgetHeldBuild();
    const withBox = opened();
    expect(withBox.gearbox && 'design' in withBox.gearbox && withBox.gearbox.design.gears).toBe(5);
    // Another gearbox brings its own final drive and differential (patchBuild, as editBuild).
    expect(withBox.finalDrive).toBeNull();
    expect(withBox.differential).toBeNull();
    expect(withBox.engine).toEqual({ catalogue: 'w16' });
    const suspension = suspensionJump(evaluateBuild(withBox))!;
    expect(suspension.query).toEqual({ car: 'civic-type-r-fk8', ret: 'car' });
    const chassis = decodeChassis(suspension.path[0]!)!;
    // As the car has it, it is the car's own; changed, it is the visitor's.
    store.putInCar({ suspension: chassis });
    expect(opened().suspension).toBeNull();
    store.putInCar({ suspension: { ...chassis, brakeFront: chassis.brakeFront - 0.05 } });
    const withChassis = opened();
    expect(withChassis.suspension && 'design' in withChassis.suspension).toBe(true);
    expect(withChassis.gearbox).toEqual(withBox.gearbox);
  });

  it('opens a link as the build it was, a donor as made, and the nearest build for a broken link', () => {
    store.resetBuildStore(() => fakeStorage());
    const route = parseRoute(formatRoute({ ...carDesignerRoute(w16), query: {} }));
    expect(route).toMatchObject({ section: 'car', page: 'designer' });
    expect(resolveBuild(buildFromRoute(route).raw)).toEqual(w16);
    expect(buildFromRoute(parseRoute('#/car/designer/from/porsche-911-carrera-t-992')).raw).toEqual(factoryBuild('porsche-911-carrera-t-992'));
    // Nothing kept yet: the default build, the Civic as made.
    expect(resolveBuild(buildFromRoute(parseRoute('#/car/designer')).raw)).toEqual(factoryBuild('civic-type-r-fk8'));
    // A link that is not a build at all opens the kept build, or the default.
    expect(buildFromRoute(parseRoute('#/car/designer/not-a-build!')).source).toBe('broken-link');
    expect(resolveBuild(buildFromRoute(parseRoute('#/car/designer/not-a-build!')).raw)).toEqual(factoryBuild('civic-type-r-fk8'));
    store.keepBuild(w16);
    expect(resolveBuild(buildFromRoute(parseRoute('#/car/designer/eyJ')).raw)).toEqual(w16);
    // A link that reads but names what is not there opens the nearest build, and says what it changed.
    const odd = encodeBuild({ ...w16, donor: 'no-such-car', engine: { catalogue: 'no-such-engine' } });
    const { build, notes } = resolveBuildWithNotes(buildFromRoute(parseRoute(`#/car/designer/${odd}`)).raw);
    expect(build).toEqual(factoryBuild('civic-type-r-fk8'));
    expect(notes.map((n) => n.id)).toEqual(['donor', 'engine']);
  });

  it('is in the menu as the car section\'s last tab, after the car\'s modes, and the builder\'s address is reserved', async () => {
    const { SECTIONS } = await import('../src/shell/registry.ts');
    const car = SECTIONS.find((s) => s.id === 'car')!;
    expect(car.pages?.map((p) => p.href)).toEqual([`#/car/${DEFAULT_CAR}`, '#/how', `#/car/${DEFAULT_CAR}?m=lift`, `#/car/${DEFAULT_CAR}?m=drive`, `#/car/${DEFAULT_CAR}?m=lap`, '#/car/designer']);
    expect(parseRoute('#/car/designer/abc').page).toBe('designer');
    expect(RESERVED.car).toContain('designer');
  });
});
