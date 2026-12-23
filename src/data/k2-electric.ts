// The K2 run of a car with motors by its id (stage V4e), and the one door to a K2 run of any car: an electric car's
// launch (drive-layout/k2-electric.ts) or that of a car with a gearbox (k2-car.ts). The worker and the page's runner
// (ui/drivetrains/k2-runner.ts) ask here.
//
// The suspension section does not have the electric cars, so the chassis is a stand-in: typical axles of the layouts
// below on the record's mass, wheelbase, tracks and tyres, with the record's own road load. A page may show how the
// drive pushes the car on it, but no figure of its suspension.

import { laneMotors } from '../drive-layout/electric-lanes.ts';
import { ElectricK2Run, type ElectricLaunch } from '../drive-layout/k2-electric.ts';
import type { K2Record } from '../drive-layout/k2-record.ts';
import { LAUNCH_RUN } from '../drive-layout/k2-runs.ts';
import { electricBodyOf, electricDriveOf, type ElectricDrive } from '../drivetrain/electric.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { figuresDesign, recordFigures, type CarFigures } from '../suspension-designer/page-cars.ts';
import { buildChassis, type Chassis } from '../suspension/chassis.ts';
import { drivingMassKg, type ElectricCar } from '../vehicle/car.ts';
import { roadLoadCoeffs } from '../vehicle/road-load.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { designRunOf } from './design-run.ts';
import { cgHeightOf } from './drive-layouts.ts';
import { drivelineById } from './drivelines.ts';
import { electricCarById } from './electric-cars.ts';
import { hasK2Car, k2RunOf, withFigures, type K2Figures, type K2Request } from './k2-car.ts';

/** Suspension layouts of the electric cars, front and rear: the owner's manual's for the Model 3. */
const LAYOUTS: Readonly<Record<string, CarFigures['layouts']>> = {
  'tesla-model-3-lr-awd': ['double-wishbone', 'multilink'],
};

/** A K2 run being worked out, whatever turns the wheels. */
export interface K2Runnable {
  advance(steps?: number): boolean;
  finish(): K2Record;
  readonly record: K2Record;
}

/** The record as the section drives it: with the registry's height of the centre of mass and the visitor's figures. */
const carWith = (car: ElectricCar, f: K2Figures = {}): ElectricCar => withFigures(car, { ...f, cgHeightM: f.cgHeightM ?? cgHeightOf(car).m });

/** An electric car ready to drive on its own driveline, or on the motor of one axle ('fwd', 'rwd'). The tyre stays fitted to the car as made, as k2Build keeps it. */
export function electricDriveById(id: string, figures?: K2Figures, lane: K2Request['lane'] = 'own'): ElectricDrive {
  const car = electricCarById(id);
  const driveline = drivelineById(id);
  if (!car || !driveline) throw new Error(`${id}: no electric car with a driveline`);
  return electricDriveOf({ ...electricBodyOf(carWith(car, figures)), tyre: tyreFor(car) }, laneMotors(driveline, lane));
}

/** The stand-in chassis of an electric car (see above), on its own tyres or another choice. */
export function electricChassis(id: string, figures?: K2Figures, tyre?: TyreId): Chassis {
  const record = electricCarById(id);
  if (!record || !Object.hasOwn(LAYOUTS, id)) throw new Error(`${id}: no electric car with a chassis`);
  const car = carWith(record, figures);
  const spec = catalogueChassis({ ...figuresDesign(recordFigures(car, LAYOUTS[id]!)), tyre: tyre ?? car.tyre.id });
  // Rolling resistance grows with the mass, drag does not, as designLongitudinal has it (suspension-designer/to-spec.ts).
  const own = roadLoadCoeffs(record);
  const massKg = drivingMassKg(car);
  const k = massKg / drivingMassKg(record);
  return buildChassis({ ...spec, longitudinal: { ...spec.longitudinal, roadLoad: { ...own, a: own.a * k, b: own.b * k, massKg } } });
}

/** An electric car's launch: with both motors ('own', or 'ideal', for their program follows the load), or with one of them.
 *  It has no lane of a fixed split and no centre to tie: they are about the axles behind a gearbox. Its runs in a turn are not there yet: their driver holds a clutch and a gear (turn-driver.ts). */
export function electricRunOf(r: K2Request, stepS?: number): ElectricK2Run {
  const { kind = 'launch', ...run } = r.run ?? {};
  if (kind !== 'launch') throw new Error(`${r.car}: motors have no '${kind}' run`);
  if (r.lockCentre) throw new Error(`${r.car}: no centre to lock between the motors`);
  // A field left undefined is one left out, as k2RunOf has it.
  const { toKmh, toM, maxS } = { ...LAUNCH_RUN, ...Object.fromEntries(Object.entries(run).filter(([, v]) => v !== undefined)) };
  const protocol: ElectricLaunch = { toKmh, toM, maxS, surfaceMu: r.surfaceMu };
  return new ElectricK2Run(electricDriveById(r.car, r.figures, r.lane), electricChassis(r.car, r.figures), protocol, stepS);
}

/** Whether a car can run at K2, with a gearbox or with motors. */
export const hasK2Run = (id: string): boolean => hasK2Car(id) || !!electricCarById(id);

/** Any car's K2 run, or a drivetrain design's, to be advanced. */
export const anyK2RunOf = (r: K2Request): K2Runnable => (r.design !== undefined ? designRunOf(r) : electricCarById(r.car) ? electricRunOf(r) : k2RunOf(r));
