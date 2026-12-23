// The chosen car across the sections. A visitor who looks at a car, or came from one (`car=`), keeps it: the menu's items
// and tabs lead to this car's own page of a section, not to the page the section opens with. Which page that is says
// drillTarget (src/vehicle/car-systems.ts), the same that the overview's chips and cards follow, so the menu and the
// overview cannot differ. A page of a section that names something itself (an engine's oil page beside its article) goes
// first: MenuPage.at in the registry. Pure and in the shell's chunk: car records and ids, no section's data.

import { CARS } from '../data/cars.ts';
import { suspensionCarLink } from '../data/suspension-links.ts';
import { OVERVIEW_CARS } from '../ui/car/overview-cars.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { drillTarget, LAYOUT_PAGE_OF_CAR, type CarSystem, type PageShown } from '../vehicle/car-systems.ts';
import type { SectionEntry } from './registry.ts';
import { formatRoute, type Route, type SectionId } from './routes.ts';

/**
 * Whether a page of a section shows this car among its own: a suspension page lists its real cars (suspension-links.ts),
 * the page of a layout the car it stands on (stage V7a).
 */
export function pageHasCar(section: SectionId, page: string, car: string): boolean {
  if (section === 'drivetrains') return LAYOUT_PAGE_OF_CAR[car] === page;
  return section !== 'suspensions' || suspensionCarLink(page, car) !== undefined;
}

/** The car the visitor has with them: the one they came from, or the one the overview shows; none on the builder. */
export function chosenCar(route: Route): CarRecord | null {
  if (route.section === 'home') return null;
  if (route.section !== 'car') return Object.hasOwn(CARS, route.query.car ?? '') ? CARS[route.query.car!]! : null;
  // An address without a car, or with one the overview does not have, opens the first: nobody chose it.
  const shown = route.page === 'overview' ? route.path[0] : undefined;
  return shown !== undefined && OVERVIEW_CARS.includes(shown) ? CARS[shown]! : null;
}

/** The system of the car each page of the menu is about, `<section>/<key>`; a page left out is about no part of a car. */
const SYSTEM_OF_PAGE: Readonly<Record<string, CarSystem>> = {
  'engines/catalogue': 'engine',
  'engines/sump': 'oil',
  'gearboxes/catalogue': 'gearbox',
  'drivetrains/catalogue': 'final-drive',
  'suspensions/catalogue': 'front-suspension',
  'brakes/catalogue': 'brakes',
};

/**
 * Where this car stands on a page of the menu; null when the page is about no part of it, its system leads to another
 * section, or the site has no page of it (an engine of the designer alone).
 */
export function carPageHref(car: CarRecord, section: SectionId, key: string, sections: readonly SectionEntry[]): string | null {
  const system = SYSTEM_OF_PAGE[`${section}/${key}`];
  if (!system || (section === 'engines' && car.engine.startsWith('design:'))) return null;
  const shown: PageShown = (id, page, of) => {
    const entry = sections.find((s) => s.id === id);
    return !!entry?.pages?.length && (entry.openPages === undefined || entry.openPages.includes(page)) && (of === undefined || pageHasCar(id, page, of));
  };
  const target = drillTarget(car, system, shown);
  return target?.section === section ? formatRoute({ ...target, section }) : null;
}
