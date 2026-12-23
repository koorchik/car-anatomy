// The records of a car with motors by its id: drivelineRecords() (driveline-drive.ts) for the cars of electric-cars.ts,
// without the torque maps and the gearboxes of the others.

import type { ElectricRecords } from '../drive-layout/electric-flow.ts';
import { drivelineById } from './drivelines.ts';
import { electricCarById } from './electric-cars.ts';

/** Throws for a car that has an engine or no driveline. */
export function electricRecords(carId: string): ElectricRecords {
  const car = electricCarById(carId);
  const driveline = drivelineById(carId);
  if (!car || !driveline) throw new Error(`no electric driveline of ${carId}`);
  return { car, driveline };
}
