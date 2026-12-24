// What a car of the scene «Two layouts side by side» is drawn from, by its id: its records with its gearbox and engine
// built, as DrivelineModel and ElectricDriveModel read them. How the same car runs is src/data/pair-cars.ts.

import { carEngineSpec } from '../../data/car-engine.ts';
import { drivelineRecords } from '../../data/driveline-drive.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { electricCarById } from '../../data/electric-cars.ts';
import { gearboxSpec } from '../../drivetrain/catalogue.ts';
import { buildEngine } from '../../engine/kinematics.ts';
import type { PairInputs } from './pair-model.ts';
import type { BodyCarId } from '../../data/ids.ts';

export function pairInputs(id: BodyCarId): PairInputs {
  const electric = electricCarById(id);
  if (electric) return { car: electric, driveline: drivelineById(id)! };
  const { car, driveline, gearbox } = drivelineRecords(id);
  return { car, driveline, engine: buildEngine(carEngineSpec(car.engine)!), gearbox: gearboxSpec(gearbox) };
}
