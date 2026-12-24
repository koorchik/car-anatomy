// The addresses of the brakes section's catalogue pages, #/brakes/<type>?s=<scene>. Pure and light: the catalogue of the
// section, the links of other sections and the page itself read it.

import { OPEN_BRAKE_PAGES, type BrakePageId } from '../../data/brake-links.ts';
import { addressOf, type Route } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

/** The page of #/brakes itself. */
export const FIRST_BRAKES: BrakePageId = OPEN_BRAKE_PAGES[0]!;

export const brakesHref = (id: BrakePageId): string => addressOf({ section: 'brakes', page: 'catalogue', path: [id], query: {} });

export const brakesOpen = (id: string): id is BrakePageId => oneOf(OPEN_BRAKE_PAGES, id) !== null;

/** The page an address asks for: the first with none in it, null for a type nobody knows or whose page is still to come. */
export function brakesOfRoute(route: Pick<Route, 'path'>): BrakePageId | null {
  const id = route.path[0];
  if (id === undefined) return FIRST_BRAKES;
  return brakesOpen(id) ? id : null;
}
