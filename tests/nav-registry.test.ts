// The navigation every section shares (the plan of one layout, «Як розділ оголошує свої елементи»): each section of
// the registry declares a catalogue, every item and variant it lists opens the page that shows it, ← and → go round
// it, the count on «Усі …» covers it, its words have English, and every page gets its ItemNav from the shell: both
// neighbours on a catalogue page, «Усі …» on every page of the section.

import { describe, expect, it } from 'vitest';
import { DICTIONARIES, type DictionaryName } from '../src/i18n/dictionaries.ts';
import { LOADER_EN } from '../src/i18n/en/loader.ts';
import { lacksPage, neighbourHref, neighbours, pageName, SHORT_NAME, type SectionCatalogue } from '../src/shell/catalogue.ts';
import { itemNavModel, sceneToSay } from '../src/shell/nav.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { SumpPage } from '../src/ui/sump/sump-page.ts';
import { sumpWalk } from '../src/ui/sump/walk.ts';
import type { CarId } from '../src/data/ids.ts';

const PARTS: Record<string, string>[] = await Promise.all((Object.keys(DICTIONARIES) as DictionaryName[]).map((name) => DICTIONARIES[name].load()));
const ENGLISH: Record<string, string> = Object.fromEntries([LOADER_EN, ...PARTS].flatMap((part) => Object.entries(part)));

const CATALOGUES = new Map<SectionEntry, SectionCatalogue>(await Promise.all(SECTIONS.map(async (entry) => [entry, await entry.catalogue()] as const)));

/** The pages of each section that are no item of its catalogue: a designer, the oil on track, the cylinder. */
const OTHER_PAGES: Record<string, string[]> = {
  engines: ['#/designer', '#/designer/from/v8-cross', '#/sump', '#/sump/b6/porsche-718-gt4-4-0', '#/cylinder', '#/cylinder/i4/bmw-m3-e30-s14'],
  gearboxes: ['#/gearboxes/designer'],
  suspensions: ['#/suspensions/designer'],
  tyres: ['#/tyres', '#/tyres?t=winter', '#/tyres/attack'],
  brakes: ['#/brakes/stop', '#/brakes/designer', '#/brakes/designer/from/gt4-drums'],
  car: ['#/car/designer', '#/how', '#/how/gears'],
};

describe.each(SECTIONS.map((entry) => [entry.id, entry] as const))('the catalogue of %s', (id, entry) => {
  const catalogue = CATALOGUES.get(entry)!;
  const items = catalogue.items();
  // A new section may have one page open yet, its other cards still to come: nothing to walk to.
  const walks = items.length > 1;

  it('lists items with ids of their own', () => {
    expect(items.length).toBeGreaterThan(0);
    if (!walks) expect(catalogue.count(), 'the types to come').toBeGreaterThan(1);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('opens every item and variant on the page that shows it', () => {
    for (const item of items) {
      const route = parseRoute(item.href);
      expect(route.section, item.href).toBe(id);
      expect(entry.kind(route), item.href).toBe('catalogue');
      expect(catalogue.locate(route)?.item, item.href).toBe(item.id);
      for (const variant of item.variants) {
        const at = catalogue.locate(parseRoute(variant.href));
        expect(at, variant.href).toEqual({ item: item.id, variant: variant.id });
      }
      // An item's own address shows its first variant, its own example.
      if (item.variants.length) expect(catalogue.locate(route)?.variant, item.href).toBe(item.variants[0]!.id);
    }
  });

  it('names a page before its text comes, as the text will', async () => {
    const pages = [...items.flatMap((i) => [i.href, ...i.variants.slice(1).map((v) => v.href)]), ...(OTHER_PAGES[id] ?? [])];
    const named = pages.filter((href) => entry.kind(parseRoute(href)) === 'catalogue' && pageName(catalogue, parseRoute(href)));
    expect(named).toEqual(expect.arrayContaining(items.map((i) => i.href)));
    for (const href of named) expect((await entry.text!(parseRoute(href)))?.title, href).toBe(pageName(catalogue, parseRoute(href)));
    for (const variant of items.flatMap((i) => i.variants.slice(1))) expect(pageName(catalogue, parseRoute(variant.href)), variant.href).toBeNull();
  });

  it.runIf(walks)('goes round the items with ← and →', () => {
    const first = neighbours(catalogue, parseRoute(items[0]!.href))!;
    const last = neighbours(catalogue, parseRoute(items[items.length - 1]!.href))!;
    expect(first.prev.id).toBe(items[items.length - 1]!.id);
    expect(first.next.id).toBe(items[1]!.id);
    expect(last.next.id).toBe(items[0]!.id);
    // Walking forward from the first item comes back to it after every item, once each.
    const seen: string[] = [];
    let route = parseRoute(items[0]!.href);
    for (let i = 0; i < items.length; i++) {
      const at = neighbours(catalogue, route)!;
      seen.push(at.item.id);
      route = parseRoute(neighbourHref(catalogue, route, at.next));
    }
    expect(seen).toEqual(items.map((i) => i.id));
    expect(catalogue.locate(route)?.item).toBe(items[0]!.id);
  });

  it('knows every page it lists, the menu lists and its links lead to, and none of a mistyped address', () => {
    const lacks = (hash: string): boolean => lacksPage(catalogue, parseRoute(hash));
    const known = [...items.flatMap((item) => [item.href, ...item.variants.map((v) => v.href)]), ...(entry.pages ?? []).map((page) => page.href), ...(OTHER_PAGES[id] ?? [])];
    for (const hash of known) expect(lacks(hash), hash).toBe(false);
    for (const item of items) expect(lacks(`${item.href}?car=no-such-car&s=nothing`), item.href).toBe(false);
    const own = items[0]!.href.replace(items[0]!.id, 'no-such-page');
    expect(lacks(own), own).toBe(true);
    expect(lacks(`${own}?m=dyno`), own).toBe(true);
  });

  it('counts at least every item and every variant on «Усі …»', () => {
    expect(catalogue.count()).toBeGreaterThanOrEqual(items.length);
    expect(catalogue.count()).toBeGreaterThanOrEqual(items.reduce((n, item) => n + Math.max(0, item.variants.length - 1), 0));
  });

  it('says which type a page shows, and gives every item a short name of its own for the neighbours’ buttons', () => {
    const shorts = items.map((item) => item.short?.() ?? '');
    for (const [i, short] of shorts.entries()) {
      expect(short.length, items[i]!.id).toBeGreaterThan(0);
      expect(short.length, short).toBeLessThanOrEqual(SHORT_NAME);
    }
    expect(new Set(shorts).size, shorts.join(', ')).toBe(shorts.length);
    items.forEach((item, i) => {
      for (const href of [item.href, ...item.variants.map((v) => v.href)]) {
        const { nav } = itemNavModel(entry, catalogue, parseRoute(href));
        expect(nav!.types, href).toBe(walks ? catalogue.types({ n: i + 1, of: items.length }) : undefined);
        if (!walks) continue;
        expect(nav!.types, href).toContain(`${i + 1} з ${items.length}`);
        expect([nav!.prev!.text, nav!.next!.text], href).toEqual([shorts.at(i - 1), shorts[(i + 1) % shorts.length]]);
        // One width on every page, so that a second click on 'Next' in the same place goes on.
        expect(nav!.stepNames, href).toEqual(shorts);
      }
    });
  });

  it('has English for its words', () => {
    for (const [name, word] of Object.entries(catalogue.words)) expect(ENGLISH[word()], `${name}: ${word()}`).toBeDefined();
    // A short name may be the same in both languages (I4, Civic Type R): only a Ukrainian one needs its English.
    for (const item of items) if (/[а-яіїєґ]/i.test(item.short!())) expect(ENGLISH[item.short!()], item.short!()).toBeDefined();
  });

  it('gives every catalogue page both neighbours, if there are any, and «Усі …», and every other page «Усі …» without neighbours', () => {
    for (const item of items) {
      for (const href of [item.href, ...item.variants.map((v) => v.href)]) {
        const { nav, variants } = itemNavModel(entry, catalogue, parseRoute(href));
        expect(nav?.kind, href).toBe('catalogue');
        expect(nav?.prev !== undefined, href).toBe(walks);
        expect(nav?.next !== undefined, href).toBe(walks);
        expect(nav?.all.text, href).toMatch(/^Усі .+: \d/);
        if (walks) expect(nav?.prev?.label, href).toContain(catalogue.words.prevItem());
        if (item.variants.length > 1) expect(variants?.list.filter((v) => v.current), href).toHaveLength(1);
      }
    }
    for (const href of OTHER_PAGES[id] ?? []) {
      const route = parseRoute(href);
      expect(route.section, href).toBe(id);
      const { nav, variants } = itemNavModel(entry, catalogue, route);
      expect(nav?.kind, href).not.toBe('catalogue');
      expect(nav?.prev, href).toBeUndefined();
      expect(nav?.next, href).toBeUndefined();
      expect(nav?.all.text, href).toMatch(/^Усі /);
      expect(nav?.types, href).toBeUndefined();
      expect(variants, href).toBeUndefined();
    }
  });
});

describe('the shared navigation on old addresses', () => {
  const entry = (id: string) => SECTIONS.find((s) => s.id === id)!;
  const nav = (hash: string, link?: (hash: string) => string) => {
    const route = parseRoute(hash);
    const e = entry(route.section);
    return itemNavModel(e, CATALOGUES.get(e)!, route, link).nav!;
  };

  it('finds the item on an address with a mode, a scene or a demonstration', () => {
    expect(nav('#/engines/v8-cross?m=dyno').prev).toBeDefined();
    expect(nav('#/gearboxes/manual-rwd?m=drive').next).toBeDefined();
    expect(nav('#/gearboxes/manual-rwd?demo=synchro').next).toBeDefined();
    expect(nav('#/suspensions/macpherson?s=roll').next).toBeDefined();
  });

  it('keeps the car’s mode and the suspension’s scene when ← → go on', () => {
    expect(nav('#/car/bmw-m3-e30?m=lift').next!.href).toMatch(/\?m=lift$/);
    expect(nav('#/suspensions/macpherson?s=roll').next!.href).toBe('#/suspensions/double-wishbone?s=roll');
    // The engine's dyno is the page's own choice: the next engine opens as it opens.
    expect(nav('#/engines/v8-cross?m=dyno').next!.href).not.toContain('m=dyno');
  });

  it('walks the suspension types from a car’s page in any scene, the car marked among the chips', async () => {
    const { SUSPENSION_PAGES } = await import('../src/data/suspensions.ts');
    const e = entry('suspensions');
    const catalogue = CATALOGUES.get(e)!;
    for (const page of SUSPENSION_PAGES) {
      for (const car of page.cars) {
        const hash = `#/suspensions/${page.id}/${car.link.car}?s=roll`;
        const { nav: n, variants } = itemNavModel(e, catalogue, parseRoute(hash));
        // ← → go to the next type itself, not to a car of it, and keep the scene.
        expect(parseRoute(n!.next!.href).path, hash).toHaveLength(1);
        expect(n!.next!.href, hash).toMatch(/\?s=roll$/);
        expect(n!.prev!.href, hash).toMatch(/\?s=roll$/);
        expect(n!.all.text).toMatch(/^Усі підвіски: \d/);
        expect(n!.designer?.href).toBe(`#/suspensions/designer/from/${car.link.car}`);
        const current = variants!.list.filter((v) => v.current);
        expect(current.map((v) => parseRoute(v.href).path), hash).toEqual([[page.id, car.link.car]]);
        // Another car opens on the same scene.
        for (const v of variants!.list) expect(v.href, hash).toMatch(/\?s=roll$/);
      }
    }
  });

  it('writes the neighbours as the router does, so the way back to the car stays', () => {
    const link = (hash: string) => `${hash}${hash.includes('?') ? '&' : '?'}car=bmw-m3-e30`;
    const n = nav('#/engines/v8-cross?car=bmw-m3-e30', link);
    expect(n.prev!.href).toMatch(/car=bmw-m3-e30$/);
    expect(n.next!.href).toMatch(/car=bmw-m3-e30$/);
  });
});

describe('the oil on track, a tool page of the engines that walks its own list', () => {
  const engines = SECTIONS.find((s) => s.id === 'engines')!;
  const catalogue = CATALOGUES.get(engines)!;
  const SUMP_ROUTES = ['#/sump', '#/sump/b6/porsche-718-gt4-4-0', '#/sump/i4/civic-type-r-k20c1?k=dry&t=semi&o=-1&a=1&w=rear&ls=1200', '#/sump/v8-cross', '#/sump/design/abc'];

  it('is no item of the catalogue: locate() finds nothing there and the page is a tool', () => {
    for (const hash of SUMP_ROUTES) {
      const route = parseRoute(hash);
      expect(route.page, hash).toBe('sump');
      expect(engines.kind(route), hash).toBe('tool');
      expect(catalogue.locate(route), hash).toBeNull();
    }
  });

  it('goes round its engines in their cars, the same list as its selector, each opening its car', () => {
    /** The engine of the car a link of the walk opens. */
    const opens = (href: string): string => {
      const route = parseRoute(href);
      expect(route.page, href).toBe('sump');
      const { source } = SumpPage.parse(route);
      if (source?.kind !== 'car') throw new Error(`${href} opens no car`);
      return source.car.engineId;
    };
    const seen: string[] = [];
    let at: string = SUMP_CARS[0]!.engineId;
    for (let i = 0; i < SUMP_CARS.length; i++) {
      seen.push(at);
      const next = opens(sumpWalk(at).next.href);
      // ← undoes →.
      expect(opens(sumpWalk(next).prev.href), next).toBe(at);
      at = next;
    }
    expect(seen).toEqual(SUMP_CARS.map((c) => c.engineId));
    expect(at).toBe(SUMP_CARS[0]!.engineId);
  });

  it('puts an engine outside the list, or a design, before its first car', () => {
    for (const id of ['v8-cross', null]) {
      const walk = sumpWalk(id);
      expect(walk.next.href).toBe(sumpWalk(SUMP_CARS[SUMP_CARS.length - 1]!.engineId).next.href);
      expect(walk.prev.href).toBe(sumpWalk(SUMP_CARS[0]!.engineId).prev.href);
    }
  });

  it('gives its ItemNav the neighbours of its own list, with «Усі двигуни», and no variants', () => {
    const walk = sumpWalk('b6/porsche-718-gt4-4-0');
    const link = (hash: string) => `${hash}${hash.includes('?') ? '&' : '?'}car=bmw-m3-e30`;
    const { nav, variants } = itemNavModel(engines, catalogue, parseRoute('#/sump/b6/porsche-718-gt4-4-0?car=bmw-m3-e30'), link, walk);
    expect(nav?.kind).toBe('tool');
    expect(nav?.prev?.href).toBe(link(walk.prev.href));
    expect(nav?.next?.href).toBe(link(walk.next.href));
    expect(nav?.prev?.label).toBe(`${catalogue.words.prevItem()}: ${walk.prev.title}`);
    expect(nav?.next?.label).toBe(`${catalogue.words.nextItem()}: ${walk.next.title}`);
    expect(nav?.all.text).toMatch(/^Усі двигуни: \d/);
    expect(nav?.designer).toBeUndefined();
    expect(variants).toBeUndefined();
  });
});

describe('the comparison of drives, a catalogue page that walks its own cars', () => {
  it('puts the page’s list before the catalogue’s neighbours and keeps «Усі …»', () => {
    const drivetrains = SECTIONS.find((s) => s.id === 'drivetrains')!;
    const catalogue = CATALOGUES.get(drivetrains)!;
    const walk = { prev: { href: '#/drivetrains?c=bmw-m3-e30', title: 'one' }, next: { href: '#/drivetrains?c=toyota-gr-yaris', title: 'two' } };
    const route = parseRoute('#/drivetrains?c=porsche-718-cayman-gt4');
    // Of itself the catalogue would lead away, to the page of the next layout.
    const own = itemNavModel(drivetrains, catalogue, route, undefined, walk).nav!;
    expect([own.prev?.href, own.next?.href]).toEqual([walk.prev.href, walk.next.href]);
    expect(own.all.text).toMatch(/^Усі приводи: \d/);
  });

  it('a layout’s page walks the layouts, its own scene kept', () => {
    const drivetrains = SECTIONS.find((s) => s.id === 'drivetrains')!;
    const { nav } = itemNavModel(drivetrains, CATALOGUES.get(drivetrains)!, parseRoute('#/drivetrains/mr?s=flow'));
    expect(nav?.kind).toBe('catalogue');
    expect(nav?.next?.href).toMatch(/s=flow$/);
  });
});

describe('the gearboxes in the shared navigation', () => {
  const entry = SECTIONS.find((s) => s.id === 'gearboxes')!;
  const catalogue = CATALOGUES.get(entry)!;
  const model = (hash: string) => itemNavModel(entry, catalogue, parseRoute(hash));
  const nav = (hash: string) => model(hash).nav!;

  it('walks every gearbox page a visitor can open, in the menu’s order', async () => {
    const { GEARBOX_PAGES_SHOWN } = await import('../src/ui/gearboxes/load.ts');
    expect(catalogue.items().map((i) => i.id)).toEqual([...GEARBOX_PAGES_SHOWN]);
  });

  it('walks each page with a section of its own under the name and section it declares, so a page moves by its entry', async () => {
    const { OWN_PAGES, ownPagesOf } = await import('../src/ui/gearboxes/own-pages.ts');
    const items = catalogue.items();
    for (const page of ownPagesOf('gearboxes')) {
      const item = items.find((i) => i.id === page.id);
      expect(item?.title(), page.id).toBe(page.title());
      expect(catalogue.locate(parseRoute(item!.href))?.item).toBe(page.id);
    }
    // Every page is declared for one section, and the gearbox catalogue walks no other section's page.
    for (const page of OWN_PAGES) expect(SECTIONS.map((s) => s.id), page.id).toContain(page.section);
    const foreign = OWN_PAGES.filter((p) => p.section !== 'gearboxes').map((p) => p.id);
    expect(items.filter((i) => foreign.some((id) => id === i.id))).toEqual([]);
  });

  it('opens the first page on the section’s own address, and goes round from both ends', () => {
    const items = catalogue.items();
    expect(catalogue.locate(parseRoute('#/gearboxes'))?.item).toBe('manual-rwd');
    expect(nav('#/gearboxes/manual-rwd').prev!.href).toBe(items.at(-1)!.href);
    expect(nav(items.at(-1)!.href!).next!.href).toBe('#/gearboxes/manual-rwd');
  });

  it('marks the variant shown among the page’s real gearboxes, and its own on the page’s address', () => {
    const own = model('#/gearboxes/manual-rwd');
    const e46 = model('#/gearboxes/manual-rwd/bmw-m3-e46');
    expect(own.variants!.list.find((v) => v.current)?.href).toBe('#/gearboxes/manual-rwd');
    expect(e46.variants!.list.find((v) => v.current)?.href).toBe('#/gearboxes/manual-rwd/bmw-m3-e46');
    // The car's mode and a demonstration open keep the page and its neighbours.
    expect(nav('#/gearboxes/manual-rwd/bmw-m3-e46?m=drive&demo=pull-away').next!.href).toBe('#/gearboxes/manual-transaxle');
  });

  it('leads to the designer only from a gearbox the designer opens as that very gearbox', async () => {
    const { designFromRecord } = await import('../src/gearbox-designer/presets.ts');
    const { recordById } = await import('../src/gearbox-designer/from-table.ts');
    // Asked of the designer itself, not of the rule the link follows: null where it can make no copy.
    const copyOf = (id: string): string | null => {
      try {
        return designFromRecord(recordById(id)!).factory?.gearbox ?? null;
      } catch {
        return null;
      }
    };
    const linked: string[] = [];
    for (const item of catalogue.items()) {
      for (const page of [item, ...item.variants]) {
        const link = nav(page.href).designer?.href;
        expect(link, page.href).toBe(copyOf(page.id) === page.id ? `#/gearboxes/designer/from/${page.id}` : undefined);
        if (!link) continue;
        linked.push(page.id);
        // The address carries the id whole, as the designer reads it back.
        const route = parseRoute(link);
        expect(route, link).toMatchObject({ section: 'gearboxes', page: 'designer', path: ['from', ...page.id.split('/')] });
      }
    }
    expect([...new Set(linked)].sort()).toEqual(['dct/porsche-718-cayman-gt4', 'manual-rwd', 'manual-rwd/bmw-m3-e46', 'manual-transaxle', 'manual-transaxle/porsche-911-carrera-t-992']);
    // The section's own address shows the first page's gearbox.
    expect(nav('#/gearboxes').designer?.href).toBe('#/gearboxes/designer/from/manual-rwd');
  });

  it('gives the designer «Усі коробки» alone', () => {
    const designer = nav('#/gearboxes/designer');
    expect(designer.kind).toBe('designer');
    expect(designer.designer).toBeUndefined();
  });
});

describe('the cars\' walk in a mode', () => {
  const cars = CATALOGUES.get(SECTIONS.find((entry) => entry.id === 'car')!)!;

  it('keeps the mode and passes over a car without it, so ← → never drop the visitor out of the mode', async () => {
    const { CAR_MODES, carHasMode } = await import('../src/ui/car/modes.ts');
    for (const mode of CAR_MODES) {
      const ids = cars.items().map((item) => item.id as CarId).filter((id) => carHasMode(id, mode));
      // Walking forward from the first car with the mode visits every car with it, once each, and none without.
      const seen: string[] = [];
      let route = parseRoute(`#/car/${ids[0]}${mode === 'overview' ? '' : `?m=${mode}`}`);
      for (let i = 0; i < ids.length; i++) {
        const at = neighbours(cars, route)!;
        seen.push(at.item.id);
        expect(carHasMode(at.prev.id as CarId, mode), `${mode} ← from ${at.item.id}`).toBe(true);
        const href = neighbourHref(cars, route, at.next);
        if (mode !== 'overview') expect(href, mode).toContain(`m=${mode}`);
        route = parseRoute(href);
      }
      expect(seen, mode).toEqual(ids);
    }
    // The lap steps from the 718 past the M3, which is not on the oil page and has no lap, to the WRX STI's.
    const cayman = neighbours(cars, parseRoute('#/car/porsche-718-cayman-gt4?m=lap'))!;
    expect(cayman.next.id).toBe('subaru-wrx-sti-va');
    // The WRX STI drives too, so the M3's drive steps on to it.
    expect(neighbours(cars, parseRoute('#/car/bmw-m3-e30?m=drive'))!.next.id).toBe('subaru-wrx-sti-va');
    // Without a mode the walk goes through every car, the M3 too.
    expect(neighbours(cars, parseRoute('#/car/porsche-718-cayman-gt4'))!.next.id).toBe('bmw-m3-e30');
  });
});

describe('an address that names what a section has not', () => {
  const lacks = (hash: string): boolean => {
    const route = parseRoute(hash);
    return lacksPage(CATALOGUES.get(SECTIONS.find((s) => s.id === route.section)!)!, route);
  };

  it('is told from a page there is, variants and all', () => {
    for (const hash of ['#/engines/rotary', '#/engines/v8-cross/nosuch', '#/sump/nosuch', '#/gearboxes/manual-rwd/nosuch', '#/drivetrains/mr/nosuch', '#/car/nosuch', '#/tyres/rain']) expect(lacks(hash), hash).toBe(true);
  });

  it('leaves alone the pages that answer for themselves', () => {
    // A car a suspension page does not list, a layout's own car by its name, a design, and the tools that say what they opened.
    for (const hash of ['#/engines', '#/suspensions/macpherson/nosuch', '#/drivetrains/mr/porsche-718-cayman-gt4?s=flow', '#/sump/design/abc', '#/sump/r2', '#/cylinder/nosuch', '#/designer/from/nosuch', '#/drivetrains/pair/a/b']) {
      expect(lacks(hash), hash).toBe(false);
    }
  });
});

describe('the scene an address names', () => {
  const modes = [
    { key: 'load', label: '', href: '#/drivetrains/rr', current: true },
    { key: 'ice', label: '', href: '#/drivetrains/rr?s=ice', current: false },
    { key: 'corner', label: '', href: '#/drivetrains/rr?s=corner', current: false, disabled: 'no' },
  ];
  const said = (query: string, of = modes) => sceneToSay(parseRoute(`#/drivetrains/rr${query}`), of);

  it('stays while the page has it, and is the one shown where it has not', () => {
    expect(said('?s=ice&t=winter')).toBeUndefined();
    expect(said('')).toBeUndefined();
    // ← → brought it from a page that has the scene: the first scene is shown, whose address needs no key.
    expect(said('?s=vector')).toBeNull();
    expect(said('?s=corner')).toBeNull();
    expect(said('?s=vector', modes.map((mode) => ({ ...mode, current: mode.key === 'ice' })))).toBe('ice');
  });

  it('is left alone on a page without scenes', () => {
    expect(sceneToSay(parseRoute('#/car/designer?s=1'), undefined)).toBeUndefined();
  });
});
