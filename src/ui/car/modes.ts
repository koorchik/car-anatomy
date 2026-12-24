// The car's modes (the plan of one layout, ModeTabs): the overview, the lift, the drive and the lap of one car, each
// under its own `?m=`. The overview page shows them as tabs over the stage, and the menu as the section's tabs (the
// whole-car plan, navigation), so both go by this list. A pure module in the shell's chunk: the menu reads it, and it
// leaves out the chassis data the lap itself needs (lap-cars.ts holds the two to one answer, tests/car-modes.test.ts).

import { keptBuild } from '../../car-designer/store.ts';
import { codeObject } from '../../shared/base64url.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import { hasDrive, hasLift, isDriveRoute, NOT_ON_OIL_PAGE, DEFAULT_CAR, OVERVIEW_CARS, overviewCarId } from './overview-cars.ts';
import type { CarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';

export type CarMode = 'overview' | 'lift' | 'drive' | 'lap';

/** In the order of the tabs. */
export const CAR_MODES: readonly CarMode[] = ['overview', 'lift', 'drive', 'lap'];

/** Whether car `carId` has the mode: a car the lift's or the drive's model does not take, or the lap does not play, has not. */
export function carHasMode(carId: CarId, mode: CarMode): boolean {
  if (mode === 'lift') return hasLift(carId);
  if (mode === 'drive') return hasDrive(carId);
  if (mode === 'lap') return OVERVIEW_CARS.includes(carId) && !NOT_ON_OIL_PAGE.includes(carId);
  return true;
}

/** The address of a mode of a car of the overview. */
export const carModeHref = (carId: CarId, mode: CarMode): string => `#/car/${encodeURIComponent(carId)}${mode === 'overview' ? '' : `?m=${mode}`}`;

/**
 * The mode a route of the car section shows: the one its `?m=` asks for when the car has it, else the overview. The
 * drive of a link's build (#/car/designer/<code>?m=drive) is the drive; the car builder's own page is no mode (null).
 */
export function carMode(route: Pick<Route, 'page' | 'path' | 'query'>): CarMode | null {
  if (isDriveRoute(route)) return 'drive';
  if (route.page !== 'overview') return null;
  const asked = route.query.m;
  const mode = CAR_MODES.find((m) => m !== 'overview' && m === asked);
  return mode && carHasMode(overviewCarId(route.path), mode) ? mode : 'overview';
}

/**
 * The address's query with a system in focus, or without one: the mode, its road and the rest stay. A focus taken in the
 * drive or on the lift leaves the car there, so an address without the mode would name another page than the one shown:
 * its «Overview» tab would lead nowhere, and Back from the system's section would come to the standing car.
 */
export const focusQuery = (query: Readonly<Record<string, string | null>>, system: string | null): Record<string, string | null> => ({ ...query, focus: system });

/**
 * The car a page is about: the overview's, the donor of the build on the builder or in its drive (its link's, else the
 * kept build's), and elsewhere the car the visitor came from (`car=`). Null when the address names none.
 */
export function carOfRoute(route: Pick<Route, 'section' | 'page' | 'path' | 'query'>): string | null {
  if (route.section !== 'car') return route.query.car ?? null;
  if (route.page === 'overview') return overviewCarId(route.path);
  if (route.page !== 'designer') return null;
  const [first, second] = route.path;
  if (first === 'from') return second ?? null;
  const donor = ((first ? codeObject(first) : null) ?? (keptBuild() as { donor?: unknown } | null))?.donor;
  return typeof donor === 'string' ? donor : null;
}

/**
 * Where the menu's tab of a mode leads: the same mode of the car the page is about, or of the first car that has it
 * when this one has not. A build's own drive stays on its build. A page about no car of the overview leads to the first's.
 */
export function carModeTabHref(route: Pick<Route, 'section' | 'page' | 'path' | 'query'>, mode: CarMode): string {
  if (route.section === 'car' && mode === 'drive' && isDriveRoute(route)) return formatRoute({ section: 'car', page: route.page, path: route.path, query: route.query });
  const about = carOfRoute(route);
  const shown = oneOf(OVERVIEW_CARS, about) ?? DEFAULT_CAR;
  const car = carHasMode(shown, mode) ? shown : (OVERVIEW_CARS.find((id) => carHasMode(id, mode)) ?? shown);
  return carModeHref(car, mode);
}
