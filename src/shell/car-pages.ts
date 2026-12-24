// The chosen car across the sections. A visitor who looks at a car, or came from one (`car=`), keeps it: the menu's items
// and tabs lead to this car's own page of a section, not to the page the section opens with. Which page that is says
// drillTarget (src/vehicle/car-systems.ts), the same that the overview's chips and cards follow, so the menu and the
// overview cannot differ. A page of a section that names something itself (an engine's oil page beside its article) goes
// first: MenuPage.at in the registry. Pure. The shell alone imports it and hands it to its menu: the home page, which comes
// with the loader, has no chosen car. It holds what the links need of every car instead of the records, which would come
// with the main chunk (load-registry.test.ts).

import { OVERVIEW_LINKS } from '../ui/car/overview-cars.ts';
import { drillTarget, type CarLink, type CarSystem, type PageShown } from '../vehicle/car-systems.ts';
import type { CarPages } from './menu-model.ts';
import { pageHasCar } from './page-cars.ts';
import type { SectionEntry } from './registry.ts';
import { formatRoute, parseRoute, type Route, type SectionId } from './routes.ts';

/**
 * The cars an address can name and the overview does not show, copied from their records (src/data/cars/<id>.ts):
 * tests/car-systems.test.ts compares them line by line. An engine of the designer alone is its prefix, without its long
 * code: it has no page to lead to.
 */
export const OTHER_LINKS: readonly CarLink[] = [
  { id: 'audi-q5-8r', engine: 'i4/audi-20-tfsi-155', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'audi-q5-fy', engine: 'i4/audi-20-tfsi-195', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'bmw-m3-e46', engine: 'i6/bmw-m3-e46-s54', gearbox: 'manual-rwd/bmw-m3-e46', suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'chevrolet-camaro-ss-gen6', engine: 'v8-cross/camaro-ss-lt1', gearbox: null, suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'chevrolet-corvette-z06-c8', engine: 'v8-flat/corvette-z06-c8-lt6', gearbox: null, suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'ford-focus-rs-mk3', engine: 'i4/focus-rs-mk3-ecoboost-23', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'luaz-969m', engine: 'design:', gearbox: 'manual-transaxle/luaz-969m', suspension: null, drive: 'awd', tyre: { id: 'classic' } },
  { id: 'porsche-911-carrera-4-992', engine: 'b6/porsche-992-carrera-3-0', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'porsche-911-gt3-991-2', engine: 'b6', gearbox: null, suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'porsche-cayman-s-981', engine: 'b6/porsche-cayman-981-3-4', gearbox: null, suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'porsche-macan-95b', engine: 'i4/porsche-macan-20', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'subaru-forester-sj', engine: 'b4/subaru-fb25', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'toyota-gr-supra-a90', engine: 'i6/toyota-supra-b58', gearbox: null, suspension: null, drive: 'rwd', tyre: { id: 'street' } },
  { id: 'toyota-gr-yaris', engine: 'i3', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'street' } },
  { id: 'toyota-land-cruiser-100', engine: 'i6d/toyota-1hd-fte', gearbox: null, suspension: null, drive: 'awd', tyre: { id: 'classic' } },
  { id: 'toyota-prius-xw30', engine: 'i4/prius-2zr-fxe', gearbox: 'power-split', suspension: null, drive: 'fwd', tyre: { id: 'street' } },
];

const LINKS: ReadonlyMap<string, CarLink> = new Map([...OVERVIEW_LINKS, ...OTHER_LINKS].map((car) => [car.id, car]));

/** The car the visitor has with them: the one they came from, or the one the overview shows; none on the builder. */
export function chosenCar(route: Route): CarLink | null {
  if (route.section === 'home') return null;
  if (route.section !== 'car') return LINKS.get(route.query.car ?? '') ?? null;
  // An address without a car, or with one the overview does not have, opens the first: nobody chose it.
  const shown = route.page === 'overview' ? route.path[0] : undefined;
  return OVERVIEW_LINKS.find((car) => car.id === shown) ?? null;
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
export function carPageHref(car: CarLink, section: SectionId, key: string, sections: readonly SectionEntry[]): string | null {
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
function withCar(hash: string, car: CarLink): string {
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
