// One description for every driveline of the site (stage V1a; drivetrains plan, decision 5): which axles are driven,
// what turns them (a gearbox, or motors), what sits between the axles, and each driven axle with its own device. It is
// plain data like DriveCar and AwdCar, and those two stay as they are: the adapters below read them, so a car's facts
// are still written once. A car neither of them can describe (a part-time drive, two clutches in place of the rear
// differential, a motor on each axle) is written as a Driveline.
//
// The shapes of the devices that come with stages V1b to V1d are declared here so that records and pages can name them;
// driveline.ts, which builds the core, refuses them with 'not yet' until they are in it.
//
// Types and adapters only: nothing here loads the gearbox derivation, so data files and registries may import it.

import type { AwdAxle, AwdCar, CentreDef, TransferDef } from './awd-car.ts';
import type { CouplingDef } from './control/coupling.ts';
import type { DriveCar, DrivelineGeometry, FinalDriveDesc, PropshaftDef } from './drive-car.ts';
import type { DifferentialDef } from './spec.ts';
import type { SuperpositionDef, TwinClutchDef, VectoringUnit } from './vectoring-axle.ts';

export type { SuperpositionDef, TwinClutchDef, VectoringUnit } from './vectoring-axle.ts';

/** The axles the engine or the motors turn. */
export type DrivenAxles = 'front' | 'rear' | 'both';
export type AxleName = 'front' | 'rear';

/** A motor on an axle, by the figures that bound its map; its reduction is the axle's final drive (stage V1d). */
export interface MotorAxleDef {
  maxNm: number;
  maxKw: number;
  maxRpm: number;
}

/** A motor per driven axle, null on an axle without one. */
export interface ElectricAxles {
  front: MotorAxleDef | null;
  rear: MotorAxleDef | null;
}

/** What turns the driveline: a gearbox record by its id (its engine is the car's), or motors. */
export type DrivelinePower = { gearbox: string } | { motors: ElectricAxles };

export type AxleDevice = DifferentialDef | TwinClutchDef | SuperpositionDef;

/** One driven axle. */
export interface DrivenAxle {
  finalDrive: FinalDriveDesc;
  /** What shares the torque between the two wheels. */
  device: AxleDevice;
  /**
   * The shaft that brings the drive to this axle's pinion, with its length: a propshaft, or a short shaft inside the
   * gearbox. Null when the pinion sits on the gearbox output, as in a transaxle.
   */
  shaft: AwdAxle['shaft'] | null;
  /** One halfshaft as a solid steel shaft between its joints, mm and m. */
  halfshaft: AwdAxle['halfshaft'];
  /** Reduction in each wheel hub, halfshaft over wheel (portal axles; stage V1b); null: the halfshaft turns the wheel. */
  hubRatio: number | null;
}

/** What joins the front and the rear axle of a car that drives both. */
export type InterAxleLink =
  /** Permanent: the centre gears with the devices on them. Its `device` is never the 'coupling' of AwdCar, which is the next kind. */
  | { kind: 'centre'; centre: CentreDef }
  /**
   * No gears: the `primary` axle is driven directly and the other one through the coupling. `overspeed` is the share by
   * which the other axle is geared to run ahead of the road when the coupling is closed, so that the coupling slips a
   * known way and its capacity caps the torque (stage V1b, as is a rear primary axle); 0: both geared alike.
   */
  | { kind: 'coupling'; primary: AxleName; coupling: CouplingDef; overspeed: number }
  /** Part-time: the `primary` axle is always driven, a dog the driver closes ties the other to it with no differential between them (stage V1b). */
  | { kind: 'dog'; primary: AxleName; engaged: boolean; freewheelHubs: boolean }
  /** Nothing: each axle has its own motor (stage V1d). */
  | { kind: 'none' };

/**
 * The two axles on one shaft, with nothing that slips or shares between them: how a twin-clutch axle hangs on the other
 * one, whose final drive its overspeed is counted from. The core builds it as centre gears that never turn against each
 * other (a locked centre), so `frontShare` is only what the steady figures weigh the final drives' losses by.
 */
export const THROUGH_SHAFT: InterAxleLink = { kind: 'centre', centre: { device: { kind: 'locked' }, frontShare: 0.5, lock: false } };

/**
 * What the car's brakes do for the driveline (stage V2b): `edl` brakes a spinning wheel so that the other one of its
 * axle pulls, `vectoring` brakes the inner wheel in a turn. A control over the wheels' brakes, so the core has no part
 * of it and driveline.ts passes it on as it is.
 */
export interface BrakeControlDef {
  edl: boolean;
  vectoring: boolean;
}

export interface Driveline {
  /** Shared car id. */
  car: string;
  power: DrivelinePower;
  driven: DrivenAxles;
  /** A two-speed transfer case ahead of the link, only with both axles driven. */
  transfer: TransferDef | null;
  /** Between the axles; null with one driven axle. */
  link: InterAxleLink | null;
  /** Null on an axle that is not driven. */
  front: DrivenAxle | null;
  rear: DrivenAxle | null;
  brake: BrakeControlDef | null;
  /**
   * Dry single-plate clutch: facing diameters, mm; clamp null sizes it for CLUTCH_RESERVE times the engine's peak torque.
   * Null for a dual-clutch box, whose clutches are the gearbox record's own, and for motors.
   */
  clutch: AwdCar['clutch'] | null;
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: number;
  driveline: DrivelineGeometry;
  /** The maker's own rev matching on downshifts (DriveCar.revMatch); absent: not stated. */
  revMatch?: boolean;
  sources: string[];
  /** Field paths of this description not confirmed against a source. */
  unverified: string[];
}

/** Field paths renamed by their prefixes, [from, to]; the first that fits wins, a path none fits stays. */
type Renames = ReadonlyArray<readonly [string, string]>;

const renamed = (paths: readonly string[], renames: Renames): string[] =>
  paths.map((path) => {
    const hit = renames.find(([from]) => path === from || path.startsWith(`${from}.`));
    return hit ? hit[1] + path.slice(hit[0].length) : path;
  });

const back = (renames: Renames): Renames => renames.map(([from, to]) => [to, from] as const);

/** The record's field that an axle's device comes from. */
const deviceField = (vectoring: boolean): string => (vectoring ? 'vectoring' : 'differential');

const oneAxleRenames = (axle: AxleName, vectoring: boolean): Renames => [
  ['gearbox', 'power.gearbox'],
  ['finalDrive', `${axle}.finalDrive`],
  [deviceField(vectoring), `${axle}.device`],
  ['dynamics.propshaft', `${axle}.shaft`],
  ['dynamics.halfshaft', `${axle}.halfshaft`],
  ['dynamics.clutch', 'clutch'],
  ['dynamics.wheelInertia', 'wheelInertia'],
];

const twoAxleRenames = (coupling: boolean, front: boolean, rear: boolean): Renames => [
  ['gearbox', 'power.gearbox'],
  [`front.${deviceField(front)}`, 'front.device'],
  [`rear.${deviceField(rear)}`, 'rear.device'],
  coupling ? ['centre.device', 'link.coupling'] : ['centre', 'link.centre'],
];

/** The one device of an axle whose record keeps a differential and a unit apart; a unit beside a differential that locks is a mistake. */
function deviceOfAxle(car: string, axle: { differential: DifferentialDef; vectoring?: VectoringUnit }): AxleDevice {
  if (axle.vectoring && axle.differential.kind !== 'open') throw new Error(`${car}: a ${axle.vectoring.kind} unit takes no ${axle.differential.kind} differential beside it`);
  return axle.vectoring ?? axle.differential;
}

/** Length of a shaft along the points a car's record gives it, m. */
const pathLength = (points: DrivelineGeometry['propshaft']): number =>
  (points?.points ?? []).reduce((s, p, i, all) => (i === 0 ? s : s + Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1], p[2] - all[i - 1]![2])), 0);

/**
 * The driveline of a car with one driven axle: the axle whose inner joints the record places. Throws on a record without
 * dynamics, which can be shown but not driven.
 */
export function drivelineOfDriveCar(drive: DriveCar): Driveline {
  const { car, dynamics: dyn } = drive;
  if (!dyn) throw new Error(`${car}: its DriveCar has no dynamics, so it has no driveline to drive`);
  const { front, rear } = drive.driveline.diffOutputs;
  if (!front === !rear || drive.centre) throw new Error(`${car}: a DriveCar's driveline has one driven axle`);
  const axle: AxleName = front ? 'front' : 'rear';
  if (dyn.propshaft && (drive.driveline.propshaft?.points.length ?? 0) < 2) throw new Error(`${car}: a propshaft needs its points`);
  const driven: DrivenAxle = {
    finalDrive: drive.finalDrive,
    device: deviceOfAxle(car, drive),
    shaft: dyn.propshaft ? { ...dyn.propshaft, lengthM: pathLength(drive.driveline.propshaft) } : null,
    halfshaft: dyn.halfshaft,
    hubRatio: null,
  };
  return {
    car,
    power: { gearbox: drive.gearbox },
    driven: axle,
    transfer: null,
    link: null,
    front: axle === 'front' ? driven : null,
    rear: axle === 'rear' ? driven : null,
    brake: null,
    clutch: dyn.clutch,
    wheelInertia: dyn.wheelInertia,
    driveline: drive.driveline,
    ...(drive.revMatch === undefined ? {} : { revMatch: drive.revMatch }),
    sources: drive.sources,
    unverified: renamed(drive.unverified, oneAxleRenames(axle, drive.vectoring !== undefined)),
  };
}

/** The driveline of a four-wheel-drive car: its centre gears, or the Haldex-type coupling behind its driven front axle. */
export function drivelineOfAwdCar(awd: AwdCar): Driveline {
  const { centre } = awd;
  const device = centre.device;
  // The coupling link has no place for these, and dropping one would describe another car.
  if (device.kind === 'coupling' && (centre.lock || centre.clutchNm !== undefined)) throw new Error(`${awd.car}: a coupling between the axles takes no lock or clutch of its own`);
  const axle = ({ differential, vectoring, ...rest }: AwdAxle): DrivenAxle => ({ ...rest, device: deviceOfAxle(awd.car, { differential, vectoring }), hubRatio: null });
  return {
    car: awd.car,
    power: { gearbox: awd.gearbox },
    driven: 'both',
    transfer: awd.transfer,
    link: device.kind === 'coupling'
      ? { kind: 'coupling', primary: 'front', coupling: { maxNm: device.maxNm, lagS: device.lagS, control: device.control }, overspeed: 0 }
      : { kind: 'centre', centre },
    front: axle(awd.front),
    rear: axle(awd.rear),
    brake: null,
    clutch: awd.clutch,
    wheelInertia: awd.wheelInertia,
    driveline: awd.driveline,
    sources: awd.sources,
    unverified: renamed(awd.unverified, twoAxleRenames(device.kind === 'coupling', awd.front.vectoring !== undefined, awd.rear.vectoring !== undefined)),
  };
}

const notYet = (d: Driveline, what: string, stage: string): Error => new Error(`${d.car}: ${what} not yet in the core (stage ${stage})`);

/** The gearbox a driveline runs from; motors come with stage V1d. */
function gearboxOf(d: Driveline): string {
  if ('motors' in d.power) throw notYet(d, 'motors on the axles are', 'V1d');
  return d.power.gearbox;
}

const isVectoring = (device: AxleDevice): device is VectoringUnit => device.kind === 'twin-clutch' || device.kind === 'superposition';

/** An axle's device as the records keep it: a differential, or a clutch for each wheel on the open one or in its place. */
function deviceOf(d: Driveline, axle: DrivenAxle): { differential: DifferentialDef; vectoring?: VectoringUnit } {
  const { device } = axle;
  if (axle.hubRatio !== null) throw notYet(d, 'hub reductions are', 'V1b');
  return isVectoring(device) ? { differential: { kind: 'open' }, vectoring: device } : { differential: device };
}

/** The centre device of a link as the core's centreDraft takes it. */
function centreOf(d: Driveline, link: InterAxleLink): CentreDef {
  switch (link.kind) {
    case 'centre':
      if (link.centre.device.kind === 'coupling') throw new Error(`${d.car}: a coupling is a link of its own, not a device on centre gears`);
      return link.centre;
    case 'coupling':
      if (link.primary !== 'front') throw notYet(d, 'a coupling to the front axle is', 'V1b');
      if (link.overspeed !== 0) throw notYet(d, "the second axle's overspeed is", 'V1b');
      return { device: { kind: 'coupling', ...link.coupling }, frontShare: 1, lock: false };
    case 'dog':
      throw notYet(d, 'a part-time drive is', 'V1b');
    case 'none':
      // Reached only with a gearbox (gearboxOf): something must bring its torque to the second axle.
      throw new Error(`${d.car}: a gearbox that drives both axles needs a link between them`);
  }
}

/**
 * A one-axle driveline as the DriveCar its readers take (the rigs, the runs, the car's load): the adapter backwards, so
 * a driveline that came from a DriveCar gives that record again.
 */
export function driveCarOf(d: Driveline): DriveCar {
  if (d.driven === 'both') throw new Error(`${d.car}: a DriveCar has one driven axle`);
  const gearbox = gearboxOf(d);
  const axle = d[d.driven];
  if (!axle || d[d.driven === 'front' ? 'rear' : 'front'] || d.link || d.transfer) throw new Error(`${d.car}: with one driven axle a driveline describes that axle alone`);
  const { differential, vectoring } = deviceOf(d, axle);
  if (vectoring?.kind === 'twin-clutch') throw new Error(`${d.car}: a twin-clutch axle takes its drive from another driven axle`);
  let propshaft: PropshaftDef | null = null;
  if (axle.shaft) {
    const { lengthM: _, ...shaft } = axle.shaft;
    propshaft = shaft;
  }
  return {
    car: d.car,
    gearbox,
    finalDrive: axle.finalDrive,
    differential,
    ...(vectoring ? { vectoring } : {}),
    ...(d.revMatch === undefined ? {} : { revMatch: d.revMatch }),
    driveline: d.driveline,
    dynamics: { clutch: d.clutch, propshaft, halfshaft: axle.halfshaft, wheelInertia: d.wheelInertia },
    sources: d.sources,
    unverified: renamed(d.unverified, back(oneAxleRenames(d.driven, vectoring !== undefined))),
  };
}

/** A two-axle driveline as the AwdCar its readers take, the same way. */
export function awdCarOf(d: Driveline): AwdCar {
  const gearbox = gearboxOf(d);
  if (d.driven !== 'both' || !d.front || !d.rear || !d.link) throw new Error(`${d.car}: an AwdCar has two driven axles and a link between them`);
  const centre = centreOf(d, d.link);
  if (!d.clutch) throw new Error(`${d.car}: a dual-clutch box in front of two driven axles is not modelled`);
  const axle = (name: AxleName): AwdAxle => {
    const { device: _, hubRatio: __, shaft, ...rest } = d[name]!;
    if (!shaft) throw new Error(`${d.car}: the ${name} axle needs the shaft from the link to its pinion`);
    return { ...rest, shaft, ...deviceOf(d, d[name]!) };
  };
  return {
    car: d.car,
    gearbox,
    transfer: d.transfer,
    centre,
    front: axle('front'),
    rear: axle('rear'),
    clutch: d.clutch,
    wheelInertia: d.wheelInertia,
    driveline: d.driveline,
    sources: d.sources,
    unverified: renamed(d.unverified, back(twoAxleRenames(d.link.kind === 'coupling', isVectoring(d.front.device), isVectoring(d.rear.device)))),
  };
}
