// Which cars the car lap plays (stage C3b) and the way to it from another page: a car of the overview that is also a car
// of the oil page (the lap and its oil run are that page's) and whose chassis the suspension catalogue builds
// (tests/car-lap.test.ts). The M3 E30 (stage C8a) is not on the oil page yet, so its overview has no lap. The oil
// page's cars are not imported here: their notes are translated as the module loads, in the oil page's own chunk, so
// the cars that wait are named instead and the test holds the list to the oil page's. The lap runs on the car's own tyres, so a link from a page
// on other tyres lands on the same place of the track (ls=), not the same time. No DOM: the routes test builds the links.

import { CHASSIS_CARS } from '../../data/chassis.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { Metres } from '../../shared/units.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { NOT_ON_OIL_PAGE, OVERVIEW_CARS } from './overview-cars.ts';
import { isCarId, type CarId } from '../../data/ids.ts';

export { NOT_ON_OIL_PAGE };

/** The car lap's camera: behind the car and above it, a little to its left (scene: x the car's left, y up, z forward). */
export const LAP_HOME: readonly [number, number, number] = [0.35, 0.38, -1];

/** Whether the car lap plays car `carId`. */
export const hasCarLap = (carId: string | undefined): carId is CarId =>
  isCarId(carId) && OVERVIEW_CARS.includes(carId) && !NOT_ON_OIL_PAGE.includes(carId) && CHASSIS_CARS[carId] !== undefined;

/** The car lap of `carId` at `s` metres from the start, or null when the car lap does not play that car. */
export function carLapTarget(carId: string | undefined, s?: Metres): RouteTarget<'car'> | null {
  if (!hasCarLap(carId)) return null;
  return { section: 'car', page: 'overview', path: [carId], query: s === undefined ? { m: 'lap' } : { m: 'lap', ls: lapDistanceParam(s) } };
}
