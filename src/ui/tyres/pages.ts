// Where the tyres section leads on the rest of the site. The stopping distance is a page of the brakes: no second one is
// built here, and the link is there only once that page is. The timed laps are linked the same way from the car builder.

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

/** `#/tyres/attack` for a car on tyres of this type; null while no such page is registered. */
export function attackHref(type: TyreId, car: BodyCarId, sections: readonly SectionEntry[] = SECTIONS): string | null {
  const page = sections.find((entry) => entry.id === 'tyres')?.pages?.find((p) => p.key === 'attack');
  if (!page) return null;
  return `${page.href}${page.href.includes('?') ? '&' : '?'}${new URLSearchParams({ t: type, c: car })}`;
}
