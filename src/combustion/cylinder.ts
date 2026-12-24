// What a cycle is computed from: the cylinder's metal and the conditions it runs at. Plain data in SI units. Angles count
// from the firing TDC, 0 to 720 over the cycle, as in src/engine/kinematics.ts; the spark is negative before TDC.

import type { CrankDegrees, CrankRpm, Degrees, JoulesPerKg, KelvinAbsolute, Metres, Pascals } from '../shared/units.ts';
import type { Evaporation } from './evaporation.ts';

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
  /** How long the fuel stands before it lights by itself (knock.ts); without it a cycle cannot knock. */
  octane?: number;
  /** Gas constant of its vapour, J/(kg·K): 8314 over the molar mass, 77 for petrol, 180 for ethanol, 260 for methanol. A diesel's joins behind the fire and needs none. */
  vapourR?: number;
  /** Laminar speed of its flame against iso-octane's; without it that of petrol (burn.ts). */
  flameSpeed?: number;
}

/** A fuel that lights by itself: the higher its cetane number, the sooner. */
export interface Diesel extends Petrol {
  cetane: number;
}

/** When a diesel's fuel enters. How much of it there is follows from the air and λ; it flows evenly while the injector is open. */
export interface Injection {
  /** Of the main injection's flow, from firing TDC: −8 is 8° before it. */
  start: CrankDegrees;
  duration: CrankDegrees;
  pilot?: Pilot | null;
}

/** A little fuel ahead of the main injection, so that this meets fire instead of waiting. */
export interface Pilot {
  start: CrankDegrees;
  duration: CrankDegrees;
  /** Of the cycle's fuel. */
  share: number;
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
  /** Air in the cylinder over what its fuel needs. */
  lambda: number;
  /** When the spark comes, from firing TDC: −20 is 20° before it. Nothing reads it where there is an injection. */
  spark: CrankDegrees;
  fuel: Petrol | Diesel;
  /** Makes the engine a diesel: it breathes air alone, and the fuel, which must have a cetane number, lights by itself. */
  injection?: Injection;
  /** Of a petrol sprayed into the cylinder, whose heat comes out of the gas there; left out, the fuel came in through the port as vapour. */
  evaporation?: Evaporation;
  /** The spark is in a small chamber round the plug, and jets out of it light the charge (prechamber.ts). */
  prechamber?: boolean;
  /** Of a diesel whose fuel burns first in a chamber beside the cylinder and only then with the rest of the air (divided.ts). */
  divided?: boolean;
  /** false turns the engine without a spark or without fuel in its injector. */
  fire?: boolean;
  /** Crank angle of one step; 0.5 when left out. The cycle takes the nearest that divides it. */
  step?: CrankDegrees;
  /** Prescribes the charge at inlet closing, as a test bed's record does, instead of drawing it in. Runs one cycle, whose end does not meet its start: the sample at inlet closing holds the end. */
  trapped?: ChargeState;
}

export const SPARK_EARLIEST = -100 as CrankDegrees;
