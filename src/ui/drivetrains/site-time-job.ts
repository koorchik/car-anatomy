// The site's 0–100 km/h of a car of the comparison: the one figure the gearbox section gives it. A car with one driven
// axle has it from lapZeroTo100, an all-wheel drive from its own run of the driveline's model (awd-runs.ts). Either takes
// up to half a second, so the page asks a worker for it (site-time.ts).

import { awdCarById } from '../../data/awd-cars.ts';
import { buildAwdDrive } from '../../data/car-drive.ts';
import { carById } from '../../data/cars.ts';
import { awdDynamicRun } from '../../drivetrain/awd-runs.ts';
import { lapZeroTo100 } from '../../lubrication/scenario.ts';
import { vehicleSpec } from '../../vehicle/car.ts';

export function siteZeroTo100(carId: string): number | null {
  if (awdCarById(carId)) return awdDynamicRun(buildAwdDrive(carId)).zeroTo100S;
  return lapZeroTo100(vehicleSpec(carById(carId)!));
}
