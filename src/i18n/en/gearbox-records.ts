// The English of every gearbox record and of the pages' articles, as one text to fetch: whatever imports one gearbox
// imports nearly all of them through src/data/gearboxes.ts, and names this text as 'gearbox-records' in withDictionaries().

import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';
import { GEARBOX_AUTOMATIC_ARTICLE_EN, GEARBOX_AUTOMATIC_EN } from './gearbox-automatic.ts';
import { GEARBOX_AWD_EN } from './gearbox-awd.ts';
import { GEARBOX_CVT_ARTICLE_EN, GEARBOX_CVT_EN } from './gearbox-cvt.ts';
import { GEARBOX_DCT_ARTICLE_EN, GEARBOX_DCT_EN } from './gearbox-dct.ts';
import { GEARBOX_MANUAL_RWD_ARTICLE_EN, GEARBOX_MANUAL_RWD_EN } from './gearbox-manual-rwd.ts';
import { GEARBOX_MANUAL_TRANSAXLE_ARTICLE_EN, GEARBOX_MANUAL_TRANSAXLE_EN } from './gearbox-manual-transaxle.ts';
import { GEARBOX_POWER_SPLIT_ARTICLE_EN, GEARBOX_POWER_SPLIT_EN } from './gearbox-power-split.ts';
import { GEARBOX_SEQUENTIAL_ARTICLE_EN, GEARBOX_SEQUENTIAL_EN } from './gearbox-sequential.ts';
import type { GearboxPageId, GearboxRecordId } from '../../data/ids.ts';

export interface GearboxRecordsEn {
  /** By record id. */
  notes: Readonly<Partial<Record<GearboxRecordId, GearboxTextEn>>>;
  /** A page's article, by page id. */
  articles: Readonly<Record<GearboxPageId, GearboxArticle>>;
}

export const GEARBOX_RECORDS_EN: GearboxRecordsEn = {
  notes: {
    ...GEARBOX_MANUAL_RWD_EN,
    ...GEARBOX_MANUAL_TRANSAXLE_EN,
    ...GEARBOX_AUTOMATIC_EN,
    ...GEARBOX_CVT_EN,
    ...GEARBOX_POWER_SPLIT_EN,
    ...GEARBOX_SEQUENTIAL_EN,
    ...GEARBOX_DCT_EN,
    ...GEARBOX_AWD_EN,
  },
  articles: {
    'manual-rwd': GEARBOX_MANUAL_RWD_ARTICLE_EN,
    'manual-transaxle': GEARBOX_MANUAL_TRANSAXLE_ARTICLE_EN,
    automatic: GEARBOX_AUTOMATIC_ARTICLE_EN,
    cvt: GEARBOX_CVT_ARTICLE_EN,
    'power-split': GEARBOX_POWER_SPLIT_ARTICLE_EN,
    sequential: GEARBOX_SEQUENTIAL_ARTICLE_EN,
    dct: GEARBOX_DCT_ARTICLE_EN,
  },
};
