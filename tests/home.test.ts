// The root of the site: the empty address and `#/` open the home page (src/home/), the front door with a card for
// every page of the menu. The home page changes the empty address and nothing else, so every link given out before it
// opens the page it opened; `?home=car` and `?home=engines` in the real query stay as aliases of the older roots.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAR_LIST, carById } from '../src/data/cars.ts';
import { CATALOGUE, engineById, pageChoices } from '../src/data/engines.ts';
import { gearboxById, GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { sumpCarFor } from '../src/data/sump-cars.ts';
import { suspensionCarLink, SUSPENSION_PAGE_IDS } from '../src/data/suspension-links.ts';
import { encodeDesign } from '../src/designer/codec.ts';
import { DEFAULT_DESIGN } from '../src/designer/design.ts';
import { demos, designerCards, menuHref, partsCars, readyCars, sectionCards } from '../src/home/home-cards.ts';
import { homeHtml } from '../src/home/home.ts';
import { modelsAbout } from '../src/shell/model-note.ts';
import { UI_EN } from '../src/i18n/en/ui.ts';
import { pageHasCar, pageShown, SECTIONS } from '../src/shell/registry.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { backToCar, menuItems, routeEntry } from '../src/shell/menu-model.ts';
import { formatRoute, HOME, HOME_PAGE, homeFor, parseRoute, QUERY_KEYS, type Home } from '../src/shell/routes.ts';
import { skeletonHtml } from '../src/shell/skeleton.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';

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
  ...CAR_LIST.flatMap((car) => [`#/car/${car.id}`, `#/car/${car.id}?focus=gearbox`, `#/car/${car.id}?m=lap&ls=1200`, `#/engines/v8-cross?car=${car.id}`, `#/gearboxes/manual-rwd?car=${car.id}&ret=car`]),
  '#/car/designer',
  '#/no-such-section/x',
];

/** Every `href="…"` of the home page's markup. */
const homeLinks = (): string[] => [...homeHtml().matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));

describe('home', () => {
  it('opens the home page on the empty address and on #/', () => {
    // Node has no address bar: the query asks for nothing, so the home page it is.
    expect(HOME).toEqual(HOME_PAGE);
    for (const hash of EMPTY) expect(parseRoute(hash), hash).toMatchObject({ section: 'home', page: 'home', path: [] });
    expect(parseRoute('#/?focus=engine').query).toEqual({ focus: 'engine' });
    // No section claims it: the shell shows the home page over whatever it shows (app.ts).
    expect(routeEntry(parseRoute('#/'), SECTIONS)).toBeNull();
    expect(formatRoute(parseRoute('#/'))).toBe('#/');
    // No item of the menu is the page shown, and there is no way back to a car from it.
    expect(menuItems(SECTIONS, parseRoute('#/')).some((item) => item.current)).toBe(false);
    expect(backToCar(parseRoute('#/?car=civic-type-r-fk8'))).toBeNull();
  });

  it('keeps ?home=car and ?home=engines as aliases of the older roots', () => {
    expect(homeFor('')).toEqual(HOME_PAGE);
    expect(homeFor('?home=car')).toEqual(CAR);
    expect(homeFor('?lang=en&home=car')).toEqual(CAR);
    expect(homeFor('?home=engines')).toEqual(ENGINES);
    // A value nobody knows leaves the home page in charge.
    expect(homeFor('?home=gearboxes')).toEqual(HOME_PAGE);
    for (const hash of EMPTY) expect(parseRoute(hash, CAR), hash).toMatchObject({ ...CAR, path: [] });
    for (const hash of EMPTY) expect(parseRoute(hash, ENGINES), hash).toMatchObject({ ...ENGINES, path: [] });
    expect(parseRoute('#/?focus=engine', CAR).query).toEqual({ focus: 'engine' });
  });

  it('changes the empty address and nothing else', () => {
    expect(OLD_LINKS.length).toBeGreaterThan(500);
    for (const hash of OLD_LINKS) {
      expect(parseRoute(hash, CAR), hash).toEqual(parseRoute(hash, HOME_PAGE));
      expect(parseRoute(hash, ENGINES), hash).toEqual(parseRoute(hash, HOME_PAGE));
    }
    // And each still opens the section its first word names, whichever page the root shows.
    const sectionOf: Record<string, string> = { engines: 'engines', designer: 'engines', sump: 'engines', gearboxes: 'gearboxes', suspensions: 'suspensions', car: 'car' };
    for (const hash of OLD_LINKS) {
      const first = hash.slice(2).split(/[/?]/)[0]!;
      expect(parseRoute(hash).section, hash).toBe(sectionOf[first] ?? 'not-found');
    }
  });

  it('starts a visit afresh: a link home carries no visitor context', () => {
    const win: RouterWindow = { location: { hash: '#/designer?car=civic-type-r-fk8&ret=car', origin: 'https://example.org', pathname: '/', search: '' }, history: { replaceState() {} } };
    const router = new Router(() => win);
    expect(router.link('#/')).toBe('#/');
    // Other pages keep it, as before.
    expect(router.link('#/sump')).toBe('#/sump?car=civic-type-r-fk8&ret=car');
  });

  it('leads home from the site name, in the top bar, the sheet and on the card of an unknown address', () => {
    const brands = [...skeletonHtml().matchAll(/<a class="brand" href="([^"]*)"/g)].map((m) => m[1]);
    expect(brands).toEqual(['#/', '#/']);
    expect(parseRoute(brands[0]!)).toMatchObject({ section: 'home', path: [] });
    expect(readFileSync(join(import.meta.dirname, '..', 'src', 'shell', 'menu.ts'), 'utf8')).toContain('<a class="sheet-home" href="#/">');
  });

  it('has a card for every page of the menu, leading where the menu does', () => {
    const cards = [...sectionCards(), ...designerCards()];
    const keys = cards.map((card) => `${card.section}/${card.page}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of SECTIONS) for (const page of entry.pages ?? []) expect(keys, `${entry.id}/${page.key}`).toContain(`${entry.id}/${page.key}`);
    for (const card of cards) {
      const href = menuHref(card.section, card.page);
      expect(parseRoute(href), href).toMatchObject({ section: card.section, page: card.page });
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.text.length, card.title).toBeGreaterThan(40);
    }
  });

  it('opens a page with every link it has: no link leads home again, nowhere or to a page not shown', () => {
    const links = homeLinks();
    expect(links.length).toBeGreaterThan(25);
    for (const href of links) {
      const route = parseRoute(href);
      if (href === '#/') continue;
      expect(route.section, href).not.toBe('not-found');
      expect(route.section, href).not.toBe('home');
      if (route.section !== 'home' && route.section !== 'not-found' && route.page === 'catalogue' && route.path[0] && route.section !== 'engines') {
        expect(pageShown(route.section, route.path[0]), href).toBe(true);
      }
      // A key of a query means there what the table says.
      for (const [key, value] of Object.entries(route.query)) {
        const known = QUERY_KEYS.find((k) => k.key === key);
        expect(known, `${href}: ${key}`).toBeDefined();
        if (route.section !== 'home' && route.section !== 'not-found') {
          expect(known!.sections, `${href}: ${key}`).toContain(route.section);
          const values = known!.values?.[route.section];
          if (values) expect(values, `${href}: ${key}`).toContain(value);
        }
      }
    }
  });

  it('shows the cars of the overview, with their records\' names, years and drive', () => {
    const cars = readyCars();
    expect(cars.map((car) => car.id)).toEqual([...OVERVIEW_CARS]);
    for (const car of cars) {
      const record = carById(car.id)!;
      expect(record, car.id).toBeDefined();
      expect(car.name, car.id).toBe(record.name);
      expect(car.years, car.id).toBe(record.years.replace('-', '–'));
      expect(car.drive, car.id).toBe(record.drive);
      expect(car.engine, car.id).toBe(record.mount.position);
      expect(parseRoute(`#/car/${car.id}`)).toMatchObject({ section: 'car', page: 'overview', path: [car.id] });
    }
  });

  it('shows the 718 Cayman GT4 by its parts, each of which opens that car\'s page', () => {
    const [gt4] = partsCars();
    expect(gt4!.id).toBe('porsche-718-cayman-gt4');
    const record = carById(gt4!.id)!;
    expect(gt4!.name).toBe(record.name);
    expect(gt4!.drive).toBe(record.drive);
    expect(gt4!.engine).toBe(record.mount.position);
    // Not on the overview yet: once it is, it moves to the ready cars.
    expect(OVERVIEW_CARS).not.toContain(gt4!.id);
    const [engine, gearbox, suspension, sump] = gt4!.links.map((link) => parseRoute(link.href));
    expect(engineById(engine!.path.join('/'))?.id).toBe(record.engine);
    expect(gearboxById(gearbox!.path.join('/'))?.id).toBe('dct/porsche-718-cayman-gt4');
    expect(pageShown('gearboxes', gearbox!.path[0]!)).toBe(true);
    expect(suspensionCarLink(suspension!.path[0]!, gt4!.id)).toBeDefined();
    expect(pageHasCar('suspensions', suspension!.path[0]!, gt4!.id)).toBe(true);
    expect(sumpCarFor(sump!.path.join('/'))?.engineId).toBe(record.engine);
  });

  it('starts from demonstrations that exist', () => {
    for (const demo of demos()) expect(parseRoute(demo.href).section, demo.href).not.toBe('not-found');
    expect(demos().length).toBeGreaterThanOrEqual(3);
  });

  it('says how the models are made with the words of the card every page opens', () => {
    const html = homeHtml();
    for (const word of ['Як влаштовані моделі на сайті', 'Що рахується', 'Що спрощено', 'Звідки цифри']) expect(html).toContain(word);
    expect(html).toContain(modelsAbout().lead);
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
