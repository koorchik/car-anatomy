// The sections of the site and how each one loads. The loader (src/main.ts) carries this list, so a section is a
// function here: its code and its text come only when one of its addresses is opened.
//
// The menu is built from this list too (menu.ts): a section's item is a link once its entry lists a page, and says
// 'coming soon' until then. A section that registers here never edits the menu.
//
// Each entry declares its catalogue too (catalogue.ts): what the shell's ItemNav, VariantList, 'All …' button, table
// and the keys ← → T walk. The catalogue's data is the section's, so it comes with the section's chunk.

import { withDictionaries } from '../i18n/dictionaries.ts';
import { cylinderAt, DEFAULT_ENGINE, engineCatalogueAt, sumpAt } from '../ui/engines/routes.ts';
import { engineText, loadEngines } from '../ui/engines/load.ts';
import { GEARBOX_PAGES_SHOWN, gearboxText, loadGearboxes } from '../ui/gearboxes/load.ts';
import { SUSPENSION_PAGE_IDS } from '../data/suspension-links.ts';
import { drivetrainText, loadDrivetrains } from '../ui/drivetrains/load.ts';
import { FIRST_LAYOUT, OPEN_LAYOUTS } from '../ui/drivetrains/open-layouts.ts';
import { OPEN_BRAKE_PAGES } from '../data/brake-links.ts';
import { brakeText, loadBrakes } from '../ui/brakes/load.ts';
import { OPEN_TYRE_PAGES } from '../data/tyres.ts';
import { loadTyres, tyreText } from '../ui/tyres/load.ts';
import { loadSuspensions } from '../ui/suspensions/load.ts';
import { loadCar } from '../ui/car/load.ts';
import { carMode, carModeHref, carModeTabHref } from '../ui/car/modes.ts';
import { DEFAULT_CAR } from '../ui/car/overview-cars.ts';
import type { FirstText } from './boot-frame.ts';
import type { PageKind, SectionCatalogue } from './catalogue.ts';
import type { Route, SectionId } from './routes.ts';
import type { Section } from './section.ts';

export { pageHasCar } from './page-cars.ts';

/** A page a visitor reaches from the menu: a tab under the section's item. */
export interface MenuPage {
  /** The page as the menu knows it; the tab's name is the shell's (menu-model.ts, under `<section>/<key>`). */
  readonly key: string;
  /** Where the tab leads, `#/…`. */
  readonly href: string;
  /**
   * Where the tab leads from `route`, when the route itself says: the lift of the car shown, the oil page of the engine
   * shown. Null when it does not; the tab then leads to the chosen car's page (car-pages.ts), else to `href`.
   */
  at?(route: Route): string | null;
  /**
   * A mode of the section's first page, not a page of its own: on the page its ModeTabs offer it, so the Crumbs over the
   * name leave it out (crumbTabs); the phone's sheet and the other lists of the site's pages keep it.
   */
  readonly mode?: true;
}

export interface SectionEntry {
  readonly id: SectionId;
  /**
   * The pages a link from another section may lead to, by the id in their address (`#/gearboxes/<page>`). Left out for
   * a section whose every page is open; empty for a section whose addresses open but are not shown yet (a hidden page
   * in the making). The menu goes by `pages` below.
   */
  readonly openPages?: readonly string[];
  /** Fetches the section's code (after its English, in English) and what the route needs of it, and makes the section. */
  load(route: Route): Promise<Section>;
  /**
   * The pages the menu shows, in the order of the tabs; the section's item leads to the first. Left out or empty, the
   * section's addresses still open but the menu shows it as 'coming soon': a page in the making, reached by its address.
   */
  readonly pages?: readonly MenuPage[];
  /** Which of `pages` a route of this section shows, by key. Left out: the route's page. */
  tab?(route: Route): string;
  /** The section's catalogue, fetched with its words the first time the shell needs it (it is the section's chunk). */
  catalogue(): Promise<SectionCatalogue>;
  /**
   * What the route's page says without its 3D, for the page on its way (boot-frame.ts): its name and its text. A chunk of
   * what the page needs anyway, so it only comes first; without styles of its own, which would stand before the shell's
   * in the cascade (tests/boot-frame.test.ts). Left out, the frame takes the name from the catalogue. Null: the page has
   * no text to give before it is here.
   */
  text?(route: Route): Promise<FirstText | null>;
  /** What kind a page of the section is: a catalogue page has the whole ItemNav, a designer and a tool 'All …' only. */
  kind(route: Route): PageKind;
}

/** A designer's page is a designer; every other page of a section is its catalogue's, unless the entry says. */
const designerOr = (route: Route): PageKind => (route.page === 'designer' ? 'designer' : 'catalogue');

/** The first is the section under the card of every address no other section claims. */
export const SECTIONS: readonly SectionEntry[] = [
  {
    id: 'engines',
    load: loadEngines,
    catalogue: () => withDictionaries(['engines', 'engine-common', 'engine-records'], () => import('../ui/engines/catalogue.ts')).then((m) => m.ENGINE_CATALOGUE),
    text: engineText,
    // The oil on track and the cylinder walk lists of their own.
    kind: (route) => (route.page === 'sump' || route.page === 'cylinder' ? 'tool' : designerOr(route)),
    pages: [
      { key: 'catalogue', href: `#/engines/${DEFAULT_ENGINE}`, at: engineCatalogueAt },
      { key: 'designer', href: '#/designer' },
      { key: 'sump', href: '#/sump', at: sumpAt },
      { key: 'cylinder', href: '#/cylinder', at: cylinderAt },
    ],
  },
  {
    id: 'gearboxes',
    load: loadGearboxes,
    openPages: GEARBOX_PAGES_SHOWN,
    catalogue: () => withDictionaries(['engine-common', 'gearboxes', 'gearbox-records'], () => import('../ui/gearboxes/catalogue.ts')).then((m) => m.GEARBOX_CATALOGUE),
    text: gearboxText,
    kind: designerOr,
    pages: [
      { key: 'catalogue', href: `#/gearboxes/${GEARBOX_PAGES_SHOWN[0]!}` },
      { key: 'designer', href: '#/gearboxes/designer' },
    ],
  },
  // Which axle drives the car (docs/superpowers/plans/2026-12-05-drivetrains.md). The comparison is the first page, the
  // layouts' own pages the next, opening on the mid-engined Porsche, and the designer the last.
  {
    id: 'drivetrains',
    load: loadDrivetrains,
    openPages: OPEN_LAYOUTS,
    catalogue: () => withDictionaries(['drivetrains', 'driving'], () => import('../ui/drivetrains/catalogue.ts')).then((m) => m.DRIVETRAIN_CATALOGUE),
    text: drivetrainText,
    kind: designerOr,
    // Two cars side by side are the other half of the comparison.
    tab: (route) => (route.page === 'pair' ? 'compare' : route.page),
    pages: [
      { key: 'compare', href: '#/drivetrains' },
      { key: 'catalogue', href: `#/drivetrains/${FIRST_LAYOUT}` },
      { key: 'designer', href: '#/drivetrains/designer' },
    ],
  },
  {
    id: 'suspensions',
    load: loadSuspensions,
    openPages: SUSPENSION_PAGE_IDS,
    catalogue: () =>
      withDictionaries(
        ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'suspension-steering', 'lubrication-common'],
        () => import('../ui/suspensions/catalogue.ts'),
      ).then((m) => m.SUSPENSION_CATALOGUE),
    text: (route) =>
      withDictionaries(
        ['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod'],
        () => import('../ui/suspensions/first-text.ts'),
      ).then((m) => m.firstText(route)),
    kind: designerOr,
    pages: [
      { key: 'catalogue', href: '#/suspensions' },
      { key: 'designer', href: '#/suspensions/designer' },
    ],
  },
  // What holds a car on the road (docs/superpowers/plans/2026-12-23-tyres.md): five types side by side as a tool that
  // walks its own list, a page for each type that has one, and the laps against the clock, a tool that walks the types too.
  {
    id: 'tyres',
    load: loadTyres,
    openPages: OPEN_TYRE_PAGES,
    catalogue: () => withDictionaries(['tyres', 'tyre-names'], () => import('../ui/tyres/catalogue.ts')).then((m) => m.TYRE_CATALOGUE),
    text: tyreText,
    kind: (route) => (route.page === 'catalogue' ? 'catalogue' : 'tool'),
    pages: [
      { key: 'compare', href: '#/tyres' },
      { key: 'catalogue', href: '#/tyres/street' },
      { key: 'attack', href: '#/tyres/attack' },
    ],
  },
  // How a car stops (docs/superpowers/plans/2026-12-23-brakes.md): a type of brake a page, the
  // stopping distance as a tool beside them, and the designer.
  {
    id: 'brakes',
    load: loadBrakes,
    openPages: OPEN_BRAKE_PAGES,
    catalogue: () => withDictionaries(['brakes', 'drive-names'], () => import('../ui/brakes/catalogue.ts')).then((m) => m.BRAKE_CATALOGUE),
    text: brakeText,
    kind: (route) => (route.page === 'stop' ? 'tool' : designerOr(route)),
    pages: [
      { key: 'catalogue', href: '#/brakes' },
      { key: 'stop', href: '#/brakes/stop' },
      { key: 'designer', href: '#/brakes/designer' },
    ],
  },
  // The overview of a car (stage C1c gives it the menu's item; `?home=car` still opens it at the root, routes.ts homeFor).
  // Its modes are listed next, as the whole-car plan has them, each leading to the mode of the car shown; the car
  // builder (stage C5) is the last.
  {
    id: 'car',
    load: loadCar,
    catalogue: () => withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'driving'], () => import('../ui/car/catalogue.ts')).then((m) => m.CAR_CATALOGUE),
    text: (route) =>
      route.page === 'how'
        ? withDictionaries(['how'], () => import('../ui/how/first-text.ts')).then((m) => m.firstText(route))
        : withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'driving'], () => import('../ui/car/first-text.ts')).then((m) => m.firstText(route)),
    // A build's drive (#/car/designer/<code>?m=drive) is the builder's, though the overview's page shows it. «How a car
    // works» (#/how/<step>) walks its own ten steps.
    kind: (route) => (route.page === 'how' ? 'tool' : designerOr(route)),
    pages: [
      { key: 'overview', href: `#/car/${DEFAULT_CAR}`, at: (route) => carModeTabHref(route, 'overview') },
      { key: 'how', href: '#/how' },
      { key: 'lift', href: carModeHref(DEFAULT_CAR, 'lift'), at: (route) => carModeTabHref(route, 'lift'), mode: true },
      { key: 'drive', href: carModeHref(DEFAULT_CAR, 'drive'), at: (route) => carModeTabHref(route, 'drive'), mode: true },
      { key: 'lap', href: carModeHref(DEFAULT_CAR, 'lap'), at: (route) => carModeTabHref(route, 'lap'), mode: true },
      { key: 'designer', href: '#/car/designer' },
    ],
    tab: (route) => (route.page === 'how' ? 'how' : (carMode(route) ?? 'designer')),
  },
];

/** The entry of the section a route belongs to. */
export function sectionEntry(route: Route): SectionEntry {
  return SECTIONS.find((s) => s.id === route.section) ?? SECTIONS[0]!;
}

/** Whether a link may lead to a page of a section: listed in its entry's openPages, or the section has every page open. */
export function pageShown(section: SectionId, page: string): boolean {
  const entry = SECTIONS.find((s) => s.id === section);
  return entry !== undefined && (entry.openPages === undefined || entry.openPages.includes(page));
}
