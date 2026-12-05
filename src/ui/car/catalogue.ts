// The cars' catalogue as the shell walks it (src/shell/catalogue.ts): the cars the overview shows, in OVERVIEW_CARS's
// order, and the cards of the table 'All cars', which lists every car record. ← → keep the car's mode, so from the
// lift of one car the visitor goes to the lift of the next. Comes with the section's chunk (registry.ts).

import { CAR_LIST, carById } from '../../data/cars.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { pageHasCar, pageShown } from '../../shell/registry.ts';
import type { Route } from '../../shell/routes.ts';
import { pageIndex } from '../../vehicle/links.ts';
import { allCarsTable } from './all-cars.ts';
import { OVERVIEW_CARS, overviewCarId } from './overview-cars.ts';

const ITEMS: readonly CatalogueItem[] = OVERVIEW_CARS.map((id) => ({ id, href: `#/car/${id}`, title: () => carById(id)?.name ?? id, variants: [] }));

function locate(route: Route): { item: string } | null {
  if (route.section !== 'car' || route.page !== 'overview') return null;
  return { item: overviewCarId(route.path) };
}

export const CAR_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі авто'),
    prev: () => t('Попереднє'),
    next: () => t('Наступне'),
    prevItem: () => t('Попереднє авто'),
    nextItem: () => t('Наступне авто'),
    either: () => t('Попереднє або наступне авто'),
    other: () => t('інше авто'),
    about: () => t('Про це авто'),
  },
  items: () => ITEMS,
  locate,
  count: () => CAR_LIST.length,
  keep: ['m'],
  designerHref: (route) => (locate(route) ? '#/car/designer' : null),
  table: async () =>
    allCarsTable(
      pageIndex(
        {
          engines: () => true,
          sump: () => true,
          gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!),
          suspensions: (target) => pageShown('suspensions', target),
        },
        { suspensions: (target, carId) => pageHasCar('suspensions', target, carId) },
      ),
    ),
};
