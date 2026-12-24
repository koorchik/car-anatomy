// The least time to 100 km/h a car's tyres allow in the model, for the tests that hold a run against the maker's time.
//
// No car starts harder than its driven axle holds, with the weight the start itself moves there (the textbook bound of
// the drive-layout section), at the peak the drivetrain's tyre has along the road (tyre.ts, tyreFor). Every maker's time
// lies above it. That was not so while that tyre held along the road only what a car holds in the turn (TYRE_MU): the
// 718 GT4's 3.9 s and the GR Supra's 4.3 s asked for more than their tyres gave (the second physics audit).

import { textbookLimitG } from '../src/drive-layout/launch-bound.ts';
import { FrictionCoefficient, G } from '../src/shared/units.ts';
import type { CarRecord } from '../src/vehicle/car.ts';
import { PEAK_OVER_MU, TYRE_MU } from '../src/vehicle/tyre-data.ts';

/** Seconds from rest to 100 km/h at the bound of the car's driven wheels all the way. */
export function gripBoundS(car: CarRecord): number {
  const front = car.drive === 'fwd' ? 1 : car.drive === 'rwd' ? 0 : null;
  return 100 / 3.6 / (textbookLimitG(car.body, FrictionCoefficient(TYRE_MU[car.tyre.id] * PEAK_OVER_MU[car.tyre.id].along), front) * G);
}
