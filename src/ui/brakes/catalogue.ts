// The types of brake as the shell walks them (src/shell/catalogue.ts): an item a page that is open. The table lists the
// types still to come as well, without a link. ← → keep the scene and the road; the change to the brakes (`b`) belongs to
// its car. Pure and without Three.js: the home page counts from it.

import { criticalDecelG, fixedSplitLimit } from '../../brakes/balance.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { BRAKE_PAGES, type BrakePage } from '../../data/brakes.ts';
import { brakeCarOf } from '../../data/brake-cars.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { addressOf, type Route } from '../../shell/routes.ts';
import { brakeGlyph } from './glyph.ts';
import { brakesHref, brakesOfRoute, brakesOpen } from './pages.ts';
import { axleName, inG, splitLabel } from './words.ts';

/** The types in a word or two, for the neighbours' buttons. */
const SHORT: Readonly<Partial<Record<BrakePageId, () => string>>> = {
  fixed: () => t('Нерухома'),
  floating: () => t('Плаваюча'),
  drum: () => t('Барабанні'),
  blended: () => t('По дроту'),
};

const ITEMS: readonly CatalogueItem[] = BRAKE_PAGES.filter((p) => brakesOpen(p.id)).map((p) => ({ id: p.id, href: brakesHref(p.id), title: p.title, short: SHORT[p.id], group: () => '', variants: [] }));

function numbers(page: BrakePage): Array<{ label: string; value: string }> {
  if (!page.balance) return [];
  const body = carBodyById(page.car)!;
  const car = brakeCarOf(body);
  const { frontForceShare, tyre } = page.balance;
  return [
    { label: t('Спереду : ззаду'), value: splitLabel(frontForceShare) },
    { label: t('Ідеально на'), value: inG(criticalDecelG(car, frontForceShare)) },
    { label: t('Без ABS першою зривається'), value: axleName(fixedSplitLimit(car, frontForceShare, tyreGrip(body, tyre, 'dry').mu).by) },
  ];
}

export const BRAKE_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі гальма'),
    prev: () => t('Попередні'),
    next: () => t('Наступні'),
    prevItem: () => t('Попередні гальма'),
    nextItem: () => t('Наступні гальма'),
    either: () => t('Попередні або наступні гальма'),
    other: () => t('інші гальма'),
    about: () => t('Про гальма'),
  },
  items: () => ITEMS,
  locate: (route: Route) => {
    if (route.section !== 'brakes' || route.page !== 'catalogue') return null;
    const id = brakesOfRoute(route);
    return id && { item: id };
  },
  // From a type of brake, its own car's brakes on the tyres and the road of the page; the designer itself has nowhere to go.
  designerHref: (route) => {
    const id = brakesOfRoute(route);
    const page = route.page === 'catalogue' && BRAKE_PAGES.find((p) => p.id === id);
    const query = Object.fromEntries(Object.entries(route.query).filter(([key]) => key === 't' || key === 'g'));
    return page ? addressOf({ section: 'brakes', page: 'designer', path: ['from', page.car], query }) : route.page === 'designer' ? null : '#/brakes/designer';
  },
  count: () => BRAKE_PAGES.length,
  types: ({ n, of }) => t('Тип {n} з {of}', { n, of }),
  keep: ['s', 'g', 't'],
  table: async () => ({
    intro: t('Як гальма притискають колодки: кожен вид показано на справжньому авто. Числа — розрахунок моделі, а не дані виробників.'),
    banner: {
      href: '#/brakes/designer',
      title: t('Сконструюй свої гальма'),
      text: t('Вибери диски, поршні й головний циліндр для справжнього авто, а тоді зупини його й порівняй із заводськими гальмами.'),
    },
    cards: BRAKE_PAGES.map((page) => {
      const car = carBodyById(page.car)!;
      return {
        id: page.id,
        href: brakesOpen(page.id) ? brakesHref(page.id) : null,
        title: page.title(),
        sub: `${car.name}. ${page.about()}${brakesOpen(page.id) ? '' : ` (${t('готуємо')})`}`,
        glyph: brakeGlyph(page.id),
        numbers: numbers(page),
      };
    }),
    note: t('Ідеальний розподіл гальмівної сили між осями залежить від того, як сильно авто гальмує. Сталий розподіл збігається з ним лише в одній точці.'),
  }),
};
