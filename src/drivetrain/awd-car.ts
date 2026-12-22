// What the drivetrain needs to know about a four-wheel-drive car on top of its shared record (src/data/cars/<id>.ts):
// the gearbox, the transfer case, the centre device and the two driven axles. Each car has its own file in
// src/data/awd-cars/, keyed by the shared car id. It is not a DriveCar (drive-car.ts), which has one driven axle: the
// sections that read DriveCar (the overview, the car and gearbox designers) take four-wheel drive when they are ready
// for it, and until then an AWD car stays out of their lists.

import type { DrivelineGeometry, FinalDriveDesc, PropshaftDef } from './drive-car.ts';
import type { DifferentialDef } from './spec.ts';
import type { VectoringUnit } from './vectoring-axle.ts';

/**
 * The device between the front and the rear output (stage K16a; research §13, §14).
 *
 * The gears of a centre differential share the torque of their case in a fixed proportion, `frontShare` to the front:
 * bevel gears 50:50, a planetary set any other (the WRX STI's 41:59). On top of the gears sit what the maker fits:
 * a torque-sensing lock (`device` 'torsen' or 'plate', the same law as an axle's, between the two outputs), a viscous
 * coupling, a lock the driver engages (`lock`), and an electronically set clutch (`clutchNm`, the DCCD). A Haldex-type
 * coupling has no gears: the front axle is driven, the rear one through the coupling (`device` 'coupling').
 */
export interface CentreDef {
  device: DifferentialDef;
  /** Share of the case torque the gears give the front axle; 1 for a coupling, whose front is driven directly. */
  frontShare: number;
  /** A dog the driver closes to lock the two outputs together. */
  lock: boolean;
  /** A clutch between the outputs the driver or the control sets (setCentreClutch, 0–1), its kinetic capacity at full command, N·m. Absent: none. */
  clutchNm?: number;
  /**
   * A torque-sensing lock that differs with the way it passes torque (Audi's crown-gear and self-locking centres): the
   * share of the case torque it can add to the front axle's (k⁺) and take from it (k⁻), so the front axle's torque
   * reaches (frontShare + lockToFront)·T_case one way and (frontShare − lockToRear)·T_case the other. Absent: the law
   * of `device`, alike both ways. The core builds it from stage V1b on; until then centreDraft refuses it.
   */
  lockToFront?: number;
  lockToRear?: number;
}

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
  shaft: PropshaftDef & { lengthM: number };
  /** One halfshaft as a solid steel shaft between its joints, mm and m. */
  halfshaft: { diameterMm: number; lengthM: number };
}

export interface AwdCar {
  /** Shared car id. */
  car: string;
  /** Gearbox record: its output feeds the transfer case or, without one, the centre device. */
  gearbox: string;
  transfer: TransferDef | null;
  centre: CentreDef;
  front: AwdAxle;
  rear: AwdAxle;
  /** Dry single-plate clutch: facing diameters, mm; clamp null sizes it for CLUTCH_RESERVE times the engine's peak torque. */
  clutch: { outerMm: number; innerMm: number; clampN: number | null };
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: number;
  driveline: DrivelineGeometry;
  sources: string[];
  /** Field paths not confirmed against a source. */
  unverified: string[];
}
