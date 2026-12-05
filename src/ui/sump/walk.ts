// The oil page's own list, which the shell's ItemNav and ← → walk on it (the plan of one layout: the oil on track is a
// tool page of the engines, whose neighbours are its engines in their cars, not the catalogue's layouts). The same
// list and names as the page's selector; an engine outside it (another catalogue engine, a design) stands before the
// first, so → goes to the first car and ← to the last. Pure, so the tests walk it in Node.

import { engineFacts } from '../../data/engines.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { formatRoute } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import { carEngineName } from './car-name.ts';

/** What the selector and ItemNav call a car of the list: the car and its engine in one. */
export const sumpCarTitle = (engineId: string, carName: string): string => carEngineName(carName, engineFacts(engineId)?.name ?? engineId);

/** The page of a car of the list: its engine's address, with none of the choices, as the selector opens it. */
const sumpHref = (engineId: string): string => formatRoute({ section: 'engines', page: 'sump', path: engineId.split('/'), query: {} });

/** The neighbours of the engine `engineId` (a design's key or any other id is outside the list). */
export function sumpWalk(engineId: string | null): { prev: WalkLink; next: WalkLink } {
  const n = SUMP_CARS.length;
  const at = SUMP_CARS.findIndex((c) => c.engineId === engineId);
  const link = (i: number): WalkLink => {
    const car = SUMP_CARS[(i + n) % n]!;
    return { href: sumpHref(car.engineId), title: sumpCarTitle(car.engineId, car.vehicle.name) };
  };
  return at < 0 ? { prev: link(n - 1), next: link(0) } : { prev: link(at - 1), next: link(at + 1) };
}
