// The car's modes (the plan of one layout, ModeTabs): the overview, the lift, the drive and the lap of one car, each
// under its own `?m=`. The overview page shows them as tabs over the stage, and the menu as the section's tabs (the
// whole-car plan, navigation), so both go by this list. A pure module in the shell's chunk: the menu reads it, and it
// leaves out the chassis data the lap itself needs (lap-cars.ts holds the two to one answer, tests/car-modes.test.ts).

import type { Route } from '../../shell/routes.ts';
import { hasDrive, hasLift, isDriveRoute, NOT_ON_OIL_PAGE, OVERVIEW_CARS, overviewCarId } from './overview-cars.ts';

export type CarMode = 'overview' | 'lift' | 'drive' | 'lap';

/** In the order of the tabs. */
export const CAR_MODES: readonly CarMode[] = ['overview', 'lift', 'drive', 'lap'];

/** Whether car `carId` has the mode: a car the lift's or the drive's model does not take, or the lap does not play, has not. */
export function carHasMode(carId: string, mode: CarMode): boolean {
  if (mode === 'lift') return hasLift(carId);
  if (mode === 'drive') return hasDrive(carId);
  if (mode === 'lap') return OVERVIEW_CARS.includes(carId) && !NOT_ON_OIL_PAGE.includes(carId);
  return true;
}

/** The address of a mode of a car of the overview. */
export const carModeHref = (carId: string, mode: CarMode): string => `#/car/${encodeURIComponent(carId)}${mode === 'overview' ? '' : `?m=${mode}`}`;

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
 * Where the menu's tab of a mode leads from a page of the car section: the same mode of the car shown, or of the first
 * car that has it when this one has not. Elsewhere, and on the car builder, the first car's.
 */
export function carModeTabHref(route: Pick<Route, 'section' | 'page' | 'path'>, mode: CarMode): string {
  const shown = route.section === 'car' && route.page === 'overview' ? overviewCarId(route.path) : OVERVIEW_CARS[0]!;
  const car = carHasMode(shown, mode) ? shown : (OVERVIEW_CARS.find((id) => carHasMode(id, mode)) ?? shown);
  return carModeHref(car, mode);
}
