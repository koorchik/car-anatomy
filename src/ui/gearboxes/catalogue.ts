// The gearboxes' catalogue as the shell walks it (src/shell/catalogue.ts): the pages a visitor can open, in the order
// of GEARBOX_PAGES_SHOWN, each with its real gearboxes (the four-wheel-drive page with its cars), and the cards of the
// table 'All transmissions'. Comes with the section's chunk (registry.ts).

import { AWD_CARS } from '../../data/awd-cars.ts';
import { CARS, carById } from '../../data/cars.ts';
import { GEARBOX_PAGES } from '../../data/gearboxes.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, CatalogueVariant, SectionCatalogue } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import { allGearboxesTable, gearboxCount } from './all-gearboxes.ts';
import { GEARBOX_PAGES_SHOWN } from './load.ts';

const href = (path: string): string => `#/gearboxes/${path}`;

/** Each page's name, as its title says it. */
const TITLES: Readonly<Record<string, () => string>> = {
  'manual-rwd': () => t('Механічна коробка з проміжним валом'),
  'manual-transaxle': () => t('Двовальна механічна коробка'),
  automatic: () => t('Гідромеханічний автомат'),
  cvt: () => t('Варіатор'),
  dct: () => t('Коробка з двома зчепленнями'),
  'power-split': () => t('Гібрид із розподілом потужності'),
  sequential: () => t('Кулачкова коробка'),
  differential: () => t('Диференціал і кардан'),
  awd: () => t('Повний привід'),
};

export const gearboxPageTitle = (id: string): string => TITLES[id]?.() ?? id;

/** A page's real gearboxes, its own first, each named by its car as the page's list names it; the awd page's cars. */
function variantsOf(id: string): CatalogueVariant[] {
  if (id === 'awd') return AWD_CARS.map((awd) => ({ id: `awd/${awd.car}`, href: href(`awd/${awd.car}`), title: () => carById(awd.car)?.name ?? awd.car }));
  const page = GEARBOX_PAGES.find((p) => p.id === id);
  if (!page) return [];
  const records = [page.base, ...page.variants];
  if (records.length < 2) return [];
  return records.map((r) => {
    const car = r.car ? CARS[r.car] : undefined;
    return { id: r.id, href: href(r.id), title: () => (car ? `${car.name} · ${r.name}` : r.name) };
  });
}

const ITEMS: readonly CatalogueItem[] = GEARBOX_PAGES_SHOWN.map((id) => ({ id, href: href(id), title: () => gearboxPageTitle(id), variants: variantsOf(id) }));

function locate(route: Route): { item: string; variant?: string } | null {
  if (route.section !== 'gearboxes' || route.page !== 'catalogue') return null;
  // `#/gearboxes` alone opens the first page, as the menu does.
  const item = ITEMS.find((i) => i.id === (route.path[0] ?? ITEMS[0]!.id));
  if (!item) return null;
  const path = route.path.join('/');
  // A page's own address shows its first gearbox (the awd page its first car).
  const variant = item.variants.find((v) => v.id === path) ?? item.variants[0];
  return { item: item.id, variant: variant?.id };
}

export const GEARBOX_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі коробки'),
    prev: () => t('Попередня'),
    next: () => t('Наступна'),
    prevItem: () => t('Попередня коробка'),
    nextItem: () => t('Наступна коробка'),
    either: () => t('Попередня або наступна коробка'),
    other: () => t('інша коробка'),
    about: () => t('Про коробку'),
  },
  items: () => ITEMS,
  locate,
  count: gearboxCount,
  designerHref: (route) => (locate(route) ? '#/gearboxes/designer' : null),
  table: async () => allGearboxesTable(gearboxPageTitle),
};
