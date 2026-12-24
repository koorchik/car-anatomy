// What the drivetrain needs to know about a four-wheel-drive car on top of its shared record (src/data/cars/<id>.ts):
// the gearbox, the transfer case, the centre device and the two driven axles. Each car has its own file in
// src/data/awd-cars/, keyed by the shared car id. It is not a DriveCar (drive-car.ts), which has one driven axle: the
// sections that read DriveCar (the overview, the car and gearbox designers) take four-wheel drive when they are ready
// for it, and until then an AWD car stays out of their lists.

import type { DrivelineGeometry, FinalDriveDesc, PropshaftDef } from './drive-car.ts';
import type { DifferentialDef } from './spec.ts';
import type { VectoringUnit } from './vectoring-axle.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxRecordId } from '../data/ids.ts';
import type { KilogramSquareMetres, Metres, Millimetres, NewtonMetres, Newtons } from '../shared/units.ts';

/**
 * The device between the front and the rear output (stage K16a; research §13, §14).
 *
 * The gears of a centre differential share the torque of their case in a fixed proportion, `frontShare` to the front:
 * bevel gears 50:50, a planetary set any other (the WRX STI's 41:59). On top of the gears sit what the maker fits:
 * a torque-sensing lock (`device` 'torsen' or 'plate', the same law as an axle's, between the two outputs), a viscous
 * coupling, a lock the driver engages (`lock`), and an electronically set clutch (`clutchNm`, the DCCD).
 *
 * Without gears one axle is driven directly and `frontShare` names it: 1 the front, 0 the rear (stage V1b). The other
 * one is driven through a Haldex-type coupling (`device` 'coupling'), a viscous one (`device` 'viscous') or, in a
 * part-time drive, a dog the driver closes (`partTime`).
 */
export interface CentreDef {
  device: DifferentialDef;
  /** Share of the case torque the gears give the front axle; without gears 1 for a front axle driven directly, 0 for a rear one. */
  frontShare: number;
  /** A dog the driver closes to lock the two outputs together. */
  lock: boolean;
  /** A clutch between the outputs the driver or the control sets (setCentreClutch, 0–1), its kinetic capacity at full command, N·m. Absent: none. */
  clutchNm?: NewtonMetres | undefined;
  /**
   * A torque-sensing lock that differs with the way it passes torque (Audi's crown-gear and self-locking centres): the
   * share of the case torque it can add to the front axle's (k⁺) and take from it (k⁻), so the front axle's torque
   * reaches (frontShare + lockToFront)·T_case one way and (frontShare − lockToRear)·T_case the other, on drive and on
   * coast alike. Both together or neither; only on a torque-sensing `device`, whose own bias they replace while its
   * preload stays. Absent: the law of `device`, alike both ways.
   */
  lockToFront?: number | undefined;
  lockToRear?: number | undefined;
  /**
   * Without gears, behind a coupling: the share by which the axle behind it is geared to run ahead of the other one
   * when the coupling is closed (0.01 is 1 %), so that the coupling slips a known way and its capacity caps the torque.
   * It comes on top of the axles' recorded final drives, which describe both geared alike. Absent: 0.
   */
  overspeed?: number | undefined;
  /**
   * A part-time drive: no centre gears, and `lock` is the dog that ties the second axle to the driven one. `engaged`:
   * the dog is closed when the car starts.
   */
  partTime?: { engaged: boolean } | undefined;
  /** Where a coupling sits: behind the gearbox, or at the axle it drives. Only the drawing reads it; absent: not stated. */
  place?: CouplingPlace | undefined;
}

export type CouplingPlace = 'gearbox' | 'axle';
export type HalfshaftSide = 'left' | 'right';

export type AxleName = 'front' | 'rear';

/** The axle a centre without gears drives directly; null with gears. */
export const primaryAxle = (centre: Pick<CentreDef, 'frontShare'>): AxleName | null => (centre.frontShare === 1 ? 'front' : centre.frontShare === 0 ? 'rear' : null);

/** A two-speed transfer case, both ratios as published (input over output). */
export interface TransferDef {
  high: number;
  low: number;
}

/** One driven axle behind the centre device. */
export interface AwdAxle {
  finalDrive: FinalDriveDesc;
  differential: DifferentialDef;
  /** A clutch for each wheel (stage V1c), on the open differential or in its place; `differential` is 'open' then. */
  vectoring?: VectoringUnit;
  /**
   * Shaft from the centre device to this axle's pinion: a propshaft, or a short shaft inside the gearbox (the STI's
   * front drive pinion shaft). Its length is given here, since a shaft inside the case has no driveline points.
   */
  shaft: PropshaftDef & { lengthM: Metres };
  /** One halfshaft as a solid steel shaft between its joints, mm and m. */
  halfshaft: { diameterMm: Millimetres; lengthM: Metres };
  /** Reduction in each wheel hub, halfshaft over wheel (portal axles); absent: the halfshaft turns the wheel. */
  hubRatio?: number;
  /** Dogs in the hubs that let the wheels turn without the halfshafts, on the part-time axle of a car that has them. */
  freewheelHubs?: boolean;
  /**
   * A dog in one halfshaft of the axle behind a coupling: with it and the coupling open, the propshaft and the crown wheel
   * stand while the wheels roll (Audi's quattro ultra). The coupling's `decouple` rule works it; without one it stays in.
   */
  decoupler?: HalfshaftSide;
}

export interface AwdCar {
  /** Shared car id. */
  car: BodyCarId;
  /** Gearbox record: its output feeds the transfer case or, without one, the centre device. */
  gearbox: GearboxRecordId;
  transfer: TransferDef | null;
  centre: CentreDef;
  front: AwdAxle;
  rear: AwdAxle;
  /**
   * Dry single-plate clutch: facing diameters, mm; clamp null sizes it for CLUTCH_RESERVE times the engine's peak torque.
   * Null for a dual-clutch box, whose clutches are the gearbox record's own (a lane of the K2 runs, stage V2c1).
   */
  clutch: { outerMm: Millimetres; innerMm: Millimetres; clampN: Newtons | null } | null;
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: KilogramSquareMetres;
  driveline: DrivelineGeometry;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary?: readonly Source[];
  /** Field paths not confirmed against a source. */
  unverified: readonly string[];
}
