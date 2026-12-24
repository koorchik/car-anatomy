// The chosen car across the sections. A visitor who looks at a car, or came from one (`car=`), keeps it: the menu's items
// and tabs lead to this car's own page of a section, not to the page the section opens with. Which page that is says
// drillTarget (src/vehicle/car-systems.ts), the same that the overview's chips and cards follow, so the menu and the
// overview cannot differ. A page of a section that names something itself (an engine's oil page beside its article) goes
// first: MenuPage.at in the registry. Pure, but it reads the car records, so the shell alone imports it and hands it to its
// menu: the home page, which comes with the loader, has no chosen car and must not wait for them (bundle-report.ts).

import { CARS } from '../data/cars.ts';
import { OVERVIEW_CARS } from '../ui/car/overview-cars.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { drillTarget, type CarSystem, type PageShown } from '../vehicle/car-systems.ts';
import type { CarPages } from './menu-model.ts';
import { pageHasCar, type SectionEntry } from './registry.ts';
import { formatRoute, parseRoute, type Route, type SectionId } from './routes.ts';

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
  if (section === 'engines' && car.engine.startsWith('design:')) return null;
  // The cylinder is no system of the overview, so drillTarget does not know its page: it is the car's engine again.
  if (section === 'engines' && key === 'cylinder') return formatRoute({ section, page: 'cylinder', path: car.engine.split('/'), query: { car: car.id } });
  const system = SYSTEM_OF_PAGE[`${section}/${key}`];
  if (!system) return null;
  const shown: PageShown = (id, page, of) => {
    const entry = sections.find((s) => s.id === id);
    return !!entry?.pages?.length && (entry.openPages === undefined || entry.openPages.includes(page)) && (of === undefined || pageHasCar(id, page, of));
  };
  const target = drillTarget(car, system, shown);
  return target?.section === section ? formatRoute({ ...target, section }) : null;
}

/** An address of another section with the car in `car=`; the car's own section says its car itself. */
function withCar(hash: string, car: CarRecord): string {
  const target = parseRoute(hash);
  return target.section === 'car' ? hash : formatRoute({ ...target, query: { ...target.query, car: car.id } });
}

/**
 * The pages of the route's chosen car, for the menu (menuItems); null when the visitor has no car with them. A page with
 * nothing of this car opens as it always does, and still takes the car along: from the overview, whose address has no
 * `car=` for the router to keep, the way back and every section after it would lose the car.
 */
export const chosenCarPages: CarPages = (route, sections) => {
  const car = chosenCar(route);
  return car && ((section, page) => ({ own: carPageHref(car, section, page.key, sections), other: withCar(page.href, car) }));
};
