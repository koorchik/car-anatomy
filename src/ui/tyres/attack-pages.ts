// Where the laps against the clock lead: the same car on the same metre of the same circuit elsewhere on the site.

import { formatRoute } from '../../shell/routes.ts';
import type { Metres } from '../../shared/units.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';

/** The car's own lap with its chassis, on the tyres it was made with. */
export const carLapHref = (car: CarRecord, s: Metres): string => formatRoute({ section: 'car', page: 'overview', path: [car.id], query: { m: 'lap', ls: lapDistanceParam(s) } });

/** The oil in its engine there, on the same type of tyre where that page has it. */
export const oilHref = (car: CarRecord, s: Metres, tyre: TyreId | null): string => formatRoute({ section: 'engines', page: 'sump', path: car.engine.split('/'), query: { ls: lapDistanceParam(s), ...(tyre ? { t: tyre } : {}) } });
