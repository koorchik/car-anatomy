// The car of a K2 run by its id (drive-layout/k2-runs.ts, stage V2c1): finds the car's record, its driveline, gearbox,
// engine and chassis, puts the asked lane's axles under it (k2-lanes.ts) and the visitor's figures on it. A request is
// plain data that crosses to the worker (k2-runs-worker.ts). Like car-drive.ts, the lookup lives with the data. Worker,
// main thread, scripts and tests.

import { synthConfig } from '../audio/synth.ts';
import { catalogueTorqueMap } from '../designer/torque-map.ts';
import { laneDriveline, laneLocked, type K2Lane } from '../drive-layout/k2-lanes.ts';
import { k2CarOf, K2Run, LAUNCH_RUN, type K2Car, type K2Protocol } from '../drive-layout/k2-runs.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import type { CarDrive } from '../drivetrain/car-model.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { drivelineDrive, drivelineOfAwdCar, drivelineOfDriveCar, type Driveline } from '../drivetrain/driveline.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { catalogueChassis, catalogueEntry } from '../suspension-designer/catalogue.ts';
import { buildChassis } from '../suspension/chassis.ts';
import type { CarBody } from '../vehicle/car.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import { awdCarById } from './awd-cars.ts';
import { carById } from './cars.ts';
import { driveCarById } from './drive-cars.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';

/** A car's figures the visitor may move; what is absent stays the car's own. SI, the mass with the driver. */
export interface K2Figures {
  massKg?: number;
  frontShare?: number;
  cgHeightM?: number;
}

export interface K2Request {
  /** Shared car id: a car with a chassis (hasK2Car). */
  car: string;
  lane: K2Lane;
  figures?: K2Figures;
  /** Front share of the free centre in the 'split' lane. */
  splitFront?: number;
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR. */
  surfaceMu: [number, number, number, number];
  /** Shorter or longer than the race's launch. */
  run?: Partial<Pick<K2Protocol, 'toKmh' | 'toM' | 'maxS'>>;
}

/** The car's own driveline, whichever record of the site holds it; undefined for a car without one. */
export function ownDriveline(carId: string): Driveline | undefined {
  const awd = awdCarById(carId);
  if (awd) return drivelineOfAwdCar(awd);
  const drive = driveCarById(carId);
  return drive?.dynamics ? drivelineOfDriveCar(drive) : undefined;
}

/** Whether a car can run at K2: it has a driveline with its dynamics and a chassis in the suspension section. */
export const hasK2Car = (carId: string): boolean => !!catalogueEntry(carId) && !!ownDriveline(carId);

/** The record with the visitor's figures on it. */
export const withFigures = <C extends CarBody>(car: C, f: K2Figures): C => ({
  ...car,
  ...(f.massKg === undefined ? {} : { massKg: f.massKg, massBasis: 'eu' as const }),
  body: { ...car.body, frontShare: f.frontShare ?? car.body.frontShare, cgHeightM: f.cgHeightM ?? car.body.cgHeightM },
});

export interface K2Build {
  drive: CarDrive | AwdDrive;
  car: K2Car;
}

/** The car of a request, ready to run. Throws for a car without a driveline or a chassis. */
export function k2Build(r: Pick<K2Request, 'car' | 'lane' | 'figures' | 'splitFront'>): K2Build {
  const own = ownDriveline(r.car);
  const record = carById(r.car);
  const entry = catalogueEntry(r.car);
  if (!own || !record || !entry) throw new Error(`${r.car} has no K2 car: it needs a driveline and a chassis`);
  if (!('gearbox' in own.power)) throw new Error(`${r.car}: the K2 run drives a gearbox`);
  const gearbox = gearboxById(own.power.gearbox);
  const spec = engineById(record.engine);
  if (!gearbox || !spec) throw new Error(`${r.car}: gearbox ${own.power.gearbox} or engine ${record.engine} not in the catalogue`);
  const figures = r.figures ?? {};
  const car = withFigures(record, figures);
  const driveline = laneDriveline(own, r.lane, { car, box: gearboxSpec(gearbox) }, r.splitFront);
  // The tyre stays the one the car came on, fitted to its own load, as launch-car.ts keeps it: a heavier setup has a
  // little less friction from the same tyre.
  const drive = { ...drivelineDrive({ car, driveline, gearbox, map: catalogueTorqueMap(spec) }), tyre: tyreFor(record) };
  const design = {
    ...entry.design,
    massKg: figures.massKg ?? entry.design.massKg,
    frontShare: figures.frontShare ?? entry.design.frontShare,
    cgHeightMm: figures.cgHeightM === undefined ? entry.design.cgHeightMm : figures.cgHeightM * 1000,
  };
  const chassis = buildChassis(catalogueChassis(design));
  return { drive, car: k2CarOf(drive, chassis, synthConfig(buildEngine(spec)).sim) };
}

/** A request's run, to be advanced. */
export function k2RunOf(r: K2Request, stepS?: number): K2Run {
  return new K2Run(k2Build(r).car, { ...LAUNCH_RUN, ...r.run, surfaceMu: r.surfaceMu, lockCentre: laneLocked(r.lane) }, stepS);
}
