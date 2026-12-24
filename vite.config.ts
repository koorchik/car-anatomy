/// <reference types="vitest/config" />
import { configDefaults } from 'vitest/config';
import { defineConfig } from 'vite';
import { chunkSizes } from './scripts/chunk-sizes.ts';
import { englishChunks } from './scripts/english-chunks.ts';

// Relative base so the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [englishChunks(), chunkSizes()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // A small font stays a file: in the style sheet every visitor would download every weight of it.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  // Scratch output and the headless browser's profile live there: their HTML files would reload the open page.
  server: { watch: { ignored: ['**/.tmp/**', '**/.playwright-mcp/**'] } },
  // A scratch test left in .tmp is not one of the suite's: it would fail `npm test` for everyone with this checkout.
  test: { exclude: [...configDefaults.exclude, '.tmp/**', '.playwright-mcp/**'] },
});
