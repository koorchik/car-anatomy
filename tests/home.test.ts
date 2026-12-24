// The root of the site: the empty address and `#/` open the home page (src/home/), the front door with a card for
// every page of the menu. The home page changes the empty address and nothing else, so every link given out before it
// opens the page it opened; `?home=car` and `?home=engines` in the real query stay as aliases of the older roots.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CAR_LIST, carById } from '../src/data/cars.ts';
import { CATALOGUE, pageChoices } from '../src/data/engines.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { SUSPENSION_PAGE_IDS } from '../src/data/suspension-links.ts';
import { encodeDesign } from '../src/designer/codec.ts';
import { DEFAULT_DESIGN } from '../src/designer/design.ts';
import { catalogueSummary, demos, designerCards, menuHref, partsCars, readyCars, sectionCards, toolCards, type CatalogueSummary } from '../src/home/home-cards.ts';
import { homeHelpHtml } from '../src/home/home-top-bar.ts';
import { homeHtml, sectionCardHtml } from '../src/home/home.ts';
import type { SectionCatalogue } from '../src/shell/catalogue.ts';
import { allLabel } from '../src/shell/catalogue-table.ts';
import { modelsAbout } from '../src/shell/models-about.ts';
import { UI_EN } from '../src/i18n/en/ui.ts';
import { pageShown, SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { backToCar, menuItems, routeEntry, sectionLabel, tabLabel } from '../src/shell/menu-model.ts';
import { formatRoute, HOME, HOME_PAGE, homeFor, parseRoute, QUERY_KEYS, type Home } from '../src/shell/routes.ts';
import { skeletonHtml } from '../src/shell/skeleton.ts';
import { topBarHtml } from '../src/shell/top-bar.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { chain, importsOf, reachable, ROOT } from './import-graph.ts';

/** Each section's catalogue, as the home page fetches it, and what its card says of it. */
const CATALOGUES = new Map<SectionEntry, SectionCatalogue>(await Promise.all(SECTIONS.map(async (entry) => [entry, await entry.catalogue()] as const)));
const SUMMARIES: Record<string, CatalogueSummary> = Object.fromEntries([...CATALOGUES].map(([entry, catalogue]) => [entry.id, catalogueSummary(entry, catalogue)]));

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
    const sectionOf: Record<string, string> = { engines: 'engines', designer: 'engines', sump: 'engines', cylinder: 'engines', gearboxes: 'gearboxes', suspensions: 'suspensions', car: 'car' };
    for (const hash of OLD_LINKS) {
      const first = hash.slice(2).split(/[/?]/)[0]!;
      expect(parseRoute(hash).section, hash).toBe(sectionOf[first] ?? 'not-found');
    }
  });

  it('starts a visit afresh: a link home carries no visitor context', () => {
    const win: RouterWindow = { location: { hash: '#/designer?car=civic-type-r-fk8&ret=car', origin: 'https://example.org', pathname: '/', search: '', replace() {} }, history: { replaceState() {} } };
    const router = new Router(() => win);
    expect(router.link('#/')).toBe('#/');
    // Other pages keep it, as before.
    expect(router.link('#/sump')).toBe('#/sump?car=civic-type-r-fk8&ret=car');
  });

  it('leads home from the site name, in the top bar, the sheet and on the card of an unknown address', () => {
    const brands = [...skeletonHtml().matchAll(/<a class="brand" href="([^"]*)"/g)].map((m) => m[1]);
    expect(brands).toEqual(['#/', '#/']);
    expect(parseRoute(brands[0]!)).toMatchObject({ section: 'home', path: [] });
    expect(readFileSync(join(import.meta.dirname, '..', 'src', 'shell', 'menu.ts'), 'utf8')).toContain('<a class="sheet-home" href="#/"');
  });

  it('builds a card for every section of the menu from the registry, with its catalogue\'s count', () => {
    const cards = sectionCards();
    expect(cards.map((card) => card.section)).toEqual(menuItems(SECTIONS, parseRoute('#/')).map((item) => item.id));
    const html = homeHtml(SUMMARIES);
    for (const entry of SECTIONS) {
      const card = cards.find((c) => c.section === entry.id)!;
      expect(card, entry.id).toBeDefined();
      // The menu's name and where its item leads.
      expect(card.title).toBe(sectionLabel(entry.id));
      expect(card.href).toBe(entry.pages![0]!.href);
      expect(card.text.length, entry.id).toBeGreaterThan(40);
      // «Усі двигуни: 132» and the item the section opens on, from the section's own catalogue.
      const catalogue = CATALOGUES.get(entry)!;
      const summary = SUMMARIES[entry.id]!;
      expect(summary.all).toBe(allLabel(catalogue.words, catalogue.count()));
      expect(summary.all).toMatch(/^Усі .+: \d+$/);
      // A comparison is not one of the items it compares: its link says so instead of naming one.
      const opens = parseRoute(entry.pages![0]!.href);
      const compares = entry.pages![0]!.key === 'compare' || entry.kind(opens) === 'tool';
      if (compares) expect(summary.first, entry.id).toBeNull();
      else expect(summary.first, entry.id).toBe(catalogue.items().find((i) => i.id === catalogue.locate(opens)?.item)?.title() ?? null);
      const markup = sectionCardHtml(card, summary);
      // The count is the way to that table: the shell opens it over the section's first page.
      expect(markup).toContain(`<a href="${card.href}" data-table>${summary.all}<`);
      // A section that opens on a comparison or a tool names that by its tab.
      expect(markup).toContain(summary.first === null ? `>${tabLabel(`${entry.id}/${entry.pages![0]!.key}`)}<` : `Відкрити: ${summary.first.replace(/&/g, '&amp;')}`);
      expect(html).toContain(markup.trim().split('\n')[0]!);
      // Its designer and its other pages, under their tabs' names.
      for (const page of entry.pages!.slice(1)) expect(markup, `${entry.id}/${page.key}`).toContain(`href="${page.href}">${tabLabel(`${entry.id}/${page.key}`)}<`);
    }
    expect(SUMMARIES.tyres!.first).toBeNull();
    // The whole car first, as the menu has it.
    expect(/<article class="home-card section-card" data-section="([^"]*)">/.exec(html)![1]).toBe('car');
  });

  it('leads with what fits the first screen: the lead, the ready cars, the sections; then building, questions, the models', () => {
    // The order was chosen by how far each kind of visitor scrolls (docs/superpowers/plans/2026-12-05-ux-unify.md).
    const html = homeHtml();
    expect([...html.matchAll(/<section class="home-(?:hero|block)[^"]*"(?: aria-labelledby="([^"]*)")?/g)].map((m) => m[1] ?? 'hero')).toEqual(['hero', 'home-cars', 'home-sections', 'home-designers', 'home-questions', 'home-models']);
  });

  it('follows the registry: a section without an entry or a page says «готуємо», as the menu does', () => {
    const fewer = SECTIONS.filter((entry) => entry.id !== 'suspensions');
    const cards = sectionCards(fewer);
    expect(cards.map((card) => card.section)).toEqual(menuItems(fewer, parseRoute('#/')).map((item) => item.id));
    expect(designerCards(fewer).map((card) => card.section)).not.toContain('suspensions');
    // A section with no page yet leads nowhere; its words here stay, and a section without them still has its name.
    for (const soon of [cards.find((card) => card.section === 'suspensions')!, sectionCards(SECTIONS.map((entry) => (entry.id === 'gearboxes' ? { ...entry, pages: [] } : entry))).find((card) => card.section === 'gearboxes')!]) {
      expect(soon).toMatchObject({ href: null, first: null, links: [] });
      expect(sectionCardHtml(soon)).toContain('готуємо');
      expect(sectionCardHtml(soon)).not.toContain('href=');
    }
  });

  it('has a way to every page of the menu, leading where the menu does', () => {
    const pages = [...designerCards(), ...toolCards()];
    const keys = pages.map((card) => `${card.section}/${card.page}`);
    expect(new Set(keys).size).toBe(keys.length);
    const sectionLinks = sectionCards().flatMap((card) => [card.first?.href, ...card.links.map((l) => l.href)]);
    for (const entry of SECTIONS) for (const page of entry.pages ?? []) {
      expect(sectionLinks, `${entry.id}/${page.key}`).toContain(page.href);
      // The page a section opens on has the section's own card: a second one would say the same.
      if (page === entry.pages![0]) continue;
      if (entry.kind(parseRoute(page.href)) !== 'catalogue') expect(keys, `${entry.id}/${page.key}`).toContain(`${entry.id}/${page.key}`);
    }
    for (const card of pages) {
      const href = menuHref(card.section, card.page);
      expect(parseRoute(href), href).toMatchObject({ section: card.section, page: card.page });
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.text.length, card.title).toBeGreaterThan(40);
      expect(card.art, card.title).toBeDefined();
    }
  });

  it('has the top bar of every screen: the name, the menu with its sheet, «?» and the language', () => {
    const html = homeHtml();
    const bar = /<header class="topbar">[\s\S]*?<\/header>/.exec(html)?.[0] ?? '';
    // The shell's bar, but for the ids, which the home page prefixes: the shell is in the document beside it.
    expect(bar.replace(/home-/g, '').replace(' aria-current="page"', '')).toBe(/<header class="topbar">[\s\S]*?<\/header>/.exec(topBarHtml())![0]);
    expect(bar).toContain('<a class="brand" href="#/" aria-current="page">');
    for (const part of ['class="btn sections-open" id="home-sections-open"', 'aria-controls="home-sections-sheet"', 'class="btn keys-open"', 'class="lang-switch"']) expect(bar).toContain(part);
    for (const overlay of ['id="home-sections-sheet"', 'id="home-sections-sheet-body"', 'id="home-keys-help"']) expect(html).toContain(overlay);
    // No id of the home page is one of the shell's.
    const ids = (markup: string): string[] => [...markup.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]!);
    const shell = new Set(ids(skeletonHtml()));
    expect(ids(html).filter((id) => shell.has(id))).toEqual([]);
    // The help names the keys of every page.
    expect(homeHelpHtml()).toContain('<kbd>?</kbd>');
  });

  it('fetches its counts without Three.js: neither the page nor a section\'s catalogue reaches it', () => {
    // The page comes without the shell and its 3D (src/main.ts), and it fetches every catalogue once idle, so a
    // catalogue that drew on a 3D model would bring Three.js to a visitor who opens nothing.
    const catalogues = importsOf('src/shell/registry.ts').filter((edge) => edge.dynamic && edge.to.endsWith('/catalogue.ts'));
    expect(catalogues.length).toBe(SECTIONS.length);
    const usesThree = (file: string): boolean => /^\s*import\s+(?!type\b)[^;]*from\s*['"]three(?:\/[^'"]*)?['"]/m.test(readFileSync(join(ROOT, file), 'utf8'));
    for (const start of ['src/home/home.ts', ...catalogues.map((edge) => edge.to)]) {
      const from = reachable(start);
      expect([...from.keys()].filter(usesThree).map((file) => chain(from, file)), start).toEqual([]);
    }
  });

  it('waits for no chosen car: the menu that keeps one takes its pages from the shell', () => {
    // src/shell/car-pages.ts once read every record and came with the loader through the menu (stage X10). The home page's
    // own cards of the ready cars read the records too, in its chunk, not in the loader.
    const reached = (start: string): Set<string> => {
      const seen = new Set([start]);
      for (const file of seen) for (const edge of importsOf(file)) if (!edge.dynamic) seen.add(edge.to);
      return seen;
    };
    const loader = reached('src/main.ts');
    expect(['src/data/cars.ts', 'src/shell/car-pages.ts'].filter((file) => loader.has(file))).toEqual([]);
    expect(reached('src/home/home.ts').has('src/shell/car-pages.ts')).toBe(false);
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

  it('shows the 718 Cayman GT4 among the ready cars, no car left waiting by its parts', () => {
    expect(readyCars().map((car) => car.id)).toContain('porsche-718-cayman-gt4');
    expect(partsCars()).toEqual([]);
  });

  it('puts the car builder first and wide among the designers, with the way from the parts to the drive', () => {
    const cards = designerCards();
    expect(cards[0]).toMatchObject({ section: 'car', page: 'designer' });
    expect(cards.slice(1).map((card) => card.section)).toEqual(SECTIONS.filter((entry) => entry.id !== 'car' && entry.pages?.some((p) => p.key === 'designer')).map((entry) => entry.id));
    // Every part whose designer the site has is in the way, and only the car has one.
    expect(cards[0]!.way!.split(' → ')[0]!.split(' + '), 'a word for each designer (PART_WORDS)').toHaveLength(cards.length - 1);
    expect(cards.slice(1).filter((card) => card.way)).toEqual([]);
    const way = (...without: string[]): string | undefined => designerCards(SECTIONS.filter((entry) => !without.includes(entry.id)))[0]!.way;
    expect(way('brakes')).toBe('двигун + коробка + привід + підвіска → авто → поїхати');
    expect(way('brakes', 'drivetrains')).toBe('двигун + коробка + підвіска → авто → поїхати');
    const grid = /<div class="home-grid designers-grid">([\s\S]*?)<\/section>/.exec(homeHtml())![1]!;
    expect([...grid.matchAll(/<a class="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], m[2]])).toEqual(cards.map((card, i) => [i ? 'home-card' : 'home-card wide', menuHref(card.section, card.page)]));
  });

  it('says to touch a system on a screen without a pointer, and to hover elsewhere', () => {
    const words = (): string => sectionCards().find((card) => card.section === 'car')!.text;
    expect(words()).toContain('Наведи на систему');
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(hover: none)' }));
    try {
      expect(words()).toContain('Торкнись системи');
      expect(words()).not.toContain('Наведи');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('starts from demonstrations that exist', () => {
    for (const demo of demos()) expect(parseRoute(demo.href).section, demo.href).not.toBe('not-found');
    expect(demos().length).toBeGreaterThanOrEqual(3);
    // They stand under the questions, each as a link of its own.
    const block = /aria-labelledby="home-questions">([\s\S]*?)<\/section>/.exec(homeHtml())![1]!;
    for (const demo of demos()) expect(block, demo.href).toContain(`<a class="home-try" href="${demo.href.replace(/&/g, '&amp;')}">${demo.title}</a>`);
  });

  it('leads a beginner to the route «How a car works» first, then to the whole car and to building one', () => {
    const hero = homeHtml().match(/<div class="hero-actions">([\s\S]*?)<\/div>/)![1]!;
    expect([...hero.matchAll(/<a class="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], m[2]])).toEqual([
      ['cta primary', '#/how'],
      ['cta', menuHref('car', 'overview')],
      ['cta', menuHref('car', 'designer')],
    ]);
    // The engines keep their label on the drawing beside it, and their card.
    expect(homeHtml()).toContain(`<a class="hero-tag tag-engine"`);
    // The demonstrations to try do not offer the route again.
    expect(demos().map((demo) => demo.href)).not.toContain('#/how');
    expect(toolCards().map((card) => `${card.section}/${card.page}`)).toContain('car/how');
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
