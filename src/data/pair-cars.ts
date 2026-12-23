// The cars the scene «Two layouts side by side» can stand next to each other: every car of the drivetrains section with a
// driveline, whatever turns its wheels, ready to run (src/drive-layout/pair-rig.ts). The records of the ones with a
// gearbox bring the engine catalogue and the designer's model, so this comes with the page's own chunk.

import { BothAxlesCar, MotorsCar, OneAxleCar, type PairCar } from '../drive-layout/pair-rig.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { twoAxleDrive } from '../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../drivetrain/electric.ts';
import { buildEngine } from '../engine/kinematics.ts';
import type { PairInputs } from '../scene/driveline/pair-model.ts';
import { carBodyById } from './car-bodies.ts';
import { carEngineSpec } from './car-engine.ts';
import { cgHeightOf } from './drive-layouts.ts';
import { drivelineRecords } from './driveline-drive.ts';
import { drivelineById } from './drivelines.ts';
import { electricCarById } from './electric-cars.ts';

/** A car on its rig, standing. */
export function pairCar(id: string): PairCar {
  const electric = electricCarById(id);
  const driveline = drivelineById(id);
  if (!driveline) throw new Error(`${id}: no driveline to stand in a pair`);
  if (electric) return new MotorsCar(electric, electricDriveOf(electricBodyOf(electric), driveline));
  const records = drivelineRecords(id);
  return driveline.driven === 'both' ? new BothAxlesCar(() => twoAxleDrive(records)) : new OneAxleCar(records, cgHeightOf(carBodyById(id)!).m);
}

/** What its model is built from. */
export function pairInputs(id: string): PairInputs {
  const electric = electricCarById(id);
  if (electric) return { car: electric, driveline: drivelineById(id)! };
  const { car, driveline, gearbox } = drivelineRecords(id);
  return { car, driveline, engine: buildEngine(carEngineSpec(car.engine)!), gearbox: gearboxSpec(gearbox) };
}
