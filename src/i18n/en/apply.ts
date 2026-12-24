// The catalogue is written in the source language. In English its text is swapped before anything reads it.

import type { CatalogueEntry, EngineFacts, PageVariants } from '../../designer/catalogue.ts';
import type { EngineRecordsEn } from './engine-records.ts';

export function applyEnglish(catalogue: CatalogueEntry[], variants: Record<string, PageVariants>, english: EngineRecordsEn): void {
  const applyFacts = (facts: EngineFacts, id: string): void => {
    const text = english.variants[id];
    if (text) Object.assign(facts, text);
  };
  for (const entry of catalogue) {
    const text = english.pages[entry.id];
    if (text) {
      entry.title = text.title;
      entry.example = text.example;
      entry.article = text.article;
      entry.verifyNote = text.verifyNote;
    }
    const page = variants[entry.id];
    if (!page) continue;
    applyFacts(page.base, entry.id);
    if (text) page.base.name = text.example;
    for (const variant of page.variants) applyFacts(variant, `${entry.id}/${variant.id}`);
  }
}
