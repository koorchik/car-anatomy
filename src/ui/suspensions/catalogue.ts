// The suspensions' catalogue as the shell walks it (src/shell/catalogue.ts): the suspension types in the order of
// SUSPENSION_PAGES, each with its own corner and the real cars that use it, and the cards of the table 'All suspensions'.
// Comes with the section's chunk (registry.ts).

import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import { carName } from '../../suspension-designer/page-cars.ts';
import { allSuspensionsTable, suspensionCount } from './all-table.ts';
import { choiceHref, choiceOf, pageName } from './pages.ts';

const ITEMS: readonly CatalogueItem[] = SUSPENSION_PAGES.map((page) => ({
  id: page.id,
  href: choiceHref(page.id),
  title: () => pageName(page.id),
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
  },
  items: () => ITEMS,
  locate,
  count: suspensionCount,
  // The scene stays when ← → go to another type, as the section's own arrows kept it.
  keep: ['s'],
  designerHref: (route) => (locate(route) ? '#/suspensions/designer' : null),
  table: async () => allSuspensionsTable(),
};
