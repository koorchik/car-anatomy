// The pages the overview of a car may lead to, by the registry: what its article, its cards and its first text
// (first-text.ts) link.

import { pageHasCar, pageShown } from '../../shell/registry.ts';
import type { PageShown } from '../../vehicle/car-systems.ts';
import { pageIndex, type PageIndex } from '../../vehicle/links.ts';

/** Whether a page is open, and shows the car. */
export const shown: PageShown = (section, page, car) => pageShown(section, page) && (car === undefined || pageHasCar(section, page, car));
/** The same for the links of a car's article. */
export const PAGES: PageIndex = pageIndex({
  engines: () => true,
  sump: () => true,
  gearboxes: (target) => pageShown('gearboxes', target.split('/')[0]!),
  drivetrains: (target) => pageShown('drivetrains', target),
  suspensions: (target) => pageShown('suspensions', target),
  brakes: (target) => pageShown('brakes', target),
}, { suspensions: (target, carId) => pageHasCar('suspensions', target, carId) });
