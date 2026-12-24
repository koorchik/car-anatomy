// One description for every driveline of the site (stage V1a; drivetrains plan, decision 5): which axles are driven,
// what turns them (a gearbox, or motors), what sits between the axles, and each driven axle with its own device. It is
// plain data like DriveCar and AwdCar, and those two stay as they are: the adapters below read them, so a car's facts
// are still written once. A car neither of them can describe (a part-time drive, two clutches in place of the rear
// differential, a motor on each axle) is written as a Driveline.
//
// Every device named here has its place in the core: driveline.ts builds a car with a gearbox, electric.ts one with motors
// on its axles, which has none. What neither can build is refused, never driven as something else.
//
// Types and adapters only: nothing here loads the gearbox derivation, so data files and registries may import it.

import { primaryAxle, type AwdAxle, type AwdCar, type AxleName, type CentreDef, type CouplingPlace, type HalfshaftSide, type TransferDef } from './awd-car.ts';
import type { CouplingDef } from './control/coupling.ts';
import type { DriveCar, DrivelineGeometry, FinalDriveDesc, PropshaftDef } from './drive-car.ts';
import type { DifferentialDef } from './spec.ts';
import type { SuperpositionDef, TwinClutchDef, VectoringUnit } from './vectoring-axle.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxRecordId } from '../data/ids.ts';
import { type KilogramSquareMetres, type Kilowatts, Metres, type NewtonMetres, type RadPerS, type Rpm } from '../shared/units.ts';

export type { SuperpositionDef, TwinClutchDef, VectoringUnit } from './vectoring-axle.ts';

/** The axles the engine or the motors turn. */
export type DrivenAxles = 'front' | 'rear' | 'both';
export type { AxleName };

/** A motor on an axle, by the figures that bound its map; its reduction is the axle's final drive (electric.ts). */
export interface MotorAxleDef {
  maxNm: NewtonMetres;
  maxKw: Kilowatts;
  maxRpm: Rpm;
  /** How the rotor makes its field: magnets in it, or currents induced in a cage. Only the drawing reads it; absent: not stated. */
  machine?: 'permanent-magnet' | 'induction';
  /** Pairs of poles: the pitch of the motor's sound. Absent: motor-sound.ts estimates them from the kind of rotor. */
  polePairs?: number;
  /** The rotor's inertia, kg·m²; absent: not published, electric.ts estimates it from the torque. */
  rotorInertia?: KilogramSquareMetres;
}

/** A motor per driven axle, null on an axle without one. */
export interface ElectricAxles {
  front: MotorAxleDef | null;
  rear: MotorAxleDef | null;
}

/** What turns the driveline: a gearbox record by its id (its engine is the car's), or motors. */
export type DrivelinePower = { gearbox: GearboxRecordId } | { motors: ElectricAxles };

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
  /** Reduction in each wheel hub, halfshaft over wheel (portal axles); null: the halfshaft turns the wheel. */
  hubRatio: number | null;
}

/** What joins the front and the rear axle of a car that drives both. */
export type InterAxleLink =
  /** Permanent: the centre gears with the devices on them. Its `device` is never the 'coupling' of AwdCar, which is the next kind. */
  | { kind: 'centre'; centre: CentreDef }
  /**
   * No gears: the `primary` axle is driven directly and the other one through the coupling. `overspeed` is the share by
   * which the other axle is geared to run ahead of the primary one when the coupling is closed, so that the coupling
   * slips a known way and its capacity caps the torque; it comes on top of the recorded final drives. 0: both geared as
   * recorded. `place`: where the coupling sits, for the drawing alone (absent: at the axle behind it, as drawn before the
   * field came). `decoupler`: the halfshaft of the axle behind it that a dog cuts, so that its propshaft and crown wheel
   * can stand (AwdAxle.decoupler); the coupling's `decouple` rule works it.
   */
  | { kind: 'coupling'; primary: AxleName; coupling: CouplingDef; overspeed: number; place?: CouplingPlace; decoupler?: HalfshaftSide }
  /**
   * Part-time: the `primary` axle is always driven, a dog the driver closes ties the other to it with no differential
   * between them. `engaged`: closed when the car starts; `freewheelHubs`: the other axle's hubs let go of it with the dog.
   */
  | { kind: 'dog'; primary: AxleName; engaged: boolean; freewheelHubs: boolean }
  /** Nothing: each axle has its own motor (electric.ts). */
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
  /** How far a wheel may run ahead of its axle's mean before the EDL brakes it, rad/s; absent: EDL_THRESHOLD. */
  edlThreshold?: RadPerS;
  /**
   * How many times the braked wheel's torque the device between the wheels passes to the other one (its torque bias
   * ratio); absent: 1, an open differential's. The EDL holds a wheel with that much less, or it would spin the other one.
   */
  bias?: number;
  /**
   * That device's preload, N·m; absent: none. The other wheel has preload/(1 − S) = preload·(bias + 1)/2 of it whatever
   * the brake does, and the EDL leaves that much of its grip alone.
   */
  preloadNm?: NewtonMetres;
}

export interface Driveline {
  /** Shared car id. */
  car: BodyCarId;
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
  clutch: AwdCar['clutch'];
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: KilogramSquareMetres;
  driveline: DrivelineGeometry;
  /** The maker's own rev matching on downshifts (DriveCar.revMatch); absent: not stated. */
  revMatch?: boolean;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary?: readonly Source[];
  /** Field paths of this description not confirmed against a source. */
  unverified: readonly string[];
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
  ['dynamics.hubRatio', `${axle}.hubRatio`],
  ['dynamics.clutch', 'clutch'],
  ['dynamics.wheelInertia', 'wheelInertia'],
];

const twoAxleRenames = (link: InterAxleLink, front: boolean, rear: boolean): Renames => [
  ['gearbox', 'power.gearbox'],
  [`front.${deviceField(front)}`, 'front.device'],
  [`rear.${deviceField(rear)}`, 'rear.device'],
  ...(link.kind === 'coupling'
    ? ([['centre.device', 'link.coupling'], ['centre.overspeed', 'link.overspeed'], ['centre.place', 'link.place'], [`${otherAxle(link.primary)}.decoupler`, 'link.decoupler']] as const)
    : link.kind === 'dog'
      ? ([[`${otherAxle(link.primary)}.freewheelHubs`, 'link.freewheelHubs'], ['centre.partTime.engaged', 'link.engaged'], ['centre.partTime', 'link']] as const)
      : ([['centre', 'link.centre']] as const)),
];

const primaryOf = (car: BodyCarId, centre: CentreDef): AxleName => {
  const primary = primaryAxle(centre);
  if (!primary) throw new Error(`${car}: without centre gears one axle is driven directly (frontShare 1 or 0)`);
  return primary;
};
const otherAxle = (axle: AxleName): AxleName => (axle === 'front' ? 'rear' : 'front');

/** The one device of an axle whose record keeps a differential and a unit apart; a unit beside a differential that locks is a mistake. */
function deviceOfAxle(car: BodyCarId, axle: { differential: DifferentialDef; vectoring?: VectoringUnit }): AxleDevice {
  if (axle.vectoring && axle.differential.kind !== 'open') throw new Error(`${car}: a ${axle.vectoring.kind} unit takes no ${axle.differential.kind} differential beside it`);
  return axle.vectoring ?? axle.differential;
}

/** Length of a shaft along the points a car's record gives it, m. */
const pathLength = (points: DrivelineGeometry['propshaft']): Metres =>
  Metres((points?.points ?? []).reduce((s, p, i, all) => (i === 0 ? s : s + Math.hypot(p[0] - all[i - 1]![0], p[1] - all[i - 1]![1], p[2] - all[i - 1]![2])), 0));

/** A shaft from behind the gearbox to a front final drive belongs to a car that drives both axles. */
function noFrontShaft({ car, driveline }: { car: BodyCarId; driveline: DrivelineGeometry }): void {
  if (driveline.frontShaft) throw new Error(`${car}: a shaft to the front final drive (frontShaft) needs two driven axles`);
}

/**
 * The driveline of a car with one driven axle: the axle whose inner joints the record places. Throws on a record without
 * dynamics, which can be shown but not driven.
 */
export function drivelineOfDriveCar(drive: DriveCar): Driveline {
  const { car, dynamics: dyn } = drive;
  if (!dyn) throw new Error(`${car}: its DriveCar has no dynamics, so it has no driveline to drive`);
  noFrontShaft(drive);
  const { front, rear } = drive.driveline.diffOutputs;
  if (!front === !rear || drive.centre) throw new Error(`${car}: a DriveCar's driveline has one driven axle`);
  const axle: AxleName = front ? 'front' : 'rear';
  if (dyn.propshaft && (drive.driveline.propshaft?.points.length ?? 0) < 2) throw new Error(`${car}: a propshaft needs its points`);
  const driven: DrivenAxle = {
    finalDrive: drive.finalDrive,
    device: deviceOfAxle(car, drive),
    shaft: dyn.propshaft ? { ...dyn.propshaft, lengthM: pathLength(drive.driveline.propshaft) } : null,
    halfshaft: dyn.halfshaft,
    hubRatio: dyn.hubRatio ?? null,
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
    ...(drive.secondary ? { secondary: drive.secondary } : {}),
    unverified: renamed(drive.unverified, oneAxleRenames(axle, drive.vectoring !== undefined)),
  };
}

/** What joins the axles of a four-wheel-drive record: its centre gears, a Haldex-type coupling or a part-time dog. */
function linkOf(awd: AwdCar): InterAxleLink {
  const { centre } = awd;
  const device = centre.device;
  // The coupling's link and the dog's have no place for these, and dropping one would describe another car.
  const sensing = centre.lockToFront !== undefined || centre.lockToRear !== undefined;
  if (centre.place && device.kind !== 'coupling') throw new Error(`${awd.car}: only a coupling has a place (centre.place)`);
  if (centre.partTime) {
    if (device.kind !== 'open' || !centre.lock || sensing || centre.clutchNm !== undefined || centre.overspeed) throw new Error(`${awd.car}: a part-time drive has only its dog between the axles`);
    const primary = primaryOf(awd.car, centre);
    return { kind: 'dog', primary, engaged: centre.partTime.engaged, freewheelHubs: !!awd[otherAxle(primary)].freewheelHubs };
  }
  if (device.kind !== 'coupling') return { kind: 'centre', centre };
  if (centre.lock || sensing || centre.clutchNm !== undefined) throw new Error(`${awd.car}: a coupling between the axles takes no lock or clutch of its own`);
  const { kind: _, ...coupling } = device;
  const primary = primaryOf(awd.car, centre);
  const { decoupler } = awd[otherAxle(primary)];
  return { kind: 'coupling', primary, coupling, overspeed: centre.overspeed ?? 0, ...(centre.place ? { place: centre.place } : {}), ...(decoupler ? { decoupler } : {}) };
}

/** The driveline of a four-wheel-drive car. */
export function drivelineOfAwdCar(awd: AwdCar): Driveline {
  const link = linkOf(awd);
  const axle = (name: AxleName): DrivenAxle => {
    const { differential, vectoring, hubRatio, freewheelHubs, decoupler, ...rest } = awd[name];
    if (freewheelHubs && !(link.kind === 'dog' && link.primary !== name)) throw new Error(`${awd.car}: freewheeling hubs belong to the part-time axle`);
    if (decoupler && !(link.kind === 'coupling' && link.primary !== name)) throw new Error(`${awd.car}: a decoupler belongs to the axle behind a coupling`);
    return { ...rest, device: deviceOfAxle(awd.car, { differential, vectoring }), hubRatio: hubRatio ?? null };
  };
  return {
    car: awd.car,
    power: { gearbox: awd.gearbox },
    driven: 'both',
    transfer: awd.transfer,
    link,
    front: axle('front'),
    rear: axle('rear'),
    brake: null,
    clutch: awd.clutch,
    wheelInertia: awd.wheelInertia,
    driveline: awd.driveline,
    sources: awd.sources,
    ...(awd.secondary ? { secondary: awd.secondary } : {}),
    unverified: renamed(awd.unverified, twoAxleRenames(link, awd.front.vectoring !== undefined, awd.rear.vectoring !== undefined)),
  };
}

/** The gearbox a driveline runs from. Motors have none, and no DriveCar or AwdCar describes them: electric.ts builds their core. */
function gearboxOf(d: Driveline): GearboxRecordId {
  if ('motors' in d.power) throw new Error(`${d.car}: motors on the axles take no gearbox; electricDriveOf (electric.ts) builds their drive`);
  return d.power.gearbox;
}

const isVectoring = (device: AxleDevice): device is VectoringUnit => device.kind === 'twin-clutch' || device.kind === 'superposition';

/** An axle's device as the records keep it: a differential, or a clutch for each wheel on the open one or in its place. */
function deviceOf({ device }: DrivenAxle): { differential: DifferentialDef; vectoring?: VectoringUnit } {
  return isVectoring(device) ? { differential: { kind: 'open' }, vectoring: device } : { differential: device };
}

/** The centre device of a link as the core's centreDraft takes it. */
function centreOf(d: Driveline, link: InterAxleLink): CentreDef {
  switch (link.kind) {
    case 'centre':
      if (link.centre.device.kind === 'coupling') throw new Error(`${d.car}: a coupling is a link of its own, not a device on centre gears`);
      return link.centre;
    case 'coupling':
      return {
        device: { kind: 'coupling', ...link.coupling }, frontShare: link.primary === 'front' ? 1 : 0, lock: false,
        ...(link.overspeed === 0 ? {} : { overspeed: link.overspeed }),
        ...(link.place ? { place: link.place } : {}),
      };
    case 'dog':
      return { device: { kind: 'open' }, frontShare: link.primary === 'front' ? 1 : 0, lock: true, partTime: { engaged: link.engaged } };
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
  noFrontShaft(d);
  const axle = d[d.driven];
  if (!axle || d[d.driven === 'front' ? 'rear' : 'front'] || d.link || d.transfer) throw new Error(`${d.car}: with one driven axle a driveline describes that axle alone`);
  const { differential, vectoring } = deviceOf(axle);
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
    dynamics: { clutch: d.clutch, propshaft, halfshaft: axle.halfshaft, ...(axle.hubRatio === null ? {} : { hubRatio: axle.hubRatio }), wheelInertia: d.wheelInertia },
    sources: d.sources,
    ...(d.secondary ? { secondary: d.secondary } : {}),
    unverified: renamed(d.unverified, back(oneAxleRenames(d.driven, vectoring !== undefined))),
  };
}

/** A two-axle driveline as the AwdCar its readers take, the same way. */
export function awdCarOf(d: Driveline): AwdCar {
  const gearbox = gearboxOf(d);
  if (d.driven !== 'both' || !d.front || !d.rear || !d.link) throw new Error(`${d.car}: an AwdCar has two driven axles and a link between them`);
  const centre = centreOf(d, d.link);
  const axle = (name: AxleName): AwdAxle => {
    const { device: _, hubRatio, shaft, ...rest } = d[name]!;
    if (!shaft) throw new Error(`${d.car}: the ${name} axle needs the shaft from the link to its pinion`);
    const link = d.link!;
    return {
      ...rest, shaft, ...deviceOf(d[name]!),
      ...(hubRatio === null ? {} : { hubRatio }),
      ...(link.kind === 'dog' && link.freewheelHubs && link.primary !== name ? { freewheelHubs: true } : {}),
      ...(link.kind === 'coupling' && link.decoupler && link.primary !== name ? { decoupler: link.decoupler } : {}),
    };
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
    ...(d.secondary ? { secondary: d.secondary } : {}),
    unverified: renamed(d.unverified, back(twoAxleRenames(d.link, isVectoring(d.front.device), isVectoring(d.rear.device)))),
  };
}
