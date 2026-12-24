// Writes into the built index.html how heavy the site's chunks are, for the line of progress of a page on its way
// (src/shell/boot-progress.ts): kB gzip of every chunk of 15 kB and more, and of the whole path to the first page of
// each section. The loader counts what has come against these, so the line tells of bytes and not of files. A Vite
// plugin (vite.config.ts); the dev server has no chunks and gets nothing.

import { relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/** A chunk lighter than this is not listed, kB: the loader takes SMALL_CHUNK_KB for it. */
const LISTED_FROM_KB = 15;

const SHELL = 'src/shell/app.ts';

/** What the loader asks for to open the first page of each section: the modules of its load.ts and of its catalogue. */
export const FIRST_PAGES: Readonly<Record<string, readonly string[]>> = {
  home: ['src/home/home.ts'],
  engines: [SHELL, 'src/ui/engines/first-text.ts', 'src/ui/engines/section.ts'],
  gearboxes: [SHELL, 'src/ui/gearboxes/first-text.ts', 'src/ui/gearboxes/catalogue.ts', 'src/ui/gearboxes/pages.ts'],
  drivetrains: [SHELL, 'src/ui/drivetrains/first-text.ts', 'src/ui/drivetrains/catalogue.ts', 'src/ui/drivetrains/host.ts', 'src/ui/drivetrains/section.ts'],
  suspensions: [SHELL, 'src/ui/suspensions/first-text.ts', 'src/ui/suspensions/catalogue.ts', 'src/ui/suspensions/section.ts'],
  tyres: [SHELL, 'src/ui/tyres/first-text.ts', 'src/ui/tyres/catalogue.ts', 'src/ui/tyres/host.ts', 'src/ui/tyres/section.ts'],
  brakes: [SHELL, 'src/ui/brakes/first-text.ts', 'src/ui/brakes/catalogue.ts', 'src/ui/brakes/host.ts', 'src/ui/brakes/section.ts'],
  car: [SHELL, 'src/ui/car/first-text.ts', 'src/ui/car/catalogue.ts', 'src/ui/car/section.ts', 'src/ui/car/host.ts'],
};

export function chunkSizes(): Plugin {
  // The site's own folder, which is not the working one when another commit is built (scripts/bundle-report.ts --at).
  let root = process.cwd();
  return {
    name: 'chunk-sizes',
    configResolved(config) {
      root = config.root;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        if (!bundle) return undefined;
        const kb = new Map<string, number>();
        const kbOf = (file: string): number => {
          let size = kb.get(file);
          if (size === undefined) {
            const out = bundle[file];
            size = out ? gzipSync(out.type === 'chunk' ? out.code : out.source).length / 1000 : 0;
            kb.set(file, size);
          }
          return size;
        };
        const byModule = new Map<string, string>();
        for (const [file, out] of Object.entries(bundle)) if (out.type === 'chunk' && out.facadeModuleId) byModule.set(relative(root, out.facadeModuleId).split('\\').join('/'), file);
        const closure = (file: string, into: Set<string>): Set<string> => {
          if (into.has(file)) return into;
          into.add(file);
          const out = bundle[file];
          if (out?.type !== 'chunk') return into;
          for (const css of out.viteMetadata?.importedCss ?? []) into.add(css);
          for (const next of out.imports) closure(next, into);
          return into;
        };
        // The loader is here by the time anything is counted.
        const loader = new Set<string>();
        for (const [file, out] of Object.entries(bundle)) if (out.type === 'chunk' && out.isEntry) closure(file, loader);
        const paths: Record<string, number> = {};
        for (const [section, modules] of Object.entries(FIRST_PAGES)) {
          const files = new Set<string>();
          for (const module of modules) {
            const file = byModule.get(module);
            if (!file) throw new Error(`chunk-sizes: ${module} is no chunk of its own, so the path to ${section} cannot be weighed`);
            closure(file, files);
          }
          paths[section] = Math.round([...files].reduce((sum, file) => sum + (loader.has(file) ? 0 : kbOf(file)), 0));
        }
        const files: Record<string, number> = {};
        for (const [file, out] of Object.entries(bundle)) {
          if (loader.has(file) || !/\.(js|css)$/.test(file)) continue;
          if (out.type === 'asset' && !file.endsWith('.css')) continue;
          if (kbOf(file) >= LISTED_FROM_KB) files[file.slice(file.lastIndexOf('/') + 1)] = Math.round(kbOf(file));
        }
        return [{ tag: 'script', attrs: { type: 'application/json', id: 'chunk-sizes' }, children: JSON.stringify({ files, paths }), injectTo: 'head' }];
      },
    },
  };
}
