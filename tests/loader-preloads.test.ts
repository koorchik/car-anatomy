// What a dynamic import fetches beside its chunk (scripts/loader-preloads.ts): not the files the page began with.

import { expect, it } from 'vitest';
import type { Rolldown, UserConfig } from 'vite';
import { entryFiles, loaderPreloads } from '../scripts/loader-preloads.ts';

const chunk = (fileName: string, imports: string[], css: string[] = [], isEntry = false): unknown => ({ type: 'chunk', fileName, imports, isEntry, viteMetadata: { importedCss: new Set(css) } });
const bundle = {
  'index.js': chunk('index.js', ['registry.js'], ['index.css'], true),
  'registry.js': chunk('registry.js', ['t.js']),
  't.js': chunk('t.js', []),
  'page.js': chunk('page.js', ['t.js', 'three.js'], ['page.css']),
  'three.js': chunk('three.js', []),
} as unknown as Rolldown.OutputBundle;

it('takes the entry, all it imports and its styles for loaded', () => {
  expect([...entryFiles(bundle)].sort()).toEqual(['index.css', 'index.js', 'registry.js', 't.js']);
});

it('leaves them out of the lists of the dynamic imports, and nothing else', () => {
  const plugin = loaderPreloads() as unknown as { config: () => UserConfig; generateBundle: (options: unknown, files: Rolldown.OutputBundle) => void };
  const { resolveDependencies } = (plugin.config().build!.modulePreload as { resolveDependencies: (file: string, deps: string[], context: { hostId: string; hostType: 'html' | 'js' }) => string[] });
  plugin.generateBundle({}, bundle);
  const deps = ['page.js', 't.js', 'three.js', 'page.css', 'index.css'];
  expect(resolveDependencies('page.js', deps, { hostId: 'registry.js', hostType: 'js' })).toEqual(['page.js', 'three.js', 'page.css']);
  expect(resolveDependencies('index.js', deps, { hostId: 'index.html', hostType: 'html' })).toEqual(deps);
});
