// «Звідки це»: where a figure, a formula, a file or a symbol of the code comes from, and the way back, what rests on a
// document. Each function gives lines of text; scripts/sources.ts prints them.

import { spawnSync } from 'node:child_process';
import { code, type Carrier } from './code.ts';
import { agreement, foundFor } from './compare.ts';
import { domainOfFile, domainOfRecord, kindOf } from './domains.ts';
import { factsFor, figuresOf, originsOf, type Figure, type Origin } from './figures.ts';
import { heldAs, type Held } from './library.ts';
import {
  BASES, CLOSED, MODEL_BASES, ROOT, addressesOf, docsOf, factRecords, fieldsOf, isBasis, isFinding, isSearch, models, plainUrl,
  type Basis, type Doc, type DocRef, type Fact, type Finding, type Model,
} from './register.ts';
import { placeOf, recordNames } from './records.ts';

export type Docs = ReadonlyMap<string, Doc>;

export const short = (value: unknown, most = 100): string => {
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? 'nothing');
  return text.length > most ? `${text.slice(0, most - 3)}…` : text;
};
const HELD: Readonly<Record<Held, string>> = {
  held: '', pointer: ' (only a Git LFS pointer: git lfs pull)', missing: ' (not in the library: node scripts/sources.ts fetch)', 'not kept': ' (no file kept)',
};
export const whereIs = (doc: Doc): string => (doc.file ? `${doc.file}${HELD[heldAs(doc)]}` : `no file: ${doc.closed ? CLOSED[doc.closed] : 'not saved'}`);

const STATE_WORDS = { source: 'from a document', 'weak source': 'from a weak source', ...BASES, open: 'NOT SAID ANYWHERE: no document and no word of ours' } as const;

function refLines({ doc: id, at, quote }: DocRef, docs: Docs): string[] {
  const doc = docs.get(id);
  return [`${id}${at ? `, ${at}` : ''}${doc ? `   ${doc.trust}` : '   NO SUCH DOCUMENT'}`, ...(quote ? [`«${quote}»`] : []), ...(doc ? [whereIs(doc)] : [])];
}
function findingLines(f: Finding, docs: Docs): string[] {
  const says = `${short(f.found)}${f.unit ? ` ${f.unit}` : ''}`;
  return [`the document has ${says}, read ${f.read}`, ...refLines(f, docs), ...(f.also ? [`the same in ${f.also.join(', ')}`] : []), ...(f.note ? [f.note] : [])];
}
function basisLines(b: Basis): string[] {
  const entry = b.by && models().find((m) => m.id === b.by);
  return [
    ...(b.from ? [`from ${b.from.join(', ')}`] : []),
    ...(b.by ? [`by ${entry ? `${entry.id}: ${short(entry.claims, 140)}` : b.by}`] : []),
    ...(b.note ? [b.note] : []),
  ];
}
const indent = (lines: readonly string[], by: string): string[] => lines.map((l) => by + l);

/** What the register has about a record: its figures with their states, then what documents say against or beside them. */
export function recordLines(record: string, wanted: (field: string) => boolean, docs: Docs): string[] {
  const origins = [...originsOf(record, docs)].filter(([f]) => wanted(f.path));
  const groups = new Map<unknown, { origin: Origin; figures: Figure[] }>();
  for (const [figure, origin] of origins) {
    const key = origin.findings[0] ?? origin.basis ?? 'open';
    const group = groups.get(key) ?? { origin, figures: [] };
    group.figures.push(figure);
    groups.set(key, group);
  }
  const out: string[] = [];
  for (const { origin, figures } of groups.values()) {
    for (const [i, f] of figures.entries()) out.push(`  ${f.path} = ${short(f.value)}${i === 0 ? `   [${STATE_WORDS[origin.state]}]` : ''}`);
    for (const f of origin.findings) out.push(...indent(findingLines(f, docs), '      '));
    if (origin.basis) out.push(...indent(basisLines(origin.basis), '      '));
  }
  const used = new Set<Fact>(origins.flatMap(([, o]) => [...o.findings, ...(o.basis ? [o.basis] : [])]));
  for (const fact of factsFor(record)) if (!used.has(fact) && !isBasis(fact) && fieldsOf(fact).some(wanted)) out.push(...besideLines(record, fact, docs));
  return out;
}

/** A row no figure stands on: a document that says otherwise, a text, or a search in vain. */
function besideLines(record: string, fact: Finding | Extract<Fact, { searched: string[] }>, docs: Docs): string[] {
  if (isSearch(fact)) {
    return [`  ${fact.searched.join(', ')}`, `      looked for and not found, ${fact.read}${fact.note ? `: ${fact.note}` : ''}`, ...(fact.near ? [`      near: ${fact.near.join(', ')}`] : [])];
  }
  const heads = fieldsOf(fact).map((field, i) => {
    const place = placeOf(record, field);
    const today = place.ok && place.present ? place.value : undefined;
    if (today === undefined) return `  ${field}   [a document has this, the record has no such value]`;
    const verdict = agreement(field, today, foundFor(fact, i), fact.unit);
    return `  ${field} = ${short(today)}   [a document beside it: ${fact.verdict}${verdict === 'unknown' ? '' : `, ${verdict}`}]`;
  });
  return [...heads, ...indent(findingLines(fact, docs), '      ')];
}

export function modelLines(m: Model, docs: Docs): string[] {
  const at = code().flatMap((f) => f.carriers).filter((c) => c.id === m.id);
  const figures = factRecords().flatMap((r) => factsFor(r).flatMap((f) => (isBasis(f) && f.by === m.id ? [`${r}: ${fieldsOf(f).join(', ')}`] : [])));
  return [
    `${m.id}   ${m.title}   [${m.kind}: ${MODEL_BASES[m.basis]}]`,
    `  ${m.claims}`,
    `  Holds: ${m.valid}`,
    ...(m.place ? [`  Told in ${m.place}`] : []),
    ...(m.docs ?? []).flatMap((d) => indent(refLines(d, docs), '      ').map((l, i) => (i === 0 ? `  Source: ${l.trim()}` : l))),
    ...(m.data ? [`  Fitted on ${m.data}`] : []),
    ...(m.script ? [`  Shown by ${m.script}`] : []),
    ...[...new Set(at.map((c) => c.file))].map((file) => `  In the code: ${file}: ${at.filter((c) => c.file === file).map((c) => c.symbol).join(', ')}`),
    ...m.tests.map((t) => `  Proved by ${t}`),
    ...figures.map((f) => `  Figures by it: ${f}`),
    ...(m.note ? [`  ${m.note}`] : []),
  ];
}

/** The files of the site and of the notes that carry an address of the document. */
function citing(doc: Doc): string[] {
  // The notes write some addresses with %C3%AB and some with the letter itself.
  const addresses = addressesOf(doc).flatMap((u) => ['-e', plainUrl(u), '-e', u.replace(/^https?:\/\/(?:www\.)?/, '')]);
  if (addresses.length === 0) return [];
  const grep = spawnSync('git', ['-C', ROOT, 'grep', '-IliF', ...addresses, '--', 'src/data', 'docs', ':!src/data/stated'], { encoding: 'utf8' });
  return grep.stdout.split('\n').filter(Boolean);
}

/** A document and everything that rests on it: figures, texts and formulas, with the code that carries them. */
export function documentLines(d: Doc, docs: Docs): string[] {
  const out = [`${d.id}   ${d.title}${d.year ? `, ${d.year}` : ''}   ${d.kind}, ${d.trust}`, `    ${whereIs(d)}${d.scan ? '   a scan without text' : ''}`];
  out.push(...addressesOf(d).map((url) => `    ${url}`));
  if (d.copy) out.push(`    a public copy: ${d.copy}`);
  if (!d.url) out.push(d.hidden ? '    its address is only in the manifest of the private library' : '    the address is not known');
  if (d.note) out.push(`    ${d.note}`);
  for (const record of factRecords()) {
    const rows = factsFor(record).filter((f) => docsOf(f).includes(d.id));
    if (rows.length === 0) continue;
    const standing = new Set([...originsOf(record, docs)].filter(([, o]) => o.findings.some((f) => docsOf(f).includes(d.id))).map(([f]) => f.path));
    const other = rows.filter(isFinding).flatMap((f) => fieldsOf(f)).filter((f) => !standing.has(f));
    if (standing.size) out.push(`    stands under ${record}: ${[...standing].join(', ')}`);
    if (other.length) out.push(`    speaks of ${record}: ${[...new Set(other)].join(', ')}`);
    if (rows.every(isSearch)) out.push(`    looked through for ${record}`);
  }
  for (const m of models().filter((x) => x.docs?.some((r) => r.doc === d.id))) {
    const carriers = code().flatMap((f) => f.carriers).filter((c) => c.id === m.id);
    out.push(`    stands under ${m.id} (${m.title}): ${carriers.map((c) => `${c.file}#${c.symbol}`).join(', ')}`);
  }
  out.push(...citing(d).map((file) => `    its address is in ${file}`));
  return out;
}

/** A file of the code or of the records, or one symbol of it. */
export function fileLines(path: string, docs: Docs): string[] {
  const [file, symbol] = path.split('#') as [string, string | undefined];
  const read = code().find((f) => f.file === file);
  const out: string[] = [];
  const mine = (read?.carriers ?? []).filter((c) => !symbol || c.symbol === symbol || c.symbol.startsWith(`${symbol}.`));
  if (symbol) for (const m of entriesOf(mine)) out.push(...modelLines(m, docs), '');
  else for (const c of mine) out.push(`  ${c.symbol}   ${c.id}: ${models().find((m) => m.id === c.id)?.title ?? 'NO SUCH ENTRY'}`);
  const open = (read?.open ?? []).filter((s) => !symbol || s === symbol);
  if (open.length) out.push(`  without an entry, and with a number: ${open.join(', ')}`);
  const records = recordNames().filter((r) => domainOfRecord(r) && file.startsWith(`src/data/${kindOf(r)}/`) && textHas(file, r));
  for (const record of records) out.push(...recordLines(record, (f) => !symbol || f.includes(symbol), docs).reduce<string[]>((all, l) => [...all, l], [record]));
  if (out.length === 0) out.push(read ? 'Nothing of it is in the knowledge base, and it states no number.' : domainOfFile(file) ? 'No such file.' : 'No domain of the knowledge base has this file (scripts/sources/domains/).');
  return [path, ...out];
}
const entriesOf = (carriers: readonly Carrier[]): Model[] => models().filter((m) => carriers.some((c) => c.id === m.id));
const textHas = (file: string, record: string): boolean => {
  const grep = spawnSync('git', ['-C', ROOT, 'grep', '--untracked', '-lF', `'${record.split('/').at(-1)!}'`, '--', file], { encoding: 'utf8' });
  return grep.stdout.trim() !== '';
};

/** Ukrainian words bend at their ends, so a long one is looked for without the end. */
const stem = (word: string): string => (/[а-яіїєґ]/.test(word) && word.length > 4 ? word.slice(0, -2) : word);

/** Entries that speak of all the words: by title, claim, place in the notes, or the code that carries them. */
export function entriesAbout(words: readonly string[]): Model[] {
  const low = words.map((w) => stem(w.toLowerCase()));
  const carriers = code().flatMap((f) => f.carriers);
  return models().filter((m) => {
    const text = [m.id, m.title, m.claims, m.place ?? '', ...carriers.flatMap((c) => (c.id === m.id ? [c.symbol] : []))].join(' ').toLowerCase();
    return low.every((w) => text.includes(w));
  });
}

/** Records named by some of the words, their figures by the others. */
export function recordsAbout(words: readonly string[], docs: Docs): string[] {
  const names = [...new Set([...recordNames(), ...factRecords()])];
  const low = words.map((w) => w.toLowerCase());
  const naming = low.filter((w) => names.some((r) => r.toLowerCase().includes(w)));
  const rest = low.filter((w) => !naming.includes(w));
  const wanted = (field: string): boolean => rest.every((w) => field.toLowerCase().includes(w));
  const out: string[] = [];
  if (naming.length === 0) return out;
  for (const record of names.filter((r) => naming.every((w) => r.toLowerCase().includes(w)))) {
    const has = figuresOf(record).some((f) => wanted(f.path)) || factsFor(record).some((f) => fieldsOf(f).some(wanted));
    if (has) out.push(record, ...recordLines(record, wanted, docs), '');
  }
  return out;
}

/** Anything at all: a car, a field, a file, a symbol, a document, an entry or the words of a process. */
export function whence(words: readonly string[], docs: Docs): string[] {
  const [one] = words;
  if (words.length === 1 && one) {
    if (/^[\w./-]+\.ts(?:#[\w.]+)?$/.test(one)) return fileLines(one.replace(/^\.\//, ''), docs);
    const doc = docs.get(one);
    if (doc) return documentLines(doc, docs);
    const symbol = code().flatMap((f) => f.carriers).filter((c) => c.symbol === one || c.symbol.split('.').at(-1) === one);
    if (symbol.length) return entriesOf(symbol).flatMap((m) => [...modelLines(m, docs), '']);
  }
  const entries = entriesAbout(words).flatMap((m) => [...modelLines(m, docs), '']);
  const out = [...recordsAbout(words, docs), ...entries];
  return out.length ? out : [`Nothing in the knowledge base has all of: ${words.join(' ')}. Try «search» for the texts of the library, then the web.`];
}
