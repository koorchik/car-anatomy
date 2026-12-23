// The types of tyre as the shell walks them (src/shell/catalogue.ts). While they have no pages of their own (stage T2c),
// a type opens the comparison with itself in the first lane, and ← → put the next one there; the road, the car, the
// temperature and the speed stay. Pure and without Three.js: the home page counts from it.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { formatRoute } from '../../shell/routes.ts';
import { Celsius } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { typesOf } from './state.ts';
import { num } from './words.ts';

export const typeHref = (id: TyreId): string => formatRoute({ section: 'tyres', page: 'compare', path: [], query: { t: id } });

/** What the table compares the types at: a warm dry road, a cool wet one and snow. */
const CARD_ROADS: ReadonlyArray<{ surface: RoadSurfaceId; road: Celsius; label: () => string }> = [
  { surface: 'dry', road: Celsius(20), label: () => t('Сухо, 20 °C') },
  { surface: 'wet', road: Celsius(7), label: () => t('Мокро, 7 °C') },
  { surface: 'snow', road: Celsius(-3), label: () => t('Сніг') },
];

const ITEMS: readonly CatalogueItem[] = TYRE_IDS.map((id) => ({ id, href: typeHref(id), title: () => TYRE_NAMES[id], short: () => TYRE_NAMES[id], variants: [] }));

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
  locate: (route) => (route.section === 'tyres' && route.page === 'compare' ? { item: typesOf(route.query.t)[0]! } : null),
  count: () => ITEMS.length,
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
    note: t('Тертя з моделі сайту. Картка ставить ці шини в першу доріжку порівняння.'),
  }),
};
