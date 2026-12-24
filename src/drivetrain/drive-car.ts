// What only the drivetrain needs to know about a real car, on top of its shared record (src/data/cars/<id>.ts):
// which gearbox, the final drive, the differential and where the driveline runs. Each car has its own file in
// src/data/drive-cars/, keyed by the car id that every section shares ('bmw-m3-e30').
//
// Stage K2b adds what the solver needs to drive the car (`dynamics`): the clutch, the propshaft, the halfshafts and
// the wheels' inertia. A car without it can stand on the table but not drive.

import type { DifferentialDef } from './spec.ts';
import type { SuperpositionDef } from './vectoring-axle.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxRecordId } from '../data/ids.ts';
import type { Along } from '../shared/units.ts';

/**
 * A point in the car's FRONT-AXLE frame (ISO 8855: x forward, y left, z up, metres; origin on the road under the
 * middle of the front axle), the frame every point of a car record uses. Plain numbers until stage A6 types DriveCar;
 * the record's own CarPoint is in car.ts.
 */
export type CarPoint = readonly [number, number, number] & Along<'front-axle'>;

/**
 * A transaxle holds its final drive in its own case, and its spec has it (GearboxSpec.finalDrive): the gearbox's output
 * is then the differential case and nothing applies this ratio a second time. The record still states the published
 * figure, and tests hold the gearbox's teeth to it.
 */
export interface FinalDriveDesc {
  /** Pinion to wheels, as published. */
  ratio: number;
  /** Pinion and crown wheel teeth; null when not published. */
  teeth: [number, number] | null;
  kind: 'hypoid' | 'spiral-bevel' | 'helical';
  /** `ratio` is the product of two pairs: the first turns the propshaft, `own` is the axle's own. For the words alone. */
  pairs?: { transfer: number; own: number };
}

export interface DrivelineGeometry {
  /**
   * Centre of the LEFT halfshaft's inner joint at each driven axle; the right one mirrors it in y. The suspension
   * takes its halfshafts from here, so the two sections draw the same shafts.
   */
  diffOutputs: { front?: CarPoint; rear?: CarPoint };
  /**
   * Propshaft of a car with the gearbox away from the driven axle: gearbox output flange, centre bearings, pinion
   * flange, in order. Null for a transaxle.
   */
  propshaft: { points: CarPoint[] } | null;
  /**
   * The way from the unit behind the gearbox to a front final drive in the gearbox's own case, on a car that drives both
   * axles: 'inside' the hollow output shaft, or a shaft of its own beside the box, from the unit to the pinion. Only the
   * drawing reads it. Absent: not stated. `teeth` are those of the spur pair by which the unit drives a shaft beside the
   * box, the unit's gear first; absent: one to one, drawn with alike gears.
   */
  frontShaft?: 'inside' | { points: CarPoint[]; teeth?: [number, number] };
}

/** A propshaft as built: the tube's size and what joins it. Its length is the polyline of `driveline.propshaft.points`. */
export interface PropshaftDef {
  /** Steel tube: outer diameter and wall, mm. */
  tubeOuterMm: number;
  tubeWallMm: number;
  /** Rubber flex coupling (giubo) at the gearbox output, N·m/rad; null when a joint bolts on directly. */
  couplingNmPerRad: number | null;
  /** Universal joints, for the 3D and the Cardan demonstration; the dynamics takes them as constant-velocity on average. */
  ujoints: number;
  centreBearing: boolean;
}

export interface DrivelineDynamics {
  /**
   * Dry single-plate clutch: facing diameters, mm; clamp null sizes it for CLUTCH_RESERVE times the engine's peak torque.
   * Null for a dual-clutch box, whose two wet clutches are the gearbox record's own (layouts/dct.ts).
   */
  clutch: { outerMm: number; innerMm: number; clampN: number | null } | null;
  /** Null on a car whose final drive sits in the gearbox (transaxle). */
  propshaft: PropshaftDef | null;
  /** One driven halfshaft as a solid steel shaft between its joints, mm and m. */
  halfshaft: { diameterMm: number; lengthM: number };
  /** Reduction in each driven wheel's hub, halfshaft over wheel (portal axles); absent: the halfshaft turns the wheel. */
  hubRatio?: number;
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: number;
}

export interface DriveCar {
  /** Shared car id. */
  car: BodyCarId;
  /** Gearbox record: page or page/variant ('manual-rwd'). */
  gearbox: GearboxRecordId;
  finalDrive: FinalDriveDesc;
  differential: DifferentialDef;
  /** Superposition stages on the open differential (stage V1c); two clutches need another driven axle to be driven from. */
  vectoring?: SuperpositionDef;
  /**
   * The car's own rev matching on downshifts (Honda's Rev-Match on the Civic Type R), as its maker states it: the car
   * mode starts with the helper on. Absent: not stated, the helper starts off.
   */
  revMatch?: boolean;
  /** Centre differential, AWD only. */
  centre?: DifferentialDef;
  driveline: DrivelineGeometry;
  /** What the solver needs to drive it (stage K2b); absent, the car can be shown but not driven. */
  dynamics?: DrivelineDynamics;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary?: readonly Source[];
  /** Field paths not confirmed against a source. */
  unverified: readonly string[];
}
