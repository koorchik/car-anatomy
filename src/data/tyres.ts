// The pages of the types of tyre, #/tyres/<type>, and the scenes each shows (`?s=`, src/shell/routes.ts). Ids only: the
// shell's registry reads this file before any dictionary of the section is here. A type without a page yet opens the
// comparison with itself in the first lane (src/ui/tyres/catalogue.ts).

import type { TyreId } from '../vehicle/vehicle.ts';

export type TyreSceneId = 'patch' | 'rubber' | 'water';

export interface TyrePageEntry {
  readonly id: TyreId;
  /** The first one opens the page. */
  readonly scenes: readonly TyreSceneId[];
}

export const TYRE_PAGES: readonly TyrePageEntry[] = [
  { id: 'street', scenes: ['patch'] },
  { id: 'semi', scenes: ['patch'] },
  { id: 'slick', scenes: ['patch'] },
  { id: 'classic', scenes: ['patch'] },
];

export const OPEN_TYRE_PAGES: readonly TyreId[] = TYRE_PAGES.map((page) => page.id);
export const tyrePage = (id: string | undefined): TyrePageEntry | undefined => TYRE_PAGES.find((page) => page.id === id);
