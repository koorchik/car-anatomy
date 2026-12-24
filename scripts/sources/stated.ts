// What the page gets of the register: for each record the documents it rests on, as a reader can reach them, and the
// fields that rest on none. One file of src/data/stated/ per kind of records, so that a page loads its own and the
// register itself stays out of the bundle.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Source, Stated } from '../../src/shared/stated.ts';
import type { RecordKind } from './domain.ts';
import { DOMAINS, domainOfRecord, kindOf } from './domains.ts';
import { commonOf, covers, factsFor, originsOf, type Figure, type Origin } from './figures.ts';
import { ROOT, TRUST, factRecords, fieldsOf, isBasis, isFinding, isSearch, type Doc, type Finding, type Trust } from './register.ts';
import { recordNames } from './records.ts';
import { isBodyCarId } from '../../src/data/ids.ts';

const PRIMARY: readonly Trust[] = ['maker', 'official', 'measured', 'study'];
const RANK = Object.keys(TRUST) as Trust[];

/** «pages 8-9; 13» of «pages 8-9, 803 e)». A section or a table is no page. */
const pagesIn = (at: string | undefined): string[] => [...(at ?? '').matchAll(/\b(?:pages?|pp?\.)\s*(\d+(?:\s*[-–]\s*\d+)?)/gi)].map(([, n]) => n!.replace(/\s*-\s*/, '–'));

/** An address as a browser sends it: letters that are not Latin go in as codes. */
const encoded = (url: string): string => url.replace(/[^\x20-\x7e]+/g, encodeURIComponent);

/** The Internet Archive's page of a book, where a reader can leaf through it, for the bare text of its scan. */
const itemPage = (url: string): string => url.replace(/^(https:\/\/archive\.org)\/download\/([^/]+)\/.*\.txt$/, '$1/details/$2');

/** A document as the reader gets it: its open address, the copy of a page that is gone, or its name and pages. */
export function shown(doc: Doc, rows: ReadonlyArray<{ at?: string }> = []): Source {
  if (doc.url && !doc.hidden && doc.closed !== 'gone') return encoded(doc.page ?? itemPage(doc.url));
  if (doc.copy) return encoded(doc.copy);
  const pages = [...new Set(rows.flatMap((r) => pagesIn(r.at)))].join(', ');
  return { title: doc.title, publisher: doc.publisher, ...(doc.year ? { year: doc.year } : {}), ...(pages ? { pages } : {}) };
}

/** The rows of the register that a record or a text stands on today. */
export function standsOn(record: string, origins: ReadonlyMap<Figure, Origin>): Finding[] {
  const used = new Set([...origins.values()].flatMap((o) => o.findings));
  // Rows about a text, or about what a text says of the record, have no figure to compare with.
  for (const fact of factsFor(record)) if (isFinding(fact) && fact.verdict !== 'corrects' && (fact.absent || record.startsWith('articles/'))) used.add(fact);
  return [...used];
}

/** Every figure without a document, by the paths in which the register says so, or one by one where a path has others too. */
function unsupported(record: string, origins: ReadonlyMap<Figure, Origin>): string[] {
  const without = new Set([...origins].filter(([, o]) => o.state === 'estimate' || o.state === 'unverified' || o.state === 'open').map(([f]) => f.path));
  const all = [...origins.keys()].map((f) => f.path);
  const under = (path: string): string[] => all.filter((p) => p === path || p.startsWith(`${path}.`) || p.startsWith(`${path}[`));
  const out: string[] = [];
  const told = new Set<string>();
  for (const path of [...factsFor(record).filter(isBasis), ...commonOf(record)].flatMap((f) => f.field)) {
    const leaves = under(path);
    if (leaves.length === 0 || !leaves.every((p) => without.has(p)) || leaves.some((p) => told.has(p))) continue;
    out.push(path);
    for (const p of leaves) told.add(p);
  }
  return [...out, ...[...without].filter((p) => !told.has(p))];
}

/** The words of a kind that has them, for the fields that no document gives and that are no estimate of the whole kind. */
function wordsFor(record: string, origins: ReadonlyMap<Figure, Origin>, { words = {}, defaults = [] }: RecordKind): string[] {
  const without = [...origins].filter(([, o]) => o.state === 'unverified' || o.state === 'open').map(([f]) => f.path);
  // A field the record takes over from another one is not among its figures, but it was looked for all the same.
  const own = [...origins.keys()].map((f) => f.path);
  const found = factsFor(record).filter(isFinding).filter((f) => f.verdict !== 'corrects').flatMap(fieldsOf);
  for (const row of factsFor(record)) {
    if (isSearch(row) && !row.absent) without.push(...row.searched.filter((f) => !defaults.includes(f) && !own.some((p) => covers(f, p)) && !found.some((p) => covers(p, f))));
  }
  return Object.entries(words).filter(([, fields]) => fields.some((field) => without.some((p) => covers(field, p)))).map(([word]) => word);
}

export function statedFor(record: string, docs: ReadonlyMap<string, Doc>): Stated {
  const origins = originsOf(record, docs);
  const rows = new Map<Doc, Finding[]>();
  for (const row of standsOn(record, origins)) {
    const doc = docs.get(row.doc);
    if (doc) rows.set(doc, [...(rows.get(doc) ?? []), row]);
  }
  const ranked = [...rows].sort(([a], [b]) => RANK.indexOf(a.trust) - RANK.indexOf(b.trust));
  const list = (primary: boolean): Source[] => ranked.filter(([d]) => PRIMARY.includes(d.trust) === primary).map(([d, r]) => shown(d, r));
  const kind = domainOfRecord(record)?.records[kindOf(record)];
  const beside = besideOf(origins, kind?.beside ?? [], docs);
  const unverified = kind?.words ? wordsFor(record, origins, kind) : unsupported(record, origins);
  return { sources: list(true), secondary: list(false), unverified, ...(Object.keys(beside).length ? { beside } : {}) };
}

/** The source of each part of a record that the page shows with its source: the first document its figures stand on. */
function besideOf(origins: ReadonlyMap<Figure, Origin>, parts: readonly string[], docs: ReadonlyMap<string, Doc>): Record<string, Source> {
  const out: Record<string, Source> = {};
  for (const [{ path }, { findings }] of origins) {
    const part = parts.map((p) => new RegExp(`^${p.replace(/[.[\]]/g, '\\$&').replaceAll('\\[\\]', '\\[\\d+\\]')}(?=\\.)`).exec(path)?.[0]).find(Boolean);
    const doc = findings[0] && docs.get(findings[0].doc);
    if (part && doc && !(part in out)) out[part] = shown(doc, findings.slice(0, 1));
  }
  return out;
}

/** The records of a kind and what the page finds each by: «porsche-718-cayman-gt4», «i4/honda-k20c1», «fixed». */
export function recordsOfKind(kind: string): Array<{ record: string; id: string }> {
  const names = kind.startsWith('articles/') ? factRecords() : recordNames();
  return names.filter((r) => kindOf(r) === kind).map((record) => ({ record, id: record.slice(kind.length + 1) }));
}

const quoted = (value: unknown): string => JSON.stringify(value, (_, v: unknown) => v, 1)
  .replace(/\n\s*/g, ' ')
  .replace(/"([A-Za-z]\w*)":/g, '$1:')
  .replace(/"((?:[^"\\]|\\.)*)"/g, (_, inner: string) => `'${inner.replace(/\\"/g, '"').replace(/'/g, "\\'")}'`);

/** The files of src/data/stated/ as the register would have them now. */
export function statedFiles(docs: ReadonlyMap<string, Doc>): Map<string, string> {
  const files = new Map<string, string>();
  for (const domain of DOMAINS) {
    for (const [kind, { stated }] of Object.entries(domain.records)) {
      if (!stated) continue;
      const records = recordsOfKind(kind);
      // A table by cars says so in its type, so that a car renamed is a fault of the file as well.
      const byCar = records.every(({ id }) => isBodyCarId(id));
      const rows = records.map(({ record, id }) => {
        const s = statedFor(record, docs);
        const line = (key: 'sources' | 'secondary' | 'unverified'): string => (s[key].length ? `    ${key}: [\n${s[key].map((x) => `      ${quoted(x)},\n`).join('')}    ],\n` : `    ${key}: [],\n`);
        return `  '${id}': {\n${line('sources')}${line('secondary')}${line('unverified')}${s.beside ? `    beside: {\n${Object.entries(s.beside).map(([part, x]) => `      '${part}': ${quoted(x)},\n`).join('')}    },\n` : ''}  },\n`;
      });
      files.set(
        `src/data/stated/${kind.split('/').at(-1)!}.ts`,
        `// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).\n\nimport type { Stated } from '../../shared/stated.ts';\n${byCar ? "import type { BodyCarId } from '../ids.ts';\n" : ''}\nexport const STATED: Readonly<${byCar ? 'Partial<Record<BodyCarId, Stated>>' : 'Record<string, Stated>'}> = {\n${rows.join('')}};\n`,
      );
    }
  }
  return files;
}

export const readFile = (file: string): string | null => (existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : null);
export function writeFile(file: string, text: string): void {
  mkdirSync(dirname(join(ROOT, file)), { recursive: true });
  writeFileSync(join(ROOT, file), text);
}
