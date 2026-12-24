// The loader: the fonts, the table of addresses, the list of sections and the frame of a page on its way, nothing else.
// It reads the address and draws at once what the menu knows of its page (boot-frame.ts), fetches the page's text, and
// then the shell (the main chunk: Three.js, the stage, the skeleton) and the section at the same time, so a page costs
// one round trip more than the loader and its text, and not one per chunk. The empty address is the home page, which
// needs no shell: it comes alone, and the shell starts coming only when a link of it is about to be followed.

import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-sans-extra-condensed/600.css';
import '@fontsource/fira-sans-extra-condensed/700.css';
import '@fontsource/fira-sans-extra-condensed/800.css';
import './shell/base.css';
import './shell/frame.css';
import type { Drive } from './audio/drive.ts';
import type { Stage } from './scene/stage.ts';
import type { HomePage } from './home/home.ts';
import { withDictionaries } from './i18n/dictionaries.ts';
import { locale } from './i18n/locale.ts';
import { begin, bootNotice, reloadsForNewBuild } from './shell/boot.ts';
import { BootFrame } from './shell/boot-frame.ts';
import { LoadCount, readSizes, watchChunks } from './shell/boot-progress.ts';
import { lacksPage } from './shell/catalogue.ts';
import type { FreezeOptions } from './shell/freeze.ts';
import { phoneLayout } from './shell/phone.ts';
import { SECTIONS, sectionEntry } from './shell/registry.ts';
import { router } from './shell/router.ts';
import { parseRoute, type Route } from './shell/routes.ts';
import type { DesignerPage } from './ui/designer/designer-page.ts';
import type { DynoPanel } from './ui/dyno/dyno-panel.ts';
import type { EnginesSection } from './ui/engines/section.ts';
import type { AutomaticSection } from './ui/gearboxes/automatic/section.ts';
import type { CvtSection } from './ui/gearboxes/cvt/section.ts';
import type { DctSection } from './ui/gearboxes/dct/section.ts';
import type { GearboxPages } from './ui/gearboxes/pages.ts';
import type { GearboxSection } from './ui/gearboxes/section.ts';
import type { CylinderPage } from './ui/cylinder/cylinder-page.ts';
import type { SumpPage } from './ui/sump/sump-page.ts';
import type { SystemsView } from './ui/systems-view.ts';

document.documentElement.lang = locale;

window.addEventListener('vite:preloadError', () => {
  let store: Storage | null = null;
  try {
    store = sessionStorage;
  } catch {
    // Storage may be blocked: the notice then offers to try again.
  }
  if (reloadsForNewBuild(store, import.meta.url, navigator.onLine)) location.reload();
});

// A failed download may work on the next try, so neither chunk is kept once it has failed.
let shellCode: Promise<typeof import('./shell/app.ts')> | null = null;
const loadShell = (): Promise<typeof import('./shell/app.ts')> =>
  (shellCode ??= withDictionaries([], () => import('./shell/app.ts')).catch((error: unknown) => {
    shellCode = null;
    throw error;
  }));
let home: Promise<HomePage> | null = null;
const loadHome = (): Promise<HomePage> =>
  (home ??= withDictionaries(['home'], () => import('./home/home.ts')).then(
    ({ HomePage }) => new HomePage(() => void loadShell().catch(() => undefined)),
    (error: unknown) => {
      home = null;
      throw error;
    },
  ));

// A bookmark of a page that has moved: the bar names the page that opens (Router.arrived).
router.arrived();
const address = (): Route => parseRoute(location.hash);

// The page on its way (boot-frame.ts): on the screen from here until the page itself stands. Under the home page there
// is none: that one says itself that a page is coming.
const chunks = new LoadCount(readSizes(document));
const frame = new BootFrame(document, SECTIONS, (hash) => router.link(hash, 'menu'), phoneLayout);
const tellProgress = (): void => {
  if (frame.shown) frame.progress(chunks.share(address().section));
};
const stopWatching = watchChunks(document.head, chunks, tellProgress);

/**
 * The route's name and text, as soon as their chunks are here. A page without them opens all the same. An address of no
 * page (lacksPage) gets no text of another one: the frame keeps the section's name until the shell's card says so.
 */
async function textFirst(route: Route): Promise<void> {
  const entry = sectionEntry(route);
  if (entry.id !== route.section) return;
  try {
    const [text, catalogue] = await Promise.all([entry.text?.(route) ?? null, entry.catalogue().catch(() => null)]);
    if (catalogue && lacksPage(catalogue, route)) return;
    if (entry.text) return frame.text(route, text);
    const item = catalogue?.items().find((one) => one.id === catalogue.locate(route)?.item);
    if (item) frame.text(route, { title: item.title() });
  } catch (error) {
    console.error(error);
  }
}

/** The address the frame shows, and the wait for its text. */
let framed: { hash: string; text: Promise<void> } | null = null;

/** Draws the frame of the address, unless it stands already, and settles once its text is on this machine. */
function drawFrame(): Promise<void> {
  if (framed && framed.hash === location.hash && frame.shown) return framed.text;
  const route = address();
  chunks.restart();
  frame.draw(route);
  // What comes next waits only while the text is on the line, not while its chunks run.
  framed = { hash: location.hash, text: route.section === 'home' ? Promise.resolve() : Promise.race([chunks.quiet(), textFirst(route)]) };
  return framed.text;
}
const watching = new AbortController();
window.addEventListener('hashchange', () => void (frame.shown && drawFrame()), watching);
window.addEventListener('resize', () => frame.resized(), watching);

let covered = false;
// The home page stays until the address names a page; the shell and that page's section come then (boot.ts).
const { made, home: beganHome } = await begin({
  route: address,
  changed: () => new Promise((done) => window.addEventListener('hashchange', done, { once: true })),
  home: async () => {
    void drawFrame();
    const page = await loadHome();
    return {
      show: (on) => {
        page.show(on);
        covered = on;
        if (on) frame.remove();
      },
      leaving: () => {
        // «All engines: 132»: the shell is not here to open the table, so the history entry says it has one.
        if (page.opensTable(location.hash)) router.cover('page');
        page.leaving();
      },
    };
  },
  sectionOf: (route) => sectionEntry(route).id,
  load: async (route) => {
    const entry = sectionEntry(route);
    // The text first and alone: side by side with Three.js it would share the line with it and come with it.
    if (!covered) await drawFrame();
    // The visitor has gone to another section meanwhile (begin asks for that one): this one is left where it is.
    const now = address();
    if (now.section !== 'home' && sectionEntry(now).id !== entry.id) throw new Error('left');
    const shellReady = loadShell();
    // The shell walks the catalogue as soon as it stands, and by it tells the address of a page there is from a mistyped
    // one (Shell.start). A page without it opens all the same.
    const catalogue = entry.catalogue().catch(() => null);
    // The dev server adds a module's styles as it runs: there the section waits for the shell's, so that its own win (CLAUDE.md).
    return Promise.all([shellReady, import.meta.env.DEV ? shellReady.then(() => entry.load(route)) : entry.load(route), catalogue]);
  },
  retry: (gone) => {
    frame.stop();
    framed = null;
    return bootNotice(gone);
  },
});
stopWatching();
watching.abort();
const [{ Shell }, first, catalogue] = made;
const shell = new Shell(document.getElementById('app')!, SECTIONS, loadHome);
shell.start(first, catalogue);
frame.remove();
// The home page the visit began on gives way to the page, unless the visitor has gone back to it meanwhile.
if (beganHome && address().section !== 'home') beganHome.show(false);

// Handy for manual checks in the browser console, and what the snapshots of the pages hold still with. A feature that
// loads on first use is null until then; loadAll() brings every one, as the pages had them before they were lazy.
declare global {
  interface Window {
    __engine: {
      drive: Drive;
      stage: Stage;
      readonly designer: DesignerPage | null;
      systems: SystemsView;
      readonly dyno: DynoPanel | null;
      readonly sump: SumpPage | null;
      readonly cylinder: CylinderPage | null;
      /** The gearbox page while it is shown: the manual pages' section, the automatic's, the CVT's or the dual-clutch box's (pages.ts). */
      readonly gearbox: GearboxSection | AutomaticSection | CvtSection | DctSection | null;
      freeze: (options: FreezeOptions | null) => void;
      loadAll: () => Promise<void>;
    };
  }
}
// The first section shown is the one these reach into; the engines' own features are there only when it is theirs.
const engines = first as EnginesSection;
// A section without an engine first (#/suspensions) has none to hand over: window.__engine is there from the engine and
// gearbox pages, which both run the one Drive.
if (first.id === 'engines' || first.id === 'gearboxes') window.__engine = {
  get drive() {
    return first.id === 'engines' ? engines.drive : ((first as GearboxPages).drive as Drive);
  },
  stage: shell.stage,
  get designer() {
    return engines.designer?.page ?? null;
  },
  get systems() {
    return engines.features.systems;
  },
  get dyno() {
    return engines.features?.dyno ?? null;
  },
  get sump() {
    return engines.sump?.page ?? null;
  },
  get cylinder() {
    return engines.cylinder?.page ?? null;
  },
  get gearbox() {
    const shown = shell.section;
    return shown?.id === 'gearboxes' ? ((shown as GearboxPages).page as GearboxSection | AutomaticSection | CvtSection | null) : null;
  },
  freeze: (options) => shell.freeze(options),
  loadAll: () => (first.id === 'engines' ? engines.loadAll() : Promise.resolve()),
};
