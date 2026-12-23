// The systems of a car the overview tells apart (the whole-car plan, what the visitor sees, item 5), where each one
// leads, and which system a section's page is about, for the way back. A pure module without the DOM or three.js: the
// shell's menu reads it for 'Back to the car', the car section for its chips and cards, the routes' tests in Node.
//
// Drill-down. A system leads to the page of its section with this car (`car=`), when that page exists. Some sections
// are not built yet, so a system leads where the plan says it does until then: the final drive to the gearbox's page,
// the halfshafts, the steering and the wheels to the driven or front axle's suspension page. The car of the
// differential page (the M3 E30, stage C8a) takes its final drive and its halfshafts with the propshaft to that page,
// where the same axle turns. A car with both axles driven takes its three differentials and its propshaft to the page of
// its layout in the drivetrains section (the WRX STI to centre-lsd, stage V7a), where they stand together, and its
// gearbox too while that has no page of its own. The brakes and the body have no section: their card alone explains them.
//
// The way back. 'Back to the car' leads to `#/car/<car>?focus=<system>`, where the system is the one the page shown is
// about (focusForRoute). Several systems share a page (the exhaust and the engine both lead to the engine's page), so
// the overview remembers which one the visitor came from and, when the address names the page's system, brings that
// one back (returnFocus).

import type { CarRecord } from './car.ts';

/**
 * The car whose rear axle and propshaft the differential page shows (stage K6b); the page builds its axle from this
 * car's records, and the overview leads this car's final drive and propshaft there.
 */
export const DIFFERENTIAL_PAGE_CAR = 'bmw-m3-e30';

/**
 * The drivetrains' page that has each of these cars as its own (`#/drivetrains/<page>`, src/data/drive-layouts.ts), for
 * what the shell reads before that section's data: the way there from a car, and the old addresses of the gearboxes'
 * page of the four-wheel drives (routes.ts). tests/drive-layout-pages.test.ts holds it to the registry.
 */
export const LAYOUT_PAGE_OF_CAR: Readonly<Record<string, string>> = {
  'civic-type-r-fk8': 'fwd',
  'bmw-m3-e30': 'fr',
  'porsche-718-cayman-gt4': 'mr',
  'porsche-911-carrera-t-992': 'rr',
  'toyota-land-cruiser-100': 'full-time',
  'subaru-wrx-sti-va': 'centre-lsd',
  'toyota-gr-yaris': 'hang-on',
  'porsche-911-carrera-4-992': 'hang-on-rear',
};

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

export const isCarSystem = (value: string | undefined | null): value is CarSystem => !!value && (CAR_SYSTEMS as readonly string[]).includes(value);

/** A route as the router takes it (router.ts RouteTarget), without importing the shell. */
export interface SystemTarget {
  section: 'engines' | 'gearboxes' | 'drivetrains' | 'suspensions';
  page: string;
  path: string[];
  query: Record<string, string>;
}

/**
 * Whether a page of a section can be opened now (the shell's pageShown, by the id in its address). Given a car, whether
 * that page also lists the car among its own: a suspension page shows only its real cars, and an address with another
 * car's id opens the page's typical axle under that id; a layout's page has the cars of its row.
 */
export type PageShown = (section: 'gearboxes' | 'drivetrains' | 'suspensions', page: string, car?: string) => boolean;

/** The engines' systems layer each system of the engine bay opens (`l=`). */
const LAYER: Partial<Record<CarSystem, string>> = { cooling: 'coolant', fuel: 'fuel', air: 'air' };

/**
 * The scene of the front suspension's page a system opens (`s=`, src/ui/suspensions/scenes.ts): the steering scene
 * (stage P13) for the steering, the tyre scene (stage P11) for the wheels. A page without that scene opens its own first.
 */
type FrontScene = 'steering' | 'tyre';
const FRONT_SCENE: Record<'steering' | 'wheels', FrontScene> = { steering: 'steering', wheels: 'tyre' };
const SCENE_SYSTEM: Record<FrontScene, CarSystem> = { steering: 'steering', tyre: 'wheels' };

/** The driven axle's end; the front for an all-wheel-drive car, whose front axle the overview steers too. */
const drivenEnd = (car: CarRecord): 'front' | 'rear' => (car.drive === 'rwd' ? 'rear' : 'front');

/**
 * Where a system of this car leads: its section's page with the car in `car=`, or null when the system has no section
 * (the brakes, the body) or its page cannot be opened yet.
 */
export function drillTarget(car: CarRecord, system: CarSystem, shown: PageShown): SystemTarget | null {
  const query = { car: car.id };
  const engine = car.engine.split('/');
  const suspension = (end: 'front' | 'rear', scene?: FrontScene): SystemTarget | null => {
    const page = car.suspension?.[end];
    if (!page || !shown('suspensions', page)) return null;
    // The page with this car when it lists the car, else the layout's own page; `car=` keeps the way back either way.
    const path = shown('suspensions', page, car.id) ? [page, car.id] : [page];
    return { section: 'suspensions', page: 'catalogue', path, query: scene ? { s: scene, ...query } : query };
  };
  const gearbox = (): SystemTarget | null => {
    const path = car.gearbox?.split('/');
    return path && shown('gearboxes', path[0]!) ? { section: 'gearboxes', page: 'catalogue', path, query } : null;
  };
  const axle = (): SystemTarget | null =>
    car.id === DIFFERENTIAL_PAGE_CAR && shown('gearboxes', 'differential') ? { section: 'gearboxes', page: 'catalogue', path: ['differential'], query } : null;
  // The page of the car's layout shows its centre unit, propshaft and both axles together, behind its gearbox.
  const layout = (): SystemTarget | null => {
    const page = car.drive === 'awd' ? LAYOUT_PAGE_OF_CAR[car.id] : undefined;
    return page && shown('drivetrains', page, car.id) ? { section: 'drivetrains', page: 'catalogue', path: [page], query } : null;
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
      return { section: 'engines', page: 'catalogue', path: engine, query: { l: LAYER[system]!, ...query } };
    case 'gearbox':
      return gearbox() ?? layout();
    case 'final-drive':
      return layout() ?? axle() ?? gearbox();
    case 'halfshafts':
      return layout() ?? axle() ?? suspension(drivenEnd(car)) ?? gearbox();
    case 'front-suspension':
      return suspension('front');
    case 'steering':
    case 'wheels':
      return suspension('front', FRONT_SCENE[system]);
    case 'rear-suspension':
      return suspension('rear');
    case 'brakes':
    case 'body':
      return null;
  }
}

/** What focusForRoute needs of a route (routes.ts Route). */
export interface RouteLike {
  section: string;
  page: string;
  path: readonly string[];
  query: Readonly<Record<string, string>>;
}

/** The engines' layer of a route, when exactly one is on: the system of the bay it belongs to. */
const LAYER_SYSTEM: Record<string, CarSystem> = { oil: 'oil', coolant: 'cooling', fuel: 'fuel', air: 'air' };

/**
 * The system of `car` a page is about, for 'Back to the car': the engine for its pages and the designer, the oil for
 * the oil on track, the system of a layer when one alone is on, the gearbox, the steering and the wheels for the front
 * page's steering and tyre scenes, the final drive for the drivetrains, and otherwise the front or rear suspension by which end of the car the page's layout
 * is. Null for a page about none of them.
 */
export function focusForRoute(route: RouteLike, car: CarRecord | undefined): CarSystem | null {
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
    case 'suspensions': {
      const page = route.path[0];
      if (car?.suspension && page === car.suspension.rear && page !== car.suspension.front) return 'rear-suspension';
      // The front page's steering and tyre scenes are the steering's and the wheels'.
      const scene = route.query.s;
      return scene !== undefined && Object.hasOwn(SCENE_SYSTEM, scene) ? SCENE_SYSTEM[scene as FrontScene] : 'front-suspension';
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
  const samePage = !!own && own.section === target.section && own.page === target.page && own.path.join('/') === target.path.join('/');
  return focusForRoute(target, car) === asked || samePage ? came : asked;
}
