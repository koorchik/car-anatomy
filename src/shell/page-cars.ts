// Which page of a section shows which car. Apart from the list of sections (registry.ts), which passes it on: the shell's
// menu asks it too (car-pages.ts), and must not pull that list, the loader's, into the shell's chunk.

import { suspensionCarLink } from '../data/suspension-links.ts';
import { BRAKE_PAGE_OF_CAR, layoutPathOf } from '../vehicle/car-systems.ts';
import type { SectionId } from './routes.ts';
import { isBodyCarId } from '../data/ids.ts';

/**
 * Whether a page of a section shows this car among its own: a suspension page lists its real cars (suspension-links.ts),
 * the page of a layout the car it stands on (stage V7a) and its variants (stage W7), and so does a brakes' page (stage B7c).
 */
export function pageHasCar(section: SectionId, page: string, car: string): boolean {
  if (section === 'drivetrains') return isBodyCarId(car) && layoutPathOf(car)?.[0] === page;
  if (section === 'brakes') return isBodyCarId(car) && BRAKE_PAGE_OF_CAR[car] === page;
  return section !== 'suspensions' || suspensionCarLink(page, car) !== undefined;
}
