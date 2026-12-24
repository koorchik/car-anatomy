// How far a diesel's jet has got. Its tip runs evenly until the liquid breaks up and then slower and slower, as the
// square root of time: the jet drags along the air it has mixed with. That is the shape of Hiroyasu and Arai and of Naber
// and Siebers. The constants are Hiroyasu and Arai's own, from jerk pumps like those of the page's engines (Arai, Energies
// 2022, 15, 4926, Table 1, open); the end is that of Zhou et al. (ICLASS 2021, open), whose measured tips the whole of it
// meets. Their own K1 of 0.51 belongs to another formula, for a nozzle that fills slowly: in this one it runs a third too far.
//   t < t_b:          S = K1·√(2ΔP/ρ_f)·t,                        t_b = K_b·ρ_f·d/√(ρ_a·ΔP)
//   t_b < t < 2·t_i:  S = K2·(ΔP/ρ_a)^¼·√(d·t),                   K2 = K1·√(2·K_b)
//   t > 2·t_i:        S = √2·K2·(ΔP/ρ_a)^¼·√d·t_i^¼·(t − t_i)^¼
// An injection shorter than half the break-up time goes over from the first straight to the last.
// The cycle does not read any of it: the model burns the fuel by diesel.ts, whose fuel has no place. The pressure in the
// injector is an estimate, so what is drawn by these lengths is one too. docs/in-cylinder-model.md has the sources.

import { FUEL_DENSITY, INJECTION_PRESSURE } from './injector.ts';
import type { KilogramsPerM3, Metres, Pascals, Seconds } from '../shared/units.ts';

/** Hiroyasu and Arai: K_v and K_bt of the review's table, which give its K_p = 2.95 for K2. @source combustion/jet-length */
const K1 = 0.39;
/** @source combustion/jet-length */
const BREAKUP = 28.7;
const K2 = K1 * Math.sqrt(2 * BREAKUP);
/** Half of a jet's full angle, 21.5° (Sandia, SAND2010-7861C, Table 5: 0.09 mm hole, 900 K, 22.8 kg/m³). @source combustion/jet-shape */
export const JET_SPREAD = Math.tan(((21.5 / 2) * Math.PI) / 180);
/** How far fuel stays liquid: 9.5 mm in the same report (0.1 mm hole, 1000 K, 14.8 kg/m³). @source combustion/jet-shape */
export const LIQUID_LENGTH = 0.0095 as Metres;

/** When the liquid breaks up into the cloud of drops that mixes with the air. */
export const breakupTime = (hole: Metres, air: KilogramsPerM3, over: Pascals = INJECTION_PRESSURE): Seconds => ((BREAKUP * FUEL_DENSITY * hole) / Math.sqrt(air * over)) as Seconds;

/** From the hole to the tip in open air, `since` the hole opened for `open` seconds with `over` the air's pressure behind it. @source combustion/jet-length */
export function jetLength(since: Seconds, open: Seconds, hole: Metres, air: KilogramsPerM3, over: Pascals = INJECTION_PRESSURE): Metres {
  if (!(since > 0)) return 0 as Metres;
  const breaks = breakupTime(hole, air, over);
  if (since < breaks) return (K1 * Math.sqrt((2 * over) / FUEL_DENSITY) * since) as Metres;
  const reach = K2 * (over / air) ** 0.25 * Math.sqrt(hole);
  // Once the last fuel's want has caught the tip up, nothing pushes it any more. A pilot may be shorter than its break-up:
  // then that is when the push ends, and the tip never steps back.
  const pushed = Math.max(breaks, 2 * open);
  if (since < pushed) return (reach * Math.sqrt(since)) as Metres;
  return (reach * Math.sqrt(pushed) * ((2 * since) / pushed - 1) ** 0.25) as Metres;
}
