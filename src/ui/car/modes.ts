// The car's modes (the plan of one layout, ModeTabs): the overview, the lift, the drive and the lap of one car, each
// under its own `?m=`. The overview page shows them as tabs over the stage, and the menu as the section's tabs (the
// whole-car plan, navigation), so both go by this list. A pure module in the shell's chunk: the menu reads it, and it
// leaves out the chassis data the lap itself needs (lap-cars.ts holds the two to one answer, tests/car-modes.test.ts).

import type { Route } from '../../shell/routes.ts';
import { fromBase64Url } from '../../shared/base64url.ts';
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
 * The address's query with a system in focus, or without one: the mode, its road and the rest stay. A focus taken in the
 * drive or on the lift leaves the car there, so an address without the mode would name another page than the one shown:
 * its «Overview» tab would lead nowhere, and Back from the system's section would come to the standing car.
 */
export const focusQuery = (query: Readonly<Record<string, string | null>>, system: string | null): Record<string, string | null> => ({ ...query, focus: system });

/** The car a build's code is made of, read without the builder's decoders (codec.ts), which the shell does not load. */
function donorOf(code: string): string {
  try {
    const build = JSON.parse(fromBase64Url(code)) as { donor?: unknown } | null;
    return overviewCarId([String(build?.donor)]);
  } catch {
    return overviewCarId([]);
  }
}

/**
 * Where the menu's tab of a mode leads from a page of the car section: the same mode of the car shown, or of the first
 * car that has it when this one has not. From a build's drive the drive's tab stays on the build and the others lead to
 * its donor. Elsewhere, and on the car builder, the first car's.
 */
export function carModeTabHref(route: Pick<Route, 'section' | 'page' | 'path' | 'query'>, mode: CarMode): string {
  const code = route.section === 'car' && isDriveRoute(route) ? route.path[0] : undefined;
  if (code && mode === 'drive') return `#/car/designer/${encodeURIComponent(code)}?m=drive`;
  const shown = code ? donorOf(code) : overviewCarId(route.section === 'car' && route.page === 'overview' ? route.path : []);
  const car = carHasMode(shown, mode) ? shown : (OVERVIEW_CARS.find((id) => carHasMode(id, mode)) ?? shown);
  return carModeHref(car, mode);
}
