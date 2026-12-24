// What a built page has instead of withDictionaries() (src/i18n/dictionaries.ts); scripts/english-chunks.ts puts it in
// its place. In Ukrainian it is the chunk alone; in English a chunk of a few lines that imports the dictionaries first and
// the chunk after them. The browser hears of all of them at once, so English costs no round trip of its own.

import { locale } from './locale.ts';

export const inLanguage = <T>(chunk: () => Promise<T>, english: () => Promise<T>): Promise<T> => (locale === 'en' ? english() : chunk());
