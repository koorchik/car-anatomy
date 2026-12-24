// Where the laps against the clock lead, the same car on the same metre of the same circuit elsewhere on the site, and
// the way to them from the article about a type.

import { formatRoute } from '../../shell/routes.ts';
import type { Metres } from '../../shared/units.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { attackTarget, hasAttack } from './attack-target.ts';
import type { BodyCarId } from '../../data/ids.ts';

const FIRST_CAR = 'porsche-718-cayman-gt4';

/** The car named on a type, or the page's first one where there is none or it does not lap, with the other track types beside it as ghosts. */
export const attackTypeHref = (type: TyreId, carId: BodyCarId = FIRST_CAR): string => {
  const car = hasAttack(carId) ? carId : FIRST_CAR;
  const { section, page, path, query } = attackTarget(car, type)!;
  return formatRoute({ section, page, path, query: { ...(car === FIRST_CAR ? {} : { c: car }), t: query!.t! } });
};

/** The car's own lap with its chassis, on the tyres it was made with. */
export const carLapHref = (car: CarRecord, s: Metres): string => formatRoute({ section: 'car', page: 'overview', path: [car.id], query: { m: 'lap', ls: lapDistanceParam(s) } });

/** The oil in its engine there, on the same type of tyre where that page has it. */
export const oilHref = (car: CarRecord, s: Metres, tyre: TyreId | null): string => formatRoute({ section: 'engines', page: 'sump', path: car.engine.split('/'), query: { ls: lapDistanceParam(s), ...(tyre ? { t: tyre } : {}) } });
