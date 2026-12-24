// The gearbox catalogue is written in the source language. In English each page's text is swapped in when its data
// module loads, before anything reads it, the same way as the engine catalogue. Without the English (in Ukrainian, in
// a worker) the records stay as they are.

import type { GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import type { GearboxRecordsEn } from './gearbox-records.ts';

/** English for one gearbox record, by record id. */
export interface GearboxTextEn {
  verifyNote?: string;
}

export function applyGearboxEnglish(page: GearboxPage, english: GearboxRecordsEn | undefined): void {
  const article = english?.articles[page.id];
  if (article && page.article) page.article = article;
  applyGearboxNotesEnglish([page.base, ...page.variants], english);
}

/** The same for records that have no page of their own (src/data/gearboxes/awd.ts). */
export function applyGearboxNotesEnglish(records: readonly GearboxRecord[], english: GearboxRecordsEn | undefined): void {
  if (!english) return;
  for (const record of records) {
    const en = english.notes[record.id];
    if (en?.verifyNote !== undefined) record.verifyNote = en.verifyNote;
  }
}
