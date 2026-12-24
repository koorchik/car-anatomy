// The articles of the types of brake, each a chunk with its own English.

import type { BrakePageId } from '../../brakes/record.ts';
import type { BrakeArticle } from '../../data/brakes.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';

export const BRAKE_ARTICLES: Readonly<Record<BrakePageId, () => Promise<BrakeArticle>>> = {
  fixed: () => withDictionaries(['brakes-fixed'], () => import('../../data/brake-articles/fixed.ts')).then((m) => m.FIXED_ARTICLE),
  floating: () => withDictionaries(['brakes-floating'], () => import('../../data/brake-articles/floating.ts')).then((m) => m.FLOATING_ARTICLE),
  drum: () => withDictionaries(['brakes-drum'], () => import('../../data/brake-articles/drum.ts')).then((m) => m.DRUM_ARTICLE),
  blended: () => withDictionaries(['brakes-blended'], () => import('../../data/brake-articles/blended.ts')).then((m) => m.BLENDED_ARTICLE),
};
