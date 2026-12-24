// The engines' catalogue as the shell walks it (src/shell/catalogue.ts): the layout pages in the catalogue's order,
// each with its real engines, and the cards of the table 'All engines'. Comes with the section's chunk (registry.ts).

import { ENGINES, pageChoices } from '../../data/engines.ts';
import { FAMILY_NAMES } from '../../data/engine-names.ts';
import type { Family } from '../../engine/spec.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueCardData, CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import type { Route } from '../../shell/routes.ts';
import { layoutGlyph } from '../table.ts';
import { catalogueEngineId, DEFAULT_ENGINE } from './routes.ts';
import type { EnginePageId } from '../../data/ids.ts';

const href = (id: string): string => `#/engines/${id}`;

/** The families in the order the table groups them. */
const FAMILIES: readonly Family[] = ['inline', 'vee', 'flat', 'narrow', 'rotary'];

/** The layouts whose badge another one has too, or says too little. */
const SHORT: Readonly<Partial<Record<EnginePageId, () => string>>> = {
  i4d: () => t('I4 дизель'),
  i6d: () => t('I6 дизель'),
  'v6-60': () => 'V6 60°',
  'v6-90': () => 'V6 90°',
  'v8-cross': () => t('V8 хрестовий'),
  'v8-flat': () => t('V8 плоский'),
  r2: () => t('2 ротори'),
  r4: () => t('4 ротори'),
};

const ITEMS: readonly CatalogueItem[] = ENGINES.map((spec) => ({
  id: spec.id,
  href: href(spec.id),
  title: () => spec.title,
  short: SHORT[spec.id as EnginePageId] ?? (() => spec.badge),
  group: () => FAMILY_NAMES[spec.family],
  variants: pageChoices(spec.id).map((choice) => ({ id: choice.id, href: href(choice.id), title: () => choice.name })),
}));

const COUNT = ENGINES.reduce((count, page) => count + pageChoices(page.id).length, 0);

/** The engine a catalogue address shows: its page and, where it names one, its variant; the default page otherwise. */
function locate(route: Route): { item: string; variant?: string } | null {
  if (route.section !== 'engines' || route.page !== 'catalogue') return null;
  const wanted = catalogueEngineId(route) ?? DEFAULT_ENGINE;
  const page = wanted.split('/')[0]!;
  const item = ITEMS.find((i) => i.id === page) ?? ITEMS.find((i) => i.id === DEFAULT_ENGINE)!;
  // The page itself falls back the same way (catalogue-page.ts); the shell shows neither to a visitor (lacksPage).
  const variant = item.variants.find((v) => v.id === wanted) ?? item.variants[0];
  return { item: item.id, variant: variant?.id };
}

export const ENGINE_CATALOGUE: SectionCatalogue = {
  tools: ['sump'],
  // The oil of an engine from the designer: the page reads its code itself.
  has: ({ page, path }) => page === 'sump' && path[0] === 'design',
  words: {
    all: () => t('Усі двигуни'),
    prev: () => t('Попередній'),
    next: () => t('Наступний'),
    prevItem: () => t('Попередній двигун'),
    nextItem: () => t('Наступний двигун'),
    either: () => t('Попередній або наступний двигун'),
    other: () => t('інший двигун'),
    about: () => t('Про двигун'),
  },
  items: () => ITEMS,
  locate,
  count: () => COUNT,
  types: ({ n, of }) => t('Тип {n} з {of} · усього двигунів {all}', { n, of, all: COUNT }),
  designerHref(route) {
    const at = locate(route);
    return at ? `#/designer/from/${at.variant ?? at.item}` : null;
  },
  async table() {
    const cards: CatalogueCardData[] = FAMILIES.flatMap((family) =>
      ENGINES.filter((e) => e.family === family)
        .sort((a, b) => a.cylinders - b.cylinders)
        .map((page) => ({
          id: page.id,
          href: href(page.id),
          title: page.fuel === 'diesel' ? t('{badge} дизель', { badge: page.badge }) : page.badge,
          sub: page.title,
          group: FAMILY_NAMES[family],
          glyph: layoutGlyph(page),
          links: pageChoices(page.id).map((choice) => ({ id: choice.id, href: href(choice.id), title: choice.name })),
        })),
    );
    return {
      intro: t('Кожна компоновка зі своїми реальними двигунами. На значках рядних двигунів видно, скільки циліндрів стоїть у ряд, на решті — куди дивляться циліндри, якщо глянути спереду.'),
      more: [
        { href: '#/sump', title: t('Олива на треку: як картер тримає оливу на поворотах') },
        { href: '#/cylinder', title: t('Усередині циліндра: як горить суміш і що штовхає поршень') },
      ],
      banner: {
        href: '#/designer',
        title: t('Сконструюй свій двигун'),
        text: t('Обери циліндри, поршні, наддув і вихлоп, а тоді заведи його й послухай, що вийшло.'),
      },
      cards,
    };
  },
};
