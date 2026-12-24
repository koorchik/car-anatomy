// The gearboxes' catalogue as the shell walks it (src/shell/catalogue.ts): the pages a visitor can open, in the order
// of GEARBOX_PAGES_SHOWN, each with its real gearboxes, and the cards of the
// table 'All transmissions'. Comes with the section's chunk (registry.ts).

import { carById } from '../../data/cars.ts';
import { GEARBOX_PAGES } from '../../data/gearboxes.ts';
import { hasDesignCopy } from '../../gearbox-designer/copyable.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, CatalogueVariant, SectionCatalogue } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import { allGearboxesTable, gearboxCount } from './all-gearboxes.ts';
import { GEARBOX_PAGES_SHOWN, type ShownGearboxPageId } from './load.ts';
import { ownPage } from './own-pages.ts';

const href = (path: string): string => `#/gearboxes/${path}`;

/** The manual pages' names, as their titles say them; a page with a section of its own declares its own (own-pages.ts). */
const TITLES: Readonly<Partial<Record<ShownGearboxPageId, () => string>>> = {
  'manual-rwd': () => t('Механічна коробка з проміжним валом'),
  'manual-transaxle': () => t('Двовальна механічна коробка'),
};

export const gearboxPageTitle = (id: ShownGearboxPageId): string => TITLES[id]?.() ?? ownPage('gearboxes', id)?.title() ?? id;

/** The types in a word or two, for the neighbours' buttons. */
const SHORT: Readonly<Record<ShownGearboxPageId, () => string>> = {
  'manual-rwd': () => t('Механічна'),
  'manual-transaxle': () => t('Двовальна'),
  automatic: () => t('Автомат'),
  cvt: () => t('Варіатор'),
  dct: () => t('Два зчеплення'),
  'power-split': () => t('Гібрид'),
  sequential: () => t('Кулачкова'),
  differential: () => t('Диференціал'),
};

/** A page's real gearboxes, its own first, each named by its car as the page's list names it. */
function variantsOf(id: string): CatalogueVariant[] {
  const page = GEARBOX_PAGES.find((p) => p.id === id);
  if (!page) return [];
  const records = [page.base, ...page.variants];
  if (records.length < 2) return [];
  return records.map((r) => {
    const car = r.car ? carById(r.car) : undefined;
    return { id: r.id, href: href(r.id), title: () => (car ? `${car.name} · ${r.name}` : r.name) };
  });
}

const ITEMS: readonly CatalogueItem[] = GEARBOX_PAGES_SHOWN.map((id) => ({ id, href: href(id), title: () => gearboxPageTitle(id), short: SHORT[id], variants: variantsOf(id) }));

function locate(route: Route): { item: string; variant?: string } | null {
  if (route.section !== 'gearboxes' || route.page !== 'catalogue') return null;
  // `#/gearboxes` alone opens the first page, as the menu does.
  const item = ITEMS.find((i) => i.id === (route.path[0] ?? ITEMS[0]!.id));
  if (!item) return null;
  const path = route.path.join('/');
  // A page's own address shows its first gearbox.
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
    variants: () => t('Авто'),
  },
  items: () => ITEMS,
  locate,
  count: gearboxCount,
  types: ({ n, of }) => t('Тип {n} з {of} · усього коробок {all}', { n, of, all: gearboxCount() }),
  // Only where the designer opens with the very gearbox shown: elsewhere it would open with another one or a blank.
  designerHref: (route) => {
    const at = locate(route);
    const id = at?.variant ?? at?.item;
    const record = GEARBOX_PAGES.flatMap((p) => [p.base, ...p.variants]).find((r) => r.id === id);
    return record && hasDesignCopy(record) ? href(`designer/from/${record.id}`) : null;
  },
  table: async () => allGearboxesTable(gearboxPageTitle),
};
