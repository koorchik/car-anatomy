// The demonstrations of the tyres' pages in the shell's DemoMenu (ctx.demos), a row a demonstration: the address's
// ?demo=<id>, the page it plays on and its name. The pages, the tests and scripts/ux-walk.ts read this table; what the
// steps say and do comes with a chunk of its own when one is opened (demo-steps-*.ts).

import type { TyreSceneId } from '../../data/tyres.ts';
import { t } from '../../i18n/t.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';

export const TYRE_DEMO_IDS = ['seven-degrees', 'summer-on-snow', 'wider-not-bigger', 'aquaplaning', 'cold-slick', 'overheat'] as const;
export type TyreDemoId = (typeof TYRE_DEMO_IDS)[number];

/** The page by its name in the address table (src/shell/routes.ts). */
export type TyreDemoPage = 'compare' | 'catalogue' | 'attack';

export interface TyreDemo {
  readonly id: TyreDemoId;
  readonly page: TyreDemoPage;
  /** Of a type's page: the scene the steps play in. */
  readonly scene?: TyreSceneId;
  /** The types whose page has it; every type's where nothing is said. The first one's address stands for them all. */
  readonly types?: readonly TyreId[];
  title(): string;
}

export const TYRE_DEMOS: readonly TyreDemo[] = [
  { id: 'seven-degrees', page: 'compare', title: () => t('Сім градусів') },
  { id: 'summer-on-snow', page: 'compare', title: () => t('Літня на снігу') },
  { id: 'wider-not-bigger', page: 'catalogue', scene: 'patch', title: () => t('Ширше — не більше') },
  // Only tyres that are still on the road at the demonstration's speed with a new tread: the others have nothing to lose with it.
  { id: 'aquaplaning', page: 'catalogue', scene: 'water', types: ['touring', 'street', 'track200', 'allseason', 'winter', 'nordic', 'studded', 'offroad', 'classic'], title: () => t('Спливання') },
  { id: 'cold-slick', page: 'attack', title: () => t('Холодний слік') },
  { id: 'overheat', page: 'attack', title: () => t('Перегрів') },
];

/** What a page offers; `type` is the one a type's page shows. */
export const demosOfPage = (page: TyreDemoPage, type?: TyreId): TyreDemo[] => TYRE_DEMOS.filter((demo) => demo.page === page && (!demo.types || (type !== undefined && demo.types.includes(type))));

/** The address of a demonstration; the page turns to the scene it plays in by itself. */
export function tyreDemoAddress({ id, page, types }: Pick<TyreDemo, 'id' | 'page' | 'types'>, type: TyreId = types?.[0] ?? 'touring'): string {
  const at: Readonly<Record<TyreDemoPage, string>> = { compare: '#/tyres', catalogue: `#/tyres/${type}`, attack: '#/tyres/attack' };
  return `${at[page]}?demo=${id}`;
}
