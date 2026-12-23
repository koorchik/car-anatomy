// Which cars a design may ride on besides those of DRIVE_CARS, whose engine turns one axle (stage V3a2 of the drivetrains
// section): data lookups alone, apart from line.ts, which builds the drive.

import { awdCarById } from '../data/awd-cars.ts';
import { CARS } from '../data/cars.ts';
import { driveCarById } from '../data/drive-cars.ts';
import { drivelineById } from '../data/drivelines.ts';
import type { AxleName, Driveline } from '../drivetrain/driveline-record.ts';

/** The axle whose final drive, differential and tyre size the design's own fields set: the one always driven, the rear one behind centre gears. */
export function mainAxle({ driven, link }: Pick<Driveline, 'driven' | 'link'>): AxleName {
  if (driven !== 'both') return driven;
  return link && 'primary' in link ? link.primary : 'rear';
}

/** The driveline of a car whose engine turns both axles and that has no DriveCar; null for any other car. */
export function ownLine(carId: string): Driveline | null {
  return awdCarById(carId) && !driveCarById(carId) ? (drivelineById(carId) ?? null) : null;
}

/** Whether a design may ride on this car: one with a DriveCar, or one whose engine turns both axles. */
export const rideable = (carId: string): boolean => Object.hasOwn(CARS, carId) && (!!driveCarById(carId) || ownLine(carId) !== null);
