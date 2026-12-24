// The English of the whole engine catalogue, its pages and their real engines, as one text to fetch: every chunk that
// imports the catalogue (src/data/engines.ts) names it as 'engine-records' in withDictionaries().

import { ENGINE_TEXT_EN, type PageTextEn } from './engines.ts';
import { VARIANT_TEXT_EN } from './variants.ts';

export interface EngineRecordsEn {
  /** By page id. */
  pages: Record<string, PageTextEn>;
  /** By `page/engine`; a page's own engine by the page's id. */
  variants: typeof VARIANT_TEXT_EN;
}

export const ENGINE_RECORDS_EN: EngineRecordsEn = { pages: ENGINE_TEXT_EN, variants: VARIANT_TEXT_EN };
