// The site's import graph read from the sources, for the tests of what reaches what: which dictionaries are
// registered before a file can run (i18n.test.ts), what the audio worklet pulls in (worklet-imports.test.ts) and which
// folder imports which (layers.test.ts). importsOf() leaves out imports only of types: they are erased and load
// nothing. referencesOf() has them too, and packages.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

export const ROOT = join(import.meta.dirname, '..');
export const rel = (file: string): string => relative(ROOT, file).split('\\').join('/');

export interface ImportEdge {
  /** Repo-relative path of the imported TypeScript file. */
  to: string;
  /** import('…'): a chunk of its own that loads later. */
  dynamic: boolean;
  /** For import('…') inside withDictionaries([…], () => import('…')): the dictionaries registered before it. */
  dictionaries: string[];
}

const STATIC = /^[ \t]*(?:import|export)[ \t]+(?!type[ \t{*])(?:[^;=()'"]*?[ \t\n}*]from[ \t]*)?['"]([^'"]+)['"]/gm;
const DYNAMIC = /(?<!typeof\s*)\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const WITH_DICTIONARIES = /withDictionaries\(\s*\[([^\]]*)\]\s*,\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)/g;

/** Every import and re-export, and what it says between the keyword and the `from`. */
const ANY = /^[ \t]*(?:import|export)[ \t]+(?:([^;=()'"]*?)[ \t\n}*]from[ \t]*)?['"]([^'"]+)['"]/gm;
/** Every import('…'), with the `typeof` before it if there is one. */
const ANY_CALL = /\b(typeof\s+)?import\(\s*['"]([^'"]+)['"]\s*\)/g;

/**
 * Comments go: they may name an import as an example. In one pass, whichever opens first: a line comment that names
 * `layouts/*.ts` opens no block comment, which would swallow the imports down to the next one's end.
 */
const code = (text: string): string => text.replace(/^[ \t]*\/\/.*$|\/\*[\s\S]*?\*\//gm, '');

const resolveFrom = (file: string, spec: string): string | null => {
  // A worker's own bundle (?worker&url) is a URL here, not code of this graph.
  if (!spec.startsWith('.') || spec.includes('?')) return null;
  const target = join(dirname(join(ROOT, file)), spec);
  return target.endsWith('.ts') && existsSync(target) ? rel(target) : null;
};

/** The dictionaries a dictionary holds whole (`...TYRE_NAMES_EN`), by name: registering it registers them. */
const held = ((): Map<string, string[]> => {
  const names = new Map([...readFileSync(join(ROOT, 'src/i18n/dictionaries.ts'), 'utf8').matchAll(/^ {2}'?([\w-]+)'?: \{\s*module: '([^']+)'/gm)].map((m) => [m[2]!, m[1]!] as const));
  return new Map([...names].map(([module, name]) => [name, [...readFileSync(join(ROOT, module), 'utf8').matchAll(/^import \{ \w+ \} from '(\.[^']+)';$/gm)].flatMap((m) => names.get(resolveFrom(module, m[1]!) ?? '') ?? [])] as const));
})();

const cache = new Map<string, ImportEdge[]>();

/** The imports of a repo-relative TypeScript file that load code. */
export function importsOf(file: string): ImportEdge[] {
  const known = cache.get(file);
  if (known) return known;
  const text = code(readFileSync(join(ROOT, file), 'utf8'));
  const edges: ImportEdge[] = [];
  for (const m of text.matchAll(STATIC)) {
    const to = resolveFrom(file, m[1]!);
    if (to) edges.push({ to, dynamic: false, dictionaries: [] });
  }
  const named = new Map<number, string[]>();
  for (const m of text.matchAll(WITH_DICTIONARIES)) {
    const at = m.index! + m[0].lastIndexOf('import(');
    // UI_EN comes before every chunk without being named (src/i18n/dictionaries.ts).
    named.set(at, ['ui', ...[...m[1]!.matchAll(/['"]([^'"]+)['"]/g)].flatMap((n) => [n[1]!, ...(held.get(n[1]!) ?? [])])]);
  }
  for (const m of text.matchAll(DYNAMIC)) {
    const to = resolveFrom(file, m[1]!);
    if (to) edges.push({ to, dynamic: true, dictionaries: named.get(m.index!) ?? [] });
  }
  cache.set(file, edges);
  return edges;
}

export interface Reference {
  /** Repo-relative path of a file of the repo (styles too), or the package's name. */
  to: string;
  /** 'type' is erased; 'value' loads with the importer; 'lazy' is import('…'); 'worker' is a bundle of its own. */
  kind: 'type' | 'value' | 'lazy' | 'worker';
}

/** What a specifier in a file names: a repo-relative path, or a package as it stands. */
export const targetOf = (file: string, spec: string): string => (spec.startsWith('.') ? rel(join(dirname(join(ROOT, file)), spec.split('?')[0]!)) : spec);

/** Everything a repo-relative TypeScript file refers to, with types and packages. */
export function referencesOf(file: string): Reference[] {
  const text = code(readFileSync(join(ROOT, file), 'utf8'));
  const at = (spec: string): string => targetOf(file, spec);
  const out: Reference[] = [];
  for (const m of text.matchAll(ANY)) {
    const spec = m[2]!;
    out.push({ to: at(spec), kind: spec.includes('?worker') ? 'worker' : /^type[ \t{*]/.test(m[1] ?? '') ? 'type' : 'value' });
  }
  for (const m of text.matchAll(ANY_CALL)) {
    // `import('…').Name` and `typeof import('…')` are types.
    const type = m[1] !== undefined || /^\.[A-Z]/.test(text.slice(m.index + m[0].length));
    out.push({ to: at(m[2]!), kind: type ? 'type' : 'lazy' });
  }
  for (const m of text.matchAll(/new URL\(\s*['"](\.[^'"]+\.ts)['"]\s*,\s*import\.meta\.url/g)) out.push({ to: at(m[1]!), kind: 'worker' });
  return out;
}

/** Every TypeScript file under a repo-relative folder. */
export const filesUnder = (dir: string, ending = '.ts'): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(path, ending) : path.endsWith(ending) ? [path] : [];
  });

/** Every file reachable from `start` by imports that load code, static ones only unless `dynamic` is set. */
export function reachable(start: string, dynamic = false): Map<string, string | null> {
  const from = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    for (const edge of importsOf(file)) {
      if ((!dynamic && edge.dynamic) || from.has(edge.to)) continue;
      from.set(edge.to, file);
      queue.push(edge.to);
    }
  }
  return from;
}

/** The chain of imports from the start to a file found by reachable(). */
export function chain(from: Map<string, string | null>, file: string): string {
  const path = [file];
  for (let at = from.get(file); at; at = from.get(at) ?? null) path.unshift(at);
  return path.join(' → ');
}

/**
 * For every file the site loads from `start`, the dictionaries surely registered before it runs: a dynamic import
 * inside withDictionaries adds its names to those of the importer, and a file reached along several ways keeps only
 * what all of them have, since any of them may come first.
 */
export function dictionariesBefore(start: string): Map<string, Set<string>> {
  const known = new Map<string, Set<string>>([[start, new Set()]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift()!;
    const have = known.get(file)!;
    for (const edge of importsOf(file)) {
      const offered = new Set([...have, ...edge.dictionaries]);
      const before = known.get(edge.to);
      const after = before ? new Set([...before].filter((name) => offered.has(name))) : offered;
      if (before && after.size === before.size) continue;
      known.set(edge.to, after);
      queue.push(edge.to);
    }
  }
  return known;
}
