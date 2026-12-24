// The site's own figures of a car as made, for the pages that show them beside the published ones (published-figures.ts):
// 0–100 km/h (site-time.ts), the top speed its gearbox gives (the gearbox section's, the car builder's too) and the stop
// of the brakes' own model on the car's tyres. Each takes up to a second, so a page asks a worker for them
// (src/ui/widgets/site-figures.ts).

import { Kmh } from '../brakes/units.ts';
import { awdSteadyTopSpeed } from '../drivetrain/awd-figures.ts';
import { steadyTopSpeed } from '../drivetrain/runs.ts';
import { vehicleSpec } from '../vehicle/car.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { stopRunOf } from './brake-stops.ts';
import { lapAwdDrive, lapCarDrive } from './car-drive.ts';
import { carById } from './cars.ts';
import { siteZeroTo100 } from './site-time.ts';
import type { BodyCarId } from './ids.ts';

/** A stop is on the car's own tyres unless the page that shows it stands on others. */
export type SiteFigureRequest = { car: BodyCarId; figure: 'zeroTo100' | 'vmax' } | { car: BodyCarId; figure: 'stop'; fromKmh: number; tyre?: TyreId };

/** Top speed on the level, km/h; null for a car whose gearbox the site does not have. */
export function siteVmaxKmh(carId: BodyCarId): number | null {
  const car = carById(carId);
  if (!car) return null;
  const { roadLoad } = vehicleSpec(car);
  const four = lapAwdDrive(carId);
  if (four) return awdSteadyTopSpeed(four, roadLoad).v * 3.6;
  const drive = lapCarDrive(carId);
  return drive ? steadyTopSpeed(drive, roadLoad).v * 3.6 : null;
}

/** Null where the site has no figure: a car that never gets there, or without the parts the model needs. */
export function siteFigure(r: SiteFigureRequest): number | null {
  if (r.figure === 'stop') {
    const { end, brakingM } = stopRunOf({ car: r.car, tyre: r.tyre, fromKmh: Kmh(r.fromKmh) }).finish().result;
    // A car that spun or went over has no stopping distance.
    return end === 'stopped' ? brakingM : null;
  }
  return r.figure === 'vmax' ? siteVmaxKmh(r.car) : siteZeroTo100(r.car);
}
