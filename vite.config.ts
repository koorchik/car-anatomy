/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import { chunkSizes } from './scripts/chunk-sizes.ts';
import { englishChunks } from './scripts/english-chunks.ts';
import { loaderPreloads } from './scripts/loader-preloads.ts';

// Relative base so the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [englishChunks(), loaderPreloads(), chunkSizes()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // A small font stays a file: in the style sheet every visitor would download every weight of it.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    // Seven characters of a hash, the bundler's least, and not eight: the loader names some 550 files, and nothing in a hash packs.
    rolldownOptions: {
      output: { entryFileNames: 'assets/[name]-[hash:7].js', chunkFileNames: 'assets/[name]-[hash:7].js', assetFileNames: 'assets/[name]-[hash:7][extname]' },
    },
  },
  // A worker is code for one thread and no page: the bundler drops a module nothing of is used, and the comments that a
  // dynamic chunk keeps for the next bundler. The audio thread's is read whole before the first sound.
  worker: { rolldownOptions: { treeshake: { moduleSideEffects: false }, output: { comments: false } } },
  // Scratch output and the headless browser's profile live there: their HTML files would reload the open page.
  server: { watch: { ignored: ['**/.tmp/**', '**/.playwright-mcp/**'] } },
  // A scratch test left in .tmp is not one of the suite's: it would fail `npm test` for everyone with this checkout.
  test: { exclude: [...configDefaults.exclude, '.tmp/**', '.playwright-mcp/**'] },
});
