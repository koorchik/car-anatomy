// A car of drivelines.ts ready to drive by its id: car-drive.ts for the cars that neither a DriveCar nor an AwdCar
// describes. It finds the car's record, driveline, gearbox and engine and hands them to drivelineDrive
// (src/drivetrain/driveline.ts). The engine may be a design of the engine designer, as the LuAZ's is (design-engines.ts).
// Its map comes from the designer's model as engine-source.ts makes it, without that module's words, which are the gearbox
// designer's. Main thread, the site time's worker, scripts and tests; in a chunk with the `presets` dictionary.

import { decodeDesign } from '../designer/codec.ts';
import { evaluate } from '../designer/physics.ts';
import { catalogueTorqueMap, torqueMapFor } from '../designer/torque-map.ts';
import type { AwdDrive, AwdDriveOptions } from '../drivetrain/awd.ts';
import { drivelineDrive, twoAxleDrive, type DrivelineRecords, type OneAxleDrive, type TwoAxleDrive } from '../drivetrain/driveline.ts';
import { awdCarById } from './awd-cars.ts';
import { buildAwdDrive } from './car-drive.ts';
import { carById } from './cars.ts';
import { DESIGN_ENGINE_PREFIX } from './design-engines.ts';
import { drivelineById } from './drivelines.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import type { BodyCarId } from './ids.ts';

/** The torque map of a CarRecord's engine: the catalogue's, or a design's own; undefined for an id nobody knows. */
export function carEngineMap(id: string): EngineTorqueMap | undefined {
  if (!id.startsWith(DESIGN_ENGINE_PREFIX)) {
    const spec = engineById(id);
    return spec && catalogueTorqueMap(spec);
  }
  const design = decodeDesign(id.slice(DESIGN_ENGINE_PREFIX.length));
  return design ? torqueMapFor(design, evaluate(design)) : undefined;
}

/** The records of a car with a driveline and a gearbox; throws for a car that has none or has motors on its axles. */
export function drivelineRecords(carId: BodyCarId): DrivelineRecords {
  const car = carById(carId);
  const driveline = drivelineById(carId);
  if (!car || !driveline) throw new Error(`no driveline of ${carId}`);
  if (!('gearbox' in driveline.power)) throw new Error(`${carId}: its axles are driven by motors, not by a gearbox`);
  const gearbox = gearboxById(driveline.power.gearbox);
  const map = carEngineMap(car.engine);
  if (!gearbox || !map) throw new Error(`${carId}: its gearbox or its engine is not on the site`);
  return { car, driveline, gearbox, map };
}

/** A car with both axles driven, ready to drive. */
export const buildTwoAxleDrive = (carId: BodyCarId, o: AwdDriveOptions = {}): TwoAxleDrive => twoAxleDrive(drivelineRecords(carId), o);

/** Any car with a gearbox and a driveline ready to drive, on one axle or on both. */
export const buildDrivelineDrive = (carId: BodyCarId): OneAxleDrive | TwoAxleDrive => drivelineDrive(drivelineRecords(carId));

/** A car whose engine turns both axles ready to drive, from its AwdCar or its own Driveline; null for every other car. */
export function fourWheelDrive(carId: BodyCarId): AwdDrive | null {
  if (awdCarById(carId)) return buildAwdDrive(carId);
  const d = drivelineById(carId);
  return d?.driven === 'both' && 'gearbox' in d.power ? buildTwoAxleDrive(carId) : null;
}
