// The gearbox catalogue is written in the source language. In English each page's text is swapped in when its data
// module loads, before anything reads it, the same way as the engine catalogue.

import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';

/** English for one gearbox record, by record id. */
export interface GearboxTextEn {
  verifyNote?: string;
}

export function applyGearboxEnglish(page: GearboxPage, text: Record<string, GearboxTextEn>, article?: GearboxArticle): void {
  if (article && page.article) page.article = article;
  const apply = (record: GearboxRecord): void => {
    const en = text[record.id];
    if (en?.verifyNote !== undefined) record.verifyNote = en.verifyNote;
  };
  apply(page.base);
  page.variants.forEach(apply);
}

/** The same for records that have no page of their own (src/data/gearboxes/awd.ts). */
export function applyGearboxNotesEnglish(records: readonly GearboxRecord[], text: Record<string, GearboxTextEn>): void {
  for (const record of records) {
    const en = text[record.id];
    if (en?.verifyNote !== undefined) record.verifyNote = en.verifyNote;
  }
}
