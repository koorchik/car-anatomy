// The driveline of any car of the site by the shared car id (stage V4a): what the drivetrains section shows, builds and
// compares. A car that has a DriveCar or an AwdCar is read through the adapters of driveline-record.ts, so its facts stay
// written once; a drive neither of them can describe (a part-time one, a coupling to the front axle, two clutches in place
// of a differential, motors) is a Driveline of its own in src/data/drivelines/<id>.ts, one import and one line in
// OWN_DRIVELINES below. Plain data: it loads neither the gearbox derivation nor an engine.

import { drivelineOfAwdCar, drivelineOfDriveCar, type Driveline } from '../drivetrain/driveline-record.ts';
import { awdCarById } from './awd-cars.ts';
import { driveCarById } from './drive-cars.ts';
import { FORD_FOCUS_RS_MK3 } from './drivelines/ford-focus-rs-mk3.ts';
import { LUAZ_969M } from './drivelines/luaz-969m.ts';
import { PORSCHE_911_CARRERA_4_992 } from './drivelines/porsche-911-carrera-4-992.ts';
import { TESLA_MODEL_3_LR_AWD } from './drivelines/tesla-model-3-lr-awd.ts';

/** The cars described as a Driveline, in the order of the section's pages. None of them has a DriveCar or an AwdCar. */
export const OWN_DRIVELINES: readonly Driveline[] = [
  LUAZ_969M,
  PORSCHE_911_CARRERA_4_992,
  FORD_FOCUS_RS_MK3,
  TESLA_MODEL_3_LR_AWD,
];

const read = new Map<string, Driveline | undefined>();

function find(id: string): Driveline | undefined {
  const own = OWN_DRIVELINES.find((d) => d.car === id);
  if (own) return own;
  const awd = awdCarById(id);
  if (awd) return drivelineOfAwdCar(awd);
  const drive = driveCarById(id);
  // A DriveCar without dynamics can be shown but not driven, and the adapter refuses it.
  return drive?.dynamics ? drivelineOfDriveCar(drive) : undefined;
}

/** A car's driveline, the same object on every call; undefined for a car that has none. */
export function drivelineById(id: string): Driveline | undefined {
  if (!read.has(id)) read.set(id, find(id));
  return read.get(id);
}
