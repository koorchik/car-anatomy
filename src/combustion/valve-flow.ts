// Gas through the valves: compressible flow through an orifice, the curtain under the head or the throat at its seat,
// whichever is smaller.

import type { CrankDegrees, KgPerS, SquareMetres } from '../shared/units.ts';
import type { ValveSet } from './cylinder.ts';

/** Discharge coefficient of the curtain at a small lift, where the flow follows the seat [estimate; steady-flow benches give 0.65 to 0.75]. @source combustion/valve-discharge */
export const CURTAIN_FLOW = 0.7;
/**
 * What an open valve passes, as a share of its head's area: the seat, the stem and the jet's own contraction together
 * [estimate; benches give about 0.6 at a lift of a quarter of the diameter and more].
 * @source combustion/valve-discharge
 */
export const HEAD_FLOW = 0.6;

/** Share of the full lift at an angle of the cycle: sin² over the opening, as liftWindow in kinematics.ts. @source combustion/lift-curve */
export function liftShare(v: ValveSet, angle: CrankDegrees): number {
  const span = v.closes - v.opens;
  const x = ((((angle - v.opens) % 720) + 720) % 720) / span;
  if (!(x > 0 && x < 1)) return 0;
  const s = Math.sin(Math.PI * x);
  return s * s;
}

/** Effective area of all valves of the set at this share of their lift, the discharge coefficient included. */
export function openArea(v: ValveSet, share: number): SquareMetres {
  const curtain = CURTAIN_FLOW * Math.PI * v.diameter * v.lift * share;
  const throat = (HEAD_FLOW * Math.PI * v.diameter * v.diameter) / 4;
  return (v.count * Math.min(curtain, throat)) as SquareMetres;
}

/** From the side at pressure p0 (Pa), temperature t0 (K), gas r and γ, to the side at p1 ≤ p0; choked past the critical ratio. @source combustion/valve-orifice */
export function orificeFlow(area: SquareMetres, p0: number, t0: number, r: number, g: number, p1: number): KgPerS {
  if (p1 >= p0 || area <= 0) return 0 as KgPerS;
  const ratio = Math.max(p1 / p0, (2 / (g + 1)) ** (g / (g - 1)));
  const x = ratio ** (1 / g);
  return (((area * p0) / Math.sqrt(r * t0)) * Math.sqrt(((2 * g) / (g - 1)) * x * Math.max(0, x - ratio))) as KgPerS;
}
