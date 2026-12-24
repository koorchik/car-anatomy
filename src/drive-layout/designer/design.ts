// A driveline as the visitor sets it in the drivetrain designer (stage V9a, the designer of the drivetrains plan): a
// donor car of the section gives the body, the engine, the gearbox and the engine's place, and everything from there to
// the wheels is the design's. Flat and plain, so a link carries it and one control sets one field; the suffix F or R
// names the axle.
//
// A field that says nothing about the design as it stands (the coupling's capacity of a car with centre gears) holds the
// donor's own value: resolveDriveline (constraints.ts) puts it back, so two designs that build the same car are equal.
// No DOM, no text.

import type { AxleName, CouplingPlace } from '../../drivetrain/awd-car.ts';
import type { DrivenAxles } from '../../drivetrain/driveline-record.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { Kilowatts, Metres, NewtonMetres, NewtonMetreSecondsPerRad, Seconds } from '../../shared/units.ts';

/**
 * How the two axles are joined: by a dog the driver closes, by centre gears, by a clutch that hangs the second axle on
 * the first, or by nothing but the road between two motors. The last is the electric donor's only class, whichever of
 * its axles it drives.
 */
export type DriveClass = 'part-time' | 'permanent' | 'coupling' | 'electric';
export const DRIVE_CLASSES: readonly DriveClass[] = ['part-time', 'permanent', 'coupling', 'electric'];
export const DRIVEN_AXLES: readonly DrivenAxles[] = ['front', 'rear', 'both'];

/** What sits on the centre gears: nothing, a torque-sensing lock with its own bias each way, or a viscous coupling. */
export type CentreDeviceId = 'open' | 'self-locking' | 'viscous';
export const CENTRE_DEVICES: readonly CentreDeviceId[] = ['open', 'self-locking', 'viscous'];

/** What closes the coupling of a hung-on axle: a pump on the slip, a valve on the pedal, or a viscous fluid's shear. */
export type CouplingMode = 'slip' | 'predictive' | 'viscous';
export const COUPLING_MODES: readonly CouplingMode[] = ['slip', 'predictive', 'viscous'];

/** Where that clutch pack stands: behind the gearbox, or on the nose of the axle it brings in. */
export const COUPLING_PLACES: readonly CouplingPlace[] = ['gearbox', 'axle'];

/** What shares an axle's torque between its wheels; 'dog' is an open differential with the driver's lock. */
export type AxleDeviceId = 'open' | 'plate' | 'helical' | 'torsen' | 'locked' | 'dog' | 'twin-clutch' | 'superposition';
export const AXLE_DEVICE_IDS: readonly AxleDeviceId[] = ['open', 'plate', 'helical', 'torsen', 'locked', 'dog', 'twin-clutch', 'superposition'];

export interface DrivelineDesign {
  /** Shared id of a car of the section. */
  donor: BodyCarId;
  driven: DrivenAxles;
  cls: DriveClass;
  /** The axle driven directly ahead of a coupling or a dog. */
  primary: AxleName;
  /** A part-time drive starts with its dog closed. */
  dogEngaged: boolean;

  centreDevice: CentreDeviceId;
  /** Front share of the torque the centre gears give. */
  centreSplit: number;
  /** A dog the driver closes across the centre gears. */
  centreLock: boolean;
  /** What a self-locking centre can add to the front axle's share and take from it (k⁺ and k⁻), and its preload, N·m. */
  lockPlus: number;
  lockMinus: number;
  centrePreload: NewtonMetres;
  /** Viscous coupling, on the centre gears or in their place, N·m per rad/s. */
  centreViscous: NewtonMetreSecondsPerRad;
  /** An electronically set clutch across the centre gears, its capacity, N·m; 0: none. */
  centreClutchNm: NewtonMetres;

  /** The clutch pack of a hung-on axle: capacity, N·m, lag, s, and what closes it. */
  couplingNm: NewtonMetres;
  couplingLagS: Seconds;
  couplingMode: CouplingMode;
  /** How much faster the second axle is geared to turn: behind the coupling, or at the input of its two clutches. */
  overspeed: number;
  /** Where the pack stands, for the picture alone. */
  couplingPlace: CouplingPlace;
  /** A dog in one halfshaft of the hung axle lets its shaft and crown wheel stand while nobody needs the axle. */
  decoupler: boolean;

  deviceF: AxleDeviceId;
  deviceR: AxleDeviceId;
  /** Plate pack: locking value under drive and on the overrun. */
  lockDriveF: number;
  lockDriveR: number;
  lockCoastF: number;
  lockCoastR: number;
  /** Preload of a plate, helical or Torsen device, N·m. */
  preloadF: NewtonMetres;
  preloadR: NewtonMetres;
  /** Torque bias ratio of a helical or Torsen device. */
  tbrF: number;
  tbrR: number;
  /** Capacity of each clutch of a twin-clutch axle, or the largest difference a superposition unit makes, N·m. */
  clutchNmF: NewtonMetres;
  clutchNmR: NewtonMetres;
  /** How much faster than the case a superposition stage turns. */
  stageF: number;
  stageR: number;

  /** The brakes hold a spinning wheel; they brake the inner wheel in a turn. */
  edl: boolean;
  brakeVectoring: boolean;
  /** Low range of a transfer case over its high one; 1: no transfer case. */
  low: number;
  /** Reduction in the wheel hubs; 1: none. */
  hub: number;

  /** The electric donor's motors by their peak figures. */
  motorNmF: NewtonMetres;
  motorNmR: NewtonMetres;
  motorKwF: Kilowatts;
  motorKwR: Kilowatts;

  cgHeightM: Metres;
}

export type DesignKey = keyof DrivelineDesign;
export type NumberKey = { [K in DesignKey]: DrivelineDesign[K] extends number ? K : never }[DesignKey];
export type FlagKey = { [K in DesignKey]: DrivelineDesign[K] extends boolean ? K : never }[DesignKey];

/** The field of an axle by its name without the suffix. */
type PerAxle = 'device' | 'lockDrive' | 'lockCoast' | 'preload' | 'tbr' | 'clutchNm' | 'stage' | 'motorNm' | 'motorKw';
export const onAxle = <K extends PerAxle>(d: DrivelineDesign, field: K, axle: AxleName): DrivelineDesign[`${K}R`] =>
  d[`${field}${axle === 'front' ? 'F' : 'R'}`] as DrivelineDesign[`${K}R`];

export const otherAxle = (axle: AxleName): AxleName => (axle === 'front' ? 'rear' : 'front');
export const drives = (d: Pick<DrivelineDesign, 'driven'>, axle: AxleName): boolean => d.driven === 'both' || d.driven === axle;

/** The axle whose two clutches stand in place of the differential and of the coupling to it; null: none. */
export const twinClutchAxle = (d: DrivelineDesign): AxleName | null => {
  if (d.driven !== 'both' || d.cls !== 'coupling') return null;
  const second = otherAxle(d.primary);
  return onAxle(d, 'device', second) === 'twin-clutch' ? second : null;
};
/** A clutch pack or a viscous coupling carries the whole drive of the second axle. */
export const hangsOnCoupling = (d: DrivelineDesign): boolean => d.driven === 'both' && d.cls === 'coupling' && twinClutchAxle(d) === null;
/** The same with a pump or a valve that closes the pack: a fluid has no control to place or to let go of its axle. */
export const hasSetCoupling = (d: DrivelineDesign): boolean => hangsOnCoupling(d) && d.couplingMode !== 'viscous';
export const hasCentreGears = (d: DrivelineDesign): boolean => d.driven === 'both' && d.cls === 'permanent';
export const hasDog = (d: DrivelineDesign): boolean => d.driven === 'both' && d.cls === 'part-time';
