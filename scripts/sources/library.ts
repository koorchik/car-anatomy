// The library: the documents themselves, one file each, in a private git repository beside the project. They are
// copyrighted and large, so they never go into this one. Binary documents are in Git LFS there, their texts in plain git.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { ROOT, type Doc } from './register.ts';

export const NAME = 'car-anatomy-sources';

/** Beside the main checkout, also when asked from a worktree of it. CAR_SOURCES names another place. */
export function libraryDir(): string {
  if (process.env['CAR_SOURCES']) return resolve(process.env['CAR_SOURCES']);
  const common = execFileSync('git', ['-C', ROOT, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim();
  return join(dirname(dirname(common)), NAME);
}

/** The private repository's address: given, or the same owner's as this project's own origin. */
export function libraryAddress(given?: string): string {
  const named = given ?? process.env['CAR_SOURCES_REPO'];
  if (named) return named;
  const origin = execFileSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  return origin.replace(/[^/:]+?(?:\.git)?$/, `${NAME}.git`);
}

export const hasLfs = (): boolean => spawnSync('git', ['lfs', 'version'], { stdio: 'ignore' }).status === 0;
export const NO_LFS = 'git-lfs is missing. Without it the PDFs of the library are only pointers of three lines, not documents.\nInstall it (https://git-lfs.com) and run «git lfs install --local && git lfs pull» in the library.';

export const hashOf = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const part of createReadStream(path)) hash.update(part as Buffer);
  return hash.digest('hex');
};

const POINTER = 'version https://git-lfs.github.com/spec/v1';
/** A file Git LFS has not brought yet: a few lines that stand for the document. */
export function isPointer(path: string): boolean {
  if (statSync(path).size > 1024) return false;
  const file = openSync(path, 'r');
  const start = Buffer.alloc(POINTER.length);
  readSync(file, start, 0, start.length, 0);
  closeSync(file);
  return start.toString() === POINTER;
}

export type Held = 'held' | 'pointer' | 'missing' | 'not kept';
export function heldAs(doc: Doc, dir = libraryDir()): Held {
  if (!doc.file) return 'not kept';
  const path = join(dir, doc.file);
  return !existsSync(path) ? 'missing' : isPointer(path) ? 'pointer' : 'held';
}

/** The document's text beside it: «x.pdf» has «x.txt». A text is its own. */
export const textFile = (file: string): string => (/\.(?:pdf|zip|djvu)$/i.test(file) ? file.replace(/\.\w+$/, '.txt') : file);

const pagesOf = (raw: string): string => {
  const pages = raw.replace(/\f$/, '').split('\f');
  return pages.map((page, i) => `===== page ${i + 1} of ${pages.length} =====\n${page.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()}\n`).join('\n');
};
const pdfPages = (path: string): string => execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8', maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'ignore'] });

/** Fewer letters than this on a page, and the PDF is a scan. */
const SCAN_LETTERS = 20;

/** The text of a PDF, or of every PDF in an archive, with a line at each page break. Null: there is none in it. */
export function textOfDocument(path: string): string | null {
  // The DjVu files here are scans without a text layer.
  if (/\.djvu$/i.test(path)) return null;
  if (/\.pdf$/i.test(path)) {
    const raw = pdfPages(path);
    return raw.replace(/\s/g, '').length < SCAN_LETTERS * raw.split('\f').length ? null : pagesOf(raw);
  }
  const dir = mkdtempSync(join(tmpdir(), 'sources-'));
  try {
    execFileSync('unzip', ['-q', '-o', path, '-d', dir], { stdio: 'ignore' });
    const inside = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.pdf$/i.test(f)).sort();
    return inside.map((f) => `######## ${f}\n${pagesOf(pdfPages(join(dir, f)))}`).join('\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function put(dir: string, file: string, content: string | Uint8Array): void {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), content);
}

/** Addresses the register must not hold (Doc.hidden), by the document's id: only the library's own list has them. */
export function hiddenAddresses(dir = libraryDir()): Map<string, string> {
  const list = join(dir, 'manifest.jsonl');
  if (!existsSync(list)) return new Map();
  const rows = readFileSync(list, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as { id: string; url: string | null; hidden?: true });
  return new Map(rows.flatMap((r) => (r.hidden && r.url ? [[r.id, r.url] as const] : [])));
}

/** Rows of the library's list whose documents lie there but are not in this register: another branch is adding them. */
export function foreignRows(docs: readonly Doc[], dir = libraryDir()): string[] {
  const list = join(dir, 'manifest.jsonl');
  if (!existsSync(list)) return [];
  const known = new Set(docs.map((d) => d.id));
  return readFileSync(list, 'utf8').split('\n').filter(Boolean).filter((line) => {
    const { id, file } = JSON.parse(line) as { id: string; file: string };
    return !known.has(id) && existsSync(join(dir, file));
  });
}

/** What the library says about itself, from the register, so that the two cannot drift apart. */
export const manifest = (docs: readonly Doc[], hidden: ReadonlyMap<string, string> = new Map()): string =>
  docs
    .filter((d) => d.file)
    .map((d) => JSON.stringify({ id: d.id, title: d.title, publisher: d.publisher, year: d.year ?? null, url: hidden.get(d.id) ?? d.url, hidden: d.hidden, page: d.page, also: d.also, sha256: d.sha256, file: d.file }) + '\n')
    .join('');

export interface Hit { doc: Doc; page: string; line: string }
/** Every line of the library's texts that has all the words. A word with spaces in it is a phrase. */
export function* searchTexts(docs: readonly Doc[], words: readonly string[], dir = libraryDir()): Generator<Hit> {
  const low = words.map((w) => w.toLowerCase());
  const first = low.flatMap((w) => w.split(/\s+/));
  for (const doc of docs) {
    const path = doc.file && join(dir, textFile(doc.file));
    if (!path || !existsSync(path)) continue;
    const text = readFileSync(path, 'utf8');
    // Most texts lack one of the words, and reading them line by line is slow.
    const lower = text.toLowerCase();
    if (!first.every((w) => lower.includes(w))) continue;
    let page = '';
    for (const raw of text.split('\n')) {
      const mark = /^===== page (\d+)/.exec(raw) ?? /^######## (.*)/.exec(raw);
      if (mark) page = mark[1]!;
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!mark && low.every((w) => line.toLowerCase().includes(w))) yield { doc, page, line };
    }
  }
}

export interface Download { bytes: Uint8Array; type: string }
/** One request, as an ordinary client that names nobody. */
export async function download(url: string): Promise<Download> {
  const answer = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; document-archive)', accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(300_000) });
  if (!answer.ok) throw new Error(`the site answers ${answer.status}`);
  return { bytes: new Uint8Array(await answer.arrayBuffer()), type: answer.headers.get('content-type') ?? '' };
}
