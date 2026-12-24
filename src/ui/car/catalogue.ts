// The cars' catalogue as the shell walks it (src/shell/catalogue.ts): the cars the overview shows, in OVERVIEW_CARS's
// order, and the cards of the table 'All cars', which lists every car record. ← → keep the car's mode, so from the
// lift of one car the visitor goes to the lift of the next; every mode of a car is its item's page (locate). Comes with
// the section's chunk (registry.ts).

import { donorById } from '../../car-designer/build.ts';
import { CAR_LIST, carById } from '../../data/cars.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { pageHasCar, pageShown } from '../../shell/registry.ts';
import type { Route } from '../../shell/routes.ts';
import { pageIndex } from '../../vehicle/links.ts';
import { allCarsTable } from './all-cars.ts';
import { CAR_MODES, carHasMode } from './modes.ts';
import { OVERVIEW_CARS, overviewCarId } from './overview-cars.ts';
import { isCarId } from '../../data/ids.ts';

/** A car on the neighbours' buttons: without its maker and its generation, 'Civic Type R'. */
const shortName = (name: string): string => name.replace(/\s*\(.*\)$/, '').replace(/^\S+\s+/, '');

const ITEMS: readonly CatalogueItem[] = OVERVIEW_CARS.map((id) => ({ id, href: `#/car/${id}`, title: () => carById(id)?.name ?? id, short: () => shortName(carById(id)?.name ?? id), variants: [] }));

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
    about: () => t('Про авто'),
  },
  items: () => ITEMS,
  locate,
  count: () => CAR_LIST.length,
  // The rest of the cars have a page of a part of theirs, not of the whole car.
  types: ({ n, of }) => t('Ціле авто {n} з {of} · усього авто {all}', { n, of, all: CAR_LIST.length }),
  keep: ['m'],
  // ← → in a mode pass over a car without it, as the drive's own list of cars once did.
  walks: (item, route) => {
    const mode = CAR_MODES.find((m) => m !== 'overview' && m === route.query.m);
    return !mode || (isCarId(item) && carHasMode(item, mode));
  },
  // The car builder starts from the car shown as made, when the builder takes it as a donor.
  designerHref: (route) => {
    const at = locate(route);
    return at && donorById(at.item) ? `#/car/designer/from/${encodeURIComponent(at.item)}` : null;
  },
  table: async () =>
    allCarsTable(
      pageIndex(
        {
          engines: () => true,
          sump: () => true,
          gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!),
          drivetrains: (target) => pageShown('drivetrains', target),
          suspensions: (target) => pageShown('suspensions', target),
        },
        { suspensions: (target, carId) => pageHasCar('suspensions', target, carId) },
      ),
    ),
};
