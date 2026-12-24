// The catalogue is written in the source language. In English its text is swapped before anything reads it, and every
// engine's name goes to `names` in both languages (site-names.ts).

import type { CatalogueEntry, EngineFacts, PageVariants } from '../../designer/catalogue.ts';
import type { EngineRecordsEn } from './engine-records.ts';

export function applyEnglish(catalogue: CatalogueEntry[], variants: Record<string, PageVariants>, english: EngineRecordsEn, names: Array<[source: string, english: string]>): void {
  const applyFacts = (facts: EngineFacts, id: string): void => {
    const text = english.variants[id];
    const { name } = facts;
    if (text) Object.assign(facts, text);
    names.push([name, facts.name]);
  };
  for (const entry of catalogue) {
    const text = english.pages[entry.id];
    if (text) {
      names.push([entry.example, text.example]);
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
