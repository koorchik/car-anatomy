// Where the oil page's moment of the lap leads: the suspensions' lap scene on the same car, tyres and place of the track
// (whole-car plan, cross links), for a car the suspension pages show. No DOM: the routes test builds the same links.

import { SUSPENSION_CAR_LINKS } from '../../data/suspension-links.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { Metres } from '../../shared/units.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';

/** The lap scene at `s` metres from the start on car `carId` and tyres `tyre`, or null when no suspension page has the car. */
export function suspensionLapTarget(carId: string | undefined, s: Metres, tyre: TyreId): RouteTarget<'suspensions'> | null {
  const link = carId ? SUSPENSION_CAR_LINKS.find((l) => l.car === carId) : undefined;
  if (!link) return null;
  return { section: 'suspensions', page: 'catalogue', path: [link.page, link.car], query: { s: 'lap', ls: lapDistanceParam(s), t: tyre } };
}
