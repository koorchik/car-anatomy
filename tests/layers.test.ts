// Which folder may import which: the arrows of «Цільова будова» in docs/superpowers/plans/2026-12-23-architecture.md.
//
//   shared, engine, vehicle, suspension, drivetrain, lubrication, systems, brakes, combustion, tyres   the cores: no DOM, Three.js, t() or records
//   sound (src/audio without the page's side of it)                         runs in the audio thread: as a core
//   designer, *-designer, drive-layout                                      models of the designers
//   data, i18n                                                              the records and their words
//   scene  <-  ui, home  <-  shell/registry.ts, which loads a section lazily
//
// The designers and the records know each other both ways (a record is built by a designer's model, a designer starts
// from a record), so nothing is asked of that pair. EXCEPTIONS holds what breaks an arrow today, a reason each. An
// entry nobody needs any more fails the test, so the list only gets shorter. The sources are read as text (readFileSync
// in import-graph.ts), so a run of only the tests a change can reach must pick this one by hand.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import { chain, filesUnder, importsOf, reachable, referencesOf, ROOT, targetOf, type Reference } from './import-graph.ts';

type Layer = 'core' | 'sound' | 'soundHost' | 'model' | 'data' | 'i18n' | 'scene' | 'ui' | 'home' | 'shell' | 'main' | 'three' | 'package';

const FOLDERS: Record<string, Layer> = {
  shared: 'core', engine: 'core', vehicle: 'core', suspension: 'core', drivetrain: 'core', lubrication: 'core', systems: 'core', brakes: 'core', combustion: 'core', tyres: 'core',
  audio: 'sound',
  designer: 'model', 'car-designer': 'model', 'gearbox-designer': 'model', 'suspension-designer': 'model', 'brake-designer': 'model', 'drive-layout': 'model',
  data: 'data', i18n: 'i18n', scene: 'scene', ui: 'ui', home: 'home', shell: 'shell', 'main.ts': 'main',
};

/** The page's side of the sound: an AudioContext and the document's visibility. */
const SOUND_HOSTS = ['src/audio/drive.ts', 'src/audio/page-sound.ts'];

function layerOf(path: string): Layer {
  if (path === 'three' || path.startsWith('three/')) return 'three';
  if (!path.startsWith('src/')) return 'package';
  if (SOUND_HOSTS.includes(path)) return 'soundHost';
  const layer = FOLDERS[path.split('/')[1]!];
  if (!layer) throw new Error(`${path}: a new folder of src needs a layer in this test`);
  return layer;
}

/** Everything that runs only in a page. */
const PAGE: readonly Layer[] = ['three', 'scene', 'ui', 'home', 'shell', 'main', 'soundHost'];
const FORBIDDEN: Partial<Record<Layer, readonly Layer[]>> = {
  core: [...PAGE, 'data', 'i18n', 'model'],
  sound: [...PAGE, 'data', 'i18n', 'model'],
  model: PAGE,
  data: PAGE,
  i18n: [...PAGE, 'data'],
  scene: ['ui', 'home', 'shell', 'main', 'soundHost'],
  soundHost: ['three', 'scene', 'ui', 'home', 'shell', 'main', 'data', 'model'],
};

/**
 * What the shell offers to the sections as code. The rest a section gets through its SectionContext, and types are free.
 * demos.ts gives the page «How a car works» the card of a step, so that its steps look like a demonstration's;
 * how-steps.ts holds the steps' ids for it and the addresses, and catalogue-table.ts the label 'All engines: N'.
 * part-card.ts writes a part's card with its «×», for the overview's first touch on a system as well.
 * key-words.ts names the keys inside a page's own sentences and on its pedals, and leaves them out on a touch screen.
 * phone.ts says which screens are laid out as a phone's: a section that kept a rule of its own would disagree with it.
 * demo-room.ts holds the order in which a step's card takes the page's room: «How a car works» gives its card the same.
 * stage-words.ts measures how far the title's words reach over the stage, for a card that stands beside them.
 */
const SHELL_INTERFACE = ['catalogue-table', 'demo-room', 'demos', 'how-steps', 'key-words', 'model-note', 'models-about', 'panels', 'part-card', 'phone', 'registry', 'router', 'routes', 'section-dom', 'segmented', 'stage-words', 'time'].map((name) => `src/shell/${name}.ts`);
/** The home page draws the shell's top row with no shell there, from its parts. */
const HOME_INTERFACE = [...SHELL_INTERFACE, ...['key-help', 'keys', 'menu', 'menu-model', 'top-bar'].map((name) => `src/shell/${name}.ts`)];

/** Chunks that load the first time they are used: a static import would put them into their importer's. */
const LAZY = ['src/scene/systems/index.ts'];

/** The ids of the site's closed sets: a core that keeps an id takes its type, and never the list. */
const IDS = 'src/data/ids.ts';

/** The arrow a reference breaks, or null. */
function broken(from: string, { to, kind }: Reference): string | null {
  const a = layerOf(from);
  const b = layerOf(to);
  if (to === IDS && kind === 'type') return null;
  if (FORBIDDEN[a]?.includes(b)) return `${a} imports ${b}`;
  if (kind === 'value' && LAZY.includes(to)) return 'a lazy chunk imported statically';
  if (a === 'ui' && b === 'shell' && kind === 'value' && !SHELL_INTERFACE.includes(to)) return 'a section reaches past the interfaces of the shell';
  if (a === 'home' && b === 'shell' && kind === 'value' && !HOME_INTERFACE.includes(to)) return 'the home page reaches past the interfaces of the shell';
  if (a === 'shell' && (b === 'ui' || b === 'home') && kind !== 'type') {
    // A section's load.ts is its door: small, and import() is all it does.
    const door = kind === 'lazy' || /^src\/ui\/[^/]+\/load\.ts$/.test(to);
    if (from !== 'src/shell/registry.ts' || !door) return 'the shell loads a section past registry.ts and import()';
  }
  return null;
}

interface Exception {
  from: string;
  to: string;
  kind: Reference['kind'];
  why: string;
}

const EXCEPTIONS: Exception[] = [
  { from: 'src/car-designer/assembly-inputs.ts', to: 'src/scene/car/assembly.ts', kind: 'value', why: 'The inputs of the 3D car are declared beside the model that reads them; this file only fills them in from a build.' },
  { from: 'src/car-designer/designed-drive.ts', to: 'src/scene/car/designed-line.ts', kind: 'type', why: 'The inputs of the drive in the 3D car are declared beside the model that reads them.' },
  { from: 'src/car-designer/designed-drive.ts', to: 'src/scene/driveline/design-inputs.ts', kind: 'value', why: 'Where a drive stands in the car is worked out once, for the drivetrain designer, and the builder shows the same car.' },
  { from: 'src/car-designer/routes.ts', to: 'src/ui/car/overview-cars.ts', kind: 'value', why: 'Which donors have a 3D overview is a list of the page; it belongs to the records.' },
  { from: 'src/car-designer/routes.ts', to: 'src/shell/router.ts', kind: 'type', why: 'An address is a type of the shell.' },
  { from: 'src/car-designer/routes.ts', to: 'src/shell/routes.ts', kind: 'type', why: 'An address is a type of the shell.' },
  { from: 'src/car-designer/store.ts', to: 'src/shell/router.ts', kind: 'type', why: 'An address is a type of the shell.' },
  { from: 'src/car-designer/store.ts', to: 'src/shell/routes.ts', kind: 'type', why: 'An address is a type of the shell.' },
  { from: 'src/lubrication/run.ts', to: 'src/designer/wear.ts', kind: 'value', why: 'Bearing wear without oil has one formula, and it lives with the engine designer.' },
  { from: 'src/lubrication/scenario.ts', to: 'src/data/car-drive.ts', kind: 'value', why: 'The scenario looks its car and gearbox up by id instead of being given the records.' },
  { from: 'src/lubrication/scenario.ts', to: 'src/data/cars.ts', kind: 'value', why: 'The scenario looks its car up by id instead of being given the record.' },
  { from: 'src/lubrication/scenario.ts', to: 'src/designer/design.ts', kind: 'type', why: 'The scenario takes an engine of the designer.' },
  { from: 'src/lubrication/scenario.ts', to: 'src/designer/physics.ts', kind: 'value', why: 'The scenario evaluates that engine itself instead of being given its figures.' },
  { from: 'src/lubrication/scenario.ts', to: 'src/designer/lap-torque.ts', kind: 'value', why: 'The scenario brings that engine to its published figures itself, as the dyno does, instead of being given its curve.' },
  { from: 'src/systems/air.ts', to: 'src/designer/physics.ts', kind: 'value', why: 'Compressor and supercharger formulas live with the engine designer.' },
  { from: 'src/shared/sensitivity-core.ts', to: 'src/i18n/locale.ts', kind: 'value', why: 'It words the changes for four designers, so it writes numbers in the language of the page.' },
  { from: 'src/shared/sensitivity-core.ts', to: 'src/i18n/units.ts', kind: 'value', why: 'The per cent sign of those changes stands as the language of the page writes it.' },
  { from: 'src/shell/car-pages.ts', to: 'src/ui/car/overview-cars.ts', kind: 'value', why: 'The menu keeps the car the overview shows, before the section loads; a list of ids.' },
  { from: 'src/shell/menu-model.ts', to: 'src/ui/car/overview-cars.ts', kind: 'value', why: 'The menu needs the first car of the overview before the section loads; a list of ids.' },
  { from: 'src/shell/registry.ts', to: 'src/ui/car/overview-cars.ts', kind: 'value', why: 'The address of the section is its default car, needed before it loads; a list of ids.' },
  { from: 'src/shell/registry.ts', to: 'src/ui/car/modes.ts', kind: 'value', why: 'The modes of the car are pages of the menu, needed before the section loads.' },
  { from: 'src/shell/registry.ts', to: 'src/ui/drivetrains/open-layouts.ts', kind: 'value', why: 'Which layouts are open decides the menu before the section loads; a list of ids.' },
  { from: 'src/shell/registry.ts', to: 'src/ui/engines/routes.ts', kind: 'value', why: 'The default engine is the address of the section, needed before it loads.' },
  { from: 'src/ui/car/section.ts', to: 'src/shell/menu-model.ts', kind: 'value', why: 'The modes of the car carry the same names on the page and in the menu.' },
  { from: 'src/ui/systems-view.ts', to: 'src/shell/tool-row.ts', kind: 'value', why: 'It measures the tool row, whose groups have no box of their own on a computer.' },
];

const FILES = filesUnder('src');
const keyOf = (e: { from: string; to: string; kind: string }): string => `${e.from} → ${e.to} (${e.kind})`;

describe('the layers of src', () => {
  const found = new Map<string, string>();
  for (const from of FILES) {
    for (const ref of referencesOf(from)) {
      const what = broken(from, ref);
      if (what) found.set(keyOf({ from, ...ref }), what);
    }
  }
  const allowed = new Set(EXCEPTIONS.map(keyOf));

  it('reads the graph: packages, types and code apart', () => {
    const refs = FILES.flatMap(referencesOf);
    for (const kind of ['type', 'value', 'lazy', 'worker'] as const) expect(refs.some((r) => r.kind === kind), kind).toBe(true);
    expect(refs.some((r) => r.to === 'three')).toBe(true);
  });

  it('misses no import the parser finds', () => {
    // The graph is read with regular expressions: a comment or a string that hides an import from them would hide the
    // arrow too, here and in every other test of the graph.
    const missed = FILES.flatMap((file) => {
      const text = readFileSync(join(ROOT, file), 'utf8');
      const { staticImports, staticExports, dynamicImports } = parseSync(file, text).module;
      const specs = [
        ...staticImports.map((i) => i.moduleRequest.value),
        ...staticExports.flatMap((e) => e.entries.flatMap((entry) => entry.moduleRequest?.value ?? [])),
        ...dynamicImports.map((i) => text.slice(i.moduleRequest.start + 1, i.moduleRequest.end - 1)),
      ];
      const seen = new Set(referencesOf(file).map((r) => r.to));
      return specs.filter((spec) => !seen.has(targetOf(file, spec))).map((spec) => `${file} → ${spec}`);
    });
    expect(missed).toEqual([]);
  });

  it('points every arrow the way of the plan, but for the exceptions named here', () => {
    expect([...found].filter(([key]) => !allowed.has(key)).map(([key, what]) => `${what}: ${key}`)).toEqual([]);
  });

  it('keeps no exception that nobody needs', () => {
    expect(allowed.size, 'an exception named twice').toBe(EXCEPTIONS.length);
    expect([...allowed].filter((key) => !found.has(key))).toEqual([]);
  });
});

describe('what runs off the page', () => {
  /** Files that a bundle of its own starts from: the audio thread's and the workers'. */
  const bundles = [...new Set(FILES.flatMap((file) => referencesOf(file).filter((r) => r.kind === 'worker').map((r) => r.to)))].sort();
  const threeUsers = new Set(FILES.filter((file) => referencesOf(file).some((r) => layerOf(r.to) === 'three' && r.kind === 'value')));

  it('knows the bundles', () => {
    expect(bundles).toContain('src/audio/worklet.ts');
    expect(bundles.length).toBeGreaterThan(3);
  });

  it.each(bundles)('%s reaches no Three.js', (start) => {
    const from = reachable(start, true);
    expect([...from.keys()].filter((file) => threeUsers.has(file)).map((file) => chain(from, file))).toEqual([]);
  });

  it('no core reaches Three.js through anything it imports', () => {
    const bad = FILES.filter((file) => layerOf(file) === 'core' || layerOf(file) === 'sound').flatMap((file) => {
      const from = reachable(file);
      return [...from.keys()].filter((f) => threeUsers.has(f)).map((f) => chain(from, f));
    });
    expect(bad).toEqual([]);
    expect(importsOf('src/lubrication/run.ts').length).toBeGreaterThan(0);
  });
});
