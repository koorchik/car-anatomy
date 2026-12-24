// The way to the laps against the clock (#/tyres/attack) from the other pages with a lap: the same car, the same type of
// tyre and the same metre of the circuit. Apart from the page, so that a section that only links there brings none of it.

import type { RouteTarget } from '../../shell/router.ts';
import type { Metres } from '../../shared/units.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import { TRACK_TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { isCarId, type CarId } from '../../data/ids.ts';

/**
 * Cars with a record that do not lap here: the LuAZ's engine is not in the catalogue, and a lap knows nothing of the
 * Prius's motors, which are half of its power.
 */
export const NO_ATTACK: readonly CarId[] = ['luaz-969m', 'toyota-prius-xw30'];

export const hasAttack = (carId: string | undefined): carId is CarId => isCarId(carId) && !NO_ATTACK.includes(carId);

/** The laps of `carId` on `tyre`, the other types of a lap beside it as ghosts, at `s` metres from the start; null where the page has no such car. */
export function attackTarget(carId: string | undefined, tyre: TyreId, s?: Metres): RouteTarget<'tyres'> | null {
  if (!hasAttack(carId)) return null;
  const types = [tyre, ...TRACK_TYRE_IDS.filter((id) => id !== tyre)].join();
  return { section: 'tyres', page: 'attack', path: [], query: { c: carId, t: types, ...(s === undefined ? {} : { ls: lapDistanceParam(s) }) } };
}
