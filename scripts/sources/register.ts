// The register of sources: which documents the site's numbers come from and what each of them says (docs/sources.md).
// It lives in sources/ as JSON lines, outside src/, so that nothing of it can reach the site's bundle. The documents
// themselves are not here: they lie in the private library beside the project (library.ts).

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DOCUMENTS = join(ROOT, 'sources/documents');
const FACTS = join(ROOT, 'sources/facts');

/** How far a document may be trusted, the best first. */
export const TRUST = {
  maker: 'the maker of the car or the part',
  official: 'an authority: homologation, regulation, a certificate, a state crash test',
  measured: 'an independent measurement by a test house',
  study: 'a scientific work',
  press: 'a magazine or a newspaper',
  secondary: 'a copy or a compilation of somebody else’s figures',
  weak: 'a shop, a blog or an enthusiasts’ page',
} as const;
export type Trust = keyof typeof TRUST;

export interface Doc {
  /** «porsche/718-cayman-gt4-technical-data-2019»: the folder of the library and the name in it. */
  id: string;
  title: string;
  publisher: string;
  year?: number;
  /** manual, owner-manual, spec, press, homologation, crash-test, … */
  kind: string;
  lang?: string;
  trust: Trust;
  /** null: how it was found is no longer known. */
  url: string | null;
  /** Further addresses of the same document. */
  also?: string[];
  /** The day it was read. */
  read: string;
  /** The file in the library, and what it must be byte for byte. Without them the document is not kept. */
  file?: string;
  sha256?: string;
  bytes?: number;
  /** A fresh download is another file every time: a web page, or a PDF its publisher makes on request. */
  changes?: boolean;
  /** The PDF is a scan with no text in it, so a search does not see what it says. */
  scan?: boolean;
  /** Why there is no file, so that nobody asks the site again. */
  closed?: Closed;
  note?: string;
}

export const CLOSED = {
  refuses: 'the site gives it to no program: a check, a login, a ban',
  gone: 'the site has it no longer',
  'no answer': 'the site did not answer',
  'not kept': 'an encyclopedia: it changes, and it is itself only a list of sources',
} as const;
export type Closed = keyof typeof CLOSED;

export const VERDICTS = ['confirms', 'corrects', 'derived', 'weak'] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What a document says about a field of a record. The record is the file's own path (`factsOf`). */
export interface Finding {
  field: string | string[];
  found: unknown;
  unit?: string;
  doc: string;
  /** Other documents that say the same. */
  also?: string[];
  /** Page, article or table of the document. */
  at?: string;
  /** A few words, to find the place again. */
  quote?: string;
  verdict: Verdict;
  /** The site's value when the document was read. Today's value is read from the record itself. */
  was?: unknown;
  read: string;
  note?: string;
  /** The record has no such field: the site states the number in a text or leaves it out. */
  absent?: true;
}

/** Fields that were looked for and not found, so that nobody looks in the same places again. */
export interface Search {
  searched: string[];
  read: string;
  /** What was looked through and what is missing there. */
  note?: string;
  /** Documents that come near without giving the figure. */
  near?: string[];
  absent?: true;
}
export type Fact = Finding | Search;
export const isSearch = (f: Fact): f is Search => 'searched' in f;
export const fieldsOf = (f: Fact): string[] => (isSearch(f) ? f.searched : [f.field].flat());

const lines = <T>(path: string): T[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line, i) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line) as T];
      } catch (error) {
        throw new Error(`${path}:${i + 1}: ${(error as Error).message}`, { cause: error });
      }
    });

const jsonl = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => f.replaceAll('\\', '/'))
    .sort();

export const documents = (): Doc[] => jsonl(DOCUMENTS).flatMap((f) => lines<Doc>(join(DOCUMENTS, f)));
/** Which records have facts: «cars/bmw-m3-e30», «engines/i4/…». */
export const factRecords = (): string[] => jsonl(FACTS).map((f) => f.replace(/\.jsonl$/, ''));
export const factsOf = (record: string): Fact[] => lines<Fact>(join(FACTS, `${record}.jsonl`));

const write = (path: string, rows: readonly unknown[]): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, rows.map((row) => JSON.stringify(row) + '\n').join(''));
};
/** The documents of one folder of the library, in the order of their ids. */
export const writeDocuments = (group: string, docs: readonly Doc[]): void =>
  write(join(DOCUMENTS, `${group}.jsonl`), [...docs].sort((a, b) => (a.id < b.id ? -1 : 1)));
export const writeFacts = (record: string, facts: readonly Fact[]): void => write(join(FACTS, `${record}.jsonl`), facts);
export const groupOf = (doc: Pick<Doc, 'id'>): string => doc.id.split('/')[0]!;

/** An address without what does not change the page: protocol, «www.», the anchor, a closing slash, percent-encoding. */
export function plainUrl(url: string): string {
  const bare = url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/#.*$/, '').replace(/\/$/, '');
  try {
    return decodeURIComponent(bare);
  } catch {
    return bare;
  }
}

export const addressesOf = (doc: Doc): string[] => [...(doc.url ? [doc.url] : []), ...(doc.also ?? [])];
