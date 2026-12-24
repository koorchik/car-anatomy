// The layout pages of the drivetrains section a visitor can open (`#/drivetrains/<layout>[/<car>]`, stage V5b1), a row
// a page: its article with the English it needs. Everything else a page shows it takes from the section's registry
// (src/data/drive-layouts.ts), which also says what scenes it has; a stage that makes a page names it in open-layouts.ts,
// adds its row here and turns its scenes on there. Pure and light: the catalogue reads it.

import { LAYOUT_PAGES, layoutPage, type DriveLayoutId, type DriveLayoutPage, type LayoutArticle } from '../../data/drive-layouts.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import { OPEN_LAYOUTS, type OpenLayoutId } from './open-layouts.ts';
import type { BodyCarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';

export interface LayoutPageRow {
  /** The page's article, fetched after its English. */
  article(): Promise<LayoutArticle>;
}

export const LAYOUT_ROWS: Readonly<Record<OpenLayoutId, LayoutPageRow>> = {
  fwd: { article: () => withDictionaries(['drivetrains-fwd'], () => import('../../data/drive-layouts/fwd.ts')).then((m) => m.FWD_ARTICLE) },
  fr: { article: () => withDictionaries(['drivetrains-fr'], () => import('../../data/drive-layouts/fr.ts')).then((m) => m.FR_ARTICLE) },
  mr: { article: () => withDictionaries(['drivetrains-mr'], () => import('../../data/drive-layouts/mr.ts')).then((m) => m.MR_ARTICLE) },
  rr: { article: () => withDictionaries(['drivetrains-rr'], () => import('../../data/drive-layouts/rr.ts')).then((m) => m.RR_ARTICLE) },
  'part-time': { article: () => withDictionaries(['drivetrains-part-time'], () => import('../../data/drive-layouts/part-time.ts')).then((m) => m.PART_TIME_ARTICLE) },
  'full-time': { article: () => withDictionaries(['drivetrains-full-time'], () => import('../../data/drive-layouts/full-time.ts')).then((m) => m.FULL_TIME_ARTICLE) },
  'centre-lsd': { article: () => withDictionaries(['drivetrains-centre-lsd'], () => import('../../data/drive-layouts/centre-lsd.ts')).then((m) => m.CENTRE_LSD_ARTICLE) },
  'hang-on': { article: () => withDictionaries(['drivetrains-hang-on'], () => import('../../data/drive-layouts/hang-on.ts')).then((m) => m.HANG_ON_ARTICLE) },
  'hang-on-rear': { article: () => withDictionaries(['drivetrains-hang-on-rear'], () => import('../../data/drive-layouts/hang-on-rear.ts')).then((m) => m.HANG_ON_REAR_ARTICLE) },
  vectoring: { article: () => withDictionaries(['drivetrains-vectoring'], () => import('../../data/drive-layouts/vectoring.ts')).then((m) => m.VECTORING_ARTICLE) },
  electric: { article: () => withDictionaries(['drivetrains-electric'], () => import('../../data/drive-layouts/electric.ts')).then((m) => m.ELECTRIC_ARTICLE) },
};

export const layoutOpen = (id: string): id is OpenLayoutId => OPEN_LAYOUTS.some((open) => open === id);

/** The address of a layout's page; a car other than its own stands after it. */
export const layoutHref = (id: DriveLayoutId, car?: BodyCarId): string =>
  formatRoute({ section: 'drivetrains', page: 'catalogue', path: car && car !== layoutPage(id)!.car ? [id, car] : [id], query: {} });

/** The page of two cars beside each other (stage W6); with a scene, the two of them on the move (stage W8). */
export const pairHref = (a: BodyCarId, b: BodyCarId, scene?: 'launch' | 'corner'): string => formatRoute({ section: 'drivetrains', page: 'pair', path: [a, b], query: scene ? { s: scene } : {} });

/** The page and the car an address asks for: a layout nobody knows or whose page is still to come gives null, a car the page has not its own. */
export function layoutOfRoute(route: Route, pages: readonly DriveLayoutPage[] = LAYOUT_PAGES): { id: OpenLayoutId; car: BodyCarId } | null {
  const id = route.path[0] ?? '';
  const page = pages.find((p) => p.id === id);
  if (!page || !layoutOpen(id)) return null;
  return { id, car: oneOf(page.variants, route.path[1]) ?? page.car };
}
