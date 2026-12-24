// What a page of a car with a motor on each axle adds to the visitor's setup (edit-driveline.ts): the program that
// shares the torque between the motors, the most torque each may give, how far the torque lags behind its command, how
// hard the motors brake the car with the pedal up and the most power the battery takes then. It hangs on DrivelineSetup
// as `electric`, as `four` does on a mechanical four-wheel drive, and changes only through editDriveline(), which calls
// editElectric().
//
// The record's powers and speeds stay: a motor allowed more torque keeps its peak power, so it only pulls harder below
// the speed that power comes at. No DOM, no text.

import { MOTOR_LAG_S, REGEN_G, SPLIT_MODES, type SplitMode } from '../drivetrain/control/motors.ts';
import type { ElectricAxles } from '../drivetrain/driveline-record.ts';
import { Kilowatts, NewtonMetres, type Seconds } from '../shared/units.ts';

export interface ElectricSetup {
  /** Which axle gets how much: by the load it carries now, half each, or one motor alone. */
  readonly mode: SplitMode;
  /** The most torque of the front and of the rear motor, N·m at the rotor. */
  readonly frontNm: NewtonMetres;
  readonly rearNm: NewtonMetres;
  /** First-order lag of a motor's torque, s. */
  readonly lagS: Seconds;
  /** Deceleration the motors give with the pedal up, in g. */
  readonly regenG: number;
  /** The most electric power that goes back into the battery then, kW: the faster the car, the sooner it is what limits the braking. */
  readonly regenKw: Kilowatts;
}

export type ElectricNumber = Exclude<keyof ElectricSetup, 'mode'>;

/** @source drivetrains/panel-ranges */
export const ELECTRIC_RANGES: Readonly<Record<ElectricNumber, { min: number; max: number; step: number }>> = {
  frontNm: { min: 0, max: 400, step: 1 },
  rearNm: { min: 0, max: 400, step: 1 },
  /** Up to that of an electromagnetic coupling, which tests/drive-layout-electric-timeline.test.ts sets it to. */
  lagS: { min: 0.01, max: 0.2, step: 0.01 },
  regenG: { min: 0, max: 0.3, step: 0.01 },
  regenKw: { min: 20, max: 200, step: 5 },
};
/**
 * What the battery takes at the start, kW [estimate]: that of the brakes section for the same car, some 200 kW (acceptedW of
 * src/brakes/blend.ts), so that the two sections slow it alike. It is over anything the motors return on this page. Tesla
 * publishes no figure, and secondary ones for the Model 3, 60 to 77 kW, are far lower.
 * @source drivetrains/battery-power
 */
export const REGEN_KW = Kilowatts(200);
const NUMBERS = Object.keys(ELECTRIC_RANGES) as ElectricNumber[];

/** The car as made: the load law, the motors' own torques, the lag and the recovery of the control. */
export const electricStock = (motors: ElectricAxles): ElectricSetup => ({
  mode: 'load',
  frontNm: motors.front?.maxNm ?? NewtonMetres(0),
  rearNm: motors.rear?.maxNm ?? NewtonMetres(0),
  lagS: MOTOR_LAG_S,
  regenG: REGEN_G,
  regenKw: REGEN_KW,
});

/** The block with a change made, inside the ranges; a number that is no number keeps what was there. */
export function editElectric(setup: ElectricSetup, change: Partial<ElectricSetup>): ElectricSetup {
  const next: { -readonly [K in keyof ElectricSetup]: ElectricSetup[K] } = { ...setup, ...change };
  // The same record with its figures as plain numbers, for the loop over them.
  const figures: Record<(typeof NUMBERS)[number], number> = next;
  if (!SPLIT_MODES.includes(next.mode)) next.mode = setup.mode;
  for (const key of NUMBERS) {
    const { min, max } = ELECTRIC_RANGES[key];
    figures[key] = Number.isFinite(next[key]) ? Math.min(max, Math.max(min, next[key])) : setup[key];
  }
  return next;
}

/** Whether the motors and their program are the ones the page opens with. */
export const electricIsStock = (s: ElectricSetup, stock: ElectricSetup): boolean => s.mode === stock.mode && NUMBERS.every((key) => s[key] === stock[key]);
