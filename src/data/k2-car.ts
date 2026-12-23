// The car of a K2 run by its id (drive-layout/k2-runs.ts, stage V2c1): finds the car's record, its driveline, gearbox,
// engine and chassis, puts the asked lane's axles under it (k2-lanes.ts) and the visitor's figures on it. A request is
// plain data that crosses to the worker (k2-runs-worker.ts). Like car-drive.ts, the lookup lives with the data. Worker,
// main thread, scripts and tests.

import { synthConfig } from '../audio/synth.ts';
import { laneDriveline, laneLocked, type K2Lane } from '../drive-layout/k2-lanes.ts';
import { CIRCLE_RUN, k2CarOf, K2Run, LAUNCH_RUN, TIGHT_TURN_RUN, type CircleRun, type K2Car, type K2RunKind, type LaunchRun, type TightTurnRun } from '../drive-layout/k2-runs.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import type { CarDrive } from '../drivetrain/car-model.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { drivelineDrive, twoAxleDrive, type Driveline } from '../drivetrain/driveline.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { buildChassis } from '../suspension/chassis.ts';
import type { CarBody } from '../vehicle/car.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import { carEngineSpec } from './car-engine.ts';
import { carById } from './cars.ts';
import { carEngineMap } from './driveline-drive.ts';
import { drivelineById } from './drivelines.ts';
import { gearboxById } from './gearboxes.ts';
import { k2ChassisDesign } from './k2-chassis.ts';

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
  /** Ties the axles or leaves them free (K2Ground.lockCentre); by default as the lane has it, and the car's own drive as made. */
  lockCentre?: boolean;
  /** Backlash of both axles, times a usual driveline's: the record then holds its blows. None by default, as in the race. */
  lashScale?: number;
  /** What of the protocol is not its own default; its `kind` is the race's launch when left out. */
  run?: K2RunRequest;
}

/** LAUNCH_RUN, CIRCLE_RUN or TIGHT_TURN_RUN with these changes. */
export type K2RunRequest = Partial<LaunchRun> | ({ kind: 'circle' } & Partial<CircleRun>) | ({ kind: 'tight-turn' } & Partial<TightTurnRun>);

const RUNS: Readonly<Record<K2RunKind, LaunchRun | CircleRun | TightTurnRun>> = { launch: LAUNCH_RUN, circle: CIRCLE_RUN, 'tight-turn': TIGHT_TURN_RUN };

/** The car's own driveline with a gearbox, whichever record of the site holds it; undefined for a car without one. */
export function ownDriveline(carId: string): Driveline | undefined {
  const own = drivelineById(carId);
  return own && 'gearbox' in own.power ? own : undefined;
}

/** Whether a car can run at K2: it has a driveline with its dynamics and a chassis, the suspension section's or a stand-in (k2-chassis.ts). */
export const hasK2Car = (carId: string): boolean => !!k2ChassisDesign(carId) && !!ownDriveline(carId);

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
export function k2Build(r: Pick<K2Request, 'car' | 'lane' | 'figures' | 'splitFront' | 'lashScale'>): K2Build {
  const own = ownDriveline(r.car);
  const record = carById(r.car);
  const chassisDesign = k2ChassisDesign(r.car);
  if (!own || !record || !chassisDesign) throw new Error(`${r.car} has no K2 car: it needs a driveline and a chassis`);
  if (!('gearbox' in own.power)) throw new Error(`${r.car}: the K2 run drives a gearbox`);
  const gearbox = gearboxById(own.power.gearbox);
  const spec = carEngineSpec(record.engine);
  const map = carEngineMap(record.engine);
  if (!gearbox || !spec || !map) throw new Error(`${r.car}: gearbox ${own.power.gearbox} or engine ${record.engine} not in the catalogue`);
  const figures = r.figures ?? {};
  const car = withFigures(record, figures);
  const driveline = laneDriveline(own, r.lane, { car, box: gearboxSpec(gearbox) }, r.splitFront);
  // The tyre stays the one the car came on, fitted to its own load, as launch-car.ts keeps it: a heavier setup has a
  // little less friction from the same tyre.
  const records = { car, driveline, gearbox, map };
  if (r.lashScale && driveline.driven !== 'both') throw new Error(`${r.car}: a run has backlash with both axles driven alone`);
  const drive = { ...(r.lashScale ? twoAxleDrive(records, { lashScale: r.lashScale }) : drivelineDrive(records)), tyre: tyreFor(record) };
  const design = {
    ...chassisDesign,
    massKg: figures.massKg ?? chassisDesign.massKg,
    frontShare: figures.frontShare ?? chassisDesign.frontShare,
    cgHeightMm: figures.cgHeightM === undefined ? chassisDesign.cgHeightMm : figures.cgHeightM * 1000,
  };
  const chassis = buildChassis(catalogueChassis(design));
  return { drive, car: k2CarOf(drive, chassis, synthConfig(buildEngine(spec)).sim) };
}

/** A request's run, to be advanced. */
export function k2RunOf(r: K2Request, stepS?: number): K2Run {
  // A field left undefined is one left out, as k2Key counts it: a page may build its request with optional values.
  const changes = Object.fromEntries(Object.entries(r.run ?? {}).filter(([, v]) => v !== undefined));
  const run = { ...RUNS[r.run?.kind ?? 'launch'], ...changes } as LaunchRun | CircleRun | TightTurnRun;
  const lockCentre = r.lockCentre ?? (laneLocked(r.lane) ? true : undefined);
  return new K2Run(k2Build(r).car, { ...run, surfaceMu: r.surfaceMu, ...(lockCentre === undefined ? {} : { lockCentre }) }, stepS);
}
