// The loader: the fonts, the table of addresses and the list of sections, nothing else. It reads the address and
// fetches the shell (the main chunk: Three.js, the stage, the skeleton) and the section of that address at the same
// time, so a page costs one round trip more than the loader and not two. The empty address is the home page, which
// needs no shell: it comes alone, and the shell starts coming only when a link of it is about to be followed.

import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-sans-extra-condensed/600.css';
import '@fontsource/fira-sans-extra-condensed/700.css';
import '@fontsource/fira-sans-extra-condensed/800.css';
import './shell/base.css';
import type { Drive } from './audio/drive.ts';
import type { Stage } from './scene/stage.ts';
import type { HomePage } from './home/home.ts';
import { withDictionaries } from './i18n/dictionaries.ts';
import { begin, bootNotice } from './shell/boot.ts';
import type { FreezeOptions } from './shell/freeze.ts';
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

// A deploy replaces every chunk, so a tab opened before it asks for files that are gone. It reloads once to get the new
// build, at the same address; a second failure within a minute is left to whoever asked for the file, which says
// that it did not come (boot.ts, LoadingControl), so a missing file never loops.
const RELOADED_AT = 'chunk-reload';
window.addEventListener('vite:preloadError', () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < 60_000) return;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return;
  }
  location.reload();
});

// A failed download may work on the next try, so neither chunk is kept once it has failed.
let shellCode: Promise<typeof import('./shell/app.ts')> | null = null;
const loadShell = (): Promise<typeof import('./shell/app.ts')> =>
  (shellCode ??= import('./shell/app.ts').catch((error: unknown) => {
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

const address = (): Route => parseRoute(location.hash);
// The home page stays until the address names a page; the shell and that page's section come then (boot.ts).
const { made, home: beganHome } = await begin({
  route: address,
  changed: () => new Promise((done) => window.addEventListener('hashchange', done, { once: true })),
  home: async () => {
    const page = await loadHome();
    return {
      show: (on) => page.show(on),
      leaving: () => {
        // «All engines: 132»: the shell is not here to open the table, so the history entry says it has one.
        if (page.opensTable(location.hash)) router.cover('page');
        page.leaving();
      },
    };
  },
  sectionOf: (route) => sectionEntry(route).id,
  load: (route) => {
    const shellReady = loadShell();
    const entry = sectionEntry(route);
    // The dev server adds a module's styles as it runs: there the section waits for the shell's, so that its own win (CLAUDE.md).
    const styled = import.meta.env.DEV ? shellReady : Promise.resolve();
    // The catalogue tells an address of a page there is from a mistyped one (Shell.start); without it the section decides.
    return Promise.all([shellReady, styled.then(() => entry.load(route)), styled.then(() => entry.catalogue()).catch(() => null)]);
  },
  retry: bootNotice,
});
const [{ Shell }, first, catalogue] = made;
const shell = new Shell(document.getElementById('app')!, SECTIONS, loadHome);
shell.start(first, catalogue);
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
