/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import { chunkSizes } from './scripts/chunk-sizes.ts';
import { unitEraser } from './scripts/erase-units.ts';
import { englishChunks } from './scripts/english-chunks.ts';
import { loaderPreloads } from './scripts/loader-preloads.ts';

// Relative base so the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [unitEraser(), englishChunks(), loaderPreloads(), chunkSizes()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // A small font stays a file: in the style sheet every visitor would download every weight of it.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    rolldownOptions: {
      // A constant goes into the code that names it, as a number: the conversion constants all come from
      // src/shared/units.ts, and by reference each chunk would carry the module's whole export list for the sake of one.
      optimization: { inlineConst: { mode: 'all' } },
      // The small modules that read and write addresses come with every page, the home page first. Left to itself the
      // bundler makes each a chunk of its own, because the sections share them in different sets, and a hundred bytes of
      // code then cost the loader more in imports and file names than they weigh.
      output: {
        // Seven characters of a hash, the bundler's least, and not eight: the loader names some 550 files, and nothing in a hash packs.
        entryFileNames: 'assets/[name]-[hash:7].js', chunkFileNames: 'assets/[name]-[hash:7].js', assetFileNames: 'assets/[name]-[hash:7][extname]',
        codeSplitting: { groups: [{ name: 'address', test: /\/src\/(shared\/(parse|keys)|shell\/(routes|query|how-steps|phone))\.ts$/ }] },
      },
    },
  },
  // A worker is code for one thread and no page: the bundler drops a module nothing of is used, and the comments that a
  // dynamic chunk keeps for the next bundler. The audio thread's is read whole before the first sound.
  worker: { plugins: () => [unitEraser()], rolldownOptions: { treeshake: { moduleSideEffects: false }, output: { comments: false } } },
  // Scratch output and the headless browser's profile live there: their HTML files would reload the open page.
  server: { watch: { ignored: ['**/.tmp/**', '**/.playwright-mcp/**'] } },
  // A scratch test left in .tmp is not one of the suite's: it would fail `npm test` for everyone with this checkout.
  test: { exclude: [...configDefaults.exclude, '.tmp/**', '.playwright-mcp/**'] },
});
