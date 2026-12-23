// The knowledge base of the site: where every figure and every formula comes from. Look here before the web.
//
//   node scripts/sources.ts <anything>                  where it comes from: a car and a field («bmw-m3-e30 wheelbase»), a file or
//        a symbol of the code («src/brakes/fluid.ts#boilingPoint», «boilingPoint»), a document's id, words of a process («кипіння рідини»)
//   node scripts/sources.ts doc <id or words>           documents, their files and everything that rests on them
//   node scripts/sources.ts search <word> [word …]      every line of the library's texts that has all the words
//        [--in <words of a document's id>]
//   node scripts/sources.ts coverage [domain]           how many figures and formulas have an origin; of a domain, what has none
//
//   node scripts/sources.ts add <url> --id <folder/name> --title <title> --publisher <name> --kind <kind> --trust <trust>
//        [--year <year>] [--lang <en>] [--file <path>]  a new document: into the library and into the register
//        [--record <record> --field <field> --found <value> [--unit mm] [--at "page 8"] [--quote …]]  and what it says
//   node scripts/sources.ts fact <record> <field> --doc <id> --found <value> [--unit mm] [--at …] [--quote …] [--note …]
//   node scripts/sources.ts state <record> <field …> --as estimate|derived|unverified [--from <fields>] [--by <formula>] [--note …]
//   node scripts/sources.ts write                       what the pages show (src/data/stated/), and the ratchet (sources/open/)
//   node scripts/sources.ts baseline <domain>           count anew what has no origin: only after a merge of work begun before
//
//   node scripts/sources.ts fetch [--from <address>]    clone the private library beside the project
//   node scripts/sources.ts fetch --web [id …]          download missing documents from their own addresses instead
//   node scripts/sources.ts archive [id …]              ask the Internet Archive for copies of pages that are gone
//   node scripts/sources.ts encyclopedia [word …]       records that cite an encyclopedia: what a document holds instead of it
//   node scripts/sources.ts uncovered                   addresses cited in src/ and docs/ that the register does not have
//   node scripts/sources.ts text                        write the missing texts beside the documents
//   node scripts/sources.ts manifest                    write the library's list of documents from the register
//   node scripts/sources.ts check                       every document of the library against its sha256
//   node scripts/sources.ts quotes [domain]             quotes that the text of their document does not have
//
// How it is arranged: docs/sources.md.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { offences } from '../tests/no-russian-rule.ts';
import { agreement } from './sources/compare.ts';
import { coverageOf, slips, wholeCoverage } from './sources/coverage.ts';
import { domainById, domainOfRecord } from './sources/domains.ts';
import { STATES } from './sources/figures.ts';
import { NO_LFS, download, hasLfs, hashOf, heldAs, hiddenAddresses, libraryAddress, libraryDir, foreignRows, manifest, put, searchTexts, textFile, textOfDocument } from './sources/library.ts';
import { decodePage, pageFile } from './sources/page-text.ts';
import { placeOf, recordExists, recordNames } from './sources/records.ts';
import {
  BASES, ROOT, TRUST, addressesOf, documents, factRecords, factsOf, fieldsOf, groupOf, isFinding, models, openOf, plainUrl, writeDocuments, writeFacts, writeOpen,
  type Basis, type Doc, type Fact, type Finding, type Trust,
} from './sources/register.ts';
import { readFile, statedFiles, writeFile } from './sources/stated.ts';
import { documentLines, short, whence } from './sources/whence.ts';

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    from: { type: 'string' }, web: { type: 'boolean' }, changed: { type: 'boolean' }, in: { type: 'string' }, all: { type: 'boolean' },
    id: { type: 'string' }, title: { type: 'string' }, publisher: { type: 'string' }, kind: { type: 'string' }, trust: { type: 'string' },
    year: { type: 'string' }, lang: { type: 'string' }, file: { type: 'string' }, note: { type: 'string' },
    record: { type: 'string' }, field: { type: 'string' }, found: { type: 'string' }, unit: { type: 'string' }, at: { type: 'string' }, quote: { type: 'string' },
    doc: { type: 'string' }, absent: { type: 'boolean' }, as: { type: 'string' }, by: { type: 'string' },
  },
});
process.stdout.on('error', () => process.exit()); // «| head» closes the pipe
const say = (line = ''): boolean => process.stdout.write(line + '\n');
const fail = (line: string): never => {
  process.stderr.write(line + '\n');
  process.exit(1);
};

const docs = documents();
const byId = new Map(docs.map((d) => [d.id, d]));
const print = (lines: readonly string[]): void => lines.forEach((line) => say(line));

function showDocuments(words: readonly string[]): void {
  const low = words.map((w) => w.toLowerCase());
  const exact = byId.get(words[0] ?? '');
  const found = exact ? [exact] : docs.filter((d) => low.every((w) => `${d.id} ${d.title} ${d.publisher} ${d.year ?? ''} ${addressesOf(d).join(' ')}`.toLowerCase().includes(w)));
  for (const d of found) {
    if (found.length > 10) say(`${d.id}   ${d.title}${d.year ? `, ${d.year}` : ''}   ${d.kind}, ${d.trust}`);
    else print(documentLines(d, byId));
  }
  if (found.length === 0) say('No such document.');
}

function search(words: readonly string[]): void {
  const inside = flags.in?.toLowerCase().split(/\s+/) ?? [];
  const among = docs.filter((d) => inside.every((w) => `${d.id} ${d.title}`.toLowerCase().includes(w)));
  if (!existsSync(libraryDir())) fail('The library is not here: node scripts/sources.ts fetch');
  const most = flags.all ? Infinity : 8;
  const counts = new Map<string, number>();
  for (const { doc, page, line } of searchTexts(among, words)) {
    const n = (counts.get(doc.id) ?? 0) + 1;
    counts.set(doc.id, n);
    if (n === 1) say(`${doc.id}   ${doc.title}`);
    if (n <= most) say(`  ${page ? `p. ${page}: ` : ''}${short(line.length > 100 ? line.slice(Math.max(0, line.toLowerCase().indexOf(words[0]!.toLowerCase()) - 40)) : line)}`);
    else if (n === most + 1) say('  … more, see --all');
  }
  if (counts.size === 0) say('No line has all of these words.');
}

/** Addresses in the code and the documents, each with the first file that cites it. */
function citedAddresses(): Map<string, { url: string; file: string }> {
  const cited = new Map<string, { url: string; file: string }>();
  const grep = execFileSync('git', ['-C', ROOT, 'grep', '-IoE', String.raw`https?://[^][[:space:]"'<>|{}\\«»]+`, '--', 'src/data', 'docs'], { encoding: 'utf8', maxBuffer: 2 ** 28 });
  for (const row of grep.split('\n')) {
    const cut = row.indexOf(':');
    if (cut < 0) continue;
    // A bracket closes the sentence, not the address, unless one was opened in it.
    let url = row.slice(cut + 1).replace(/[`*.,;:!?…]+$/, '');
    while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[`.,;:]+$/, '');
    if (!cited.has(plainUrl(url))) cited.set(plainUrl(url), { url, file: row.slice(0, cut) });
  }
  return cited;
}

function uncovered(): void {
  const known = new Set(docs.flatMap(addressesOf).map(plainUrl));
  const cited = citedAddresses();
  const missing = [...cited].filter(([plain]) => !known.has(plain)).map(([, c]) => c).sort((a, b) => (a.file < b.file ? -1 : 1));
  for (const { url, file } of missing) say(`${file}  ${url}`);
  say(`${missing.length} of ${cited.size} cited addresses are not in the register.`);
}

/** Records that cite an encyclopedia: which of their figures a better document holds, and which rest on it alone. */
function encyclopedia(words: readonly string[]): void {
  const byAddress = new Map(docs.flatMap((d) => addressesOf(d).map((u) => [plainUrl(u), d] as const)));
  const withFacts = new Set(factRecords());
  let free = 0;
  let bound = 0;
  for (const record of recordNames().filter((r) => words.every((w) => r.toLowerCase().includes(w.toLowerCase())))) {
    const place = placeOf(record, 'sources');
    const addresses = place.ok ? (JSON.stringify(place.value ?? '').match(/https?:\/\/[^"\\]+/g) ?? []) : [];
    const cited = [...new Set(addresses.flatMap((u) => byAddress.get(plainUrl(u)) ?? []))].filter((d) => d.kind === 'encyclopedia');
    if (cited.length === 0) continue;
    const held = new Map<string, string[]>();
    const only: string[] = [];
    for (const fact of withFacts.has(record) ? factsOf(record) : []) {
      if (!isFinding(fact)) continue;
      const doc = byId.get(fact.doc)!;
      if (doc.kind === 'encyclopedia') only.push(...fieldsOf(fact));
      else held.set(doc.id, [...(held.get(doc.id) ?? []), ...fieldsOf(fact)]);
    }
    if (only.length === 0) free++;
    else bound++;
    say(`${record}   cites ${cited.map((d) => d.id.split('/')[1]).join(', ')}`);
    for (const [id, fields] of held) say(`    ${id} (${byId.get(id)!.trust}) has ${fields.join(', ')}`);
    if (only.length > 0) say(`    only the encyclopedia: ${only.join(', ')}`);
    if (held.size === 0 && only.length === 0) say('    no fact is written down yet');
  }
  say(`${free + bound} records; ${bound} have a figure that only the encyclopedia holds.`);
}

const DIR = libraryDir();
const writeText = (doc: Doc): boolean => {
  if (!doc.file || doc.scan || textFile(doc.file) === doc.file) return true;
  const text = textOfDocument(join(DIR, doc.file));
  if (text !== null) put(DIR, textFile(doc.file), text);
  return text !== null;
};
const hidden = hiddenAddresses(DIR);
const listOf = (all: readonly Doc[]): string => manifest(all, hidden) + foreignRows(all, DIR).map((row) => `${row}\n`).join('');
const writeManifest = (all: readonly Doc[]): void => put(DIR, 'manifest.jsonl', listOf(all));

function clone(): void {
  if (existsSync(DIR)) {
    if (!hasLfs()) fail(NO_LFS);
    if (spawnSync('git', ['-C', DIR, 'lfs', 'pull'], { stdio: 'inherit' }).status !== 0) fail('git lfs pull did not end well: see above.');
    return;
  }
  if (!hasLfs()) fail(NO_LFS);
  const run = (args: string[], env: NodeJS.ProcessEnv = process.env): boolean => spawnSync('git', args, { stdio: 'inherit', env }).status === 0;
  // The pointers first and the documents after them, so that a broken download can go on where it stopped.
  if (!run(['clone', libraryAddress(flags.from), DIR], { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' })) {
    fail('The library cannot be cloned: it is private, so your GitHub key must have access to it.\nNo access: node scripts/sources.ts fetch --web downloads the documents from their own addresses.');
  }
  if (!run(['-C', DIR, 'lfs', 'install', '--local']) || !run(['-C', DIR, 'lfs', 'pull'])) fail('git lfs pull did not end well: the library holds pointers instead of documents. Run fetch again.');
}

/** From their own addresses: one request at a time, and not two in a row to the same host without a pause. */
async function fetchFromWeb(ids: readonly string[]): Promise<void> {
  const wanted = docs.filter((d) => d.file && (ids.length === 0 || ids.includes(d.id)) && heldAs(d) !== 'held');
  const last = new Map<string, number>();
  let got = 0;
  for (const doc of wanted) {
    if (!doc.url) {
      say(`${doc.id}: ${doc.hidden ? 'its address is not for the register' : 'its address is not known'}, only the private library has it`);
      continue;
    }
    const host = new URL(doc.url).host;
    await sleep(Math.max(0, (last.get(host) ?? 0) + PAUSE_MS - Date.now()));
    try {
      const answer = await download(doc.url);
      const isPage = doc.file!.endsWith('.txt') && /html/.test(answer.type);
      const content = isPage ? pageFile(doc.title, doc.url, doc.read, decodePage(answer.bytes, answer.type)) : answer.bytes;
      const same = (await digest(content)) === doc.sha256;
      if (same || flags.changed) {
        put(DIR, doc.file!, content);
        writeText(doc);
        got++;
      }
      say(`${doc.id}: ${same ? 'as in the register' : flags.changed ? 'ANOTHER FILE than in the register, saved' : `another file than in the register, not saved${doc.changes ? ' (its publisher makes it anew each time)' : ''}; --changed saves it`}`);
    } catch (error) {
      say(`${doc.id}: ${(error as Error).message}`);
    }
    last.set(host, Date.now());
  }
  say(`${got} of ${wanted.length} missing documents saved.`);
}
const PAUSE_MS = 1500;
const digest = async (content: string | Uint8Array): Promise<string> => {
  const bytes = new Uint8Array(typeof content === 'string' ? new TextEncoder().encode(content) : content);
  return Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
};

async function add(url: string | undefined): Promise<void> {
  const { id, title, publisher, kind, trust, year, lang, file, note } = flags;
  if (!url || !id || !title || !publisher || !kind || !trust) return fail('add <url> --id <folder/name> --title … --publisher … --kind … --trust …');
  if (!(trust in TRUST)) fail(`--trust is one of ${Object.keys(TRUST).join(', ')}`);
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id)) fail('--id is «folder/name» in small Latin letters, figures and hyphens');
  if (byId.has(id)) fail(`${id} is in the register already`);
  const known = docs.find((d) => [...addressesOf(d), hidden.get(d.id) ?? ''].some((u) => plainUrl(u) === plainUrl(url)));
  if (known) fail(`This address is in the register already: ${known.id}`);
  if (!existsSync(DIR)) fail('The library is not here: node scripts/sources.ts fetch');
  const read = today();
  let content: string | Uint8Array;
  let ending: string;
  if (file) {
    content = readFileSync(file);
    ending = extname(file).toLowerCase();
  } else {
    const answer = await download(url);
    const pdf = Buffer.from(answer.bytes.subarray(0, 5)).toString('latin1') === '%PDF-';
    const page = !pdf && /html/.test(answer.type);
    content = page ? pageFile(title, url, read, decodePage(answer.bytes, answer.type)) : answer.bytes;
    ending = pdf ? '.pdf' : page ? '.txt' : extname(new URL(url).pathname).toLowerCase() || '.txt';
  }
  const sha256 = await digest(content);
  const twin = docs.find((d) => d.sha256 === sha256);
  if (twin) fail(`The library has this very file: ${twin.id}`);
  // Such an address stands in the private library's own list and nowhere else.
  const secret = offences(url).length > 0;
  if (secret) hidden.set(id, url);
  const doc: Doc = {
    id, title, publisher, ...(year ? { year: Number(year) } : {}), kind, ...(lang ? { lang } : {}), trust: trust as Trust, ...(secret ? { url: null, hidden: true as const } : { url }), read,
    file: id + ending, sha256, bytes: Buffer.byteLength(content), ...(ending === '.txt' ? { changes: true } : {}), ...(note ? { note } : {}),
  };
  put(DIR, doc.file!, content);
  if (!writeText(doc)) doc.scan = true;
  const all = [...docs, doc];
  writeDocuments(groupOf(doc), all.filter((d) => groupOf(d) === groupOf(doc)));
  writeManifest(all);
  say(`${doc.file} is in the library and in sources/documents/${groupOf(doc)}.jsonl. Commit both repositories.`);
  byId.set(id, doc);
  docs.push(doc);
  if (flags.record && flags.field) addFact(flags.record, [flags.field], id);
}

const today = (): string => new Date().toISOString().slice(0, 10);
const valueOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};
const append = (record: string, fact: Fact): void => writeFacts(record, [...(factRecords().includes(record) ? factsOf(record) : []), fact]);

/** What a document says of a field; the verdict follows from what the site has today. */
function addFact(record: string | undefined, fields: readonly string[], id = flags.doc): void {
  const doc = byId.get(id ?? '');
  if (!record || fields.length !== 1 || !doc || flags.found === undefined) return fail('fact <record> <field> --doc <id> --found <value> [--unit …] [--at …] [--quote …]');
  const field = fields[0]!;
  const place = recordExists(record) ? placeOf(record, field) : fail(`No such record: ${record}`);
  if (!place.ok) return fail(`${record} ${field}: ${place.why}`);
  const found = valueOf(flags.found);
  const agrees = place.present ? agreement(field, place.value, found, flags.unit) : 'unknown';
  const fact: Finding = {
    field, found, ...(flags.unit ? { unit: flags.unit } : {}), doc: doc.id, ...(flags.at ? { at: flags.at } : {}), ...(flags.quote ? { quote: flags.quote } : {}),
    verdict: agrees === 'differs' ? 'corrects' : doc.trust === 'weak' ? 'weak' : 'confirms', ...(place.present && place.value !== undefined ? { was: place.value } : {}), read: today(),
    ...(flags.note ? { note: flags.note } : {}), ...(place.present ? {} : { absent: true as const }),
  };
  append(record, fact);
  say(`${record} ${field}: ${agrees === 'differs' ? `the document has ${short(found)}${flags.unit ? ` ${flags.unit}` : ''}, the site ${short(place.value)}: correct the record` : agrees === 'agrees' ? 'the site has the same' : 'the two cannot be compared by a program: the row vouches for the value of today'}. Now: node scripts/sources.ts write`);
}

function addState([record, ...fields]: readonly string[]): void {
  const { as, by, from, note } = flags;
  if (!record || fields.length === 0 || !as || !(as in BASES)) return fail(`state <record> <field …> --as ${Object.keys(BASES).join('|')} [--from <fields>] [--by <formula>] [--note …]`);
  for (const field of fields) {
    const place = recordExists(record) ? placeOf(record, field) : fail(`No such record: ${record}`);
    if (!place.ok) return fail(`${record} ${field}: ${place.why}`);
  }
  for (const field of from?.split(',') ?? []) {
    const [other, path] = field.includes('#') ? (field.trim().split('#') as [string, string]) : [record, field.trim()];
    const place = recordExists(other) ? placeOf(other, path) : null;
    if (!place?.ok || !place.present) return fail(`No figure ${field.trim()} to work it out from.`);
  }
  const row: Basis = { field: fields.length === 1 ? fields[0]! : fields, basis: as as Basis['basis'], ...(from ? { from: from.split(',').map((f) => f.trim()) } : {}), ...(by ? { by } : {}), ...(note ? { note } : {}) };
  if (row.basis === 'derived' && !(row.from && row.by)) fail('A derived figure needs --from <fields> and --by <formula or entry>.');
  if (row.basis === 'estimate' && !(row.note || row.by)) fail('An estimate needs --note: what it leans on.');
  append(record, row);
  say(`${record}: ${fields.join(', ')} ${as}. Now: node scripts/sources.ts write`);
}

/** What the pages show and the ratchet, both from the register. The ratchet only goes down; `anew` is for a merge of older work. */
function write(anew?: string): void {
  for (const [file, text] of statedFiles(byId)) {
    if (readFile(file) === text) continue;
    writeFile(file, text);
    say(`${file} written.`);
  }
  for (const c of wholeCoverage(byId)) {
    const { more, fewer } = slips(c.domain, c.open);
    if (anew === c.domain.id) writeOpen(c.domain.id, c.open);
    else {
      for (const s of more) say(`${s.of}: ${s.now} without an origin, ${s.allowed} allowed. See «node scripts/sources.ts coverage ${c.domain.id}».`);
      if (more.length) process.exitCode = 1;
      if (fewer.length === 0) continue;
      const kept = openOf(c.domain.id);
      for (const s of fewer) (s.of in kept.figures ? kept.figures : kept.code)[s.of] = s.now;
      writeOpen(c.domain.id, kept);
    }
    say(`sources/open/${c.domain.id}.json written.`);
  }
}

function coverage(id: string | undefined): void {
  const one = id && domainById(id);
  if (id && !one) fail(`No such domain: ${id}`);
  const all = one ? [coverageOf(one, byId)] : wholeCoverage(byId);
  const row = (cells: ReadonlyArray<string | number>): boolean => say(cells.map((c, i) => String(c)[i === 0 ? 'padEnd' : 'padStart'](i === 0 ? 13 : 12)).join(''));
  row(['', 'records', ...STATES, 'entries', 'in code', 'code open']);
  for (const c of all) row([c.domain.id, c.records, ...STATES.map((s) => c.figures[s]), c.entries, c.carriers, Object.values(c.open.code).reduce((a, b) => a + b, 0)]);
  if (!one) {
    say('\n«open» is a figure without an origin, «code open» a declaration with a number and no entry. What they are: coverage <domain>.');
    return;
  }
  for (const [what, n] of [...Object.entries(all[0]!.open.figures), ...Object.entries(all[0]!.open.code)]) say(`  ${what}: ${n}`);
  if (Object.keys(all[0]!.open.figures).length) say('Which figures of a record: node scripts/sources.ts <record>.');
}

/** Copies of pages that are gone, for the reader: the Internet Archive's own answer, one request at a time. */
async function archive(ids: readonly string[]): Promise<void> {
  const wanted = docs.filter((d) => d.url && !d.copy && (ids.length ? ids.includes(d.id) : d.closed === 'gone'));
  for (const doc of wanted) {
    await sleep(PAUSE_MS);
    try {
      const { bytes } = await download(`https://archive.org/wayback/available?url=${encodeURIComponent(doc.url!)}`);
      const closest = (JSON.parse(new TextDecoder().decode(bytes)) as { archived_snapshots?: { closest?: { url: string; status: string } } }).archived_snapshots?.closest;
      if (closest?.status === '200') {
        doc.copy = closest.url.replace(/^http:/, 'https:');
        writeDocuments(groupOf(doc), docs.filter((d) => groupOf(d) === groupOf(doc)));
      }
      say(`${doc.id}: ${doc.copy ?? 'no copy'}`);
    } catch (error) {
      say(`${doc.id}: ${(error as Error).message}`);
    }
  }
}

async function check(): Promise<void> {
  let wrong = 0;
  for (const doc of docs) {
    if (!doc.file) continue;
    const held = heldAs(doc);
    const bad = held !== 'held' ? held : (await hashOf(join(DIR, doc.file))) !== doc.sha256 ? 'another sha256' : !doc.scan && !existsSync(join(DIR, textFile(doc.file))) ? 'no text beside it' : null;
    if (bad) say(`${doc.file}: ${bad}`);
    if (bad) wrong++;
  }
  const list = join(DIR, 'manifest.jsonl');
  if (!existsSync(list) || readFileSync(list, 'utf8') !== listOf(docs)) {
    say('manifest.jsonl does not match the register: node scripts/sources.ts manifest');
    wrong++;
  }
  const foreign = foreignRows(docs, DIR).length;
  say(`${docs.filter((d) => d.file).length} documents, ${wrong} not in order${foreign ? `; ${foreign} more belong to another branch` : ''}.`);
  process.exitCode = wrong ? 1 : 0;
}

/** Quotes that the text of their document does not have: a slip of the pen, or the wrong document. A reader's «…» parts one. */
function quotes(domain: string | undefined): void {
  const plain = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const texts = new Map<string, string | null>();
  const textOf = (id: string): string | null => {
    const doc = byId.get(id);
    if (!texts.has(id)) texts.set(id, doc?.file && !doc.scan && existsSync(join(DIR, textFile(doc.file))) ? plain(readFileSync(join(DIR, textFile(doc.file)), 'utf8')) : null);
    return texts.get(id)!;
  };
  const rows = [
    ...factRecords().filter((r) => !domain || domainOfRecord(r)?.id === domain).flatMap((r) => factsOf(r).filter(isFinding).map((f) => ({ of: `${r} ${fieldsOf(f)[0]!}`, doc: f.doc, quote: f.quote }))),
    ...models().filter((m) => !domain || m.id.startsWith(`${domain}/`)).flatMap((m) => (m.docs ?? []).map((d) => ({ of: m.id, ...d }))),
  ];
  let read = 0;
  let missing = 0;
  for (const { of, doc, quote } of rows) {
    const text = quote ? textOf(doc) : null;
    if (!quote || text === null) continue;
    read++;
    const lost = quote.split('…').filter((part) => !text.includes(plain(part)));
    if (lost.length) say(`${of}: not in ${doc}: ${lost.map((part) => `«${part.trim()}»`).join(' ')}`);
    if (lost.length) missing++;
  }
  say(`${read} quotes looked up, ${missing} not found word for word.`);
}

const [command, ...rest] = positionals;
switch (command) {
  case undefined:
    say(readFileSync(new URL(import.meta.url), 'utf8').split('\n\n')[0]!.replace(/^\/\/ ?/gm, ''));
    break;
  case 'doc': showDocuments(rest); break;
  case 'search': search(rest); break;
  case 'encyclopedia': encyclopedia(rest); break;
  case 'uncovered': uncovered(); break;
  case 'add': await add(rest[0]); break;
  case 'fact': addFact(rest[0], rest.slice(1)); break;
  case 'state': addState(rest); break;
  case 'write': write(); break;
  case 'baseline': write(domainById(rest[0] ?? '')?.id ?? fail('baseline <domain>')); break;
  case 'coverage': coverage(rest[0]); break;
  case 'archive': await archive(rest); break;
  case 'fetch':
    if (flags.web) await fetchFromWeb(rest);
    else clone();
    break;
  case 'text': {
    const none = docs.filter((d) => d.file && heldAs(d) === 'held' && !existsSync(join(DIR, textFile(d.file))) && !writeText(d));
    for (const d of none) say(`${d.id}: a scan without text`);
    break;
  }
  case 'manifest': writeManifest(docs); break;
  case 'check': await check(); break;
  case 'quotes': quotes(rest[0]); break;
  default: print(whence(positionals, byId));
}
