// The linter (npm run lint): types, promises, import cycles and the rules CLAUDE.md states about the address, the keys
// and what the cores may touch. scripts/lint.ts runs it and compares the count of each rule with
// scripts/lint/baseline.json: a rule with old violations stays an error here, and its number there may only fall.
// Which folder may import which is checked by tests/layers.test.ts.

import { defineConfig } from 'oxlint';

/** Code the audio thread, the workers, the scripts and the tests in Node all run: no page to reach for. */
const CORES = ['shared', 'engine', 'vehicle', 'suspension', 'drivetrain', 'lubrication', 'systems'].map((dir) => `src/${dir}/**`);
const SOUND = 'src/audio/**';
/** The page's side of the sound: they own the audio context. */
const SOUND_HOSTS = ['src/audio/drive.ts', 'src/audio/page-sound.ts'];

const PAGE_GLOBALS = [
  'window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'matchMedia',
  'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'addEventListener', 'Element', 'HTMLElement',
  'HTMLCanvasElement', 'Image', 'Audio', 'AudioContext', 'OfflineAudioContext', 'AudioBuffer', 'AudioWorkletNode', 'Worker',
];

const restrictedGlobals = PAGE_GLOBALS.map((name) => ({ name, message: 'Core code also runs in the audio thread, in workers and in Node: no DOM and no Web Audio here.' }));

const ROUTER = 'Only the router writes the address (router.push, replace or swap in src/shell/router.ts): it keeps car= and ret=.';

const THREE = 'Three.js belongs to src/scene and src/ui: anywhere else it would reach the audio thread or a worker.';

export default defineConfig({
  plugins: ['typescript', 'import'],
  jsPlugins: ['./scripts/lint/site-rules.ts'],
  options: { typeAware: true, reportUnusedDisableDirectives: 'error' },
  categories: { correctness: 'error' },
  ignorePatterns: ['dist', '.tmp', '.playwright-mcp'],
  rules: {
    'import/no-cycle': 'error',
    'typescript/no-floating-promises': 'error',
    'typescript/no-misused-promises': 'error',
    'typescript/switch-exhaustiveness-check': 'error',
    'typescript/no-explicit-any': 'error',
    // Both read the types noUncheckedIndexedAccess gives: without it a real check of a missing element looks needless.
    'typescript/no-unnecessary-type-assertion': 'error',
    'typescript/no-unnecessary-condition': 'error',
    'typescript/no-unsafe-argument': 'error',
    'typescript/no-unsafe-assignment': 'error',
    'typescript/no-unsafe-member-access': 'error',
    'no-unused-private-class-members': 'error',
    // Quantities are branded numbers (src/shared/units.ts), and `-x` of one is what a formula writes.
    'typescript/no-unsafe-unary-minus': 'off',
    // Vite resolves `?worker&url`, the linter does not; a missing default export is a type error anyway.
    'import/default': 'off',
    // The compiler says it (noUnusedLocals, noUnusedParameters) and knows the underscore.
    'no-unused-vars': 'off',
    // Matters of style here: `on && draw()`, `void unused`, `const page = this` for an object with getters.
    'no-unused-expressions': 'off',
    'typescript/no-meaningless-void-operator': 'off',
    'typescript/no-this-alias': 'off',
  },
  overrides: [
    {
      files: ['src/**'],
      excludeFiles: ['src/shell/router.ts'],
      rules: {
        'site/no-address-write': 'error',
        'no-restricted-properties': ['error', { property: 'replaceState', message: ROUTER }, { property: 'pushState', message: ROUTER }],
      },
    },
    // The home page stands without the shell, so its top row listens for its own few keys.
    { files: ['src/**'], excludeFiles: ['src/shell/**', 'src/home/home-top-bar.ts'], rules: { 'site/no-page-keys': 'error' } },
    {
      files: [...CORES, SOUND],
      excludeFiles: SOUND_HOSTS,
      rules: { 'no-restricted-globals': ['error', { globals: restrictedGlobals, checkGlobalObject: true }] },
    },
    {
      files: ['src/**'],
      excludeFiles: ['src/scene/**', 'src/ui/**'],
      rules: { 'no-restricted-imports': ['error', { paths: [{ name: 'three', message: THREE }], patterns: [{ group: ['three/*'], message: THREE }] }] },
    },
  ],
});
