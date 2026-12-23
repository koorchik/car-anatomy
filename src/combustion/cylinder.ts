// What a cycle is computed from: the cylinder's metal and the conditions it runs at. Plain data in SI units. Angles count
// from the firing TDC, 0 to 720 over the cycle, as in src/engine/kinematics.ts; the spark is negative before TDC.

import type { CrankRpm, Degrees, JoulesPerKg, Kelvin, Metres, Pascals } from '../shared/units.ts';

/** The intake or the exhaust valves of one cylinder. They lift by sin² over their opening, as liftWindow does. */
export interface ValveSet {
  count: number;
  /** Of one head. */
  diameter: Metres;
  lift: Metres;
  opens: Degrees;
  closes: Degrees;
}

export interface Cylinder {
  bore: Metres;
  stroke: Metres;
  /** Between the pin and the crank throw. */
  rod: Metres;
  /** Swept and clearance volume over the clearance volume. */
  compression: number;
  /** Slope of the pent roof's two planes; a flatter one is taken where the clearance volume does not hold this. */
  roof: Degrees;
  /** Of the spark plug from the cylinder's axis, along the roof's ridge. */
  plugOffset: Metres;
  intake: ValveSet;
  exhaust: ValveSet;
}

export interface Petrol {
  /** Air to fuel by mass, stoichiometric. */
  airPerFuel: number;
  /** Lower heating value. */
  heat: JoulesPerKg;
  /** How long the fuel stands before it lights by itself (knock.ts); without it a cycle cannot knock. */
  octane?: number;
}

/** A fuel that lights by itself: the higher its cetane number, the sooner. */
export interface Diesel extends Petrol {
  cetane: number;
}

/** When a diesel's fuel enters. How much of it there is follows from the air and λ; it flows evenly while the injector is open. */
export interface Injection {
  /** Of the main injection's flow, from firing TDC: −8 is 8° before it. */
  start: Degrees;
  duration: Degrees;
  pilot?: Pilot | null;
}

/** A little fuel ahead of the main injection, so that this meets fire instead of waiting. */
export interface Pilot {
  start: Degrees;
  duration: Degrees;
  /** Of the cycle's fuel. */
  share: number;
}

/** The gas in the cylinder at one moment. */
export interface ChargeState {
  pressure: Pascals;
  temperature: Kelvin;
  /** Share of its mass left over from the cycle before. */
  residual: number;
}

export interface Operating {
  speed: CrankRpm;
  /** Steady in front of the intake valves and behind the exhaust ones: this model has no waves in the pipes. */
  intakePressure: Pascals;
  intakeTemperature: Kelvin;
  exhaustPressure: Pascals;
  /** Air in the cylinder over what its fuel needs. */
  lambda: number;
  /** When the spark comes, from firing TDC: −20 is 20° before it. Nothing reads it where there is an injection. */
  spark: Degrees;
  fuel: Petrol | Diesel;
  /** Makes the engine a diesel: it breathes air alone, and the fuel, which must have a cetane number, lights by itself. */
  injection?: Injection;
  /** false turns the engine without a spark or without fuel in its injector. */
  fire?: boolean;
  /** Crank angle of one step; 0.5 when left out. The cycle takes the nearest that divides it. */
  step?: Degrees;
  /** Prescribes the charge at inlet closing, as a test bed's record does, instead of drawing it in. Runs one cycle, whose end does not meet its start: the sample at inlet closing holds the end. */
  trapped?: ChargeState;
}

export const SPARK_EARLIEST = -100 as Degrees;
