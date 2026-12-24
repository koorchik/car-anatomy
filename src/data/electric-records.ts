// The records of a car with motors by its id, as drivelineRecords() (driveline-drive.ts) finds those of a car with a
// gearbox, and the records of any car the drivetrains' pages show, of the one kind or of the other.

import type { ElectricRecords } from '../drive-layout/electric-flow.ts';
import type { DrivelineRecords } from '../drivetrain/driveline.ts';
import { drivelineRecords } from './driveline-drive.ts';
import { drivelineById } from './drivelines.ts';
import { electricCarById } from './electric-cars.ts';
import type { BodyCarId } from './ids.ts';

/** Throws for a car that has an engine or no driveline. */
export function electricRecords(carId: BodyCarId): ElectricRecords {
  const car = electricCarById(carId);
  const driveline = drivelineById(carId);
  if (!car || !driveline) throw new Error(`no electric driveline of ${carId}`);
  return { car, driveline };
}

/** What a page of a layout shows: a car with a gearbox, or one with motors on its axles. */
export type LayoutRecords = DrivelineRecords | ElectricRecords;

export const hasMotors = (records: LayoutRecords): records is ElectricRecords => !('gearbox' in records);

/** Throws for a car the drivetrains section does not have. */
export const layoutRecords = (carId: BodyCarId): LayoutRecords => (electricCarById(carId) ? electricRecords(carId) : drivelineRecords(carId));
