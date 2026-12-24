// Walks the screens of the audit (docs/superpowers/plans/2026-12-05-ux-unify.md, «Матриця екранів») in headless
// Chromium and checks the shared layout's contract on each, on a desktop and on a phone held both ways: one h1 in the
// TitleBlock, the Crumbs in sight on a desktop, «Усі …» on every page of a section, both neighbours on a catalogue
// page, a TitleBlock no taller than a third of a phone's screen, no sideways scroll, no error in the console, no control
// lying under another region or outside the screen (ux-reach.ts, which also counts the ones too small for a finger), and the
// ToolRow's groups in the order View → Speed → Tools with the four speeds always there (hidden behind one line where
// nothing moves), and the title's words over at most TITLE_SHARE of the model's outline on a desktop (ux-model.ts).
// On the home page it checks the
// top bar instead (the name, the menu or ☰ and its sheet on a phone, «?», the language, all of it fitting) and a count
// on every section's card. Every gearbox demonstration's address (?demo=, src/ui/gearboxes/demo-card.ts) is a screen
// too, which must show the DemoCard under the page's h1 with the room of an open demonstration (src/shell/demo-room.ts):
// the title folded to the h1, the right panel and the first visit's hint away, every step's words in sight without
// scrolling (each step is walked), the page as it was once the card closes. It reports the tools a section still draws outside the ToolRow
// and the panels' names too, which later stages bring in line. On a phone it also puts a finger to the page
// (ux-touch.ts): a swipe over a designer's parameters leaves the design alone, and the tap that opens a system's card on
// the car presses nothing else. Shots and the regions' contents land in .tmp/ux-walk/.
//
//   npx vite --port 5200 --strictPort &
//   node scripts/ux-walk.ts [--url http://127.0.0.1:5200/] [--port 9300] [--sizes 390x664,844x390] [--out dir] [--tabs 4] [screen...]
//   node scripts/ux-walk.ts --pairs [the same options] [screen...]
//
// --pairs goes between a page of every kind of every section by the address, every ordered pair, and compares each
// arrival with a fresh load (ux-pairs.ts): what one section leaves behind for the next. Name screens to walk only them.
//
// Options: --chrome <path> (or $CHROME; default google-chrome). Each run starts its own browser on its own port and
// profile and stops only that one, so agents working side by side do not meet. It exits with 1 when a screen breaks
// a hard rule of the contract.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, openTab, sleep } from './cdp.ts';
import { BRAKE_DEMOS, brakeDemoAddress } from '../src/ui/brakes/demos.ts';
import { TYRE_DEMOS, tyreDemoAddress } from '../src/ui/tyres/demo-list.ts';
import { PAIR_SCREENS, walkPairs } from './ux-pairs.ts';
import { swipeParameters, tapSystem } from './ux-touch.ts';
import { walkDemo } from './ux-demo.ts';
import { judgeModel, MODEL_PROBE, type ModelReport } from './ux-model.ts';
import { REACH_PROBE, reachLine, type ReachReport } from './ux-reach.ts';
import { lowLayout, phoneLayout } from '../src/shell/phone.ts';
import { demoAddress, GEARBOX_DEMOS, type GearboxDemoPage } from '../src/ui/gearboxes/demo-card.ts';

/** The phone's layout at this size, upright or sideways. */
const isPhone = ([width, height]: [number, number]): boolean => phoneLayout(width, height);

const REPO = resolve(import.meta.dirname, '..');

interface Screen {
  id: string;
  /** The address after the site's root, `#/…`. */
  hash: string;
  /** The site's language; Ukrainian unless said, whatever the browser's. */
  lang?: 'en';
  /** A catalogue page has both neighbours; a designer or a tool page «Усі …» only. Null: the home page, outside every section. */
  kind: 'catalogue' | 'designer' | 'tool' | null;
  /** An address opened first in the same tab: the page under test comes after it, as a visitor's click would bring it. */
  after?: string;
  /** The page's own name and a piece of its own article: a page mounted before it must not lend it either. */
  own?: { h1: string; article: string };
  /** The demonstration the address opens: the DemoCard must show it. */
  demo?: string;
}

/** The audit's screens, in its order. */
const SCREENS: Screen[] = [
  { id: 'eng', hash: '#/engines/v8-cross', kind: 'catalogue' },
  { id: 'eng-variant', hash: '#/engines/b6/porsche-cayman-981-3-4', kind: 'catalogue' },
  { id: 'eng-dyno', hash: '#/engines/v8-cross?m=dyno', kind: 'catalogue' },
  { id: 'eng-systems', hash: '#/engines/v8-cross?l=oil,coolant', kind: 'catalogue' },
  // The engine the car's page links to (src/data/cars/bmw-m3-e30.ts), with the way back to the car.
  { id: 'eng-car', hash: '#/engines/i4/bmw-m3-e30-s14?car=bmw-m3-e30', kind: 'catalogue' },
  { id: 'eng-designer', hash: '#/designer', kind: 'designer' },
  { id: 'eng-designer-from', hash: '#/designer/from/b6/porsche-cayman-981-3-4', kind: 'designer' },
  { id: 'eng-designer-car', hash: '#/designer/from/i4/civic-type-r-k20c1?car=civic-type-r-fk8&ret=car', kind: 'designer' },
  { id: 'sump', hash: '#/sump', kind: 'tool' },
  { id: 'sump-engine', hash: '#/sump/b6/porsche-718-gt4-4-0-pdk', kind: 'tool' },
  { id: 'cylinder', hash: '#/cylinder', kind: 'tool' },
  { id: 'cylinder-steps', hash: '#/cylinder?demo=knock', kind: 'tool', demo: 'knock' },
  { id: 'cylinder-engine', hash: '#/cylinder/v8-flat', kind: 'tool' },
  { id: 'gbx-manual-rwd', hash: '#/gearboxes/manual-rwd', kind: 'catalogue' },
  { id: 'gbx-manual-transaxle', hash: '#/gearboxes/manual-transaxle', kind: 'catalogue' },
  { id: 'gbx-drive', hash: '#/gearboxes/manual-rwd?m=drive', kind: 'catalogue' },
  { id: 'gbx-dct', hash: '#/gearboxes/dct', kind: 'catalogue' },
  { id: 'gbx-automatic', hash: '#/gearboxes/automatic', kind: 'catalogue' },
  { id: 'gbx-cvt', hash: '#/gearboxes/cvt', kind: 'catalogue' },
  { id: 'gbx-power-split', hash: '#/gearboxes/power-split', kind: 'catalogue' },
  { id: 'gbx-sequential', hash: '#/gearboxes/sequential', kind: 'catalogue' },
  { id: 'gbx-differential', hash: '#/gearboxes/differential', kind: 'catalogue' },
  { id: 'gbx-demo', hash: '#/gearboxes/manual-rwd?demo=synchro', kind: 'catalogue', demo: 'synchro' },
  { id: 'gbx-designer', hash: '#/gearboxes/designer', kind: 'designer' },
  { id: 'gbx-designer-from', hash: '#/gearboxes/designer/from/manual-rwd', kind: 'designer' },
  { id: 'gbx-designer-car', hash: '#/gearboxes/designer?ret=car', kind: 'designer' },
  // The gearbox section keeps its pages mounted together: these once showed the page before's name and article.
  { id: 'gbx-automatic-then-cvt', after: '#/gearboxes/automatic', hash: '#/gearboxes/cvt', kind: 'catalogue', own: { h1: 'Варіатор', article: 'Subaru' } },
  // A page on the shared frame mounted for the first time after another page once came without its title and tabs.
  { id: 'gbx-automatic-then-manual', after: '#/gearboxes/automatic', hash: '#/gearboxes/manual-rwd', kind: 'catalogue', own: { h1: 'Механічна коробка з проміжним валом', article: 'Getrag' } },
  { id: 'gbx-differential-then-dct', after: '#/gearboxes/differential', hash: '#/gearboxes/dct', kind: 'catalogue', own: { h1: 'Коробка з двома зчепленнями', article: 'PDK' } },
  { id: 'drv-compare', hash: '#/drivetrains', kind: 'catalogue' },
  { id: 'drv-compare-snow', hash: '#/drivetrains?c=subaru-wrx-sti-va&g=snow', kind: 'catalogue' },
  { id: 'drv-pair', hash: '#/drivetrains/pair', kind: 'catalogue' },
  { id: 'drv-pair-sti', hash: '#/drivetrains/pair/subaru-wrx-sti-va/audi-q5-8r', kind: 'catalogue' },
  // The two of the pair on the move (stage W8): the Q5 beside the Macan, and the older Q5 beside the newer one.
  { id: 'drv-pair-launch', hash: '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=launch', kind: 'catalogue' },
  { id: 'drv-pair-corner', hash: '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=corner', kind: 'catalogue' },
  { id: 'drv-pair-launch-steps', hash: '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=launch&demo=launch', kind: 'catalogue', demo: 'launch' },
  { id: 'drv-pair-corner-steps', hash: '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=corner&demo=corner', kind: 'catalogue', demo: 'corner' },
  { id: 'drv-pair-q5-launch', hash: '#/drivetrains/pair/audi-q5-8r/audi-q5-fy?s=launch', kind: 'catalogue' },
  { id: 'drv-pair-q5-corner', hash: '#/drivetrains/pair/audi-q5-8r/audi-q5-fy?s=corner', kind: 'catalogue' },
  { id: 'drv-pair-then-launch', after: '#/drivetrains/pair', hash: '#/drivetrains/pair/audi-q5-fy/porsche-macan-95b?s=launch', kind: 'catalogue', own: { h1: 'Дві схеми поруч', article: 'Що вийшло' } },
  // The cars of the plan on the pages of their own layouts.
  { id: 'drv-hang-on-q5', hash: '#/drivetrains/hang-on/audi-q5-fy', kind: 'catalogue', own: { h1: 'Повний привід, муфта до задньої осі', article: 'Audi' } },
  { id: 'drv-hang-on-rear-macan', hash: '#/drivetrains/hang-on-rear/porsche-macan-95b', kind: 'catalogue', own: { h1: 'Повний привід, муфта до передньої осі', article: 'Macan' } },
  { id: 'drv-centre-lsd-q5', hash: '#/drivetrains/centre-lsd/audi-q5-8r', kind: 'catalogue' },
  { id: 'eng-macan', hash: '#/engines/i4/porsche-macan-20', kind: 'catalogue' },
  { id: 'drv-designer-q5', hash: '#/drivetrains/designer/from/audi-q5-fy', kind: 'designer' },
  { id: 'drv-designer-macan', hash: '#/drivetrains/designer/from/porsche-macan-95b', kind: 'designer' },
  { id: 'drv-fwd', hash: '#/drivetrains/fwd', kind: 'catalogue' },
  { id: 'drv-fr', hash: '#/drivetrains/fr', kind: 'catalogue' },
  { id: 'drv-rr', hash: '#/drivetrains/rr', kind: 'catalogue' },
  { id: 'drv-mr', hash: '#/drivetrains/mr', kind: 'catalogue' },
  { id: 'drv-mr-ice', hash: '#/drivetrains/mr?s=ice', kind: 'catalogue' },
  { id: 'drv-full-time', hash: '#/drivetrains/full-time', kind: 'catalogue' },
  { id: 'drv-full-time-low', hash: '#/drivetrains/full-time?s=low', kind: 'catalogue' },
  { id: 'drv-centre-lsd', hash: '#/drivetrains/centre-lsd', kind: 'catalogue' },
  { id: 'drv-centre-lsd-launch', hash: '#/drivetrains/centre-lsd?s=launch', kind: 'catalogue' },
  { id: 'drv-centre-lsd-ice', hash: '#/drivetrains/centre-lsd?s=ice', kind: 'catalogue' },
  { id: 'drv-centre-lsd-split', hash: '#/drivetrains/centre-lsd?s=split', kind: 'catalogue' },
  { id: 'drv-hang-on', hash: '#/drivetrains/hang-on', kind: 'catalogue' },
  { id: 'drv-hang-on-timeline', hash: '#/drivetrains/hang-on?s=timeline', kind: 'catalogue' },
  { id: 'drv-hang-on-rear', hash: '#/drivetrains/hang-on-rear', kind: 'catalogue' },
  { id: 'drv-hang-on-rear-timeline', hash: '#/drivetrains/hang-on-rear?s=timeline', kind: 'catalogue' },
  { id: 'drv-part-time', hash: '#/drivetrains/part-time', kind: 'catalogue' },
  { id: 'drv-part-time-turn', hash: '#/drivetrains/part-time?s=tight-turn', kind: 'catalogue' },
  { id: 'drv-part-time-low', hash: '#/drivetrains/part-time?s=low', kind: 'catalogue' },
  { id: 'drv-vectoring', hash: '#/drivetrains/vectoring', kind: 'catalogue' },
  { id: 'drv-vectoring-vector', hash: '#/drivetrains/vectoring?s=vector', kind: 'catalogue' },
  { id: 'drv-mr-vector', hash: '#/drivetrains/mr?s=vector', kind: 'catalogue' },
  { id: 'drv-electric', hash: '#/drivetrains/electric', kind: 'catalogue' },
  { id: 'drv-electric-launch', hash: '#/drivetrains/electric?s=launch', kind: 'catalogue' },
  { id: 'drv-electric-timeline', hash: '#/drivetrains/electric?s=timeline', kind: 'catalogue' },
  // The address this page had among the gearboxes.
  { id: 'drv-moved-awd', hash: '#/gearboxes/awd/toyota-gr-yaris', kind: 'catalogue', own: { h1: 'Повний привід, муфта до задньої осі', article: 'під’єднує муфта' } },
  { id: 'drv-mr-launch', hash: '#/drivetrains/mr?s=launch', kind: 'catalogue' },
  { id: 'drv-mr-launch-steps', hash: '#/drivetrains/mr?s=launch&demo=launch', kind: 'catalogue', demo: 'launch' },
  { id: 'drv-mr-corner', hash: '#/drivetrains/mr?s=corner', kind: 'catalogue' },
  { id: 'drv-mr-corner-steps', hash: '#/drivetrains/mr?s=corner&demo=corner', kind: 'catalogue', demo: 'corner' },
  { id: 'drv-fr-corner', hash: '#/drivetrains/fr?s=corner', kind: 'catalogue' },
  { id: 'drv-centre-lsd-corner', hash: '#/drivetrains/centre-lsd?s=corner', kind: 'catalogue' },
  { id: 'drv-compare-then-mr', after: '#/drivetrains', hash: '#/drivetrains/mr?s=flow', kind: 'catalogue', own: { h1: 'Двигун у базі, привід назад', article: 'між кабіною й задньою віссю' } },
  { id: 'drv-designer', hash: '#/drivetrains/designer', kind: 'designer' },
  { id: 'drv-designer-from', hash: '#/drivetrains/designer/from/civic-awd-30-70', kind: 'designer' },
  { id: 'drv-mr-then-designer', after: '#/drivetrains/mr', hash: '#/drivetrains/designer/from/gt4-fwd', kind: 'designer', own: { h1: 'Конструктор приводу', article: '' } },
  { id: 'susp-macpherson', hash: '#/suspensions/macpherson', kind: 'catalogue' },
  { id: 'susp-car', hash: '#/suspensions/macpherson/porsche-718-cayman-gt4', kind: 'catalogue' },
  { id: 'susp-travel', hash: '#/suspensions/macpherson?s=travel', kind: 'catalogue' },
  { id: 'susp-roll', hash: '#/suspensions/macpherson?s=roll', kind: 'catalogue' },
  { id: 'susp-lap', hash: '#/suspensions/macpherson/civic-type-r-fk8?s=lap', kind: 'catalogue' },
  { id: 'susp-handling', hash: '#/suspensions/double-wishbone?s=handling', kind: 'catalogue' },
  { id: 'susp-axle', hash: '#/suspensions/live-axle', kind: 'catalogue' },
  { id: 'susp-road', hash: '#/suspensions/macpherson?s=road', kind: 'catalogue' },
  { id: 'susp-shaker', hash: '#/suspensions/macpherson?s=shaker', kind: 'catalogue' },
  { id: 'susp-pitch', hash: '#/suspensions/double-wishbone?s=pitch', kind: 'catalogue' },
  { id: 'susp-steering', hash: '#/suspensions/macpherson?s=steering', kind: 'catalogue' },
  { id: 'susp-springs', hash: '#/suspensions/multilink?s=springs', kind: 'catalogue' },
  { id: 'susp-active', hash: '#/suspensions/macpherson?s=active', kind: 'catalogue' },
  { id: 'susp-beam', hash: '#/suspensions/twist-beam', kind: 'catalogue' },
  { id: 'susp-designer', hash: '#/suspensions/designer', kind: 'designer' },
  { id: 'ty-compare', hash: '#/tyres', kind: 'tool' },
  { id: 'ty-compare-snow', hash: '#/tyres?g=snow', kind: 'tool' },
  { id: 'ty-patch', hash: '#/tyres/street', kind: 'catalogue' },
  { id: 'ty-rubber', hash: '#/tyres/winter?s=rubber', kind: 'catalogue' },
  { id: 'ty-water', hash: '#/tyres/touring?s=water', kind: 'catalogue' },
  { id: 'ty-attack', hash: '#/tyres/attack', kind: 'tool' },
  { id: 'brk-fixed', hash: '#/brakes', kind: 'catalogue' },
  { id: 'brk-floating', hash: '#/brakes/floating', kind: 'catalogue' },
  { id: 'brk-drum', hash: '#/brakes/drum', kind: 'catalogue' },
  { id: 'brk-blended', hash: '#/brakes/blended', kind: 'catalogue' },
  { id: 'brk-abs', hash: '#/brakes/fixed?s=abs', kind: 'catalogue' },
  { id: 'brk-split', hash: '#/brakes/floating?s=mu-split', kind: 'catalogue' },
  { id: 'brk-esp', hash: '#/brakes/fixed?s=esp', kind: 'catalogue' },
  { id: 'brk-fixed-wet', hash: '#/brakes/fixed?s=balance&g=wet', kind: 'catalogue' },
  { id: 'brk-stop', hash: '#/brakes/stop', kind: 'tool' },
  { id: 'brk-stop-ice', hash: '#/brakes/stop?g=ice', kind: 'tool' },
  { id: 'brk-designer', hash: '#/brakes/designer', kind: 'designer' },
  { id: 'brk-designer-from', hash: '#/brakes/designer/from/gt4-drums', kind: 'designer' },
  { id: 'brk-drum-then-designer', after: '#/brakes/drum', hash: '#/brakes/designer/from/luaz-ceramic', kind: 'designer', own: { h1: 'Конструктор гальм', article: '' } },
  { id: 'car', hash: '#/car/civic-type-r-fk8', kind: 'catalogue' },
  { id: 'car-911', hash: '#/car/porsche-911-carrera-t-992', kind: 'catalogue' },
  { id: 'car-gt4', hash: '#/car/porsche-718-cayman-gt4', kind: 'catalogue' },
  { id: 'car-m3', hash: '#/car/bmw-m3-e30', kind: 'catalogue' },
  { id: 'car-wrx', hash: '#/car/subaru-wrx-sti-va', kind: 'catalogue' },
  // The beginner's route: a page of the car section with its own steps for ← →.
  { id: 'how', hash: '#/how', kind: 'tool' },
  { id: 'how-brakes', hash: '#/how/brakes', kind: 'tool' },
  { id: 'car-lift', hash: '#/car/bmw-m3-e30?m=lift', kind: 'catalogue' },
  { id: 'car-drive', hash: '#/car/bmw-m3-e30?m=drive', kind: 'catalogue' },
  // The M3 E30 has no lap (not on the oil page yet, lap-cars.ts): its ?m=lap is the overview, so the lap is the Civic's.
  { id: 'car-lap', hash: '#/car/civic-type-r-fk8?m=lap', kind: 'catalogue' },
  // A second car for each mode (stage U9b): a front-drive car on the lift, the dual-clutch GT4 on the road, the 911's lap.
  { id: 'car-lift-civic', hash: '#/car/civic-type-r-fk8?m=lift', kind: 'catalogue' },
  { id: 'car-drive-gt4', hash: '#/car/porsche-718-cayman-gt4?m=drive', kind: 'catalogue' },
  { id: 'car-lift-wrx', hash: '#/car/subaru-wrx-sti-va?m=lift', kind: 'catalogue' },
  { id: 'car-drive-wrx', hash: '#/car/subaru-wrx-sti-va?m=drive&focus=final-drive', kind: 'catalogue' },
  { id: 'car-lap-911', hash: '#/car/porsche-911-carrera-t-992?m=lap', kind: 'catalogue' },
  { id: 'car-designer', hash: '#/car/designer', kind: 'designer' },
  { id: 'home', hash: '#/', kind: null },
  { id: 'eng-en', hash: '#/engines/v8-cross', kind: 'catalogue', lang: 'en' },
  { id: 'home-en', hash: '#/', kind: null, lang: 'en' },
  // The English names of the other sections' panels must fit the phone's top bar too (stage U11).
  { id: 'gbx-en', hash: '#/gearboxes/manual-rwd', kind: 'catalogue', lang: 'en' },
  { id: 'susp-en', hash: '#/suspensions/double-wishbone', kind: 'catalogue', lang: 'en' },
  { id: 'car-en', hash: '#/car/porsche-718-cayman-gt4', kind: 'catalogue', lang: 'en' },
  // Every gearbox demonstration and lab, from its address (stage U5c).
  ...(Object.entries(GEARBOX_DEMOS) as Array<[GearboxDemoPage, readonly { id: string }[]]>).flatMap(([page, list]) =>
    list.map((d): Screen => ({ id: `gbx-demo-${page}-${d.id}`, hash: demoAddress(page, d.id), kind: 'catalogue', demo: d.id })),
  ),
  // The brakes' (stage B6b).
  ...BRAKE_DEMOS.map((d): Screen => ({ id: `brk-demo-${d.id}`, hash: brakeDemoAddress(d), kind: 'catalogue', demo: d.id })),
  // The tyres' (stage T7): a type's page is an item of the catalogue, the other two are tools.
  ...TYRE_DEMOS.map((d): Screen => ({ id: `tyre-demo-${d.id}`, hash: tyreDemoAddress(d), kind: d.page === 'catalogue' ? 'catalogue' : 'tool', demo: d.id })),
];

interface Options {
  url: string;
  port: number;
  chrome: string;
  sizes: Array<[number, number]>;
  out: string;
  screens: Screen[];
  /** How many screens are open at once, each in a window of its own. */
  tabs: number;
  /** Walk the pairs of the screens instead of each alone. */
  pairs: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    url: 'http://127.0.0.1:5200/',
    port: 0,
    chrome: process.env.CHROME ?? 'google-chrome',
    sizes: [
      [1440, 900],
      [390, 844],
      // The same phone held sideways, and a larger one, which is wider than the widest upright one.
      [844, 390],
      [932, 430],
    ],
    out: join(REPO, '.tmp', 'ux-walk'),
    screens: SCREENS,
    tabs: 1,
    pairs: false,
  };
  const wanted: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const value = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--url') options.url = value();
    else if (arg === '--port') options.port = Number(value());
    else if (arg === '--chrome') options.chrome = value();
    else if (arg === '--out') options.out = resolve(value());
    else if (arg === '--tabs') options.tabs = Math.max(1, Number(value()));
    else if (arg === '--pairs') options.pairs = true;
    else if (arg === '--sizes') options.sizes = value().split(',').map((s) => s.split('x').map(Number) as [number, number]);
    else wanted.push(arg);
  }
  const unknown = wanted.filter((id) => !SCREENS.some((s) => s.id === id));
  if (unknown.length) throw new Error(`Unknown screens: ${unknown.join(', ')}. Known: ${SCREENS.map((s) => s.id).join(' ')}`);
  const chosen = wanted.length ? wanted : options.pairs ? PAIR_SCREENS : null;
  if (chosen) options.screens = SCREENS.filter((s) => chosen.includes(s.id));
  return options;
}

/** What the page says of its regions, read in the page. */
interface Regions {
  ready: boolean;
  h1: string[];
  h1InTitleBlock: boolean;
  /** The TitleBlock's rows the shell drew, in their order on the page. */
  shellRegions: string[];
  crumbsShown: boolean;
  tabs: number;
  all: string | null;
  /** Where the neighbours come from: the shell's ItemNav, a section's own buttons, or nowhere. */
  neighbours: 'shell' | 'legacy' | 'none';
  titleBlockHeight: number;
  scrollX: boolean;
  /** The tool row's labels and, on a phone, its menu buttons, in their order on the page. */
  tools: string[];
  /** The ToolRow's groups shown, in their order: view, time, more. */
  toolGroups: string[];
  /** The speeds in the row, 'mode' or 'mode:off' for an inactive one. */
  timeModes: string[];
  /** How many of a section's own tools stand in the row outside the ToolRow's groups (slots.tools). */
  legacyTools: number;
  /** Explode sliders shown besides the shell's #explode: a section's own. */
  ownExplode: number;
  rightButton: string | null;
  leftButton: string | null;
  panelTitle: string;
  canvasLabel: string;
  hint: string;
  /** The start of the right panel's text shown. */
  article: string;
  /** The shell's DemoCard is shown, and the step's name on it. */
  demoCard: boolean;
  demoStep: string;
}

const PROBE = `(() => {
  const shown = (el) => !!el && (typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.offsetParent !== null);
  const text = (el) => (el?.textContent ?? '').replace(/\\s+/g, ' ').trim();
  const block = document.querySelector('[data-region="title-block"]');
  const h1s = [...document.querySelectorAll('h1')].filter(shown);
  const shared = document.querySelector('#title-shared');
  const shellRegions = shared && !shared.hidden ? [...shared.querySelectorAll('[data-region]')].filter(shown).map((el) => el.dataset.region) : [];
  const allButton = [...document.querySelectorAll('.item-all, #open-table')].find((el) => !el.hidden && el.textContent.trim());
  const legacy = ['#prev', '#next', '#susp-prev', '#susp-next'].some((s) => shown(document.querySelector(s))) || [...document.querySelectorAll('.gbx-title a.btn')].filter(shown).length >= 2;
  const shell = shown(document.querySelector('.item-prev')) && shown(document.querySelector('.item-next'));
  const tabs = document.querySelectorAll('#subtabs a').length;
  const rect = block ? [...block.children].filter(shown).reduce((r, el) => { const b = el.getBoundingClientRect(); return { top: Math.min(r.top, b.top), bottom: Math.max(r.bottom, b.bottom) }; }, { top: Infinity, bottom: -Infinity }) : null;
  const toolRow = document.querySelector('[data-region="tool-row"]');
  const tools = toolRow ? [...toolRow.querySelectorAll('.tool-label, .check, .tool-menu-open')].filter(shown).map(text) : [];
  // On a desktop the groups dissolve into the row: a group is shown when its menu button or anything in it is.
  const groupShown = (g) => shown(g.querySelector('.tool-menu-open')) || [...g.querySelectorAll('.tool-group-body *')].some((el) => shown(el) && el.getBoundingClientRect().width > 0);
  const toolGroups = toolRow ? [...toolRow.querySelectorAll(':scope > .tool-group')].filter(groupShown).map((g) => g.dataset.group) : [];
  const timeModes = [...document.querySelectorAll('#speed button')].map((b) => b.dataset.v + (b.getAttribute('aria-disabled') === 'true' ? ':off' : ''));
  const legacyTools = toolRow ? [...toolRow.children].filter((c) => !c.classList.contains('tool-group') && shown(c)).length : 0;
  const right = document.querySelector('#panel-open');
  const left = document.querySelector('#results-open');
  return {
    // The page's name is up and the section's catalogue has come (the button counts it).
    ready: !!window.__app && h1s.some((h) => text(h)) && (!!allButton || shown(document.querySelector('#demo-card'))),
    h1: h1s.map(text),
    h1InTitleBlock: h1s.length > 0 && h1s.every((h) => block?.contains(h)),
    shellRegions,
    crumbsShown: shown(document.querySelector('#subtabs')),
    tabs,
    all: allButton ? text(allButton) : null,
    neighbours: shell ? 'shell' : legacy ? 'legacy' : 'none',
    titleBlockHeight: rect && rect.bottom > rect.top ? Math.round(rect.bottom - rect.top) : 0,
    scrollX: document.documentElement.scrollWidth > innerWidth + 1,
    tools,
    toolGroups,
    timeModes,
    legacyTools,
    ownExplode: [...document.querySelectorAll('input[type="range"]')].filter((el) => el.id !== 'explode' && /explode/.test(el.id) && shown(el)).length,
    rightButton: shown(right) ? text(right) : null,
    leftButton: shown(left) ? text(left) : null,
    panelTitle: text(document.querySelector('#panel-title')),
    canvasLabel: document.querySelector('#stage')?.getAttribute('aria-label') ?? '',
    hint: text(document.querySelector('#hint')),
    article: [...document.querySelectorAll('#panel .panel-scroll')].filter(shown).map(text).join(' ').slice(0, 300),
    demoCard: shown(document.querySelector('#demo-card')),
    demoStep: text(document.querySelector('#demo-card .demo-card-title')),
  };
})()`;

/** What the home page says of its top bar and its sections' cards, read in the page. */
interface HomeRegions {
  ready: boolean;
  h1: string[];
  bar: boolean;
  brand: boolean;
  /** The sections' links in the bar, shown. */
  menuLinks: number;
  /** ☰ «Розділи», shown. */
  menuButton: boolean;
  help: boolean;
  lang: boolean;
  /** Something of the bar sticks out of it, or the bar scrolls: the words do not fit. */
  barOverflow: boolean;
  cards: number;
  /** Each section's card's count, «Усі двигуни: 132»; empty while its catalogue has not come. */
  counts: string[];
  scrollX: boolean;
}

const HOME_PROBE = `(() => {
  const shown = (el) => !!el && (typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.offsetParent !== null);
  const text = (el) => (el?.textContent ?? '').replace(/\\s+/g, ' ').trim();
  const home = document.querySelector('#home');
  const bar = home?.querySelector('.topbar');
  const box = bar?.getBoundingClientRect();
  const cards = [...(home?.querySelectorAll('.section-card:not(.soon)') ?? [])];
  return {
    ready: cards.length > 0 && cards.every((c) => text(c.querySelector('.card-count'))),
    h1: [...(home?.querySelectorAll('h1') ?? [])].filter(shown).map(text),
    bar: shown(bar),
    brand: shown(bar?.querySelector('.brand')),
    menuLinks: [...(bar?.querySelectorAll('.sections a') ?? [])].filter(shown).length,
    menuButton: shown(bar?.querySelector('.sections-open')),
    help: shown(bar?.querySelector('.keys-open')),
    lang: shown(bar?.querySelector('.lang-switch')),
    barOverflow: !bar || bar.scrollWidth > bar.clientWidth + 1 || [...bar.children].filter(shown).some((el) => { const r = el.getBoundingClientRect(); return r.right > box.right + 1 || r.left < box.left - 1; }),
    cards: cards.length,
    counts: cards.map((c) => text(c.querySelector('.card-count'))),
    scrollX: document.documentElement.scrollWidth > innerWidth + 1 || (home ? home.scrollWidth > home.clientWidth + 1 : false),
  };
})()`;

/** The sheet of sections the home page's ☰ opens on a phone: shown, with a link for every section. */
const HOME_SHEET = `(() => {
  const sheet = document.querySelector('#home .sections-sheet');
  return { open: !!sheet && !sheet.hidden && sheet.getBoundingClientRect().width > 0, sections: sheet ? sheet.querySelectorAll('.sheet-section > a').length : 0 };
})()`;

/** A designer's sheet of parameters on a phone (src/shell/params-sheet.ts), after «Змінити параметри» was pressed. */
const PARAMS_SHEET = `(() => {
  const r = document.querySelector('#panel').getBoundingClientRect();
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), figures: (document.querySelector('.panel-figures')?.textContent ?? '').trim() };
})()`;

/** The home page's contract: the top bar of every screen with its menu (☰ on a phone), and a count on every section's card. */
function judgeHome([width, height]: [number, number], r: HomeRegions): { hard: string[]; soft: string[] } {
  const hard: string[] = [];
  const phone = isPhone([width, height]);
  if (r.h1.length !== 1) hard.push(`${r.h1.length} visible h1 (${r.h1.join(' | ')})`);
  if (!r.bar) hard.push('no top bar');
  if (!r.brand) hard.push("the site's name is hidden");
  if (!r.lang) hard.push('no language switch');
  if (phone && !r.menuButton) hard.push('no ☰ «Розділи» on a phone');
  if (!phone && r.menuLinks < 4) hard.push(`${r.menuLinks} section links in the bar`);
  if (!phone && !r.help) hard.push('no «?» in the bar');
  if (r.barOverflow) hard.push('the top bar does not fit');
  if (!r.cards) hard.push("no sections' cards");
  if (r.counts.some((c) => !/^(Усі |All ).+: \d/.test(c))) hard.push(`a section's card without its count: ${r.counts.join(' | ')}`);
  if (r.scrollX) hard.push('the page scrolls sideways');
  return { hard, soft: [] };
}

/** The phone's right-panel buttons the plan allows: «Про …» on a catalogue page, «Параметри» in a designer. */
const RIGHT_LABELS = /^(Про |About |Параметри$|Parameters$|Settings$)/;

/** Screens whose section has moved every tool into the ToolRow: a tool drawn outside it, or an explode slider of its own, breaks the contract. */
const sharedTools = (screen: Screen): boolean => /^#\/suspensions\/(?!designer)/.test(screen.hash);

interface Result {
  screen: string;
  size: string;
  hard: string[];
  soft: string[];
  regions: Regions | HomeRegions | null;
  /** The controls a finger cannot reach or hit (ux-reach.ts). */
  reach: ReachReport | null;
  /** The model on the stage and what of the page lies over it (ux-model.ts). */
  model: ModelReport | null;
  errors: string[];
}

function judge(screen: Screen, [width, height]: [number, number], r: Regions): { hard: string[]; soft: string[] } {
  const hard: string[] = [];
  const soft: string[] = [];
  if (screen.kind === null) return { hard, soft };
  const phone = isPhone([width, height]);
  if (r.h1.length !== 1) hard.push(`${r.h1.length} visible h1 (${r.h1.join(' | ')})`);
  if (!r.h1InTitleBlock) hard.push('the h1 is not in the TitleBlock');
  if (!phone && !screen.demo && r.tabs > 1 && !r.crumbsShown) hard.push('the Crumbs are hidden on a desktop');
  // An open demonstration folds the title to the h1: what it folds away is looked for once its card has closed.
  if (!screen.demo && (!r.all || !/^(Усі |All )/.test(r.all))) hard.push('no «Усі …» button');
  if (!screen.demo && screen.kind === 'catalogue' && r.neighbours === 'none') hard.push('no previous and next on a catalogue page');
  if (phone && r.titleBlockHeight > height * 0.34) hard.push(`TitleBlock ${r.titleBlockHeight}px, over 34 % of ${height}px`);
  if (r.scrollX) hard.push('the page scrolls sideways');
  const order = ['crumbs', 'title', 'sub', 'item-nav', 'variants', 'modes', 'actions'];
  const drawn = r.shellRegions.filter((x) => order.includes(x));
  if (drawn.join() !== order.filter((x) => drawn.includes(x)).join()) hard.push(`TitleBlock rows out of order: ${drawn.join(', ')}`);
  if (screen.demo && drawn.join() !== 'title') hard.push(`the title is not folded under a demonstration: ${drawn.join(', ')}`);
  if (r.neighbours === 'legacy') soft.push('neighbours drawn by the section, not the shell yet');
  const groups = ['view', 'time', 'more'];
  if (r.toolGroups.join() !== groups.filter((g) => r.toolGroups.includes(g)).join()) hard.push(`ToolRow groups out of order: ${r.toolGroups.join(' → ')}`);
  if (r.toolGroups.includes('time') && r.timeModes.map((m) => m.split(':')[0]).join() !== 'slow,readable,real,slowdown') hard.push(`speeds: ${r.timeModes.join(', ')}`);
  if (!r.toolGroups.includes('view') || !r.toolGroups.includes('time')) soft.push(`tool row: ${r.toolGroups.join(' → ') || 'none'}`);
  if (r.legacyTools) (sharedTools(screen) ? hard : soft).push(`${r.legacyTools} tool(s) drawn by the section outside the ToolRow`);
  // Only a section that has moved to the shared tools is held to it; one still on its own slider is reported.
  if (r.ownExplode) (sharedTools(screen) ? hard : soft).push(`${r.ownExplode} explode slider(s) of the section's own`);
  if (sharedTools(screen) && !r.toolGroups.includes('time')) hard.push('the speeds are not in sight');
  if (phone && r.rightButton && !RIGHT_LABELS.test(r.rightButton)) soft.push(`phone right button «${r.rightButton}»`);
  if (phone && r.leftButton && !/^(Показники|Performance)$/.test(r.leftButton)) soft.push(`phone left button «${r.leftButton}»`);
  if (screen.own && r.h1[0] !== screen.own.h1) hard.push(`h1 «${r.h1.join(' | ')}», not «${screen.own.h1}»`);
  if (screen.own && !r.article.includes(screen.own.article)) hard.push(`the article is not the page's own: «${r.article.slice(0, 80)}»`);
  if (screen.demo && !r.demoCard) hard.push(`no DemoCard for ?demo=${screen.demo}`);
  if (screen.demo && r.demoCard && !r.demoStep) soft.push('the DemoCard has no step name');
  return { hard, soft };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  mkdirSync(options.out, { recursive: true });
  const profile = join(options.out, `chrome-${options.port || 'auto'}-${process.pid}`);
  const browser = await launchChrome(options.chrome, profile, options.port);
  const results: Result[] = [];
  if (options.pairs) {
    try {
      process.exitCode = (await walkPairs(browser, options, options.screens)) ? 1 : 0;
    } finally {
      browser.stop();
    }
    return;
  }
  try {
    const jobs = options.screens.flatMap((screen) => options.sizes.map((size) => ({ screen, size })));
    const walkJobs = async (): Promise<void> => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const { screen, size } = job;
        const [width, height] = size;
        const name = `${screen.id}@${width}x${height}`;
        const tab = await openTab(browser.cdp);
        try {
          await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: isPhone(size) });
          const probe = screen.kind === null ? HOME_PROBE : PROBE;
          if (screen.after) {
            // The page before, settled, then the page under test in the same tab, as a link would bring it.
            await tab.send('Page.navigate', { url: new URL(`?lang=${screen.lang ?? 'uk'}${screen.after}`, options.url).href });
            for (let i = 0; i < 80; i++) {
              await sleep(250);
              const { result } = await tab.send<{ result: { value?: Regions } }>('Runtime.evaluate', { expression: probe, returnByValue: true });
              if (result.value?.ready) break;
            }
            await sleep(1500);
            await tab.send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(screen.hash)}` });
            await sleep(1000);
          } else await tab.send('Page.navigate', { url: new URL(`?lang=${screen.lang ?? 'uk'}${screen.hash}`, options.url).href });
          let regions: Regions | HomeRegions | null = null;
          for (let i = 0; i < 80; i++) {
            await sleep(250);
            const { result } = await tab.send<{ result: { value?: Regions | HomeRegions } }>('Runtime.evaluate', { expression: probe, returnByValue: true });
            regions = result.value ?? null;
            // After another page its own code may still be on its way: the name shown is the page before's until then.
            if (regions?.ready && (!screen.own || regions.h1.includes(screen.own.h1))) break;
          }
          // The page settles: lazy chunks, the panel's slide, the catalogue's count.
          await sleep(1500);
          const { result } = await tab.send<{ result: { value?: Regions | HomeRegions } }>('Runtime.evaluate', { expression: probe, returnByValue: true });
          regions = result.value ?? regions;
          const { data } = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(options.out, `${name}.png`), Buffer.from(data, 'base64'));
          const verdict = !regions ? { hard: ['the page did not answer'], soft: [] } : screen.kind === null ? judgeHome(size, regions as HomeRegions) : judge(screen, size, regions as Regions);
          const reach = (await tab.send<{ result: { value?: ReachReport } }>('Runtime.evaluate', { expression: REACH_PROBE, returnByValue: true })).result.value ?? null;
          if (reach) {
            // A demonstration's card and the card of a car's system are sheets the visitor opens over the phone's page and closes.
            const sheet = /[?&](demo|focus)=/.test(screen.hash);
            if (reach.covered.length) (sheet ? verdict.soft : verdict.hard).push(`${reach.covered.length} control(s) out of reach: ${reachLine(reach.covered)}`);
            if (isPhone(size) && reach.small.length) verdict.soft.push(`${reach.small.length} target(s) too small for a finger`);
          }
          const model = screen.kind === null ? null : ((await tab.send<{ result: { value?: ModelReport } }>('Runtime.evaluate', { expression: MODEL_PROBE, returnByValue: true })).result.value ?? null);
          if (model) verdict.hard.push(...judgeModel(model, isPhone(size)));
          // On a phone the home page's ☰ opens the sheet of sections.
          if (screen.kind === null && isPhone(size)) {
            await tab.send('Runtime.evaluate', { expression: `document.querySelector('#home .sections-open')?.click()` });
            await sleep(400);
            const sheet = (await tab.send<{ result: { value?: { open: boolean; sections: number } } }>('Runtime.evaluate', { expression: HOME_SHEET, returnByValue: true })).result.value;
            const shot = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            writeFileSync(join(options.out, `${name}-sheet.png`), Buffer.from(shot.data, 'base64'));
            if (!sheet?.open) verdict.hard.push('☰ does not open the sheet of sections');
            else if (sheet.sections < 4) verdict.hard.push(`${sheet.sections} sections in the sheet`);
          }
          // On an upright phone a designer's main button opens the parameters under the model, its figures at the sheet's top.
          if (screen.kind === 'designer' && isPhone(size) && !lowLayout(width, height)) {
            await tab.send('Runtime.evaluate', { expression: `document.querySelector('.item-change')?.click()` });
            await sleep(600);
            const sheet = (await tab.send<{ result: { value?: { top: number; bottom: number; figures: string } } }>('Runtime.evaluate', { expression: PARAMS_SHEET, returnByValue: true })).result.value;
            const shot = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            writeFileSync(join(options.out, `${name}-sheet.png`), Buffer.from(shot.data, 'base64'));
            if (!sheet || sheet.top < height * 0.4 || sheet.top > height * 0.6 || sheet.bottom !== height) verdict.hard.push(`«Змінити параметри» does not open the sheet over the lower half (${sheet?.top}–${sheet?.bottom})`);
            else if (!sheet.figures) verdict.hard.push("no figures at the top of the designer's sheet");
            verdict.hard.push(...(await swipeParameters(tab)));
          }
          if (screen.demo) verdict.hard.push(...(await walkDemo(tab, size)));
          // The card comes up from below on an upright phone alone: held sideways it stands at the left, away from the row of tools.
          if (screen.id === 'car' && isPhone(size) && !lowLayout(width, height)) verdict.hard.push(...(await tapSystem(tab)));
          if (tab.errors.length) verdict.hard.push(`${tab.errors.length} console error(s)`);
          const entry: Result = { screen: screen.id, size: `${width}x${height}`, ...verdict, regions, reach, model, errors: tab.errors };
          writeFileSync(join(options.out, `${name}.json`), JSON.stringify(entry, null, 2));
          results.push(entry);
          const mark = verdict.hard.length ? 'FAIL' : 'ok  ';
          console.log(`${mark} ${name}${verdict.hard.length ? `: ${verdict.hard.join('; ')}` : ''}${verdict.soft.length ? `  (${verdict.soft.join('; ')})` : ''}`);
          if (regions && 'tools' in regions && regions.tools.length) console.log(`       tools: ${regions.tools.join(' → ')}`);
          for (const error of tab.errors) console.log(`       ${error.slice(0, 300)}`);
        } finally {
          await tab.close();
        }
      }
    };
    await Promise.all(Array.from({ length: options.tabs }, walkJobs));
  } finally {
    browser.stop();
  }
  writeFileSync(join(options.out, 'report.json'), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => r.hard.length);
  console.log(`\n${results.length - failed.length} of ${results.length} shots keep the contract; shots in ${options.out}`);
  process.exitCode = failed.length ? 1 : 0;
}

await main();
