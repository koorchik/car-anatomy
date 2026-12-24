// English in one wave. withDictionaries(names, () => import('x')) fetches the dictionaries, registers them and only then
// asks for the chunk, whose module level calls t(): on a slow line that is a round trip more than Ukrainian. In a build
// this plugin turns the call into inLanguage(() => import('x'), () => import(<both>)), where <both> is a chunk of a few
// lines that imports the dictionaries first and x after them. The browser fetches all of it side by side, and modules
// run in the order of their imports; each dictionary registers itself as it runs. The dev server, the tests and the
// workers keep withDictionaries() itself, which gives the same order.
//
// That order is what must not be lost, and a bundler sorts the imports of a chunk its own way: renderChunk puts the
// dictionaries first again, and stops the build where it cannot.

import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { Plugin } from 'vite';

const CALL = /withDictionaries\(\s*\[([^\]]*)\]\s*,\s*\(\)\s*=>\s*import\(\s*'([^']+)'\s*,?\s*\)\s*,?\s*\)/g;
const IMPORT = /^import \{ withDictionaries \} from '([^']*)dictionaries\.ts';$/m;
const DICTIONARIES = 'src/i18n/dictionaries.ts';
/** `virtual:english/<names>/<module>-en.ts`: the module after its dictionaries. */
const ENGLISH = 'virtual:english/';

export interface Words {
  module: string;
  /** What the module calls the text. */
  name: string;
  /** The English of records written in Ukrainian, not t()'s pairs. */
  record: boolean;
}

const posix = (path: string): string => path.split('\\').join('/');

/** Each dictionary by its name, read from the text of src/i18n/dictionaries.ts. */
export function wordsOf(source: string): Map<string, Words> {
  const records = source.indexOf('export const RECORD_TEXTS');
  const out = new Map<string, Words>();
  for (const m of source.matchAll(/^ {2}'?([\w-]+)'?: \{\s*module: '([^']+)',\s*load: \(\) => import\('[^']+'\)\.then\(\((\w+)\) => \3\.(\w+)\)/gm)) out.set(m[1]!, { module: m[2]!, name: m[4]!, record: m.index > records });
  return out;
}

/** The code of a module with its calls turned; null when it has none. */
export function inOneWave(code: string, file: string, words: ReadonlyMap<string, Words>): string | null {
  const imported = code.match(IMPORT);
  if (!imported) return null;
  const turned = code.replace(CALL, (_call, list: string, spec: string) => {
    const names = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]!);
    for (const name of names) if (!words.has(name)) throw new Error(`${file}: there is no dictionary '${name}'`);
    const target = posix(join(dirname(file), spec)).replace(/\.ts$/, '-en.ts');
    return `inLanguage(() => import('${spec}'), () => import('${ENGLISH}${['ui', ...names].join('+')}/${target}'))`;
  });
  const bare = turned.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  if (bare.includes('withDictionaries(')) throw new Error(`${file}: withDictionaries() takes a list of names and () => import('…'), both written out`);
  return turned.replace(IMPORT, `import { inLanguage } from '${imported[1]}in-language.ts';`);
}

/** A chunk's code with the imports of the dictionaries' chunks before the others. */
export function wordsFirst(code: string, isWords: (file: string) => boolean): string {
  const statement = /^\s*(?:import|export)\s*(?:[^;'"`]*?from\s*)?["']([^"']+)["'];?/;
  const first: string[] = [];
  const then: string[] = [];
  let rest = code;
  for (let m = rest.match(statement); m; m = rest.match(statement)) {
    (isWords(m[1]!.slice(m[1]!.lastIndexOf('/') + 1)) ? first : then).push(m[0].trim().replace(/;?$/, ';'));
    rest = rest.slice(m[0].length);
  }
  return `${[...first, ...then].join('')}${rest}`;
}

export function englishChunks(): Plugin {
  let root = '';
  let words = new Map<string, Words>();
  const file = (id: string): string => posix(relative(root, id.split('?')[0]!));
  return {
    name: 'english-chunks',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
      words = wordsOf(readFileSync(join(root, DICTIONARIES), 'utf8'));
    },
    buildStart() {
      // A chunk of its own for each, or one that a single page uses would melt into that page's.
      for (const { module } of words.values()) this.emitFile({ type: 'chunk', id: join(root, module), preserveSignature: false });
    },
    resolveId(id) {
      return id.startsWith(ENGLISH) ? `\0${id}` : undefined;
    },
    load(id) {
      if (!id.startsWith(`\0${ENGLISH}`)) return undefined;
      const rest = id.slice(ENGLISH.length + 1);
      const at = rest.indexOf('/');
      const target = rest.slice(at + 1).replace(/-en\.ts$/, '.ts');
      const imports = rest.slice(0, at).split('+').map((name) => `import '${posix(join(root, words.get(name)!.module))}';`);
      return { code: `${imports.join('\n')}\nexport * from '${posix(join(root, target))}';\n`, moduleSideEffects: 'no-treeshake' };
    },
    transform(code, id) {
      const path = file(id);
      if (!path.startsWith('src/') || !path.endsWith('.ts') || path === DICTIONARIES) return undefined;
      if (path.startsWith('src/i18n/en/')) {
        for (const [key, { module, name, record }] of words) {
          if (module !== path) continue;
          const register = record ? 'registerRecordText' : 'registerDictionary';
          return { code: `import { ${register} } from '../english.ts';\n${code}\n${register}('${key}', ${name});\n`, map: null, moduleSideEffects: true };
        }
        return undefined;
      }
      const turned = inOneWave(code, path, words);
      return turned === null ? undefined : { code: turned, map: null };
    },
    renderChunk(code, chunk, _options, { chunks }) {
      if (!chunk.facadeModuleId?.startsWith(`\0${ENGLISH}`)) return undefined;
      if (chunk.moduleIds.length > 1) throw new Error(`english-chunks: ${chunk.name} holds more than its imports, so its dictionaries would run after it`);
      // The chunks of nothing but dictionaries, by file: the modules each brings.
      const texts = new Map(Object.values(chunks).map((c) => [c.fileName.slice(c.fileName.lastIndexOf('/') + 1), c.moduleIds.map(file)] as const));
      for (const [name, held] of texts) if (!held.length || held.some((module) => !module.startsWith('src/i18n/en/'))) texts.delete(name);
      const turned = wordsFirst(code, (name) => texts.has(name));
      const first = new Set<string>();
      for (const [, path] of turned.matchAll(/["']([^"']+)["']/g)) {
        const held = texts.get(path!.slice(path!.lastIndexOf('/') + 1));
        if (!held) break;
        for (const module of held) first.add(module);
      }
      const late = chunk.facadeModuleId.slice(ENGLISH.length + 1).split('/')[0]!.split('+').filter((name) => !first.has(words.get(name)!.module));
      if (late.length > 0) throw new Error(`english-chunks: ${chunk.name} runs before ${late.join(', ')}`);
      return { code: turned, map: null };
    },
  };
}
