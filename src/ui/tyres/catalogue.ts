// The types of tyre as the shell walks them (src/shell/catalogue.ts): those with a page of their own. The table has every
// type, and one whose page is still to come (stage T2c) opens the comparison with itself in the first lane; there ← →
// go through all of them, the next one into that lane (compareWalk). The car and the settings stay everywhere. Pure and
// without Three.js: the home page counts from it.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { TYRE_PAGES, tyrePage } from '../../data/tyres.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import { Celsius } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { typesOf } from './state.ts';
import { num } from './words.ts';

export const compareHref = (id: TyreId, query: Readonly<Record<string, string>> = {}): string => formatRoute({ section: 'tyres', page: 'compare', path: [], query: { ...query, t: id } });

/** Where a type is shown: on its own page, or in the comparison while it has none. */
export const typeHref = (id: TyreId): string => (tyrePage(id) ? formatRoute({ section: 'tyres', page: 'catalogue', path: [id], query: {} }) : compareHref(id));

/** The type whose page an address asks for; undefined where the site has no such page. */
export const typeOfRoute = (route: Pick<Route, 'path'>): TyreId | undefined => tyrePage(route.path[0])?.id;

/** The comparison's own walk: the type before and after the one in its first lane, with everything else of the address. */
export function compareWalk(first: TyreId, query: Readonly<Record<string, string>>): { prev: WalkLink; next: WalkLink } {
  const at = TYRE_IDS.indexOf(first);
  const link = (step: number): WalkLink => {
    const id = TYRE_IDS[(at + step + TYRE_IDS.length) % TYRE_IDS.length]!;
    return { href: compareHref(id, query), title: TYRE_NAMES[id], short: TYRE_NAMES[id] };
  };
  return { prev: link(-1), next: link(1) };
}

/** What the table compares the types at: a warm dry road, a cool wet one and snow. */
const CARD_ROADS: ReadonlyArray<{ surface: RoadSurfaceId; road: Celsius; label: () => string }> = [
  { surface: 'dry', road: Celsius(20), label: () => t('Сухо, 20 °C') },
  { surface: 'wet', road: Celsius(7), label: () => t('Мокро, 7 °C') },
  { surface: 'snow', road: Celsius(-3), label: () => t('Сніг') },
];

const ITEMS: readonly CatalogueItem[] = TYRE_PAGES.map(({ id }) => ({ id, href: typeHref(id), title: () => TYRE_NAMES[id], short: () => TYRE_NAMES[id], variants: [] }));

export const TYRE_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі шини'),
    prev: () => t('Попередні'),
    next: () => t('Наступні'),
    prevItem: () => t('Попередні шини'),
    nextItem: () => t('Наступні шини'),
    either: () => t('Попередні або наступні шини'),
    other: () => t('інші шини'),
    about: () => t('Про шини'),
  },
  items: () => ITEMS,
  locate: (route) => {
    if (route.section !== 'tyres') return null;
    const item = route.page === 'compare' ? typesOf(route.query.t)[0] : typeOfRoute(route);
    return item ? { item } : null;
  },
  count: () => TYRE_IDS.length,
  types: ({ n, of }) => t('Тип {n} з {of}', { n, of }),
  keep: ['g', 'c', 'x', 'y'],
  table: async () => ({
    intro: t('Типи шин за тертям на трьох дорогах: яку частку ваги авто шина може втримати вбік чи гальмуванням. Типи, а не марки: цифри з відкритих тестів, а де їх немає, оцінка.'),
    cards: TYRE_IDS.map((id) => ({
      id,
      href: typeHref(id),
      title: TYRE_NAMES[id],
      numbers: CARD_ROADS.map(({ surface, road, label }) => ({ label: label(), value: num(surfaceGrip(id, surface, treadTemperature(surface, road)), 2) })),
    })),
    note: t('Тертя з моделі сайту. Картка відкриває сторінку типу, а поки її немає, ставить ці шини в першу доріжку порівняння.'),
  }),
};
