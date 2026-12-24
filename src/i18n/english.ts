// The English text registered so far: LOADER_EN from t.ts, and each lazy chunk's dictionaries from the loader that brings
// the chunk (dictionaries.ts). No text of its own, so the loader can carry it.

import type { EngineRecordsEn } from './en/engine-records.ts';
import type { GearboxRecordsEn } from './en/gearbox-records.ts';

export type Dictionary = Readonly<Record<string, string>>;

/** Every registered translation, read by t(). */
export const ENGLISH: Record<string, string> = {};

/** Names the site gives its own engines and designs, in the source language and in English (site-names.ts). */
export const SITE_NAMES: Array<[source: string, english: string]> = [];

/** A design's name in a link (the source language, 0) and on the page (1), each from the other; a typed one as it is. */
export const siteName = (name: string, to: 0 | 1): string => SITE_NAMES.find((pair) => pair[1 - to] === name)?.[to] ?? name;

const registered = new Set<string>();

/** Adds a dictionary under its name. The same name twice adds it once. */
export function registerDictionary(name: string, dict: Dictionary): void {
  if (registered.has(name)) return;
  registered.add(name);
  Object.assign(ENGLISH, dict);
}

/** The English of the records that are written in the source language and not through t(): by the name it is registered under. */
export interface RecordTexts {
  'engine-records': EngineRecordsEn;
  'gearbox-records': GearboxRecordsEn;
}

const records: Partial<RecordTexts> = {};

export function registerRecordText<K extends keyof RecordTexts>(name: K, text: RecordTexts[K]): void {
  records[name] = text;
}

/**
 * The English of a group of records, for the data module that swaps it in as it loads. Undefined in Ukrainian, and in a
 * worker, which gives numbers and no words; a chunk that forgot to name it shows Ukrainian, as t() does, and
 * tests/i18n.test.ts finds the chunk.
 */
export const recordText = <K extends keyof RecordTexts>(name: K): RecordTexts[K] | undefined => records[name];
