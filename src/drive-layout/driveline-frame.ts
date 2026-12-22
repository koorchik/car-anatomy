// What a driveline drawn in its car (src/scene/driveline/, stage V6a) shows in one frame, as plain numbers: the angle of
// every shaft, the ground under each wheel, which devices work and how much torque each shaft carries. The rigs fill it
// (an AwdRig's angles are these angles already, a DiffRig's go through oneAxleAngles), a recorded run or the drive mode
// can as well, so the model knows nothing of where a frame came from.
//
// Wheels go FL, FR, RL, RR; pairs go front, rear. Angles are in radians, forward positive.
//
// No DOM, no three.js, no text.

import type { CentreMode } from '../drivetrain/awd-rig.ts';
import { electricPower } from '../drivetrain/battery.ts';
import type { Range } from '../drivetrain/awd.ts';
import type { DiffDevice, RigAngles } from '../drivetrain/diff-rig.ts';
import type { AxleName } from '../drivetrain/driveline-record.ts';

/** What a wheel stands on; 'air' drops the road from under it, 'ramp' lifts the wheel. */
export type DrivelineGround = 'dry' | 'ice' | 'snow' | 'air' | 'ramp';
export const DRIVELINE_GROUNDS: readonly DrivelineGround[] = ['dry', 'snow', 'ice', 'air', 'ramp'];

export interface AxleAngles {
  /** The shaft that brings the drive to the axle, at the end the drive comes from, and the pinion at the other. */
  prop: number;
  pinion: number;
  diffCase: number;
  /** Left and right side gear with their halfshafts. */
  sides: [number, number];
}

/** AwdAngles (awd-rig.ts) without what is not drawn. An axle that is not driven has angles too; nothing reads them. */
export interface DrivelineAngles {
  /** The crankshaft, clockwise from the engine's front, where a frame has it; the engine stands still without it. */
  engine?: number;
  rangeHigh: number;
  rangeLow: number;
  centreCase: number;
  axles: AxleAngles[];
  wheels: [number, number, number, number];
  /** Distance each wheel's centre has gone along the road, m. */
  roads: [number, number, number, number];
}

export interface DrivelineFrame {
  angles: DrivelineAngles;
  grounds: readonly DrivelineGround[];
  /** Height of the road under each wheel, m, when a scene has its own; absent: 0, and RAMP_M on a ramp. */
  groundM?: readonly number[];
  /** The centre device at work; absent: the car's own. */
  mode?: CentreMode;
  /** The device in each axle's differential; absent: the car's own. */
  devices?: readonly [DiffDevice | null, DiffDevice | null];
  /** The driver's centre lock is closed and holding. */
  locked: boolean;
  /** The coupling's capacity as a share of its most, 0–1. */
  coupling: number;
  range: Range;
  /** Share of the most torque each halfshaft and each axle's shaft carry, 0–1: how brightly it glows. */
  glowWheels: readonly number[];
  glowFront: number;
  glowRear: number;
  /**
   * The electric power of the front and the rear motor as a share of its most, −1…1: positive while it draws, negative
   * while it gives back (motorPowerShare). Absent on a car without motors.
   */
  motors?: readonly [number, number];
}

/** A motor's electric power as a share of the most it draws, −1…1, from its torque, N·m, its speed, rad/s, and its peak power, kW. */
export function motorPowerShare(nm: number, omega: number, maxKw: number): number {
  return Math.max(-1, Math.min(1, electricPower(nm * omega) / electricPower(1000 * maxKw)));
}

export const newDrivelineAngles = (): DrivelineAngles => ({
  rangeHigh: 0, rangeLow: 0, centreCase: 0,
  axles: [0, 1].map(() => ({ prop: 0, pinion: 0, diffCase: 0, sides: [0, 0] as [number, number] })),
  wheels: [0, 0, 0, 0],
  roads: [0, 0, 0, 0],
});

/** A car standing on a dry road with nothing in its shafts. */
export const newDrivelineFrame = (): DrivelineFrame => ({
  angles: newDrivelineAngles(), grounds: ['dry', 'dry', 'dry', 'dry'], locked: false, coupling: 0, range: 'high', glowWheels: [0, 0, 0, 0], glowFront: 0, glowRear: 0,
});

/**
 * The angles of a car with one driven axle from its rig's: the driven axle's as they are, and the free wheels rolling the
 * way their side of the driven axle went. `radiiM` are the front and the rear tyre's. Writes into `out`.
 */
export function oneAxleAngles(rig: RigAngles, axle: AxleName, radiiM: readonly [number, number], out: DrivelineAngles): DrivelineAngles {
  const d = axle === 'front' ? 0 : 1;
  const a = out.axles[d]!;
  a.prop = rig.propFront;
  a.pinion = rig.pinion;
  a.diffCase = rig.diffCase;
  for (const s of [0, 1] as const) {
    a.sides[s] = rig.sides[s];
    out.wheels[2 * d + s] = rig.wheels[s];
    out.wheels[2 * (1 - d) + s] = rig.roads[s] / radiiM[1 - d]!;
    out.roads[s] = out.roads[2 + s] = rig.roads[s];
  }
  return out;
}
