// The site's 0–100 km/h of a car: the one figure every page shows for it (drivetrains plan, decision 18). A car with one
// driven axle has it from the gearbox section (lapZeroTo100), an all-wheel drive from its own run of the driveline's
// model (awd-runs.ts), and an electric car, which has no gearbox, from its launch on four wheels (k2-electric.ts). It
// takes up to half a second, so pages ask a worker for it (src/ui/drivetrains/site-time.ts).

import { awdDynamicRun } from '../drivetrain/awd-runs.ts';
import { lapZeroTo100 } from '../lubrication/scenario.ts';
import { vehicleSpec } from '../vehicle/car.ts';
import { carById } from './cars.ts';
import { fourWheelDrive } from './driveline-drive.ts';
import { electricCarById } from './electric-cars.ts';
import { electricRunOf } from './k2-electric.ts';
import type { BodyCarId } from './ids.ts';

/** Null for a car that does not get to 100. */
export function siteZeroTo100(carId: BodyCarId): number | null {
  if (electricCarById(carId)) return electricRunOf({ car: carId, lane: 'own', surfaceMu: [1, 1, 1, 1] }).finish().to100KmhS;
  const four = fourWheelDrive(carId);
  if (four) return awdDynamicRun(four).zeroTo100S;
  return lapZeroTo100(vehicleSpec(carById(carId)!));
}
