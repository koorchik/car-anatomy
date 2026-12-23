// The least time to 100 km/h a car's tyres allow in the model, for the tests that hold a run against the maker's time.
//
// No car starts harder than its driven axle holds, with the weight the start itself moves there (the textbook bound of
// the drive-layout section). The model's μ is what whole cars hold in the turn (TYRE_MU, tyre-data.ts), and on the
// straight it is the same along the road, where real tyres hold more: Car and Driver's MX-5 stops at 1.04 g and turns at
// 0.90 g (real-suspensions.ts). So a maker's time may ask for a mean acceleration above the bound, and the 718 GT4's
// 3.9 s and the GR Supra's 4.3 s do. Such a run is held to the bound's time: what it misses of the maker's belongs to
// the tyre along the road and not to the car's record.

import { textbookLimitG } from '../src/drive-layout/launch-bound.ts';
import type { CarRecord } from '../src/vehicle/car.ts';
import { G } from '../src/vehicle/constants.ts';
import { TYRE_MU } from '../src/vehicle/tyre-data.ts';

/** Seconds from rest to 100 km/h at the bound of the car's driven wheels all the way. */
export function gripBoundS(car: CarRecord): number {
  const front = car.drive === 'fwd' ? 1 : car.drive === 'rwd' ? 0 : null;
  return 100 / 3.6 / (textbookLimitG(car.body, TYRE_MU[car.tyre.id], front) * G);
}
