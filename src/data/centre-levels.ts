// The centre differentials whose lock the driver sets in levels, for the drive and the lift of the car overview (stage
// V3b) and the panel of the car's layout page (#/drivetrains/centre-lsd): the WRX STI's DCCD. Its record (src/data/awd-cars/) holds only what Subaru publishes, so the clutch's capacity,
// which nobody publishes, lives here with the levels it is needed for, and what locks the centre outright
// (that page's steps on ice, the 0-100 runs) stays without it. An open clutch changes nothing in the drivetrain:
// tests/centre-levels.test.ts holds the car's 0-100 to the same figure with it and without.
//
// Six manual levels up to the full lock: Subaru of America's 2015 press kit (the record's source). The unit's automatic
// mode, whose law is not published, is left out.

import type { AwdDriveOptions } from '../drivetrain/awd.ts';
import type { CentreLevels } from '../drivetrain/control/centre-level.ts';
import { NewtonMetres } from '../shared/units.ts';
import type { BodyCarId } from './ids.ts';

const LEVELS: Readonly<Partial<Record<BodyCarId, CentreLevels>>> = {
  'subaru-wrx-sti-va': {
    name: 'DCCD',
    levels: 6,
    // [estimate] The gears keep the whole torque on the rear axle, with the front one on ice, once the clutch holds the
    // front's 0.41 of it: the model's 393 N·m through second is 880 N·m at the centre, so 360 N·m there and 590 N·m in
    // first. With 500 N·m the upper levels hold from second gear on and slip in first at full throttle.
    clutchNm: NewtonMetres(500),
  },
};

/** The levels of a car's centre lock; null for a car without them. */
export const centreLevelsOf = (carId: BodyCarId): CentreLevels | null => LEVELS[carId] ?? null;

/** What the car's drive is built with so that the levels between open and locked have their clutch. */
export function centreLevelOptions(carId: BodyCarId): AwdDriveOptions {
  const levels = centreLevelsOf(carId);
  return levels ? { centre: { clutchNm: levels.clutchNm } } : {};
}
