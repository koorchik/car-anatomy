// English in one wave (scripts/english-chunks.ts): in a build every call of withDictionaries() becomes a chunk that brings
// its dictionaries and the code side by side, the dictionaries first.

import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inOneWave, wordsFirst, wordsOf } from '../scripts/english-chunks.ts';
import { DICTIONARIES, RECORD_TEXTS } from '../src/i18n/dictionaries.ts';

const words = wordsOf(readFileSync('src/i18n/dictionaries.ts', 'utf8'));
const strings = (source: string): string => source.replace(/^\s*\/\/.*$/gm, '');

describe('the build', () => {
  it('knows every dictionary and every text of the records by its module and its name there', () => {
    expect([...words.keys()].sort()).toEqual([...Object.keys(DICTIONARIES), ...Object.keys(RECORD_TEXTS)].sort());
    for (const [key, { module, name, record }] of words) {
      expect(record, key).toBe(key in RECORD_TEXTS);
      expect(readFileSync(module, 'utf8'), key).toContain(`export const ${name}`);
    }
  });

  it('turns every call on the site, and leaves none', () => {
    let calls = 0;
    for (const file of globSync('src/**/*.ts').map((f) => f.split('\\').join('/')).filter((f) => !f.startsWith('src/i18n/'))) {
      const source = readFileSync(file, 'utf8');
      const before = strings(source).match(/withDictionaries\(/g)?.length ?? 0;
      if (!before) continue;
      const turned = strings(inOneWave(source, file, words)!);
      expect(turned.match(/inLanguage\(/g), file).toHaveLength(before);
      expect(turned, file).not.toContain('withDictionaries');
      calls += before;
    }
    expect(calls).toBeGreaterThan(50);
  });

  it('names the code and, for English, the same code after its dictionaries and the shell’s', () => {
    const call = "import { withDictionaries } from '../../i18n/dictionaries.ts';\nconst load = () => withDictionaries(['tyres', 'driving'], () => import('./page.ts'));";
    expect(inOneWave(call, 'src/ui/tyres/load.ts', words)).toBe(
      "import { inLanguage } from '../../i18n/in-language.ts';\nconst load = () => inLanguage(() => import('./page.ts'), () => import('virtual:english/ui+tyres+driving/src/ui/tyres/page-en.ts'));",
    );
  });

  it('stops at a dictionary that is not there and at a call it cannot read', () => {
    const file = (call: string): string => `import { withDictionaries } from './dictionaries.ts';\n${call}`;
    expect(() => inOneWave(file("withDictionaries(['no-such'], () => import('./a.ts'));"), 'src/i18n/a.ts', words)).toThrow('no-such');
    expect(() => inOneWave(file("withDictionaries(NAMES, () => import('./a.ts'));"), 'src/i18n/a.ts', words)).toThrow('written out');
  });

  it('runs the dictionaries before the code, however the bundler sorts the imports of the chunk', () => {
    const chunk = 'import{a as e}from"./section-1.js";import"./ui-2.js";import"./tyres-3.js";export{e as SuspensionSection};';
    const turned = wordsFirst(chunk, (name) => /^(ui|tyres)-/.test(name));
    expect(turned).toBe('import"./ui-2.js";import"./tyres-3.js";import{a as e}from"./section-1.js";export{e as SuspensionSection};');
  });
});
