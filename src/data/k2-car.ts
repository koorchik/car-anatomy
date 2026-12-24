// The car of a K2 run by its id (drive-layout/k2-runs.ts, stage V2c1): finds the car's record, its driveline, gearbox,
// engine and chassis, puts the asked lane's axles under it (k2-lanes.ts) and the visitor's figures on it. A request is
// plain data that crosses to the worker (k2-runs-worker.ts). Like car-drive.ts, the lookup lives with the data. Worker,
// main thread, scripts and tests.

import { synthConfig } from '../audio/synth-config.ts';
import { laneDriveline, laneLocked, type K2Lane } from '../drive-layout/k2-lanes.ts';
import { CIRCLE_RUN, k2CarOf, K2Run, LAUNCH_RUN, PEDAL_RUN, RAMP_RUN, TIGHT_TURN_RUN, type CircleRun, type K2Car, type K2RunKind, type K2RunSpec, type LaunchRun, type PedalRun, type RampRun, type TightTurnRun } from '../drive-layout/k2-runs.ts';
import type { AwdDrive, AwdDriveOptions } from '../drivetrain/awd.ts';
import type { CarDrive } from '../drivetrain/car-model.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { withModes } from '../drivetrain/control/drive-mode.ts';
import type { VectoringSplit } from '../drivetrain/control/vectoring.ts';
import { oneAxleDrive, twoAxleDrive, type AxleDevice, type AxleName, type BrakeControlDef, type Driveline } from '../drivetrain/driveline.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { Kilograms, Millimetres, type Seconds } from '../shared/units.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import { axleOf, withAxle, type ChassisDesign } from '../suspension-designer/design.ts';
import { onTyre } from '../suspension-designer/tyre-fit.ts';
import { rampIndex, type RampIndex } from '../suspension/articulation.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { chassisSizes } from '../suspension/chassis-tyres.ts';
import { tyreRadiiM, type CarBody, type CarRecord } from '../vehicle/car.ts';
import { onChassis } from '../vehicle/car-tyre.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { carEngineSpec } from './car-engine.ts';
import { carById } from './cars.ts';
import { driveModesOfBox } from './drive-modes.ts';
import { carEngineMap } from './driveline-drive.ts';
import { drivelineById } from './drivelines.ts';
import { gearboxById } from './gearboxes.ts';
import { k2ChassisDesign } from './k2-chassis.ts';
import type { BodyCarId } from './ids.ts';

/** A car's figures the visitor may move; what is absent stays the car's own. SI, the mass with the driver. */
export interface K2Figures {
  massKg?: number;
  frontShare?: number;
  cgHeightM?: number;
}

/** What stands in the differentials instead of what the car is made with; a unit with a clutch for each wheel too. */
export interface K2Devices {
  front?: AxleDevice;
  rear?: AxleDevice;
  /** Of a car with both axles driven (AwdDriveOptions.centre). */
  centre?: AwdDriveOptions['centre'];
}

export interface K2Request {
  /** Shared car id: a car with a chassis (hasK2Car). */
  car: BodyCarId;
  lane: K2Lane;
  /** A design of the drivetrain designer by its code (design-run.ts), in place of the lane and the figures. */
  design?: string;
  figures?: K2Figures;
  /** Front share of the free centre in the 'split' lane. */
  splitFront?: number;
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR. */
  surfaceMu: [number, number, number, number];
  /** Devices in place of the car's own, by the visitor's setup. Any lane takes the ones for the axles it drives; `centre`
   *  goes to a lane with both axles driven, so ask for it only in the car's own. */
  devices?: K2Devices;
  /** Ties the axles or leaves them free (K2Ground.lockCentre); by default as the lane has it, and the car's own drive as made. */
  lockCentre?: boolean;
  /** The level of the clutch beside the centre gears (K2Ground.centreClutch); the clutch itself comes with devices.centre. */
  centreClutch?: number;
  /** What the brakes do for the driveline in place of the car's own; null: nothing. */
  brakes?: BrakeControlDef | null;
  /** The split of a twin-clutch axle in place of its control's law (K2Ground.sideSplit). */
  sideSplit?: VectoringSplit;
  /** The drive mode by its id (drive-modes.ts); absent: the car runs without any, as before. */
  mode?: string;
  /** Backlash of both axles, times a usual driveline's: the record then holds its blows. None by default, as in the race. */
  lashScale?: number;
  /** Each axle on a tyre of its own size (car-tyre.ts, onChassis): across the road a larger one holds more of the load over it,
   *  along it the drivetrain's tyre stays. Without it all four wheels have the drivetrain's, as the section's other runs (stage W8). */
  sized?: boolean;
  /** The car on the tyres of another one, by its id: their sizes, on the same friction, the axles geared so that their shafts still turn alike. */
  tyresOf?: string;
  /** What of the protocol is not its own default; its `kind` is the race's launch when left out. */
  run?: K2RunRequest;
}

/** LAUNCH_RUN, CIRCLE_RUN, TIGHT_TURN_RUN, RAMP_RUN or PEDAL_RUN with these changes. */
export type K2RunRequest = Partial<LaunchRun> | ({ kind: 'circle' } & Partial<CircleRun>) | ({ kind: 'tight-turn' } & Partial<TightTurnRun>) | ({ kind: 'ramp' } & Partial<RampRun>) | ({ kind: 'pedal' } & Partial<PedalRun>);

const RUNS: Readonly<Record<K2RunKind, K2RunSpec>> = { launch: LAUNCH_RUN, circle: CIRCLE_RUN, 'tight-turn': TIGHT_TURN_RUN, ramp: RAMP_RUN, pedal: PEDAL_RUN };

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

/** The driveline with the request's devices in its driven axles and its brakes' part. */
function withDevices(d: Driveline, { devices, brakes }: Pick<K2Request, 'devices' | 'brakes'>): Driveline {
  const axle = (name: AxleName): Driveline['front'] => {
    const [own, device] = [d[name], devices?.[name]];
    return own && device ? { ...own, device } : own;
  };
  return { ...d, front: axle('front'), rear: axle('rear'), ...(brakes === undefined ? {} : { brake: brakes }) };
}

/** The record on the tyre sizes of another car; its own friction and the load it is fitted to stay. */
export function onTyresOf(car: CarRecord, other: string): CarRecord {
  const from = carById(other);
  if (!from) throw new Error(`${car.id}: no car ${other} to take tyres from`);
  return { ...car, tyre: { id: car.tyre.id, size: from.tyre.size, ...(from.tyre.sizeRear ? { sizeRear: from.tyre.sizeRear } : {}) } };
}

/** The driveline with the front axle geared so that the two shafts keep turning as they did, on tyres of other radii: a
 *  difference left there would wind the clutch between them up on a straight, and that is not what tyres do to a car. */
function gearedFor(d: Driveline, was: CarRecord, now: CarRecord): Driveline {
  if (!d.front || !d.rear) return d;
  const between = (car: CarRecord): number => {
    const { front, rear } = tyreRadiiM(car);
    return front / rear;
  };
  const { finalDrive } = d.front;
  return { ...d, front: { ...d.front, finalDrive: { ...finalDrive, ratio: (finalDrive.ratio * between(now)) / between(was) } } };
}

/** A chassis design standing on the tyres of a record: the hardpoints go up or down with the hub. */
function designOn(d: ChassisDesign, { tyre }: CarRecord): ChassisDesign {
  const at = (out: ChassisDesign, end: 'F' | 'R', text: string): ChassisDesign => {
    const { widthMm, aspect, rimIn } = parseTyreSize(text);
    return withAxle(out, end, onTyre(axleOf(out, end), { tyreWidthMm: widthMm, tyreAspect: aspect, rimIn }));
  };
  return at(at(d, 'F', tyre.size), 'R', tyre.sizeRear ?? tyre.size);
}

/** The car of a request, ready to run. Throws for a car without a driveline or a chassis. */
export function k2Build(r: Pick<K2Request, 'car' | 'lane' | 'figures' | 'splitFront' | 'devices' | 'brakes' | 'lashScale' | 'sized' | 'tyresOf'>): K2Build {
  const own = ownDriveline(r.car);
  const made = carById(r.car);
  const record = made && r.tyresOf !== undefined ? onTyresOf(made, r.tyresOf) : made;
  const ownDesign = k2ChassisDesign(r.car);
  const chassisDesign = ownDesign && record && record !== made ? designOn(ownDesign, record) : ownDesign;
  if (!own || !made || !record || !chassisDesign) throw new Error(`${r.car} has no K2 car: it needs a driveline and a chassis`);
  if (!('gearbox' in own.power)) throw new Error(`${r.car}: the K2 run drives a gearbox`);
  const gearbox = gearboxById(own.power.gearbox);
  const spec = carEngineSpec(record.engine);
  const map = carEngineMap(record.engine);
  if (!gearbox || !spec || !map) throw new Error(`${r.car}: gearbox ${own.power.gearbox} or engine ${record.engine} not in the catalogue`);
  const figures = r.figures ?? {};
  const car = withFigures(record, figures);
  const driveline = withDevices(laneDriveline(record === made ? own : gearedFor(own, made, record), r.lane, { car, box: gearboxSpec(gearbox) }, r.splitFront), r);
  // The tyre stays the one the car came on, fitted to its own load, as launch-car.ts keeps it: a heavier setup has a
  // little less friction from the same tyre.
  if (r.lashScale && driveline.driven !== 'both') throw new Error(`${r.car}: a run has backlash with both axles driven alone`);
  const parts = { car, driveline, gearbox, map };
  const centre = r.devices?.centre;
  const built = driveline.driven === 'both' ? twoAxleDrive(parts, { ...(centre ? { centre } : {}), ...(r.lashScale ? { lashScale: r.lashScale } : {}) }) : oneAxleDrive(parts);
  const drive = { ...built, tyre: tyreFor(record) };
  const design = {
    ...chassisDesign,
    massKg: Kilograms(figures.massKg ?? chassisDesign.massKg),
    frontShare: figures.frontShare ?? chassisDesign.frontShare,
    cgHeightMm: figures.cgHeightM === undefined ? chassisDesign.cgHeightMm : Millimetres(figures.cgHeightM * 1000),
  };
  const chassis = buildChassis(catalogueChassis(design));
  const tyre = r.sized ? onChassis(drive.tyre, chassisSizes(chassis.spec)) : drive.tyre;
  return { drive, car: k2CarOf(drive, chassis, synthConfig(buildEngine(spec)).sim, tyre) };
}

/** How far a car as made climbs a ramp under one front wheel before a wheel leaves the ground, the centre of mass `cgHeightM` up. */
export function k2RampIndex(carId: BodyCarId, cgHeightM: number): RampIndex {
  const design = k2ChassisDesign(carId);
  if (!design) throw new Error(`${carId} has no chassis`);
  return rampIndex(buildChassis(catalogueChassis({ ...design, cgHeightMm: Millimetres(cgHeightM * 1000) })));
}

/** A request's run, to be advanced. */
export function k2RunOf(r: K2Request, stepS?: number): K2Run {
  // A field left undefined is one left out, as k2Key counts it: a page may build its request with optional values.
  const changes = Object.fromEntries(Object.entries(r.run ?? {}).filter(([, v]) => v !== undefined));
  const run = { ...RUNS[r.run?.kind ?? 'launch'], ...changes } as K2RunSpec;
  const lockCentre = r.lockCentre ?? (laneLocked(r.lane) ? true : undefined);
  const { car } = k2Build(r);
  const box = ownDriveline(r.car)!.power;
  if (r.mode) car.load = withModes(car.load, driveModesOfBox('gearbox' in box ? box.gearbox : null)?.modes);
  return new K2Run(car, { ...run, surfaceMu: r.surfaceMu, ...(lockCentre === undefined ? {} : { lockCentre }), ...(r.centreClutch === undefined ? {} : { centreClutch: r.centreClutch }), ...(r.sideSplit ? { sideSplit: r.sideSplit } : {}), ...(r.mode ? { mode: r.mode } : {}) }, stepS as Seconds | undefined);
}
