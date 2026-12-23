// The brake fluid: at what temperature it boils, and how much vapour a boiling calliper puts into its circuit.
//
// The fluid drinks water from the air, and water lowers its boiling point. The standard (FMVSS 116) gives each class
// two minima: dry, and wet with 3.70 % of water. Between them, and past them towards the 100 °C of water itself, the
// distance to 100 °C falls by equal shares for equal water, so the first per cent costs the most:
//   T_b = 100 + (T_dry − 100)·((T_wet − 100)/(T_dry − 100))^(water/3.70 %)   [the ends are the standard's, the shape is ours].
//
// Vapour is a gas like air in the line, so it goes the same way: as HydraulicFaults.airM3, a volume at the atmosphere's
// pressure that the foot has to press together before the pads feel anything. Its volume grows with the kelvins over
// the boiling point and stops when the calliper holds no more fluid to push out [both estimates]. The pressure of the
// line, which raises the boiling point while the foot is down, and the heat the boiling takes are left out.
//
// No DOM, no t().

import { WHEELS } from '../vehicle/wheel-bus.ts';
import { circuitOf, type BrakeFluid, type CircuitLayout } from './spec.ts';
import { Celsius, M3 } from './units.ts';

/** Least boiling points of FMVSS 116, °C: dry, and with WET_WATER in it. @source brakes/fluid-minimum */
export const BOILING: Readonly<Record<BrakeFluid['kind'], { dry: Celsius; wet: Celsius }>> = {
  'DOT 3': { dry: Celsius(205), wet: Celsius(140) },
  'DOT 4': { dry: Celsius(230), wet: Celsius(155) },
  'DOT 5.1': { dry: Celsius(260), wet: Celsius(180) },
};
/** Water in the standard's wet fluid, share of the mass. @source brakes/fluid-minimum */
export const WET_WATER = 0.037;
/** @source brakes/fluid-boiling */
const WATER_BOILS = 100;

/** @source brakes/fluid-boiling */
export function boilingPoint(fluid: BrakeFluid): Celsius {
  const { dry, wet } = BOILING[fluid.kind];
  const share = (wet - WATER_BOILS) / (dry - WATER_BOILS);
  return (WATER_BOILS + (dry - WATER_BOILS) * share ** (Math.max(0, fluid.water) / WET_WATER)) as Celsius;
}

/** Vapour of one calliper by each kelvin over the boiling point, and the most of it, m³ at the atmosphere's pressure [estimates]. @source brakes/fluid-vapour */
export const VAPOUR_PER_K = 1e-6;
/** @source brakes/fluid-vapour */
export const VAPOUR_MAX = M3(20e-6);

/** Vapour in one calliper whose fluid stands at a temperature. @source brakes/fluid-vapour */
export const vapourVolume = (temp: Celsius, boils: Celsius): M3 => Math.min(VAPOUR_MAX, VAPOUR_PER_K * Math.max(0, temp - boils)) as M3;

/** The vapour of the four callipers in the two circuits, for HydraulicFaults.airM3. `temps` in the order of wheel-bus.ts. */
export function vapourInCircuits(temps: ArrayLike<number>, boils: Celsius, circuits: CircuitLayout, out: [M3, M3]): [M3, M3] {
  out[0] = out[1] = 0 as M3;
  for (let w = 0; w < WHEELS; w++) {
    const c = circuitOf(circuits, w);
    out[c] = (out[c] + vapourVolume(temps[w]! as Celsius, boils)) as M3;
  }
  return out;
}
