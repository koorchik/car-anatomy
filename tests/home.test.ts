// The root of the site (stage C7 of the whole-car plan): the empty address opens the engines or, behind the flag
// OVERVIEW_IS_HOME and `?home=car`, the overview of a car. The switch changes the empty address and nothing else, so
// every link given out before it opens the page it opened.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAR_LIST } from '../src/data/cars.ts';
import { CATALOGUE, pageChoices } from '../src/data/engines.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { SUSPENSION_PAGE_IDS } from '../src/data/suspension-links.ts';
import { encodeDesign } from '../src/designer/codec.ts';
import { DEFAULT_DESIGN } from '../src/designer/design.ts';
import { menuItems } from '../src/shell/menu-model.ts';
import { SECTIONS, sectionEntry } from '../src/shell/registry.ts';
import { HOME, homeFor, OVERVIEW_IS_HOME, parseRoute, QUERY_KEYS, type Home } from '../src/shell/routes.ts';
import { skeletonHtml } from '../src/shell/skeleton.ts';
import { UI_EN } from '../src/i18n/en/ui.ts';
import { carById } from '../src/data/cars.ts';
import { DEFAULT_CAR, OVERVIEW_CARS, overviewCarId } from '../src/ui/car/overview-cars.ts';

const ENGINES: Home = { section: 'engines', page: 'catalogue' };
const CAR: Home = { section: 'car', page: 'overview' };
const EMPTY = ['', '#', '#/', '#?lang=en', '#/?focus=engine'];

/** Addresses the site has given out: every page of every section, with and without the keys of their queries. */
const OLD_LINKS: string[] = [
  ...CATALOGUE.flatMap((entry) => pageChoices(entry.id).flatMap((choice) => [`#/engines/${choice.id}`, `#/designer/from/${choice.id}`, `#/sump/${choice.id}`, `#/engines/${choice.id}?m=dyno&l=oil,coolant`])),
  '#/engines',
  '#/designer',
  `#/designer/${encodeDesign(DEFAULT_DESIGN)}`,
  '#/sump',
  `#/sump/design/${encodeDesign(DEFAULT_DESIGN)}?k=dry&t=slick`,
  ...GEARBOX_PAGES.flatMap((page) => [`#/gearboxes/${page.id}`, ...page.variants.map((v) => `#/gearboxes/${page.id}/${v.id}?m=drive`)]),
  '#/gearboxes/designer',
  '#/suspensions',
  ...SUSPENSION_PAGE_IDS.flatMap((page) => [`#/suspensions/${page}`, ...CAR_LIST.map((car) => `#/suspensions/${page}/${car.id}?s=bump`)]),
  '#/suspensions/designer',
  '#/car',
  ...CAR_LIST.flatMap((car) => [`#/car/${car.id}`, `#/car/${car.id}?focus=gearbox`, `#/car/${car.id}?m=lap&ls=1200`, `#/engines/v8-cross?car=${car.id}`]),
  '#/car/designer',
  '#/no-such-section/x',
];

describe('home', () => {
  it('keeps the engines at the root until the owner flips the switch', () => {
    expect(OVERVIEW_IS_HOME).toBe(false);
    // Node has no address bar, so the flag alone decides here.
    expect(HOME).toEqual(ENGINES);
    for (const hash of EMPTY) expect(parseRoute(hash), hash).toMatchObject({ ...ENGINES, path: [] });
  });

  it('opens the overview at the root when the flag or ?home=car asks, and the engines when ?home=engines does', () => {
    expect(homeFor('')).toEqual(ENGINES);
    expect(homeFor('?home=car')).toEqual(CAR);
    expect(homeFor('?lang=en&home=car')).toEqual(CAR);
    expect(homeFor('', true)).toEqual(CAR);
    expect(homeFor('?home=engines', true)).toEqual(ENGINES);
    // A value nobody knows leaves the flag in charge.
    expect(homeFor('?home=gearboxes')).toEqual(ENGINES);
    expect(homeFor('?home=gearboxes', true)).toEqual(CAR);
    for (const hash of EMPTY) expect(parseRoute(hash, CAR), hash).toMatchObject({ ...CAR, path: [] });
    expect(parseRoute('#/?focus=engine', CAR).query).toEqual({ focus: 'engine' });
  });

  it('changes the empty address and nothing else', () => {
    expect(OLD_LINKS.length).toBeGreaterThan(500);
    for (const hash of OLD_LINKS) expect(parseRoute(hash, CAR), hash).toEqual(parseRoute(hash, ENGINES));
    // And each still opens the section its first word names, whichever page the root shows.
    const sectionOf: Record<string, string> = { engines: 'engines', designer: 'engines', sump: 'engines', gearboxes: 'gearboxes', suspensions: 'suspensions', car: 'car' };
    for (const hash of OLD_LINKS) {
      const first = hash.slice(2).split(/[/?]/)[0]!;
      expect(parseRoute(hash, CAR).section, hash).toBe(sectionOf[first] ?? 'not-found');
    }
  });

  it('shows at the root a car whose every system is real, and the section that draws it', () => {
    const route = parseRoute('', CAR);
    expect(sectionEntry(route).id).toBe('car');
    // The overview lists only cars with every system modelled (overview-cars.ts): the plan's condition for the root.
    expect(overviewCarId(route.path)).toBe(DEFAULT_CAR);
    expect(OVERVIEW_CARS).toContain(DEFAULT_CAR);
    expect(carById(DEFAULT_CAR)).toBeDefined();
    // The menu marks the car's item as the page shown.
    expect(menuItems(SECTIONS, route).find((item) => item.current)?.id).toBe('car');
    // The overview's keys work at the root as on its own address.
    expect(QUERY_KEYS.find((key) => key.key === 'focus')!.sections).toContain('car');
  });

  it('leads home from the site name, in the top bar and on the card of an unknown address', () => {
    const brands = [...skeletonHtml().matchAll(/<a class="brand" href="([^"]*)"/g)].map((m) => m[1]);
    expect(brands).toEqual(['#/', '#/']);
    expect(parseRoute(brands[0]!, CAR)).toMatchObject({ ...CAR, path: [] });
    expect(parseRoute(brands[0]!, ENGINES)).toMatchObject({ ...ENGINES, path: [] });
  });

  it('describes the whole site to search engines, not the engines alone', () => {
    const html = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
    for (const word of ['авто', 'двигун', 'коробк', 'підвіск']) expect(description, word).toContain(word);
    // The shell writes the description again as the page starts, in the visitor's language: the same text, or the
    // page would tell a search engine that runs scripts about the engines alone.
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'shell', 'app.ts'), 'utf8');
    const written = /setAttribute\('content', t\('([^']*)'\)\)/.exec(app)?.[1];
    expect(written).toBe(description);
    expect(UI_EN[description], 'English').toMatch(/transmissions.*suspensions/);
  });
});
