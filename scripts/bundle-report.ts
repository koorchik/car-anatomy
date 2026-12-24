// What a visitor downloads: the size of every chunk of the built site and of the path to each page, against a limit
// each. Also checks that the audio worklet carries no text (no Cyrillic) and stays within its size.
//
//   node scripts/bundle-report.ts                  build the working tree and report
//   node scripts/bundle-report.ts --at <git ref>   ... a commit instead, e.g. the base of a stage
//
// Options: --out .tmp/bundle-report   --json (the numbers as JSON on stdout, nothing else)
// Sizes are gzip at the default level, in kB of 1000 bytes, as `vite build` prints them. A path is every JS and CSS
// file a page needs before it can show: the loader, the main chunk, the section's chunk and a feature's chunk, each
// with what it imports statically. Fonts are left out: they come per script and weight, and the same on every page.
// It exits with 1 when a limit is broken, and .github/workflows/check.yml runs it, so a page only grows by a change of its
// limit below, which the diff shows. A page's limits are what it measured when they were set, plus 2 %: the site has no
// smaller target it could meet today, only the rule that a page does not grow unnoticed. When work makes a page
// lighter, bring its limits down with it; when it has to grow, raise them and say why in the commit.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const REPO = resolve(import.meta.dirname, '..');

/** Limits, kB gzip. */
const LIMITS = {
  // 10.6: since the loader draws the page on its way (src/shell/boot-frame.ts) its styles and words are here and not in
  // the shell and the home page, whose paths got lighter by more than that.
  loader: 10.9,
  // Three.js and the shell alone are about 240 (docs/superpowers/plans/2026-12-23-architecture.md, the owner's decision 1).
  main: 250,
  workletRaw: 245,
};

interface PagePath {
  id: string;
  label: string;
  /** The page's own source file: until it exists, the page is not built yet and is reported so. */
  exists: string;
  /**
   * Modules the loader imports for this page, besides the shell: lazy chunks in the order they are asked for. In
   * English each comes after the dictionaries its withDictionaries() names, which the English path adds.
   */
  modules: string[];
  /** The page's limits, kB gzip, by language: the English path alone would hide text that a Ukrainian visitor gets for nothing. */
  limit: { uk: number; en: number };
  /** False for a page that shows before the shell comes: the home page. */
  shell?: boolean;
}

const SHELL = 'src/shell/app.ts';
const ENGINES = 'src/ui/engines/section.ts';

const VALVES = 'src/ui/valve-readout.ts';
const LAYERS = 'src/scene/systems/index.ts';

// A page needs what it asks for as it opens: an engine with variable valve gear shows the valve gear's labels at once,
// and the oil on track switches the oil layer on.
// A chunk of a page that no path names fails the report (PAGE_CHUNK), so a new page comes with its limits.
const PAGES: PagePath[] = [
  // The empty address: the loader with what it imports (registry, t() with LOADER_EN) and the home page's chunk, without the shell and Three.js (src/main.ts).
  { id: 'home', label: 'головна', exists: 'src/home/home.ts', modules: ['src/home/home.ts'], limit: { uk: 74.8, en: 87.3 }, shell: false },
  { id: 'catalogue', label: 'каталог двигуна', exists: ENGINES, modules: ['src/ui/engines/first-text.ts', ENGINES, VALVES], limit: { uk: 488.4, en: 541.7 } },
  { id: 'designer', label: 'конструктор', exists: ENGINES, modules: [ENGINES, 'src/ui/engines/designer-host.ts'], limit: { uk: 544.9, en: 632.6 } },
  { id: 'dyno', label: 'стенд', exists: ENGINES, modules: [ENGINES, 'src/ui/dyno/dyno-panel.ts'], limit: { uk: 507.9, en: 567.9 } },
  { id: 'systems', label: 'шари систем', exists: ENGINES, modules: [ENGINES, LAYERS], limit: { uk: 515.7, en: 579.8 } },
  { id: 'forces', label: 'сили й фази', exists: ENGINES, modules: [ENGINES, 'src/ui/balance-panel.ts', VALVES], limit: { uk: 502.4, en: 559.2 } },
  { id: 'sump', label: 'олива на треку', exists: ENGINES, modules: ['src/ui/sump/first-text.ts', ENGINES, 'src/ui/sump/sump-page.ts', LAYERS], limit: { uk: 730.5, en: 822.1 } },
  { id: 'cylinder', label: 'усередині циліндра', exists: 'src/ui/cylinder/cylinder-page.ts', modules: ['src/ui/cylinder/first-text.ts', ENGINES, 'src/ui/cylinder/cylinder-page.ts'], limit: { uk: 569.2, en: 642.6 } },
  { id: 'gearbox', label: 'коробка', exists: 'src/ui/gearboxes/pages.ts', modules: ['src/ui/gearboxes/first-text.ts', 'src/ui/gearboxes/pages.ts'], limit: { uk: 527.5, en: 605.2 } },
  { id: 'gearbox-car', label: 'коробка в авто', exists: 'src/ui/gearboxes/car-mode.ts', modules: ['src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/car-mode.ts'], limit: { uk: 679.3, en: 757.7 } },
  // A gearbox page with a section of its own (src/ui/gearboxes/own-pages.ts) comes after the gearboxes' host, which holds the manual pages.
  { id: 'automatic', label: 'автомат', exists: 'src/ui/gearboxes/automatic/section.ts', modules: ['src/ui/gearboxes/automatic/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/automatic/section.ts'], limit: { uk: 682.2, en: 772.4 } },
  { id: 'cvt', label: 'варіатор', exists: 'src/ui/gearboxes/cvt/section.ts', modules: ['src/ui/gearboxes/cvt/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/cvt/section.ts'], limit: { uk: 669.1, en: 752.5 } },
  { id: 'dct', label: 'два зчеплення', exists: 'src/ui/gearboxes/dct/section.ts', modules: ['src/ui/gearboxes/dct/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/dct/section.ts'], limit: { uk: 672.4, en: 758.6 } },
  { id: 'power-split', label: 'гібрид', exists: 'src/ui/gearboxes/power-split/section.ts', modules: ['src/ui/gearboxes/power-split/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/power-split/section.ts'], limit: { uk: 676.4, en: 762.5 } },
  { id: 'sequential', label: 'кулачкова коробка', exists: 'src/ui/gearboxes/sequential/section.ts', modules: ['src/ui/gearboxes/sequential/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/sequential/section.ts'], limit: { uk: 574.4, en: 658.3 } },
  { id: 'differential', label: 'диференціал', exists: 'src/ui/gearboxes/differential/section.ts', modules: ['src/ui/gearboxes/differential/first-text.ts', 'src/ui/gearboxes/pages.ts', 'src/ui/gearboxes/differential/section.ts'], limit: { uk: 683, en: 774.4 } },
  { id: 'gearbox-designer', label: 'конструктор коробки', exists: 'src/ui/gearbox-designer/page.ts', modules: ['src/ui/gearboxes/pages.ts', 'src/ui/gearbox-designer/page.ts'], limit: { uk: 653.1, en: 763.7 } },
  { id: 'drivetrains', label: 'приводи', exists: 'src/ui/drivetrains/section.ts', modules: ['src/ui/drivetrains/first-text.ts', 'src/ui/drivetrains/section.ts', 'src/ui/drivetrains/host.ts'], limit: { uk: 370.7, en: 387.9 } },
  { id: 'layout', label: 'компоновка приводу', exists: 'src/ui/drivetrains/layout/page.ts', modules: ['src/ui/drivetrains/layout/first-text.ts', 'src/ui/drivetrains/layout/page.ts', 'src/ui/drivetrains/host.ts'], limit: { uk: 839.2, en: 984 } },
  { id: 'drive-designer', label: 'конструктор приводу', exists: 'src/ui/drivetrains/designer/page.ts', modules: ['src/ui/drivetrains/designer/page.ts', 'src/ui/drivetrains/host.ts'], limit: { uk: 730.5, en: 844.9 } },
  { id: 'pair', label: 'дві схеми поруч', exists: 'src/ui/drivetrains/pair/page.ts', modules: ['src/ui/drivetrains/pair/page.ts', 'src/ui/drivetrains/host.ts'], limit: { uk: 747.4, en: 857.7 } },
  { id: 'pair-motion', label: 'дві схеми в русі', exists: 'src/ui/drivetrains/pair/motion.ts', modules: ['src/ui/drivetrains/pair/motion.ts', 'src/ui/drivetrains/host.ts'], limit: { uk: 773.1, en: 883.4 } },
  { id: 'suspension', label: 'підвіска', exists: 'src/ui/suspensions/section.ts', modules: ['src/ui/suspensions/first-text.ts', 'src/ui/suspensions/section.ts'], limit: { uk: 488.9, en: 574 } },
  { id: 'suspension-handling', label: 'поворот на швидкості', exists: 'src/ui/suspensions/scene-chunks.ts', modules: ['src/ui/suspensions/first-text.ts', 'src/ui/suspensions/section.ts', 'src/ui/suspensions/handling-scene.ts'], limit: { uk: 558.1, en: 657.6 } },
  { id: 'suspension-steering', label: 'кермо', exists: 'src/ui/suspensions/scene-chunks.ts', modules: ['src/ui/suspensions/first-text.ts', 'src/ui/suspensions/section.ts', 'src/ui/suspensions/steering-scene.ts'], limit: { uk: 516.7, en: 618.7 } },
  { id: 'suspension-designer', label: 'конструктор підвіски', exists: 'src/ui/suspension-designer/page.ts', modules: ['src/ui/suspensions/section.ts', 'src/ui/suspension-designer/page.ts'], limit: { uk: 575.3, en: 679.4 } },
  { id: 'tyres', label: 'шини', exists: 'src/ui/tyres/section.ts', modules: ['src/ui/tyres/first-text.ts', 'src/ui/tyres/section.ts', 'src/ui/tyres/host.ts'], limit: { uk: 369.8, en: 387.6 } },
  { id: 'tyres-attack', label: 'шини на час', exists: 'src/ui/tyres/attack-page.ts', modules: ['src/ui/tyres/attack-first-text.ts', 'src/ui/tyres/attack-page.ts', 'src/ui/tyres/host.ts'], limit: { uk: 394.2, en: 414.9 } },
  { id: 'tyre-type', label: 'шина зблизька', exists: 'src/ui/tyres/type-page.ts', modules: ['src/ui/tyres/type-first-text.ts', 'src/ui/tyres/type-page.ts', 'src/ui/tyres/host.ts'], limit: { uk: 397.9, en: 430.4 } },
  { id: 'brake-designer', label: 'конструктор гальм', exists: 'src/ui/brakes/designer/page.ts', modules: ['src/ui/brakes/designer/page.ts', 'src/ui/brakes/host.ts'], limit: { uk: 815.7, en: 927.6 } },
  { id: 'brakes', label: 'гальма', exists: 'src/ui/brakes/section.ts', modules: ['src/ui/brakes/first-text.ts', 'src/ui/brakes/section.ts', 'src/ui/brakes/host.ts'], limit: { uk: 484.5, en: 513.4 } },
  { id: 'brake-stop', label: 'гальмівний шлях', exists: 'src/ui/brakes/stop/page.ts', modules: ['src/ui/brakes/stop/first-text.ts', 'src/ui/brakes/stop/page.ts', 'src/ui/brakes/host.ts'], limit: { uk: 363.2, en: 390.8 } },
  // The loaders of the suspensions and the car fetch the host of their two pages alongside the page (load.ts of each).
  { id: 'overview', label: 'огляд авто', exists: 'src/ui/car/section.ts', modules: ['src/ui/car/first-text.ts', 'src/ui/car/section.ts', 'src/ui/car/host.ts'], limit: { uk: 722.1, en: 828 } },
  { id: 'lift', label: 'авто на підйомнику', exists: 'src/ui/car/lift-mode.ts', modules: ['src/ui/car/section.ts', 'src/ui/car/host.ts', 'src/ui/car/lift-mode.ts'], limit: { uk: 836.1, en: 942.1 } },
  { id: 'drive', label: 'їзда', exists: 'src/ui/car/drive-mode.ts', modules: ['src/ui/car/section.ts', 'src/ui/car/host.ts', 'src/ui/car/drive-mode.ts'], limit: { uk: 1050.3, en: 1247.4 } },
  { id: 'car-lap', label: 'коло авто', exists: 'src/ui/car/lap-mode.ts', modules: ['src/ui/car/section.ts', 'src/ui/car/host.ts', 'src/ui/car/lap-mode.ts'], limit: { uk: 775.1, en: 883.9 } },
  { id: 'car-designer', label: 'конструктор авто', exists: 'src/ui/car-designer/page.ts', modules: ['src/ui/car/section.ts', 'src/ui/car/host.ts', 'src/ui/car-designer/page.ts'], limit: { uk: 1029.4, en: 1280.7 } },
  // «How a car works» opens on its card, then takes the overview's models without the overview's page.
  { id: 'how', label: 'як працює авто', exists: 'src/ui/how/page.ts', modules: ['src/ui/how/first-text.ts', 'src/ui/car/host.ts', 'src/ui/how/page.ts', 'src/ui/how/scene.ts', 'src/ui/how/about.ts', 'src/ui/how/figures.ts'], limit: { uk: 734.4, en: 856.6 } },
];

/** By the names of their files, the lazy chunks that are pages: a section, or a page a section's host shows. */
const PAGE_CHUNK = /^src\/ui\/.*\/([\w-]+-)?(page|pages|section)\.ts$/;

// ---------------------------------------------------------------------------------------------------------------
// Arguments and the code to build

interface Options {
  at: string | null;
  out: string;
  json: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = { at: null, out: join(REPO, '.tmp', 'bundle-report'), json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const value = (): string => {
      const v = argv[++i];
      if (!v) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--at') options.at = value();
    else if (arg === '--out') options.out = resolve(value());
    else if (arg === '--json') options.json = true;
    else throw new Error(`Unknown argument ${arg}. Usage: node scripts/bundle-report.ts [--at <git ref>] [--out dir] [--json]`);
  }
  return options;
}

const git = (...args: string[]): string => {
  const r = spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
};

/** The working tree, or a commit exported under the output directory with the working tree's node_modules. */
function sourceRoot(options: Options): { root: string; label: string; cleanup: () => void } {
  if (!options.at) return { root: REPO, label: `working tree at ${git('rev-parse', '--short', 'HEAD')}`, cleanup: () => {} };
  const commit = git('rev-parse', '--verify', `${options.at}^{commit}`);
  const root = join(options.out, `at-${commit.slice(0, 12)}`);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  // Without its tests: the export sits inside the working tree, where vitest would find them.
  const r = spawnSync('sh', ['-c', 'git archive --format=tar "$1" -- . ":(exclude)tests" | tar -x -C "$2"', 'sh', commit, root], { cwd: REPO, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Could not export ${options.at}: ${r.stderr}`);
  symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'), 'dir');
  return { root, label: `${options.at} (${commit.slice(0, 9)})`, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

interface ManifestChunk {
  file: string;
  src?: string;
  isEntry?: boolean;
  isDynamicEntry?: boolean;
  imports?: string[];
  dynamicImports?: string[];
  css?: string[];
}
type Manifest = Record<string, ManifestChunk>;

async function buildSite(root: string, outDir: string): Promise<Manifest> {
  const { build } = await import('vite');
  await build({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'warn', build: { outDir, emptyOutDir: true, manifest: true } });
  return JSON.parse(readFileSync(join(outDir, '.vite', 'manifest.json'), 'utf8')) as Manifest;
}

/**
 * The English dictionaries each lazy module waits for, read from the sources: withDictionaries([...], () =>
 * import('...')) calls, and the modules of src/i18n/dictionaries.ts. Every such call brings the shell's words, 'ui', as
 * well (withDictionaries does), where the code has them apart from the loader's. Empty for code from before the dictionaries.
 */
function dictionariesOf(root: string): Map<string, string[]> {
  const list = join(root, 'src/i18n/dictionaries.ts');
  if (!existsSync(list)) return new Map();
  const moduleOf = new Map([...readFileSync(list, 'utf8').matchAll(/['"]?([\w-]+)['"]?:\s*\{\s*module:\s*'([^']+)'/g)].map((m) => [m[1]!, m[2]!]));
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : name.endsWith('.ts') ? [join(dir, name)] : []));
  const out = new Map<string, string[]>();
  for (const file of walk(join(root, 'src'))) {
    for (const m of readFileSync(file, 'utf8').matchAll(/withDictionaries\(\s*\[([^\]]*)\]\s*,\s*\(\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const target = relative(root, join(dirname(file), m[2]!)).split('\\').join('/');
      const names = [...m[1]!.matchAll(/['"]([^'"]+)['"]/g)].map((n) => n[1]!);
      const modules = ['ui', ...names].map((n) => moduleOf.get(n)!).filter(Boolean);
      const before = out.get(target);
      // A chunk that several pages share (src/ui/car/host.ts) is asked for with each page's own words: only what every call
      // names comes with the chunk itself. The rest is named by that page's own chunk, which is on its path too.
      out.set(target, before ? before.filter((m) => modules.includes(m)) : modules);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Sizes

const kb = (bytes: number): number => Math.round(bytes / 10) / 100;

function main(options: Options, manifest: Manifest, dist: string, root: string, label: string): boolean {
  const gz = new Map<string, number>();
  const raw = new Map<string, number>();
  const sizeOf = (file: string): number => {
    if (!gz.has(file)) {
      const bytes = readFileSync(join(dist, file));
      raw.set(file, bytes.length);
      gz.set(file, gzipSync(bytes).length);
    }
    return gz.get(file)!;
  };
  /** The files a chunk needs before it runs: itself, its CSS and what it imports statically, all the way down. */
  const closure = (keys: string[], into = new Set<string>()): Set<string> => {
    const seen = new Set<string>();
    const walk = (key: string): void => {
      if (seen.has(key)) return;
      seen.add(key);
      const chunk = manifest[key];
      if (!chunk) return;
      into.add(chunk.file);
      for (const css of chunk.css ?? []) into.add(css);
      for (const next of chunk.imports ?? []) walk(next);
    };
    for (const key of keys) walk(key);
    return into;
  };
  const total = (files: Set<string>): number => [...files].reduce((sum, f) => sum + sizeOf(f), 0);
  const entry = Object.keys(manifest).find((k) => manifest[k]!.isEntry)!;
  // Before the shell was a chunk of its own, the entry was the main chunk too.
  const shellKey = manifest[SHELL]?.isDynamicEntry ? SHELL : entry;
  const loaderFiles = new Set([manifest[entry]!.file, ...(manifest[entry]!.css ?? [])]);
  const mainFiles = closure([shellKey]);
  for (const file of loaderFiles) if (shellKey !== entry) mainFiles.delete(file);
  const loader = total(loaderFiles);
  const mainSize = total(mainFiles);

  const dictionaries = dictionariesOf(root);
  const pages = PAGES.map((page) => {
    if (!existsSync(join(root, page.exists))) return { ...page, built: false, uk: 0, en: 0, lost: [] };
    const keys = [entry, ...(page.shell === false ? [] : [shellKey]), ...page.modules.filter((m) => manifest[m])];
    const english = [...(page.shell === false ? [] : [SHELL]), ...page.modules].flatMap((m) => dictionaries.get(m) ?? []).filter((m) => manifest[m]);
    // A chunk that was renamed or folded into another would leave the path short, and the page within its limit for nothing.
    const lost = page.modules.filter((m) => !manifest[m]);
    const uk = closure(keys);
    const en = closure([...keys, ...english]);
    return { ...page, built: true, uk: total(uk), en: total(en), lost };
  });

  const worklets = Object.values(manifest)
    .map((c) => c.file)
    .concat(Object.values(manifest).flatMap((c) => (c as { assets?: string[] }).assets ?? []))
    .filter((f, i, all) => /(^|\/)(page-)?worklet[^/]*\.js$/.test(f) && all.indexOf(f) === i);
  const workletChecks = worklets.map((file) => {
    const text = readFileSync(join(dist, file), 'utf8');
    const cyrillic = text.match(/.{0,30}[Ѐ-ӿ]+.{0,30}/)?.[0] ?? null;
    return { file, raw: Buffer.byteLength(text), gzip: sizeOf(file), cyrillic };
  });

  const failures: string[] = [];
  if (loader / 1000 > LIMITS.loader) failures.push(`loader ${kb(loader)} kB > ${LIMITS.loader}`);
  if (mainSize / 1000 > LIMITS.main) failures.push(`main chunk ${kb(mainSize)} kB > ${LIMITS.main}`);
  for (const p of pages) {
    if (!p.built) continue;
    for (const lang of ['uk', 'en'] as const) if (p[lang] / 1000 > p.limit[lang]) failures.push(`${p.id} in ${lang} ${kb(p[lang])} kB > ${p.limit[lang]}`);
    if (!options.at) for (const m of p.lost) failures.push(`${p.id}: ${m} is no chunk of its own, so the path is not the page's`);
  }
  if (!options.at) {
    const named = new Set(PAGES.flatMap((p) => p.modules));
    for (const key of Object.keys(manifest)) if (manifest[key]!.isDynamicEntry && PAGE_CHUNK.test(key) && !named.has(key)) failures.push(`${key} is a page without a limit: add it to PAGES`);
  }
  if (!workletChecks.length) failures.push('no worklet chunk found');
  for (const w of workletChecks) {
    if (w.raw / 1000 > LIMITS.workletRaw) failures.push(`worklet ${w.file} ${kb(w.raw)} kB raw > ${LIMITS.workletRaw}`);
    if (w.cyrillic) failures.push(`worklet ${w.file} carries Cyrillic: ${w.cyrillic}`);
  }

  if (options.json) {
    const chunks = Object.fromEntries([...new Set(Object.values(manifest).flatMap((c) => [c.file, ...(c.css ?? [])]))].map((f) => [f, { raw: (sizeOf(f), raw.get(f)!), gzip: sizeOf(f) }]));
    console.log(JSON.stringify({ source: label, loader, main: mainSize, pages, worklets: workletChecks, chunks, failures }, null, 2));
    return failures.length === 0;
  }

  console.log(`Bundle of ${label}. kB gzip (raw where said).\n`);
  console.log('Chunks:');
  const files = [...new Set(Object.values(manifest).flatMap((c) => [c.file, ...(c.css ?? [])]))];
  for (const f of files.sort((a, b) => sizeOf(b) - sizeOf(a))) console.log(`  ${kb(sizeOf(f)).toFixed(2).padStart(8)}  ${kb(raw.get(f)!).toFixed(2).padStart(9)} raw  ${f}`);
  console.log('');
  console.log(`Loader (main.ts): ${kb(loader).toFixed(2)} kB, limit ${LIMITS.loader}`);
  console.log(`Main chunk (shell, Stage, Three.js): ${kb(mainSize).toFixed(2)} kB, limit ${LIMITS.main}`);
  console.log('');
  console.log('Paths (loader + main + section + feature; the home page without main):');
  for (const p of pages) {
    if (!p.built) {
      console.log(`  ${p.label.padEnd(20)} not built yet (no ${p.exists})`);
      continue;
    }
    const against = (lang: 'uk' | 'en'): string => `${lang} ${kb(p[lang]).toFixed(2).padStart(7)} of ${p.limit[lang].toFixed(1).padStart(6)}`;
    const over = p.uk / 1000 > p.limit.uk || p.en / 1000 > p.limit.en;
    console.log(`  ${p.label.padEnd(20)} ${against('uk')}   ${against('en')}   ${over ? 'OVER' : 'ok'}`);
  }
  console.log('');
  for (const w of workletChecks) console.log(`Worklet ${w.file}: ${kb(w.raw).toFixed(2)} kB raw (limit ${LIMITS.workletRaw}), ${kb(w.gzip).toFixed(2)} kB gzip, ${w.cyrillic ? `Cyrillic: ${w.cyrillic}` : 'no Cyrillic'}`);
  console.log('');
  console.log(failures.length ? `Over budget:\n  ${failures.join('\n  ')}` : 'Within budget.');
  return failures.length === 0;
}

const options = parseArgs(process.argv.slice(2));
const source = sourceRoot(options);
try {
  const dist = join(options.out, 'dist');
  const manifest = await buildSite(source.root, dist);
  process.exitCode = main(options, manifest, dist, source.root, source.label) ? 0 : 1;
} finally {
  source.cleanup();
}
