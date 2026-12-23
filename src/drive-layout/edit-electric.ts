// What a page of a car with a motor on each axle adds to the visitor's setup (edit-driveline.ts): the program that
// shares the torque between the motors, the most torque each may give, how far the torque lags behind its command and
// how hard the motors brake the car with the pedal up. It hangs on DrivelineSetup as `electric`, as `four` does on a
// mechanical four-wheel drive, and changes only through editDriveline(), which calls editElectric().
//
// The record's powers and speeds stay: a motor allowed more torque keeps its peak power, so it only pulls harder below
// the speed that power comes at. No DOM, no text.

import { MOTOR_LAG_S, REGEN_G, SPLIT_MODES, type SplitMode } from '../drivetrain/control/motors.ts';
import type { ElectricAxles } from '../drivetrain/driveline-record.ts';

export interface ElectricSetup {
  /** Which axle gets how much: by the load it carries now, half each, or one motor alone. */
  readonly mode: SplitMode;
  /** The most torque of the front and of the rear motor, N·m at the rotor. */
  readonly frontNm: number;
  readonly rearNm: number;
  /** First-order lag of a motor's torque, s. */
  readonly lagS: number;
  /** Deceleration the motors give with the pedal up, in g. */
  readonly regenG: number;
}

export type ElectricNumber = Exclude<keyof ElectricSetup, 'mode'>;

/** @source drivetrains/panel-ranges */
export const ELECTRIC_RANGES: Readonly<Record<ElectricNumber, { min: number; max: number; step: number }>> = {
  frontNm: { min: 0, max: 400, step: 1 },
  rearNm: { min: 0, max: 400, step: 1 },
  /** Up to that of an electromagnetic coupling, which tests/drive-layout-electric-timeline.test.ts sets it to. */
  lagS: { min: 0.01, max: 0.2, step: 0.01 },
  regenG: { min: 0, max: 0.3, step: 0.01 },
};
const NUMBERS = Object.keys(ELECTRIC_RANGES) as ElectricNumber[];

/** The car as made: the load law, the motors' own torques, the lag and the recovery of the control. */
export const electricStock = (motors: ElectricAxles): ElectricSetup => ({
  mode: 'load',
  frontNm: motors.front?.maxNm ?? 0,
  rearNm: motors.rear?.maxNm ?? 0,
  lagS: MOTOR_LAG_S,
  regenG: REGEN_G,
});

/** The block with a change made, inside the ranges; a number that is no number keeps what was there. */
export function editElectric(setup: ElectricSetup, change: Partial<ElectricSetup>): ElectricSetup {
  const next: { -readonly [K in keyof ElectricSetup]: ElectricSetup[K] } = { ...setup, ...change };
  if (!SPLIT_MODES.includes(next.mode)) next.mode = setup.mode;
  for (const key of NUMBERS) {
    const { min, max } = ELECTRIC_RANGES[key];
    next[key] = Number.isFinite(next[key]) ? Math.min(max, Math.max(min, next[key])) : setup[key];
  }
  return next;
}

/** Whether the motors and their program are the ones the page opens with. */
export const electricIsStock = (s: ElectricSetup, stock: ElectricSetup): boolean => s.mode === stock.mode && NUMBERS.every((key) => s[key] === stock[key]);
