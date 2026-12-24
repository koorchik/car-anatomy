// What the gearbox section needs before it can show an address. The loader (src/main.ts) carries this, so it holds
// nothing but the list of pages a visitor can open and the chunk to fetch.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section } from '../../shell/section.ts';
import type { GearboxPageId } from '../../data/ids.ts';
import { ownPage, ownPagesOf, type OwnPageId } from './own-pages.ts';

/** A page of the gearbox section a visitor can open. */
export type ShownGearboxPageId = GearboxPageId | OwnPageId;

/**
 * The gearbox pages built so far, by the id in `#/gearboxes/<page>` (every variant of a page shown is shown too, at
 * `#/gearboxes/<page>/<variant>`): the first is where the menu leads. A page's data
 * may exist before its page does (src/data/gearboxes.ts); it joins this list with the stage that shows it. The manual
 * pages first, then the pages with a section of their own that the gearbox section shows (own-pages.ts).
 */
export const GEARBOX_PAGES_SHOWN: readonly ShownGearboxPageId[] = ['manual-rwd', 'manual-transaxle', ...ownPagesOf('gearboxes').map((p) => p.id)];

/**
 * The engines' dictionary too: the page runs the car's engine from the engine catalogue, which brings its words. A
 * designer address (#/gearboxes/designer) fetches the designer's chunk alongside, so its first view is the designer;
 * the manual pages' section asks for that chunk again should it fail to come.
 */
export async function loadGearboxes(route: Route): Promise<Section> {
  const designer = route.page === 'designer' ? withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-designer', 'gearbox-dct', 'gearbox-sequential', 'engine-records', 'gearbox-records', 'driving', 'car-common'], () => import('../gearbox-designer/page.ts')) : null;
  const [{ GearboxPages }] = await Promise.all([withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'engine-records', 'gearbox-records', 'driving'], () => import('./pages.ts')), designer?.catch(() => null)]);
  return new GearboxPages();
}

/** What the route's page says before its 3D is here (SectionEntry.text). */
export async function gearboxText(route: Route): Promise<FirstText | null> {
  if (route.page !== 'catalogue') return null;
  const own = ownPage('gearboxes', route.path[0] ?? '');
  if (own) return own.text(route);
  return withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'engine-records', 'gearbox-records'], () => import('./first-text.ts')).then((m) => m.firstText(route));
}
