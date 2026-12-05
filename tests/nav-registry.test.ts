// The navigation every section shares (the plan of one layout, «Як розділ оголошує свої елементи»): each section of
// the registry declares a catalogue, every item and variant it lists opens the page that shows it, ← and → go round
// it, the count on «Усі …» covers it, its words have English, and every page gets its ItemNav from the shell: both
// neighbours on a catalogue page, «Усі …» on every page of the section.

import { describe, expect, it } from 'vitest';
import { DICTIONARIES, type DictionaryName } from '../src/i18n/dictionaries.ts';
import { UI_EN } from '../src/i18n/en/ui.ts';
import { neighbourHref, neighbours, type SectionCatalogue } from '../src/shell/catalogue.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';

const ENGLISH: Record<string, string> = Object.assign({}, UI_EN, ...(await Promise.all((Object.keys(DICTIONARIES) as DictionaryName[]).map((name) => DICTIONARIES[name].load()))));

const CATALOGUES = new Map<SectionEntry, SectionCatalogue>(await Promise.all(SECTIONS.map(async (entry) => [entry, await entry.catalogue()] as const)));

/** The pages of each section that are no item of its catalogue: a designer, the oil on track. */
const OTHER_PAGES: Record<string, string[]> = {
  engines: ['#/designer', '#/designer/from/v8-cross', '#/sump', '#/sump/b6/porsche-718-gt4-4-0'],
  gearboxes: ['#/gearboxes/designer'],
  suspensions: ['#/suspensions/designer'],
  car: ['#/car/designer'],
};

describe.each(SECTIONS.map((entry) => [entry.id, entry] as const))('the catalogue of %s', (id, entry) => {
  const catalogue = CATALOGUES.get(entry)!;
  const items = catalogue.items();

  it('lists items with ids of their own', () => {
    expect(items.length).toBeGreaterThan(1);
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

  it('goes round the items with ← and →', () => {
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

  it('counts at least every item and every variant on «Усі …»', () => {
    expect(catalogue.count()).toBeGreaterThanOrEqual(items.length);
    expect(catalogue.count()).toBeGreaterThanOrEqual(items.reduce((n, item) => n + Math.max(0, item.variants.length - 1), 0));
  });

  it('has English for its words', () => {
    for (const [name, word] of Object.entries(catalogue.words)) expect(ENGLISH[word()], `${name}: ${word()}`).toBeDefined();
  });

  it('gives every catalogue page both neighbours and «Усі …», and every other page «Усі …» without neighbours', () => {
    for (const item of items) {
      for (const href of [item.href, ...item.variants.map((v) => v.href)]) {
        const { nav, variants } = itemNavModel(entry, catalogue, parseRoute(href));
        expect(nav?.kind, href).toBe('catalogue');
        expect(nav?.prev?.href, href).toBeDefined();
        expect(nav?.next?.href, href).toBeDefined();
        expect(nav?.all.text, href).toMatch(/^Усі .+: \d/);
        expect(nav?.prev?.label, href).toContain(catalogue.words.prevItem());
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
        expect(n!.designer?.href).toBe('#/suspensions/designer');
        const current = variants!.list.filter((v) => v.current);
        expect(current.map((v) => parseRoute(v.href).path), hash).toEqual([[page.id, car.link.car]]);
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

describe('the gearboxes in the shared navigation', () => {
  const entry = SECTIONS.find((s) => s.id === 'gearboxes')!;
  const catalogue = CATALOGUES.get(entry)!;
  const model = (hash: string) => itemNavModel(entry, catalogue, parseRoute(hash));
  const nav = (hash: string) => model(hash).nav!;

  it('walks every gearbox page a visitor can open, in the menu’s order', async () => {
    const { GEARBOX_PAGES_SHOWN } = await import('../src/ui/gearboxes/load.ts');
    expect(catalogue.items().map((i) => i.id)).toEqual([...GEARBOX_PAGES_SHOWN]);
  });

  it('opens the first page on the section’s own address, and goes round from both ends', () => {
    expect(catalogue.locate(parseRoute('#/gearboxes'))?.item).toBe('manual-rwd');
    expect(nav('#/gearboxes/manual-rwd').prev!.href).toBe('#/gearboxes/awd');
    expect(nav('#/gearboxes/awd').next!.href).toBe('#/gearboxes/manual-rwd');
  });

  it('marks the variant shown among the page’s real gearboxes, and its own on the page’s address', () => {
    const own = model('#/gearboxes/manual-rwd');
    const e46 = model('#/gearboxes/manual-rwd/bmw-m3-e46');
    expect(own.variants!.list.find((v) => v.current)?.href).toBe('#/gearboxes/manual-rwd');
    expect(e46.variants!.list.find((v) => v.current)?.href).toBe('#/gearboxes/manual-rwd/bmw-m3-e46');
    // The car's mode and a demonstration open keep the page and its neighbours.
    expect(nav('#/gearboxes/manual-rwd/bmw-m3-e46?m=drive&demo=pull-away').next!.href).toBe('#/gearboxes/manual-transaxle');
  });

  it('leads from every catalogue page to the designer, and gives the designer «Усі коробки» alone', () => {
    for (const item of catalogue.items()) expect(nav(item.href).designer?.href, item.href).toBe('#/gearboxes/designer');
    const designer = nav('#/gearboxes/designer');
    expect(designer.kind).toBe('designer');
    expect(designer.designer).toBeUndefined();
  });
});
