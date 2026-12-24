// Where the tyres section leads on the rest of the site. The stopping distance is a page of the brakes: no second one is
// built here, and the link is there only once that page is. The timed laps are linked the same way from the car builder.

import { BRAKE_PAGE_CAR } from '../../data/brake-links.ts';
import type { SectionEntry } from '../../shell/registry.ts';
import { SECTIONS } from '../../shell/registry.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { CompareState } from './state.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** `#/brakes/stop` for the car on the first lane's tyres and on this road; null while no such page is registered. */
export function stopHref(state: CompareState, sections: readonly SectionEntry[] = SECTIONS): string | null {
  const page = sections.find((entry) => entry.id === 'brakes')?.pages?.find((p) => p.key === 'stop');
  if (!page) return null;
  const query = new URLSearchParams({ t: state.types[0]!, g: state.surface, c: state.car });
  return `${page.href}${page.href.includes('?') ? '&' : '?'}${query}`;
}

/** The lanes of the stopping distance (src/ui/brakes/stop/comparison.ts), whose code stays out of this section's chunk. */
const STOP_LANES = 4;

/**
 * The stopping distance of the types the comparison shows, not of four cars on one of them: the same car in every lane,
 * each on its own type. Where the types do not differ, and for a car without a record of its brakes, it is stopHref.
 */
export function stopOfTypesHref(state: CompareState, sections: readonly SectionEntry[] = SECTIONS): string | null {
  const href = stopHref(state, sections);
  if (href === null || state.differ !== 'type' || !Object.values(BRAKE_PAGE_CAR).includes(state.car)) return href;
  return href.replace(/c=[^&]*$/, `c=${state.types.slice(0, STOP_LANES).map((type) => `${state.car}.${type}`).join()}`);
}

/** `#/tyres/attack` for a car on tyres of this type; null while no such page is registered. */
export function attackHref(type: TyreId, car: BodyCarId, sections: readonly SectionEntry[] = SECTIONS): string | null {
  const page = sections.find((entry) => entry.id === 'tyres')?.pages?.find((p) => p.key === 'attack');
  if (!page) return null;
  return `${page.href}${page.href.includes('?') ? '&' : '?'}${new URLSearchParams({ t: type, c: car })}`;
}
