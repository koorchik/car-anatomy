// A diesel's injector as its cycle and its jets need it: when it opens, for how long and through what holes. The catalogue
// gives none of it, so these are rules, the same for every diesel. Angles from firing TDC.

import { DIESEL } from './reference.ts';
import type { Injection } from './cylinder.ts';
import { KilogramsPerM3, Pascals, type CrankDegrees, type CrankRpm, type KgPerS, type Kilograms, type Metres } from '../shared/units.ts';

export { DIESEL };
/** @source combustion/injector */
export const FUEL_DENSITY = KilogramsPerM3(840);
/** Over the cylinder's, mean of an injection [estimate: pumps of these engines' age give less, common rails more]. @source combustion/injector */
export const INJECTION_PRESSURE = Pascals(700e5);
/** Of the nozzle, and the share of the ideal flow that a hole lets through [estimates]. @source combustion/injector */
export const HOLES = 6;
/** @source combustion/injector */
const HOLE_FLOW = 0.8;
/** An engine's full fuel takes this long, whatever its size: the F1A's main injection at 2500 rpm and high load (Polito). @source combustion/injector */
const FULL_DEG = 28;
/** The fuel leaves so long before TDC that it lights about there: its delay when the engine is warm and loaded [estimate]. @source combustion/injector */
const LEAD_S = 0.4e-3;
/** A pilot is this share of the full fuel and starts so long before the main injection [the F1A's: 2 to 14 %, 9 to 17°]. @source combustion/injector */
const PILOT = { ofFull: 0.05, before: 12 } as const;

/** When the main injection starts at these revs unless the visitor says otherwise, whole degrees. */
export const ownStart = (speed: CrankRpm): CrankDegrees => -Math.round(6 * speed * LEAD_S) as CrankDegrees;

/**
 * The injection of `fuel` at a start. A pump driven by the camshaft presses as much into every degree at any revs, so less
 * fuel is a shorter injection; `full` is what the engine takes in FULL_DEG.
 */
export function injectionOf(fuel: Kilograms, full: Kilograms, start: CrankDegrees, pilot: boolean): Injection {
  const degrees = (mass: number): CrankDegrees => ((FULL_DEG * mass) / full) as CrankDegrees;
  if (!pilot) return { start, duration: degrees(fuel), pilot: null };
  const first = Math.min(0.5 * fuel, PILOT.ofFull * full);
  return {
    start,
    duration: degrees(fuel - first),
    pilot: { start: (start - PILOT.before) as CrankDegrees, duration: degrees(first), share: first / fuel },
  };
}

/** The bore of one hole that this flow of fuel goes through. */
export const holeOf = (flow: KgPerS): Metres =>
  Math.sqrt((4 * flow) / (Math.PI * HOLES * HOLE_FLOW * Math.sqrt(2 * FUEL_DENSITY * INJECTION_PRESSURE))) as Metres;
