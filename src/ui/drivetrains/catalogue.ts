// The drivetrains as the shell walks them (src/shell/catalogue.ts): a layout an item, shown on the car that stands for
// it, in the plan's two groups, one driven axle and both. An item opens its layout's page; one whose page is still to
// come opens the comparison with its car. The other cars of a layout are its variants (layout-cars.ts). ← → and the
// variants' chips keep the road there and the scene here. Pure and without Three.js: the home page counts from it.

import { carById } from '../../data/cars.ts';
import { LAYOUT_PAGES, layoutLabel, layoutOfCar, layoutPage, type DriveLayoutId, type DriveLayoutPage, type J1952 } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import { layoutGlyph } from './glyph.ts';
import { carLine, layoutCardLinks, layoutVariants, locateLayout } from './layout-cars.ts';
import { layoutHref, layoutOpen } from './pages.ts';
import { compareCarOf, raceOf } from './race.ts';
import { groupName, j1952Name, laneName, num, weightPct } from './words.ts';

/** The comparison's address for a car. */
export const compareHref = (car: string): string => formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: car } });

/** Where a layout is shown: its own page, or the comparison while it has none. */
export const layoutItemHref = (id: DriveLayoutId): string => (layoutOpen(id) ? layoutHref(id) : compareHref(layoutPage(id)!.car));

/** Whether a layout is shown anywhere yet: on its own page, or in the comparison, which races only some of the cars. */
export const layoutShown = (id: DriveLayoutId): boolean => layoutOpen(id) || layoutOfCar(layoutPage(id)!.car) !== undefined;

/** The layouts the section has something to show of. */
const shownOf = (pages: readonly DriveLayoutPage[]): DriveLayoutPage[] => pages.filter((p) => layoutShown(p.id));

const itemOf = (page: DriveLayoutPage): CatalogueItem => ({
  id: page.id,
  href: layoutItemHref(page.id),
  title: () => layoutLabel(page.id),
  group: () => groupName(page.group),
  variants: layoutVariants(page),
});

const withClass = (text: string, j1952: J1952 | null): string => (j1952 ? `${text} · ${j1952Name(j1952)}` : text);

/** The catalogue over a registry of pages, so that the tests can give it a page with more cars than one. */
export const drivetrainCatalogue = (pages: readonly DriveLayoutPage[]): SectionCatalogue => ({
  words: {
    all: () => t('Усі приводи'),
    prev: () => t('Попередній'),
    next: () => t('Наступний'),
    prevItem: () => t('Попередній привід'),
    nextItem: () => t('Наступний привід'),
    either: () => t('Попередній або наступний привід'),
    other: () => t('інший привід'),
    about: () => t('Про привід'),
  },
  items: () => shownOf(pages).map(itemOf),
  locate: (route: Route) => {
    if (route.section !== 'drivetrains') return null;
    if (route.page === 'compare') return { item: layoutOfCar(compareCarOf(route.query))!.id };
    return route.page === 'catalogue' ? locateLayout(route, pages) : null;
  },
  // Every car a layout's page shows, as the other sections count their variants.
  count: () => shownOf(pages).reduce((n, page) => n + Math.max(1, layoutVariants(page).length), 0),
  keep: ['g', 's'],
  table: async () => ({
    intro: t('Де стоїть двигун і які колеса він крутить, на справжніх авто. Межа — скільки тримають шини на сухій дорозі, поки авто рушає своїм приводом.'),
    more: [{ href: formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: {} }), title: t('Порівняти: хто рушить першим') }],
    cards: shownOf(pages).map((page) => {
      const race = raceOf(page.car);
      const own = race.lanes.find((l) => l.lane === race.own)!;
      const car = carById(page.car)!;
      const links = layoutCardLinks(page);
      return {
        id: page.id,
        href: layoutItemHref(page.id),
        title: layoutLabel(page.id),
        sub: withClass(carLine(page.car), page.j1952),
        group: groupName(page.group),
        glyph: layoutGlyph(car),
        numbers: [
          { label: t('Вага спереду'), value: t('{n} %', { n: weightPct(car.body.frontShare) }) },
          { label: t('Привід'), value: laneName(race.own, race.setup.splitFront) },
          { label: t('Межа'), value: t('{g} g', { g: num(own.limitG, 2) }) },
        ],
        ...(links.length ? { links } : {}),
      };
    }),
    note: t('Частка ваги й висота центра мас у більшості цих авто — оцінки, а не дані виробника.'),
  }),
});

export const DRIVETRAIN_CATALOGUE = drivetrainCatalogue(LAYOUT_PAGES);
