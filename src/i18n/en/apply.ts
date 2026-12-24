// The catalogue is written in the source language. In English its text is swapped before anything reads it, and `known`
// hears of every engine's name in both languages (site-names.ts).

import type { CatalogueEntry, EngineFacts, PageVariants } from '../../designer/catalogue.ts';
import type { EngineRecordsEn } from './engine-records.ts';

export function applyEnglish(catalogue: CatalogueEntry[], variants: Record<string, PageVariants>, english: EngineRecordsEn, known: (source: string, shown: string) => void): void {
  const applyFacts = (facts: EngineFacts, id: string): void => {
    const text = english.variants[id];
    const { name } = facts;
    if (text) Object.assign(facts, text);
    known(name, facts.name);
  };
  for (const entry of catalogue) {
    const text = english.pages[entry.id];
    if (text) {
      known(entry.example, text.example);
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
