// The systems of a car the overview tells apart (the whole-car plan, what the visitor sees, item 5), where each one
// leads, and which system a section's page is about, for the way back. A pure module without the DOM or three.js: the
// shell's menu reads it for 'Back to the car', the car section for its chips and cards, the routes' tests in Node.
//
// Drill-down. A system leads to the page of its section with this car (`car=`), when that page exists. Some sections
// are not built yet, so a system leads where the plan says it does until then: the steering to the front axle's
// suspension page. The wheels lead to the page of the car's own type of tyre (stage T3b). The final drive and the halfshafts (with the propshaft and the centre unit, where the car has
// them) lead to the page of the car's layout in the drivetrains section, where they stand together (stage V11a); that
// page leads on to the differential's. A car without a page of its layout falls back to the gearbox's page and the driven
// axle's suspension. The gearbox leads there too while it has no page of its own (the WRX STI's, stage V7a). The brakes
// lead to the page of the brakes section that stands on this car (stage B7c); a car without one keeps the card alone, and
// so does the body, which has no section.
//
// The way back. 'Back to the car' leads to `#/car/<car>?focus=<system>`, where the system is the one the page shown is
// about (focusForRoute). Several systems share a page (the exhaust and the engine both lead to the engine's page), so
// the overview remembers which one the visitor came from and, when the address names the page's system, brings that
// one back (returnFocus).

import type { CarRecord } from './car.ts';
import type { BodyCarId } from '../data/ids.ts';
import { keysOf } from '../shared/keys.ts';
import { oneOf } from '../shared/parse.ts';

/** What of a car's record says where its systems lead: enough for the menu, which has no records (overview-cars.ts). */
export type CarLink = Pick<CarRecord, 'id' | 'engine' | 'gearbox' | 'suspension' | 'drive'> & { tyre: Pick<CarRecord['tyre'], 'id'> };

/**
 * The car whose rear axle and propshaft the differential page shows (stage K6b): the page builds its axle from this
 * car's records, and the car's article and its layout's page link there.
 */
export const DIFFERENTIAL_PAGE_CAR = 'bmw-m3-e30';

/**
 * The drivetrains' page that has each of these cars as its own (`#/drivetrains/<page>`, src/data/drive-layouts.ts), for
 * what the shell reads before that section's data: the way there from every car, and the old addresses of the gearboxes'
 * page of the four-wheel drives (routes.ts). tests/drive-layout-pages.test.ts holds it to the registry.
 */
export const LAYOUT_PAGE_OF_CAR: Readonly<Partial<Record<BodyCarId, string>>> = {
  'civic-type-r-fk8': 'fwd',
  'bmw-m3-e30': 'fr',
  'porsche-718-cayman-gt4': 'mr',
  'porsche-911-carrera-t-992': 'rr',
  'luaz-969m': 'part-time',
  'toyota-land-cruiser-100': 'full-time',
  'subaru-wrx-sti-va': 'centre-lsd',
  'toyota-gr-yaris': 'hang-on',
  'porsche-911-carrera-4-992': 'hang-on-rear',
  'ford-focus-rs-mk3': 'vectoring',
  'tesla-model-3-lr-awd': 'electric',
};

/**
 * The brakes' page that stands on each of these cars (`#/brakes/<page>`), the other way round of BRAKE_PAGE_CAR
 * (src/data/brake-links.ts), which this core may not read. tests/car-systems.test.ts holds the two together.
 */
export const BRAKE_PAGE_OF_CAR: Readonly<Partial<Record<BodyCarId, string>>> = {
  'porsche-718-cayman-gt4': 'fixed',
  'bmw-m3-e30': 'floating',
  'luaz-969m': 'drum',
  'tesla-model-3-lr-awd': 'blended',
};

/** The pages that show one of these cars beside their own, at an address of its own: `#/drivetrains/<page>/<car>` (held to the registry like the map above). */
export const LAYOUT_PAGE_OF_VARIANT: Readonly<Partial<Record<BodyCarId, string>>> = {
  'audi-q5-8r': 'centre-lsd',
  'audi-q5-fy': 'hang-on',
  'porsche-macan-95b': 'hang-on-rear',
};

/** The car an address of the layout pages (`Route.path`) shows: the variant it names, else the page's own; undefined for an unknown page. */
export function carOfLayoutPath([page, car]: readonly string[]): BodyCarId | undefined {
  const variant = keysOf(LAYOUT_PAGE_OF_VARIANT).find((id) => id === car && LAYOUT_PAGE_OF_VARIANT[id] === page);
  return variant ?? keysOf(LAYOUT_PAGE_OF_CAR).find((id) => LAYOUT_PAGE_OF_CAR[id] === page);
}

/** The page of a car, whose id may be any text of an address: to check it first would bring the list of ids into the loader. */
export const pageIn = (table: Readonly<Partial<Record<string, string>>>, car: string): string | undefined => table[car];

/** The way to a car on the page of its layout, `Route.path` of the drivetrains' section; null for a car none shows. */
export function layoutPathOf(car: string): string[] | null {
  const own = pageIn(LAYOUT_PAGE_OF_CAR, car);
  if (own) return [own];
  const page = pageIn(LAYOUT_PAGE_OF_VARIANT, car);
  return page ? [page, car] : null;
}

export type CarSystem =
  | 'engine'
  | 'gearbox'
  | 'final-drive'
  | 'halfshafts'
  | 'front-suspension'
  | 'rear-suspension'
  | 'steering'
  | 'wheels'
  | 'brakes'
  | 'exhaust'
  | 'oil'
  | 'cooling'
  | 'fuel'
  | 'air'
  | 'body';

/** In the order of the chips under the car's name (the plan's list), the body last. */
export const CAR_SYSTEMS: readonly CarSystem[] = [
  'engine',
  'gearbox',
  'final-drive',
  'halfshafts',
  'front-suspension',
  'rear-suspension',
  'steering',
  'wheels',
  'brakes',
  'exhaust',
  'oil',
  'cooling',
  'fuel',
  'air',
  'body',
];

export const isCarSystem = (value: string | undefined | null): value is CarSystem => !!value && oneOf(CAR_SYSTEMS, value) !== null;

/** A route as the router takes it (router.ts RouteTarget), without importing the shell. */
export type SystemTarget =
  | Target<'engines', { l?: Layer }>
  | Target<'gearboxes'>
  | Target<'drivetrains'>
  | Target<'brakes'>
  | Target<'suspensions', { s?: typeof STEERING_SCENE; axle?: 'front' | 'rear' }>
  | Target<'tyres', { s: 'patch'; c: BodyCarId }>;
/** The keys some section's address takes beside the car, which the others do without. */
type OwnKey = 'l' | 's' | 'axle' | 'c';
interface Target<S extends string, Own = unknown> {
  section: S;
  page: string;
  path: string[];
  query: { car: BodyCarId } & Own & { [K in Exclude<OwnKey, keyof Own>]?: undefined };
}

/**
 * Whether a page of a section can be opened now (the shell's pageShown, by the id in its address). Given a car, whether
 * that page also lists the car among its own: a suspension page shows only its real cars, and an address with another
 * car's id opens the page's typical axle under that id; a layout's page has the cars of its row, a brakes' page the car it stands on.
 */
export type PageShown = (section: 'gearboxes' | 'drivetrains' | 'suspensions' | 'tyres' | 'brakes', page: string, car?: BodyCarId) => boolean;

/** The engines' systems layer each system of the engine bay opens (`l=`). */
type Layer = 'coolant' | 'fuel' | 'air';
const LAYER = { cooling: 'coolant', fuel: 'fuel', air: 'air' } as const satisfies Partial<Record<CarSystem, Layer>>;

/**
 * The scene of the front suspension's page the steering opens (`s=`, src/ui/suspensions/scenes.ts, stage P13). A page
 * without it opens its own first.
 */
const STEERING_SCENE = 'steering';

/** The driven axle's end; the front for an all-wheel-drive car, whose front axle the overview steers too. */
const drivenEnd = (car: Pick<CarRecord, 'drive'>): 'front' | 'rear' => (car.drive === 'rwd' ? 'rear' : 'front');

/** Whether one page of the suspensions has both of the car's axles, so that `axle=` in its address tells them apart. */
const bothAxlesOn = (car: Pick<CarRecord, 'suspension'>, page: string | undefined): boolean => !!car.suspension && car.suspension.front === page && car.suspension.rear === page;

/**
 * Where a system of this car leads: its section's page with the car in `car=`, or null when the system has no section
 * (the body), no page stands on this car (the brakes of a car without a record) or its page cannot be opened yet.
 */
export function drillTarget(car: CarLink, system: CarSystem, shown: PageShown): SystemTarget | null {
  const query = { car: car.id };
  const engine = car.engine.split('/');
  const suspension = (end: 'front' | 'rear', scene?: typeof STEERING_SCENE): SystemTarget | null => {
    const page = car.suspension?.[end];
    if (!page || !shown('suspensions', page)) return null;
    // The page with this car when it lists the car, else the layout's own page; `car=` keeps the way back either way.
    const listed = shown('suspensions', page, car.id);
    // A car with the page's layout at both ends has both axles on it (the Cayman's struts): the address says which.
    const axle = listed && bothAxlesOn(car, page) ? { axle: end } : {};
    return { section: 'suspensions', page: 'catalogue', path: listed ? [page, car.id] : [page], query: { ...(scene ? { s: scene } : {}), ...axle, ...query } };
  };
  const gearbox = (): SystemTarget | null => {
    const path = car.gearbox?.split('/');
    return path && shown('gearboxes', path[0]!) ? { section: 'gearboxes', page: 'catalogue', path, query } : null;
  };
  // The page of the car's layout shows all that stands between its gearbox and its wheels together.
  const layout = (): SystemTarget | null => {
    const path = layoutPathOf(car.id);
    return path && shown('drivetrains', path[0]!, car.id) ? { section: 'drivetrains', page: 'catalogue', path, query } : null;
  };
  switch (system) {
    case 'engine':
    case 'exhaust':
      // The exhaust's sound is the engine's: its article says how the pipes shape it.
      return { section: 'engines', page: 'catalogue', path: engine, query };
    case 'oil':
      return { section: 'engines', page: 'sump', path: engine, query };
    case 'cooling':
    case 'fuel':
    case 'air':
      return { section: 'engines', page: 'catalogue', path: engine, query: { l: LAYER[system], ...query } };
    case 'gearbox':
      return gearbox() ?? layout();
    case 'final-drive':
      return layout() ?? gearbox();
    case 'halfshafts':
      return layout() ?? suspension(drivenEnd(car)) ?? gearbox();
    case 'front-suspension':
      return suspension('front');
    case 'steering':
      return suspension('front', STEERING_SCENE);
    case 'wheels':
      // The car's own front wheel over its patch: `c` is the car the tyres' page stands on.
      return shown('tyres', car.tyre.id) ? { section: 'tyres', page: 'catalogue', path: [car.tyre.id], query: { s: 'patch', c: car.id, ...query } } : null;
    case 'rear-suspension':
      return suspension('rear');
    case 'brakes': {
      const page = BRAKE_PAGE_OF_CAR[car.id];
      return page && shown('brakes', page, car.id) ? { section: 'brakes', page: 'catalogue', path: [page], query } : null;
    }
    case 'body':
      return null;
  }
}

/** What focusForRoute needs of a route (routes.ts Route). */
export interface RouteLike {
  section: string;
  page: string;
  path: readonly string[];
  query: { readonly [K in OwnKey | 'car']?: string };
}

/** The engines' layer of a route, when exactly one is on: the system of the bay it belongs to. */
const LAYER_SYSTEM: Record<string, CarSystem> = { oil: 'oil', coolant: 'cooling', fuel: 'fuel', air: 'air' };

/**
 * The system of `car` a page is about, for 'Back to the car': the engine for its pages and the designer, the oil for
 * the oil on track, the system of a layer when one alone is on, the gearbox, the steering for the front page's scene of
 * it, the final drive for the drivetrains, the wheels for the tyres, the brakes for their section, and otherwise the front
 * or rear suspension by which end of the car the page's layout is. Null for a page about none of them.
 */
export function focusForRoute(route: RouteLike, car: Pick<CarRecord, 'id' | 'suspension'> | undefined): CarSystem | null {
  switch (route.section) {
    case 'engines': {
      if (route.page === 'sump') return 'oil';
      const layers = (route.query.l ?? '').split(',').filter((l) => Object.hasOwn(LAYER_SYSTEM, l));
      return layers.length === 1 ? LAYER_SYSTEM[layers[0]!]! : 'engine';
    }
    case 'gearboxes':
      // The differential page is about a car's rear axle.
      return route.path[0] === 'differential' ? 'final-drive' : 'gearbox';
    case 'drivetrains':
      // Where the drive goes: the axles' own gears.
      return 'final-drive';
    case 'brakes':
      return 'brakes';
    case 'tyres':
      return 'wheels';
    case 'suspensions': {
      const page = route.path[0];
      if (car?.suspension && page === car.suspension.rear && page !== car.suspension.front) return 'rear-suspension';
      // The front page's steering scene is the steering's, whichever axle a page with both shows.
      if (route.query.s === STEERING_SCENE) return 'steering';
      // A page with both of the car's axles names the one shown; it opens on the rear (suspension-links.ts `end`).
      return car && bothAxlesOn(car, page) && route.path[1] === car.id && route.query.axle !== 'front' ? 'rear-suspension' : 'front-suspension';
    }
    default:
      return null;
  }
}

/**
 * The system to bring back into focus: the one the visitor drilled in from (`came`), when the address names the
 * system of the page it led to, or a system whose page is that same page (a layer turned off on the engine's page
 * turns 'cooling' into 'engine'); otherwise the address's own. `from` is the page the visitor comes back from: the
 * remembered system counts only from a page of this car (`car=`), since 'On the car' on a page reached some other way,
 * or a link from elsewhere, names its own system and the remembered one is stale there.
 */
export function returnFocus(car: CarRecord, asked: CarSystem, came: CarSystem | null, shown: PageShown, from: RouteLike | null): CarSystem {
  if (!came || came === asked) return asked;
  if (!from || from.section === 'car' || from.query.car !== car.id) return asked;
  const target = drillTarget(car, came, shown);
  if (!target) return asked;
  const own = drillTarget(car, asked, shown);
  // The two axles of one page (`axle=`) are two places: whoever went from the front to the rear comes back to the rear.
  // Its steering scene is on the way from either.
  const sameAxle = !!own && (own.query.s !== undefined || own.query.axle === target.query.axle);
  const samePage = sameAxle && own.section === target.section && own.page === target.page && own.path.join('/') === target.path.join('/');
  return focusForRoute(target, car) === asked || samePage ? came : asked;
}
