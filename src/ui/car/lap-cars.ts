// Which cars the car lap plays (stage C3b) and the way to it from another page: a car of the overview that laps on the
// oil page and whose chassis the suspension catalogue builds (tests/car-lap.test.ts); the M3 E30 is not a car of the
// oil page, so it has no lap. The lap runs on the car's own tyres, so a link from a page
// on other tyres lands on the same place of the track (ls=), not the same time. No DOM: the routes test builds the links.

import { chassisCarById } from '../../data/chassis.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';

/** The car lap's camera: behind the car and above it, a little to its left (scene: x the car's left, y up, z forward). */
export const LAP_HOME: readonly [number, number, number] = [0.35, 0.38, -1];

/**
 * Overview cars the oil page does not have, so no lap either. A list, not the oil page's own records: those carry its
 * texts, which the pages linking here do not load (tests/car-lap.test.ts holds the two together).
 */
const OFF_THE_OIL_PAGE: readonly string[] = ['bmw-m3-e30'];

/** Whether the car lap plays car `carId`. */
export const hasCarLap = (carId: string | undefined): boolean =>
  !!carId && OVERVIEW_CARS.includes(carId) && !!chassisCarById(carId) && !OFF_THE_OIL_PAGE.includes(carId);

/** The car lap of `carId` at `s` metres from the start, or null when the car lap does not play that car. */
export function carLapTarget(carId: string | undefined, s?: number): RouteTarget | null {
  if (!hasCarLap(carId)) return null;
  return { section: 'car', page: 'overview', path: [carId!], query: s === undefined ? { m: 'lap' } : { m: 'lap', ls: lapDistanceParam(s) } };
}
