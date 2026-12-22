// The records a car's driveline is built from, found by the shared car id: what oneAxleDrive and twoAxleDrive
// (src/drivetrain/driveline.ts) and the drivetrain section's rigs take. The lookup lives here and not in the core, which
// imports no text data. It brings the engine catalogue and its torque maps: a page's own chunk loads it, with the
// 'presets' dictionary.

import { catalogueTorqueMap } from '../designer/torque-map.ts';
import type { DrivelineRecords } from '../drivetrain/driveline.ts';
import { carById } from './cars.ts';
import { drivelineById } from './drivelines.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';

/** Throws for a car the section cannot drive by a gearbox: unknown, or with motors on its axles. */
export function drivelineRecords(carId: string): DrivelineRecords {
  const car = carById(carId);
  const driveline = drivelineById(carId);
  if (!car || !driveline) throw new Error(`no driveline for ${carId}`);
  if (!('gearbox' in driveline.power)) throw new Error(`${carId}: its axles are driven by motors, not by a gearbox`);
  const gearbox = gearboxById(driveline.power.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${driveline.power.gearbox} or engine ${car.engine} not in the catalogue`);
  return { car, driveline, gearbox, map: catalogueTorqueMap(engine) };
}
