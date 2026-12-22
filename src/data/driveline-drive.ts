// A car of drivelines.ts ready to drive by its id: car-drive.ts for the cars that neither a DriveCar nor an AwdCar
// describes. It finds the car's record, driveline, gearbox and engine and hands them to drivelineDrive
// (src/drivetrain/driveline.ts). The engine may be a design of the engine designer, as the LuAZ's is, so the map comes
// from engine-source.ts, which brings the designer's words: main thread, scripts and tests only.

import type { AwdDriveOptions } from '../drivetrain/awd.ts';
import { twoAxleDrive, type DrivelineRecords, type TwoAxleDrive } from '../drivetrain/driveline.ts';
import { engineSource } from '../gearbox-designer/engine-source.ts';
import { carById } from './cars.ts';
import { drivelineById } from './drivelines.ts';
import { gearboxById } from './gearboxes.ts';

/** The records of a car with a driveline and a gearbox; throws for a car that has none. */
export function drivelineRecords(carId: string): DrivelineRecords {
  const car = carById(carId);
  const driveline = drivelineById(carId);
  if (!car || !driveline) throw new Error(`no driveline of ${carId}`);
  const gearbox = 'gearbox' in driveline.power ? gearboxById(driveline.power.gearbox) : undefined;
  const engine = engineSource(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: its gearbox or its engine is not on the site`);
  return { car, driveline, gearbox, map: engine.map };
}

/** A car with both axles driven, ready to drive. */
export const buildTwoAxleDrive = (carId: string, o: AwdDriveOptions = {}): TwoAxleDrive => twoAxleDrive(drivelineRecords(carId), o);
