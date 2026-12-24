// The drivetrains as the shell walks them (src/shell/catalogue.ts): a layout an item, shown on the car that stands for
// it, in the plan's two groups, one driven axle and both. An item opens its layout's page; one whose page is still to
// come opens the comparison with its car. The other cars of a layout are its variants (layout-cars.ts). ← → and the
// variants' chips keep the tyres, the road there and the scene here. Pure and without Three.js: the home page counts from it.

import { carBodyById } from '../../data/car-bodies.ts';
import { LAYOUT_PAGES, layoutLabel, layoutOfCar, layoutPage, type DriveLayoutId, type DriveLayoutPage, type J1952 } from '../../data/drive-layouts.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import { layoutGlyph } from './glyph.ts';
import { carLine, layoutCardLinks, layoutVariants, locateLayout } from './layout-cars.ts';
import { layoutHref, layoutOfRoute, layoutOpen } from './pages.ts';
import { compareCarOf, raceOf } from './race.ts';
import { layoutShort } from './short-names.ts';
import { groupName, j1952Name, laneName, num, weightPct } from './words.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** The comparison's address for a car. */
export const compareHref = (car: BodyCarId): string => formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: car } });

/** Where a layout is shown: its own page, or the comparison while it has none. */
export const layoutItemHref = (id: DriveLayoutId): string => (layoutOpen(id) ? layoutHref(id) : compareHref(layoutPage(id)!.car));

/** Whether the comparison races this car. */
export const layoutCompared = (car: BodyCarId): boolean => layoutOfCar(car) !== undefined;

/** Whether a layout is shown anywhere yet: on its own page, or in the comparison, which races only some of the cars. */
export const layoutShown = (id: DriveLayoutId): boolean => layoutOpen(id) || layoutCompared(layoutPage(id)!.car);

/** The layouts the section has something to show of; the comparison races only those whose car `compared` says so. */
const shownOf = (pages: readonly DriveLayoutPage[]): DriveLayoutPage[] => pages.filter((p) => layoutShown(p.id));

/**
 * How a car with a coupling between its axles pulls away: the plates are pressed from the throttle, the axles turn as one
 * and each puts down what its tyres hold. Its 100:0 is the split of the released coupling, which would give the car the
 * limit of a front-wheel drive. tests/drivetrains-page.test.ts checks that the coupling can pass that much.
 */
export const COUPLED_LANE = 'ideal';

const itemOf = (page: DriveLayoutPage): CatalogueItem => ({
  id: page.id,
  href: layoutItemHref(page.id),
  title: () => layoutLabel(page.id),
  short: () => layoutShort(page.id),
  group: () => groupName(page.group),
  variants: layoutVariants(page),
});

/** Every car a layout's page shows, as the other sections count their variants. */
const countOf = (pages: readonly DriveLayoutPage[]): number => shownOf(pages).reduce((n, page) => n + Math.max(1, layoutVariants(page).length), 0);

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
    variants: () => t('Авто'),
  },
  items: () => shownOf(pages).map(itemOf),
  locate: (route: Route) => {
    if (route.section !== 'drivetrains') return null;
    if (route.page === 'compare') return { item: layoutOfCar(compareCarOf(route.query))!.id };
    return route.page === 'catalogue' ? locateLayout(route, pages) : null;
  },
  // A layout whose own page is still to come is raced in the comparison (LayoutPages.enter), and a page's own car may be
  // named after it, though its address goes without.
  has: ({ path: [id = '', car] }) => {
    const page = layoutPage(id);
    return page !== undefined && (car === undefined || car === page.car);
  },
  count: () => countOf(pages),
  types: ({ n, of }) => {
    const all = countOf(pages);
    return all > of ? t('Тип {n} з {of} · усього авто {all}', { n, of, all }) : t('Тип {n} з {of}', { n, of });
  },
  // A layout's page opens the designer on its own car, the comparison on the car it shows.
  designerHref: (route) => {
    if (route.section !== 'drivetrains' || route.page === 'designer') return null;
    const car = route.page === 'compare' ? compareCarOf(route.query) : layoutOfRoute(route, pages)?.car;
    return car === undefined ? '#/drivetrains/designer' : formatRoute({ section: 'drivetrains', page: 'designer', path: ['from', car], query: {} });
  },
  keep: ['g', 's', 't'],
  table: async () => ({
    intro: t('Де стоїть двигун і які колеса він крутить, на справжніх авто. Межа — скільки тримають шини на сухій дорозі, поки авто рушає своїм приводом.'),
    more: [
      { href: formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: {} }), title: t('Порівняти: хто рушить першим') },
      // The axle's gears and the shafts to them are a page of the gearboxes, and a visitor looks for them here.
      { href: formatRoute({ section: 'gearboxes', page: 'catalogue', path: ['differential'], query: {} }), title: t('Диференціал і кардан') },
    ],
    banner: {
      href: '#/drivetrains/designer',
      title: t('Сконструюй свій привід'),
      text: t('Обери ведучі осі, муфти й самоблоки справжньому авто, а тоді подивись, як воно рушає на сухому, на снігу й на льоду.'),
    },
    cards: shownOf(pages).map((page) => {
      const race = raceOf(page.car);
      const coupled = drivelineById(page.car)?.link?.kind === 'coupling';
      const motors = race.car.lanes !== undefined;
      const lane = coupled ? COUPLED_LANE : race.own;
      const own = race.lanes.find((l) => l.lane === lane)!;
      const car = carBodyById(page.car)!;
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
          { label: t('Привід'), value: coupled ? t('Повний із муфтою') : motors ? t('Мотор на кожній осі') : laneName(race.own, race.setup.splitFront) },
          { label: t('Межа'), value: t('{g} g', { g: num(own.limitG, 2) }) },
        ],
        ...(links.length ? { links } : {}),
      };
    }),
    note: t('Висота центра мас у більшості цих авто — оцінка, а не дані виробника. У кількох оцінено й частку ваги спереду.'),
  }),
});

export const DRIVETRAIN_CATALOGUE = drivetrainCatalogue(LAYOUT_PAGES);
