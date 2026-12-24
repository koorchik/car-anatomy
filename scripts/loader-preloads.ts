// A dynamic import names the files to fetch beside its chunk, and Vite lists every file the chunk imports, those of the
// page's entry with it: they are there before any import can run. This leaves them out of the lists, which are the most
// of what the loader downloads of its table of sections.

import type { Plugin, Rolldown } from 'vite';

/**
 * The files of the page's entry and all they import, their styles with them. The entry is the one an HTML page names: a
 * chunk a plugin asks for (the dictionaries of english-chunks.ts) is an entry to the bundler too, and no visitor has it yet.
 */
export function entryFiles(bundle: Rolldown.OutputBundle): Set<string> {
  const files = new Set<string>();
  const add = (name: string): void => {
    if (files.has(name)) return;
    files.add(name);
    const chunk = bundle[name];
    if (chunk?.type !== 'chunk') return;
    for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
    chunk.imports.forEach(add);
  };
  for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk' && chunk.isEntry && chunk.facadeModuleId?.endsWith('.html')) add(chunk.fileName);
  return files;
}

export function loaderPreloads(): Plugin {
  let loader = new Set<string>();
  return {
    name: 'loader-preloads',
    apply: 'build',
    enforce: 'pre',
    config: () => ({
      build: { modulePreload: { resolveDependencies: (_file, deps, { hostType }) => (hostType === 'js' ? deps.filter((file) => !loader.has(file)) : deps) } },
    }),
    generateBundle(_options, bundle) {
      loader = entryFiles(bundle);
    },
  };
}
