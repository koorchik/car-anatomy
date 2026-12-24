// The cars the scene «Two layouts side by side» can stand next to each other: every car of the drivetrains section with a
// driveline, whatever turns its wheels, ready to run (src/drive-layout/pair-rig.ts); what it is drawn from is src/scene/driveline/pair-inputs.ts. The records of the ones with a
// gearbox bring the engine catalogue and the designer's model, so this comes with the page's own chunk.

import { BothAxlesCar, MotorsCar, OneAxleCar, type PairCar } from '../drive-layout/pair-rig.ts';
import { twoAxleDrive } from '../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../drivetrain/electric.ts';
import { Metres } from '../shared/units.ts';
import { carBodyById } from './car-bodies.ts';
import { cgHeightOf } from './drive-layouts.ts';
import { drivelineRecords } from './driveline-drive.ts';
import { drivelineById } from './drivelines.ts';
import { electricCarById } from './electric-cars.ts';
import type { BodyCarId } from './ids.ts';

/** A car on its rig, standing. */
export function pairCar(id: BodyCarId): PairCar {
  const electric = electricCarById(id);
  const driveline = drivelineById(id);
  if (!driveline) throw new Error(`${id}: no driveline to stand in a pair`);
  if (electric) return new MotorsCar(electric, electricDriveOf(electricBodyOf(electric), driveline));
  const records = drivelineRecords(id);
  return driveline.driven === 'both' ? new BothAxlesCar(() => twoAxleDrive(records)) : new OneAxleCar(records, Metres(cgHeightOf(carBodyById(id)!).m));
}
