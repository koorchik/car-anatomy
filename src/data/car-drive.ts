// A catalogue car's drive by its id: finds the car's record, its DriveCar, gearbox and engine, and hands them to
// carDriveOf (src/drivetrain/car-model.ts). The lookup lives here and not in the drivetrain core, which imports no
// text data (tests/worklet-imports.test.ts). Main thread, scripts and tests only.

import { catalogueTorqueMap } from '../designer/torque-map.ts';
import { carDriveOf, type CarDrive, type CarDriveOptions } from '../drivetrain/car-model.ts';
import { automaticDriveOf, type AutomaticDrive } from '../drivetrain/automatic-car.ts';
import { automaticCarById } from './automatic-cars.ts';
import { carById } from './cars.ts';
import { cvtCarById } from './cvt-cars.ts';
import { cvtDriveOf, type CvtDrive } from '../drivetrain/cvt-car.ts';
import { driveCarById } from './drive-cars.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';
import { hybridCarById } from './hybrid-cars.ts';
import { powerSplitDriveOf, type PowerSplitDrive } from '../drivetrain/power-split-car.ts';
import { awdDriveOf, type AwdDrive, type AwdDriveOptions } from '../drivetrain/awd.ts';
import { twoAxleDrive } from '../drivetrain/driveline.ts';
import { awdCarById } from './awd-cars.ts';
import { centreLevelOptions } from './centre-levels.ts';
import { drivelineById } from './drivelines.ts';
import type { BodyCarId } from './ids.ts';

/** A car of DRIVE_CARS ready to drive: throws when its record has no dynamics yet. */
export function buildCarDrive(carId: BodyCarId, o: CarDriveOptions = {}): CarDrive {
  const drive = driveCarById(carId);
  const car = carById(carId);
  if (!drive || !car) throw new Error(`no drive car ${carId}`);
  if (!drive.dynamics) throw new Error(`${carId}: its DriveCar has no dynamics yet (stage K2b)`);
  const gearbox = gearboxById(drive.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${drive.gearbox} or engine ${car.engine} not in the catalogue`);
  return carDriveOf({ car, drive, gearbox, map: catalogueTorqueMap(engine) }, o);
}

const lapDrives = new Map<string, CarDrive | null>();

/**
 * The drive the canonical lap takes a car's real gearbox from (stage K7, lap level L1): a car of DRIVE_CARS that can
 * drive (its record has dynamics, two driven wheels); null for every other car, which keeps the stand-in box. Cached:
 * building the core is the dear part.
 */
export function lapCarDrive(carId: string): CarDrive | null {
  const hit = lapDrives.get(carId);
  if (hit !== undefined) return hit;
  const drive = driveCarById(carId);
  const car = carById(carId);
  const cd = drive?.dynamics && car && car.drive !== 'awd' ? buildCarDrive(car.id) : null;
  lapDrives.set(carId, cd);
  return cd;
}

const lapAwdDrives = new Map<string, AwdDrive | null>();

/** The same for a car of AWD_CARS, both axles driven; null for every other car. Cached. */
export function lapAwdDrive(carId: BodyCarId): AwdDrive | null {
  let hit = lapAwdDrives.get(carId);
  if (hit === undefined) lapAwdDrives.set(carId, (hit = awdCarById(carId) ? buildAwdDrive(carId) : null));
  return hit;
}

/** A power-split car of HYBRID_CARS ready to drive (stage K15a). */
export function buildPowerSplitDrive(carId: BodyCarId): PowerSplitDrive {
  const hybrid = hybridCarById(carId);
  const car = carById(carId);
  if (!hybrid || !car) throw new Error(`no hybrid car ${carId}`);
  const gearbox = gearboxById(hybrid.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${hybrid.gearbox} or engine ${car.engine} not in the catalogue`);
  return powerSplitDriveOf({ car, hybrid, gearbox, map: catalogueTorqueMap(engine), engine });
}

/** A car with a planetary automatic of AUTOMATIC_CARS ready to drive (stage K12b). */
export function buildAutomaticDrive(carId: BodyCarId): AutomaticDrive {
  const auto = automaticCarById(carId);
  const car = carById(carId);
  if (!auto || !car) throw new Error(`no automatic car ${carId}`);
  const gearbox = gearboxById(auto.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${auto.gearbox} or engine ${car.engine} not in the catalogue`);
  return automaticDriveOf({ car, auto, gearbox, map: catalogueTorqueMap(engine) });
}

/** A CVT car of CVT_CARS ready to drive (stage K14). */
export function buildCvtDrive(carId: BodyCarId): CvtDrive {
  const cvt = cvtCarById(carId);
  const car = carById(carId);
  if (!cvt || !car) throw new Error(`no CVT car ${carId}`);
  const gearbox = gearboxById(cvt.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${cvt.gearbox} or engine ${car.engine} not in the catalogue`);
  return cvtDriveOf({ car, cvt, gearbox, map: catalogueTorqueMap(engine), engine });
}

/** A four-wheel-drive car of AWD_CARS ready to drive (stage K16a). */
export function buildAwdDrive(carId: BodyCarId, o: AwdDriveOptions = {}): AwdDrive {
  const awd = awdCarById(carId);
  const car = carById(carId);
  if (!awd || !car) throw new Error(`no AWD car ${carId}`);
  const gearbox = gearboxById(awd.gearbox);
  const engine = engineById(car.engine);
  if (!gearbox || !engine) throw new Error(`${carId}: gearbox ${awd.gearbox} or engine ${car.engine} not in the catalogue`);
  return awdDriveOf({ car, awd, gearbox, map: catalogueTorqueMap(engine) }, o);
}

/** A car with both axles driven through its Driveline (stage V3a1), whichever record holds it. Throws for one without. */
export function buildAwdLineDrive(carId: BodyCarId, o: AwdDriveOptions = {}): AwdDrive {
  const driveline = drivelineById(carId);
  if (driveline?.driven !== 'both' || !('gearbox' in driveline.power)) throw new Error(`${carId} has no driveline with both axles driven`);
  const car = carById(carId);
  const gearbox = gearboxById(driveline.power.gearbox);
  const engine = car && engineById(car.engine);
  if (!car || !gearbox || !engine) throw new Error(`${carId}: its record, gearbox ${driveline.power.gearbox} or engine is not in the catalogue`);
  return twoAxleDrive({ car, driveline, gearbox, map: catalogueTorqueMap(engine) }, o);
}

/** A car ready to drive whichever axles its engine turns: `'awd' in drive` tells the two apart. Throws for a car without a drive. */
export const buildAnyDrive = (carId: BodyCarId): CarDrive | AwdDrive => (drivelineById(carId)?.driven === 'both' ? buildAwdLineDrive(carId, centreLevelOptions(carId)) : buildCarDrive(carId));
