// The pages of the types of tyre, #/tyres/<type>, and the scenes each shows (`?s=`, src/shell/routes.ts). Ids only: the
// shell's registry reads this file before any dictionary of the section is here. Every type of TYRE_IDS has a row, in that
// order, which is the order ← → walk; the racing wet has none, as nobody has published a test of one, and stands as a
// paragraph on the slick's page (src/ui/tyres/type-article.ts).

import type { TyreId } from '../vehicle/vehicle.ts';

export type TyreSceneId = 'patch' | 'rubber' | 'water';

export interface TyrePageEntry {
  readonly id: TyreId;
  /** The first one opens the page. */
  readonly scenes: readonly TyreSceneId[];
}

export const TYRE_PAGES: readonly TyrePageEntry[] = [
  { id: 'touring', scenes: ['patch', 'rubber', 'water'] },
  { id: 'street', scenes: ['patch', 'rubber', 'water'] },
  { id: 'track200', scenes: ['patch', 'rubber', 'water'] },
  { id: 'semi', scenes: ['patch', 'rubber', 'water'] },
  { id: 'slick', scenes: ['patch', 'rubber', 'water'] },
  { id: 'allseason', scenes: ['patch', 'rubber', 'water'] },
  { id: 'winter', scenes: ['patch', 'rubber', 'water'] },
  { id: 'nordic', scenes: ['patch', 'rubber', 'water'] },
  { id: 'studded', scenes: ['patch', 'rubber', 'water'] },
  { id: 'offroad', scenes: ['patch', 'rubber', 'water'] },
  { id: 'classic', scenes: ['patch', 'rubber', 'water'] },
];

export const OPEN_TYRE_PAGES: readonly TyreId[] = TYRE_PAGES.map((page) => page.id);
export const tyrePage = (id: string | undefined): TyrePageEntry | undefined => TYRE_PAGES.find((page) => page.id === id);
