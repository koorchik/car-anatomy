// The register of sources: which documents the site's numbers come from and what each of them says (docs/sources.md).
// It lives in sources/ as JSON lines, outside src/, so that nothing of it can reach the site's bundle. The documents
// themselves are not here: they lie in the private library beside the project (library.ts).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DOCUMENTS = join(ROOT, 'sources/documents');
const FACTS = join(ROOT, 'sources/facts');
const MODELS = join(ROOT, 'sources/models');
const OPEN = join(ROOT, 'sources/open');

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
  /** The page on which a reader finds it, where `url` is the bare file or a download link. */
  page?: string;
  /** Further addresses of the same document. */
  also?: string[];
  /** A copy kept in public (the Internet Archive), for the reader when the address itself leads nowhere any more. */
  copy?: string;
  /** The address is one the site must not show, so it stands only in the manifest of the private library. */
  hidden?: true;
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
  /**
   * «tests/suspension-tyre.test.ts#the name of the test»: a table taken over whole, which that test compares with the
   * document's file. The document then stands for every figure under the field, and `found` says what was taken.
   */
  checked?: string;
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

export const BASES = {
  derived: 'worked out from other figures',
  estimate: 'our own estimate: nobody publishes it, or nobody was found to',
  unverified: 'read somewhere, but in no document that can be shown',
} as const;

/** Where a figure comes from when no document gives it. It covers every figure under the path. */
export interface Basis {
  field: string | string[];
  basis: keyof typeof BASES;
  /** derived: the figures it is worked out from, fields of this record or «cars/bmw-m3-e30#body.massKg» of another. */
  from?: string[];
  /** derived: the formula, in a few signs or as the id of an entry of sources/models/. An estimate may name one too. */
  by?: string;
  /** An estimate says here what it leans on. */
  note?: string;
}
export type Fact = Finding | Search | Basis;
export const isSearch = (f: Fact): f is Search => 'searched' in f;
export const isBasis = (f: Fact): f is Basis => 'basis' in f;
export const isFinding = (f: Fact): f is Finding => 'doc' in f;
export const fieldsOf = (f: Fact): string[] => (isSearch(f) ? f.searched : [f.field].flat());
/** Every document a fact names. */
export const docsOf = (f: Fact): string[] => (isSearch(f) ? (f.near ?? []) : isFinding(f) ? [f.doc, ...(f.also ?? [])] : []);

export const MODEL_KINDS = {
  law: 'a law of nature or its textbook form',
  formula: 'a formula or a rule of the model',
  constant: 'numbers the model goes by',
  calibration: 'numbers fitted on measurements',
} as const;
export const MODEL_BASES = {
  source: 'a document says it',
  own: 'our own derivation',
  calibrated: 'fitted on data',
  estimate: 'our own estimate or choice',
} as const;

/** Where in a document. */
export interface DocRef {
  doc: string;
  /** Page, equation, table or section. */
  at?: string;
  quote?: string;
}

/**
 * A piece of the physics: what the model claims, where that comes from and what proves it. Which code carries it is not
 * written here, for the code says it itself with «@source <id>» before the function or the constant (code.ts).
 */
export interface Model {
  /** «brakes/disc-torque»: the domain and the name. */
  id: string;
  /** In Ukrainian, as one would ask for it. */
  title: string;
  kind: keyof typeof MODEL_KINDS;
  claims: string;
  /** Where it holds, and what it leaves out. */
  valid: string;
  basis: keyof typeof MODEL_BASES;
  /** source: at least one. Others may name what they lean on. */
  docs?: DocRef[];
  /** «docs/brake-model.md#Диск (B2a)»: where it is told at length. own: required. */
  place?: string;
  /** calibrated: on what, and the script that shows or repeats it. */
  data?: string;
  script?: string;
  /** «tests/brake-hydraulics.test.ts#the name of the test». Only an estimate may have none. */
  tests: string[];
  note?: string;
}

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
  !existsSync(dir) ? [] : readdirSync(dir, { recursive: true, encoding: 'utf8' })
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

/** The entries of the physics by domain: «brakes», «tyres». */
export const models = (): Model[] => jsonl(MODELS).flatMap((f) => lines<Model>(join(MODELS, f)));
export const writeModels = (domain: string, rows: readonly Model[]): void =>
  write(join(MODELS, `${domain}.jsonl`), [...rows].sort((a, b) => (a.id < b.id ? -1 : 1)));

/** How much of a domain is still without an origin: figures by record and declarations by file. Zeros are left out. */
export interface Open {
  figures: Record<string, number>;
  code: Record<string, number>;
}
export function openOf(domain: string): Open {
  const path = join(OPEN, `${domain}.json`);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Open) : { figures: {}, code: {} };
}
export function writeOpen(domain: string, open: Open): void {
  const sorted = (of: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(of).filter(([, n]) => n > 0).sort(([a], [b]) => (a < b ? -1 : 1)));
  mkdirSync(OPEN, { recursive: true });
  writeFileSync(join(OPEN, `${domain}.json`), JSON.stringify({ figures: sorted(open.figures), code: sorted(open.code) }, null, 1) + '\n');
}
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

export const addressesOf = (doc: Doc): string[] => [doc.url, doc.page, ...(doc.also ?? [])].filter((url) => typeof url === 'string');
