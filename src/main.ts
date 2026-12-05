// The loader: the fonts, the table of addresses and the list of sections, nothing else. It reads the address and
// fetches the shell (the main chunk: Three.js, the stage, the skeleton) and the section of that address at the same
// time, so a page costs one round trip more than the loader and not two.

import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource/fira-sans-extra-condensed/600.css';
import '@fontsource/fira-sans-extra-condensed/700.css';
import '@fontsource/fira-sans-extra-condensed/800.css';
import './shell/base.css';
import type { Drive } from './audio/drive.ts';
import type { Stage } from './scene/stage.ts';
import type { FreezeOptions } from './shell/freeze.ts';
import { SECTIONS, sectionEntry } from './shell/registry.ts';
import { parseRoute } from './shell/routes.ts';
import type { DesignerPage } from './ui/designer/designer-page.ts';
import type { DynoPanel } from './ui/dyno/dyno-panel.ts';
import type { EnginesSection } from './ui/engines/section.ts';
import type { AutomaticSection } from './ui/gearboxes/automatic/section.ts';
import type { CvtSection } from './ui/gearboxes/cvt/section.ts';
import type { DctSection } from './ui/gearboxes/dct/section.ts';
import type { GearboxPages } from './ui/gearboxes/pages.ts';
import type { GearboxSection } from './ui/gearboxes/section.ts';
import type { SumpPage } from './ui/sump/sump-page.ts';
import type { SystemsView } from './ui/systems-view.ts';

// A deploy replaces every chunk, so a tab opened before it asks for files that are gone. It reloads once to get the new
// build, at the same address; a second failure within a minute is left to the console, so a missing file never loops.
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

const route = parseRoute(location.hash);
const shellCode = import('./shell/app.ts');
// The dev server adds a module's styles as it runs: there the section waits for the shell's, so that its own win (CLAUDE.md).
const [{ Shell }, first] = await Promise.all([shellCode, import.meta.env.DEV ? shellCode.then(() => sectionEntry(route).load(route)) : sectionEntry(route).load(route)]);
const shell = new Shell(document.getElementById('app')!, SECTIONS);
shell.start(first);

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
  get gearbox() {
    const shown = shell.section;
    return shown?.id === 'gearboxes' ? ((shown as GearboxPages).page as GearboxSection | AutomaticSection | CvtSection | null) : null;
  },
  freeze: (options) => shell.freeze(options),
  loadAll: () => (first.id === 'engines' ? engines.loadAll() : Promise.resolve()),
};
