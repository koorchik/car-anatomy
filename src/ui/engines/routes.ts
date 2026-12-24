// What the engines section reads from a route. Pure, so tests can check that every address opens what it did before
// the router.

import type { LayerId } from '../../scene/systems/styles.ts';
import { addressOf, type Route, type QueryTo, sectionQuery } from '../../shell/routes.ts';
import { codeObject } from '../../shared/base64url.ts';

export type EnginesPage = 'catalogue' | 'designer' | 'sump' | 'cylinder';

/** The section's tool pages: they show no dyno and no layers, and their addresses say nothing of them. */
const TOOL_PAGES: readonly string[] = ['sump', 'cylinder'] satisfies EnginesPage[];

/** The engine the catalogue opens without an id, and where the menu's engines item leads. */
export const DEFAULT_ENGINE = 'v8-cross';

/** The engines page a route opens. Other sections and unknown addresses still show the catalogue, as they always did. */
export function enginesPage(route: Route): EnginesPage {
  if (route.section !== 'engines') return 'catalogue';
  return route.page === 'designer' || route.page === 'sump' || route.page === 'cylinder' ? route.page : 'catalogue';
}

export const isToolPage = (route: Route): boolean => TOOL_PAGES.includes(enginesPage(route));

/** The systems layers in the order of their keys, 4 to 7, as `l=` lists them. */
export const LAYER_IDS: readonly LayerId[] = ['oil', 'coolant', 'fuel', 'air'];

/** The layers an address asks for (`l=oil,coolant`), in the order of their keys; null when it does not say. */
export function routeLayers(route: Route): LayerId[] | null {
  const asked = route.query.l;
  if (asked === undefined) return null;
  const words = asked.split(',');
  return LAYER_IDS.filter((id) => words.includes(id));
}

/** The word of `l=` for the inertia forces' arrows, which lie over the engine beside the systems' layers. */
const FORCES = 'forces';

/** Whether an address asks for the arrows of the inertia forces (`l=forces`); null when it does not say what is on. */
export function routeForces(route: Route): boolean | null {
  return route.query.l === undefined ? null : route.query.l.split(',').includes(FORCES);
}

/** The keys that say what the catalogue and the designer show on top of the engine: the dyno, the layers, the forces. */
export function featureQuery(dyno: boolean, layers: readonly LayerId[], forces = false): Pick<QueryTo<'engines'>, 'm' | 'l'> {
  const shown = [...LAYER_IDS.filter((id) => layers.includes(id)), ...(forces ? [FORCES] : [])];
  return { m: dyno ? 'dyno' : null, l: shown.length ? shown.join(',') : null };
}

/** Those keys of a route as they stand, for a page that rewrites its own address and keeps them (the designer). */
export function keptFeatures(route: Route): Pick<QueryTo<'engines'>, 'm' | 'l'> {
  const { m = null, l = null } = sectionQuery('engines', route.query);
  return { m, l };
}

/** The engine a catalogue address asks for, `page` or `page/variant`. Undefined leaves the choice to the page. */
export function catalogueEngineId(route: Route): string | undefined {
  if (route.section !== 'engines' || route.page !== 'catalogue' || !route.path.length) return undefined;
  return route.path.slice(0, 2).join('/');
}

/** The rotary engines' pages: their oil runs in no sump the oil page could show (tests/shell-menu.test.ts holds the list to the catalogue). */
const NO_SUMP: readonly string[] = ['r2', 'r4'];

/** The engine a page of the section shows, by its catalogue id, as its address says; null when it names none (a design's code). */
function engineOfRoute(route: Route): string | null {
  if (route.section !== 'engines') return null;
  const path = route.page === 'designer' ? (route.path[0] === 'from' ? route.path.slice(1) : []) : route.path[0] === 'design' ? [] : route.path;
  return path.length ? path.slice(0, 2).join('/') : null;
}

const engineHash = (page: EnginesPage, path: string): string => addressOf({ section: 'engines', page, path: path.split('/'), query: {} });

/** Where the menu's tabs lead from an engine's page: the same engine on the section's other pages (MenuPage.at). */
export function engineCatalogueAt(route: Route): string | null {
  const id = enginesPage(route) === 'catalogue' ? null : engineOfRoute(route);
  return id && engineHash('catalogue', id);
}

export function sumpAt(route: Route): string | null {
  // An engine of the designer goes with its code, as the designer's own link to the oil page takes it.
  if (route.section === 'engines' && route.page === 'designer' && route.path[0] && route.path[0] !== 'from') {
    return codeObject(route.path[0])?.layout === 'rotary' ? null : engineHash('sump', `design/${route.path[0]}`);
  }
  const id = engineOfRoute(route);
  return id && !NO_SUMP.includes(id.split('/')[0]!) ? engineHash('sump', id) : null;
}

/** The cylinder's page says itself why it does not show a diesel or a rotary engine. */
export function cylinderAt(route: Route): string | null {
  const id = engineOfRoute(route);
  return id && engineHash('cylinder', id);
}
