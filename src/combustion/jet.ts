// How far a diesel's jet has got. Its tip runs evenly until the liquid breaks up and then slower and slower, as the
// square root of time: the jet drags along the air it has mixed with. That is the shape of Hiroyasu and Arai and of Naber
// and Siebers; the formula and its constants are those of Zhou et al. (ICLASS 2021, open), who also give the end:
//   t < t_b:          S = K1·√(2ΔP/ρ_f)·t,                        t_b = K_b·ρ_f·d/√(ρ_a·ΔP)
//   t_b < t < 2·t_i:  S = K2·(ΔP/ρ_a)^¼·√(d·t),                   K2 = K1·√(2·K_b)
//   t > 2·t_i:        S = √2·K2·(ΔP/ρ_a)^¼·√d·t_i^¼·(t − t_i)^¼
// The cycle does not read any of it: the model burns the fuel by diesel.ts, whose fuel has no place. The pressure in the
// injector is an estimate, so what is drawn by these lengths is one too. docs/in-cylinder-model.md has the sources.

import { FUEL_DENSITY, INJECTION_PRESSURE } from './injector.ts';
import type { KgPerM3, Metres, Seconds } from '../shared/units.ts';

/** Zhou et al.: K1 fitted to their nozzle, K_b Hiroyasu and Arai's. */
const K1 = 0.51;
const BREAKUP = 28.65;
const K2 = K1 * Math.sqrt(2 * BREAKUP);
/** Half of a jet's full angle, 21.5° (Sandia, SAND2010-7861C: 0.1 mm hole, 1000 K, 14.8 kg/m³). */
export const JET_SPREAD = Math.tan(((21.5 / 2) * Math.PI) / 180);
/** How far fuel stays liquid: 9.5 mm in the same report. */
export const LIQUID_LENGTH = 0.0095 as Metres;

/** When the liquid breaks up into the cloud of drops that mixes with the air. */
export const breakupTime = (hole: Metres, air: KgPerM3): Seconds => ((BREAKUP * FUEL_DENSITY * hole) / Math.sqrt(air * INJECTION_PRESSURE)) as Seconds;

/** From the hole to the tip in open air, `since` the hole opened for `open` seconds. */
export function jetLength(since: Seconds, open: Seconds, hole: Metres, air: KgPerM3): Metres {
  if (!(since > 0)) return 0 as Metres;
  if (since < breakupTime(hole, air)) return (K1 * Math.sqrt((2 * INJECTION_PRESSURE) / FUEL_DENSITY) * since) as Metres;
  const reach = K2 * (INJECTION_PRESSURE / air) ** 0.25 * Math.sqrt(hole);
  // Once the last fuel's want has caught the tip up, nothing pushes it any more. A pilot may be shorter than its break-up.
  if (since < 2 * open) return (reach * Math.sqrt(since)) as Metres;
  return (reach * Math.SQRT2 * (open * (since - open)) ** 0.25) as Metres;
}
