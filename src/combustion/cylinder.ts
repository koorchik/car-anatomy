// What a cycle is computed from: the cylinder's metal and the conditions it runs at. Plain data in SI units. Angles count
// from the firing TDC, 0 to 720 over the cycle, as in src/engine/kinematics.ts; the spark is negative before TDC.

import type { CrankDegrees, CrankRpm, Degrees, JoulesPerKg, KelvinAbsolute, Metres, Pascals } from '../shared/units.ts';

/** The intake or the exhaust valves of one cylinder. They lift by sin² over their opening, as liftWindow does. */
export interface ValveSet {
  count: number;
  /** Of one head. */
  diameter: Metres;
  lift: Metres;
  opens: CrankDegrees;
  closes: CrankDegrees;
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
}

/** The gas in the cylinder at one moment. */
export interface ChargeState {
  pressure: Pascals;
  temperature: KelvinAbsolute;
  /** Share of its mass left over from the cycle before. */
  residual: number;
}

export interface Operating {
  speed: CrankRpm;
  /** Steady in front of the intake valves and behind the exhaust ones: this model has no waves in the pipes. */
  intakePressure: Pascals;
  intakeTemperature: KelvinAbsolute;
  exhaustPressure: Pascals;
  lambda: number;
  /** When the spark comes, from firing TDC: −20 is 20° before it. */
  spark: CrankDegrees;
  fuel: Petrol;
  /** false turns the engine without a spark. */
  fire?: boolean;
  /** Crank angle of one step; 0.5 when left out. The cycle takes the nearest that divides it. */
  step?: CrankDegrees;
  /** Prescribes the charge at inlet closing, as a test bed's record does, instead of drawing it in. Runs one cycle, whose end does not meet its start: the sample at inlet closing holds the end. */
  trapped?: ChargeState;
}

export const SPARK_EARLIEST = -100 as CrankDegrees;
