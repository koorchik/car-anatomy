// The suspensions' catalogue as the shell walks it (src/shell/catalogue.ts): the suspension types in the order of
// SUSPENSION_PAGES, each with its own corner and the real cars that use it, and the cards of the table 'All suspensions'.
// Comes with the section's chunk (registry.ts).

import { CARS } from '../../data/cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import type { SuspensionPageId } from '../../data/suspension-links.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import { carName } from '../../suspension-designer/page-cars.ts';
import { allSuspensionsTable, suspensionCount } from './all-table.ts';
import { choiceHref, choiceOf, pageName } from './pages.ts';

/** The types in a word or two, for the neighbours' buttons. */
const SHORT: Readonly<Record<SuspensionPageId, () => string>> = {
  macpherson: () => t('Макферсон'),
  'double-wishbone': () => t('Подвійні важелі'),
  multilink: () => t('Багато важелів'),
  'trailing-arm': () => t('Поздовжні'),
  'semi-trailing': () => t('Косі'),
  'swing-axle': () => t('Хитний міст'),
  'twist-beam': () => t('Балка'),
  'live-axle': () => t('Суцільний міст'),
  'de-dion': () => t('Де Діон'),
  pushrod: () => t('Штовхач'),
};

const ITEMS: readonly CatalogueItem[] = SUSPENSION_PAGES.map((page) => ({
  id: page.id,
  href: choiceHref(page.id),
  title: () => pageName(page.id),
  short: SHORT[page.id],
  // The page's own corner first (measured or typical), then each car, as the list under the page's title has them.
  variants: [
    { id: page.id, href: choiceHref(page.id), title: () => (page.base.geometry === 'measured' ? t('Виміряна JTEKT') : t('Типова')) },
    ...page.cars.map((car) => ({ id: car.link.car, href: choiceHref(page.id, car.link.car), title: () => carName(car) })),
  ],
}));

function locate(route: Route): { item: string; variant?: string } | null {
  if (route.section !== 'suspensions' || route.page !== 'catalogue') return null;
  // `#/suspensions` alone and an unknown type open the first page; an unknown car its own corner (pages.ts).
  const choice = choiceOf(route.path);
  return { item: choice.page.id, variant: choice.car?.link.car ?? choice.page.id };
}

/**
 * What the designer starts from: the page's car, the car the visitor came from when its suspension is of the page's type
 * (a car the page does not list), or the type's own typical car.
 */
function designStartOf(route: Route): string {
  const { page, car } = choiceOf(route.path);
  if (car) return car.link.car;
  const from = route.query.car ?? '';
  const ends = Object.hasOwn(CARS, from) && Object.hasOwn(CHASSIS_CARS, from) ? CARS[from]!.suspension : null;
  return ends?.front === page.id || ends?.rear === page.id ? from : page.id;
}

export const SUSPENSION_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі підвіски'),
    prev: () => t('Попередня'),
    next: () => t('Наступна'),
    prevItem: () => t('Попередня підвіска'),
    nextItem: () => t('Наступна підвіска'),
    either: () => t('Попередня або наступна підвіска'),
    other: () => t('інша підвіска'),
    about: () => t('Про підвіску'),
    // The first chip is the page's own corner, measured or typical, no car's.
    variants: () => t('Приклади'),
  },
  items: () => ITEMS,
  locate,
  // A car the page does not list shows the page's typical corner under that car's name (pages.ts).
  has: ({ path: [id] }) => ITEMS.some((item) => item.id === id),
  count: suspensionCount,
  types: ({ n, of }) => t('Тип {n} з {of} · усього підвісок {all}', { n, of, all: suspensionCount() }),
  // The scene stays when ← → go to another type, as the section's own arrows kept it.
  keep: ['s'],
  designerHref: (route) => (locate(route) ? `#/suspensions/designer/from/${designStartOf(route)}` : null),
  table: async () => allSuspensionsTable(),
};
