// The working rules are split: the root CLAUDE.md holds what every task needs and each folder's own CLAUDE.md the traps of
// that folder. Claude Code loads the root into every task and a folder's file only when it reads something there, so the
// split pays only while the root stays short, and a rule helps only while the files it names exist. Hence: the length of
// each file, every file and folder it names, the sections one file sends to in another, and the root's map of folders.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROOT_WORDS = 4000;
const NESTED_WORDS = 3000;

/** Not of the repository, or not text a rule may point at. */
const SKIPPED = new Set(['node_modules', 'dist', '.git', '.claude', '.tmp', '.playwright-mcp', '.vite']);
/** What the rules name although no checkout has it: the build, scratch folders and the private library of sources. */
const OUTSIDE = /^(?:dist|\.tmp|\.playwright-mcp|\.\.\/car-anatomy-sources)(?:\/|$)/;

const files: string[] = [];
const folders: string[] = [];
const walk = (dir: string): void => {
  for (const entry of readdirSync(dir || '.', { withFileTypes: true })) {
    if (SKIPPED.has(entry.name)) continue;
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      folders.push(path);
      walk(path);
    } else files.push(path);
  }
};
walk('');

const ROOT = 'CLAUDE.md';
const nested = files.filter((path) => path.endsWith('/CLAUDE.md')).sort();
const docs = [ROOT, ...nested];
const textOf = (path: string): string => readFileSync(path, 'utf8');
const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const TOP = new Set(folders.filter((path) => !path.includes('/')));
const FILE = /[\w*…]\.(?:ts|mjs|js|css|html|json|jsonl|md|yml|sh|py|snap|svg)$/;

/** `ui/{a,b}.ts` as `ui/a.ts` and `ui/b.ts`. */
const eachOf = (word: string): string[] => {
  const braces = /^([^{}]*)\{([^{}]*,[^{}]*)\}(.*)$/.exec(word);
  return braces ? braces[2]!.split(',').flatMap((part) => eachOf(braces[1]! + part + braces[3]!)) : [word];
};

/** The paths a text names in backticks or in a block of commands: a file by its extension, a folder by a slash at its end or by where it starts. */
function pathsIn(text: string): string[] {
  const blocks = [...text.matchAll(/^```\w*\n([\s\S]*?)^```/gm)].flatMap(([, body]) => body!.split('\n').map((line) => line.replace(/\s#\s.*$/, '')));
  const spans = [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`\n]+)`/g)].map(([, span]) => span!);
  const found = [...blocks, ...spans]
    .flatMap((span) => span.replace(/<[^<>\s]*(?:\s[^<>]*)?>/g, '*').replace(/\[[^\]]*\]/g, '').split(/\s+/))
    .flatMap(eachOf)
    // `worklet.ts?worker&url`, `file.ts#symbol`, `file.ts:12`, a comma after a name.
    .map((word) => word.replace(/[?#].*$/, '').replace(/:\d+(?:-\d+)?$/, '').replace(/^[(«]+|[),:;»]+$/g, ''))
    .filter((word) => /^[\w.*…/-]+$/.test(word) && !word.includes('//') && !OUTSIDE.test(word))
    .filter((word) => FILE.test(word) || /^[\w-]+(?:\/[\w-]+)*\/$/.test(word) || (word.includes('/') && TOP.has(word.split('/')[0]!)));
  return [...new Set(found)];
}

const known = [...files, ...folders];
/** From the root of the repository when it starts with one of its folders, otherwise the end of a path (`templates/pivot.ts`). */
function exists(path: string): boolean {
  const name = path.replace(/\/$/, '');
  const pattern = name.split(/\*+|…/).map((part) => part.replace(/[.\\+^$()|[\]{}]/g, '\\$&')).join('[^/]*');
  const fromRoot = name.includes('/') && TOP.has(name.split('/')[0]!);
  const wanted = new RegExp(`${fromRoot ? '^' : '(?:^|/)'}${pattern}$`);
  return known.some((candidate) => wanted.test(candidate));
}

describe('the CLAUDE.md files', () => {
  it('the search finds what it is for', () => {
    expect(pathsIn('See `src/engine/sim.ts` and `templates/pivot.ts`, `src/engine/*`, `worklet.ts?worker&url`, `src/data/cars/<id>.ts`, `src/shell/`')).toEqual([
      'src/engine/sim.ts', 'templates/pivot.ts', 'src/engine/*', 'worklet.ts', 'src/data/cars/*.ts', 'src/shell/',
    ]);
    expect(pathsIn('`src/ui/{sump,dyno}/page.ts`, `drive.ts:12`')).toEqual(['src/ui/sump/page.ts', 'src/ui/dyno/page.ts', 'drive.ts']);
    expect(pathsIn('```sh\nnode scripts/orders.ts <id> [x]  # .tmp/none.ts\n```')).toEqual(['scripts/orders.ts']);
    expect(pathsIn('`t()`, `#/car/designer`, `z/z*`, `ctx.title`, `.tmp/`, `tuning.torqueTable`')).toEqual([]);
    expect([exists('src/engine/sim.ts'), exists('worklet.ts'), exists('src/data/cars/*.ts'), exists('src/shell/')]).toEqual([true, true, true, true]);
    expect([exists('src/sim.ts'), exists('no-such-file.ts'), exists('src/data/no-such-folder/*.ts')]).toEqual([false, false, false]);
  });

  it(`the root stays under ${ROOT_WORDS} words: every task pays for it`, () => {
    expect(words(textOf(ROOT))).toBeLessThan(ROOT_WORDS);
  });

  it.each(nested)(`%s stays under ${NESTED_WORDS} words`, (path) => {
    expect(words(textOf(path))).toBeLessThan(NESTED_WORDS);
  });

  it.each(docs)('%s names only files and folders that exist', (path) => {
    expect(pathsIn(textOf(path)).filter((name) => !exists(name))).toEqual([]);
  });

  it.each(docs)('%s sends to sections that exist', (path) => {
    const lost = [...textOf(path).matchAll(/`([\w./-]*CLAUDE\.md)`, «([^»]+)»/g)]
      .filter(([, target, heading]) => !new RegExp(`^#+ ${heading!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: |$)`, 'm').test(textOf(target!)))
      .map(([whole]) => whole);
    expect(lost).toEqual([]);
  });

  it("the root's map marks every folder that has rules of its own, and names every folder of src", () => {
    const map = textOf(ROOT);
    const marked = [...map.matchAll(/`([\w/-]+)\/` ◆/g)].map(([, folder]) => folder!);
    expect(marked.sort()).toEqual(nested.map((path) => path.replace(/\/CLAUDE\.md$/, '')).sort());
    const top = folders.filter((path) => /^src\/[\w-]+$/.test(path));
    expect(top.filter((folder) => !map.includes(`\`${folder}/\``))).toEqual([]);
  });
});
