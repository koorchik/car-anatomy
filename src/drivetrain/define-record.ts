// The doors from the drivetrain's files (src/data/drive-cars/, awd-cars/, automatic-cars/, cvt-cars/, hybrid-cars/,
// bikes/, drivelines/, gearboxes/) to their typed records, as defineCar is for the cars. A file writes plain numbers, whose
// fields' names or comments say the unit (clampN: 5200), and its door checks what a type cannot see before it names the
// units. A wrong record throws as its module loads, with the car's or the gearbox's id and the field's path. It runs once
// a page, never in a frame.

import { eachNumber, hasPath } from '../shared/record-check.ts';
import type { Plain } from '../shared/units.ts';
import type { AutomaticCar } from './automatic-car.ts';
import type { AwdCar } from './awd-car.ts';
import type { BikeRecord } from './bike.ts';
import type { GearboxRecord } from './catalogue.ts';
import type { CvtCar } from './cvt-car.ts';
import type { DriveCar } from './drive-car.ts';
import type { Driveline } from './driveline-record.ts';
import type { HybridCar } from './hybrid-car.ts';

/** Numbers that may be negative: places in the car, the shift of a profile, the side a crown wheel stands on. */
const SIGNED = /^driveline\.|^layout\.desc\./;

/** A record's numbers are finite, only a place may be negative, and `unverified` names fields the record has. */
function checked<T extends { unverified: readonly string[] }>(id: string, written: Plain<T>): T {
  const fail = (path: string, what: string): never => {
    throw new Error(`${id}: ${path} ${what}`);
  };
  eachNumber(written, (value, path) => {
    if (!Number.isFinite(value)) fail(path, `is ${value}, not a finite number`);
    if (value < 0 && !SIGNED.test(path)) fail(path, `is ${value}, less than nothing`);
  });
  const record = written as unknown as T;
  for (const path of record.unverified) if (!hasPath(record, path)) fail(`unverified '${path}'`, 'names no field of the record');
  return record;
}

/** A car with one driven axle, src/data/drive-cars/<id>.ts. */
export const defineDriveCar = (written: Plain<DriveCar>): DriveCar => checked<DriveCar>(written.car, written);

/** A car with a centre differential, src/data/awd-cars/<id>.ts. */
export const defineAwdCar = (written: Plain<AwdCar>): AwdCar => checked<AwdCar>(written.car, written);

/** A car with a torque converter, src/data/automatic-cars/<id>.ts. */
export const defineAutomaticCar = (written: Plain<AutomaticCar>): AutomaticCar => checked<AutomaticCar>(written.car, written);

/** A car with a variator, src/data/cvt-cars/<id>.ts. */
export const defineCvtCar = (written: Plain<CvtCar>): CvtCar => checked<CvtCar>(written.car, written);

/** A power-split hybrid, src/data/hybrid-cars/<id>.ts. */
export const defineHybridCar = (written: Plain<HybridCar>): HybridCar => checked<HybridCar>(written.car, written);

/** What carries the power to the wheels, src/data/drivelines/<id>.ts. */
export const defineDriveline = (written: Plain<Driveline>): Driveline => checked<Driveline>(written.car, written);

/** A motorcycle, src/data/bikes/<id>.ts. */
export const defineBike = (written: Plain<BikeRecord>): BikeRecord => checked<BikeRecord>(written.id, written);

/** A gearbox, src/data/gearboxes/<page>.ts. */
export const defineGearbox = (written: Plain<GearboxRecord>): GearboxRecord => checked<GearboxRecord>(written.id, written);
