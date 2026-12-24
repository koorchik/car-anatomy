// The limit grade of one driven axle with one wheel on ice (stage K6b; the gearbox designer's figure since audit P9):
// the device lets the other wheel pull its multiple of what the ice holds (open 1, plate and helical their torque bias
// ratio plus what their preload gives, locked everything the dry wheel has), and the car stops climbing where
//   m·g·sin θ = F_drive − F_roll,
// with the ice pulling its peak at its wheel's load on that grade (a standing tyre holds its peak on the carcass
// spring). The loads are the chassis's own on the grade: going up, the driven rear axle gains m·g·sin θ·h/L and both
// lose cos θ, which the locked axle's 20 % feels (a point and a half against the level loads).
//
// No DOM, no text and no data: the differential page, the gearbox designer and the tests run it.

import { type Kilograms, type Metres, MetresPerS2, Newtons, Radians, type WheelNm } from '../shared/units.ts';
import type { CarDrive } from './car-model.ts';
import { HELICAL_TBR_ESTIMATE } from './final-drive.ts';
import type { DifferentialDef } from './spec.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis, longitudinalSpec, type LongitudinalSpec } from '../vehicle/longitudinal.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import { longitudinalPeakN, type Tyre } from '../vehicle/tyre.ts';

/** Torque bias ratio of a device without its preload: how many times the ice wheel's torque the other wheel may take. @source drivetrains/bias-ratio */
export function biasRatio(def: DifferentialDef): number {
  switch (def.kind) {
    case 'open':
      return 1;
    case 'locked':
      return Number.POSITIVE_INFINITY;
    case 'plate': {
      const s = def.lockDrive ?? 0;
      return (1 + s) / (1 - s);
    }
    case 'helical':
    case 'torsen':
      return def.tbr ?? HELICAL_TBR_ESTIMATE;
    default:
      throw new Error(`limit grade: no bias ratio for a ${def.kind} differential`);
  }
}

/**
 * What the preload adds to the better wheel's torque, N·m: from the axle's law T_dry − T_ice = T_pre + S·(T_dry + T_ice)
 * the dry wheel takes TBR·T_ice + T_pre/(1 − S), and 1/(1 − S) = (TBR + 1)/2.
 */
const preloadGain = (def: DifferentialDef): number =>
  def.kind === 'plate' || def.kind === 'helical' || def.kind === 'torsen' ? ((def.preloadNm ?? 0) * (biasRatio(def) + 1)) / 2 : 0;

/** The pieces of the limit grade, so that a caption can show its sum. */
export interface LimitGrade {
  /** What the ice holds at its wheel's load on the limit grade, N. */
  iceN: Newtons;
  /** What the device lets both wheels pull together, N. */
  driveN: Newtons;
  /** Rolling resistance (the road load's constant part), N. */
  rollN: Newtons;
  massKg: Kilograms;
  /** tan θ: the grade as a fraction; negative when the car cannot pull even on the level. */
  grade: number;
}

/** What the figure needs of a car: its chassis, its driven tyre and which axle drives. */
export interface LimitGradeCar {
  chassis: LongitudinalSpec;
  tyre: Tyre;
  drive: 'fwd' | 'rwd';
}

/** Where the car carries its mass, for a page that lets the visitor move it; absent: the record's. */
export interface RigMass {
  frontShare?: number;
  cgHeightM?: Metres;
}

/**
 * What a scene adds to the limit grade: the visitor's own masses, the torque a brake holds the wheel on ice with, N·m,
 * and what a surface holds as a share of the car's dry friction under other tyres (SURFACE_MU without them).
 */
export interface LimitGradeExtra {
  mass?: RigMass;
  brakeNm?: WheelNm;
  share?: (surface: SurfaceId) => number;
}

/**
 * The grade at which this car with one driven wheel on ice stops climbing, for its device. A brake on the wheel on ice
 * (the EDL) adds its torque to what the device has to pass, so the device multiplies it too.
 * @source drivetrains/limit-grade
 */
export function limitGradeOf(car: LimitGradeCar, device: DifferentialDef, brakeNm = 0, share: (surface: SurfaceId) => number = (s) => SURFACE_MU[s]): LimitGrade {
  const ch = new LongitudinalChassis(car.chassis);
  const rollN = ch.spec.roadLoad.a;
  const massKg = ch.spec.roadLoad.massKg;
  const tbr = biasRatio(device);
  const front = car.drive === 'fwd';
  const radius = front ? ch.spec.radiusFront : ch.spec.radiusRear;
  const preloadN = preloadGain(device) / radius;
  const brakeN = brakeNm / radius;
  let iceN = 0;
  let driveN = 0;
  let theta = 0;
  // The loads depend on the grade and the grade on the loads: a fixed point, which a few passes settle (each pass
  // changes the next by a few per cent of the last change).
  for (let pass = 0; pass < 12; pass++) {
    ch.gradeRad = Radians(theta);
    const loads = ch.axleLoads(MetresPerS2(0));
    const fz = (front ? loads.front : loads.rear) / 2;
    iceN = longitudinalPeakN(car.tyre.set, fz as Newtons, 0, share('ice'));
    const dryN = longitudinalPeakN(car.tyre.set, fz as Newtons, 0, share('dry'));
    driveN = iceN + Math.min(dryN, (iceN + brakeN) * tbr + preloadN);
    theta = Math.asin(Math.max(-1, Math.min(1, (driveN - rollN) / (massKg * G))));
  }
  return { iceN: Newtons(iceN), driveN: Newtons(driveN), rollN, massKg, grade: Math.tan(theta) };
}

/** The same for a car of the core (the open differential when no device is given). */
export function limitGrade(cd: CarDrive, device: DifferentialDef = { kind: 'open' }, { mass, brakeNm, share }: LimitGradeExtra = {}): LimitGrade {
  const own = longitudinalSpec(cd.car);
  const chassis = { ...own, frontShare: mass?.frontShare ?? own.frontShare, cgHeightM: mass?.cgHeightM ?? own.cgHeightM };
  return limitGradeOf({ chassis, tyre: cd.tyre, drive: cd.car.drive === 'fwd' ? 'fwd' : 'rwd' }, device, brakeNm, share);
}
