// Heat to the walls by Woschni, with the constants as MECCA (CTU Prague) and SAND2015 (Sandia) print them:
//   h = 3.26·B^−0.2·p^0.8·T^−0.55·w^0.8   W/(m²·K), with B in m, p in kPa, T in K, w in m/s.

import type { MetresPerS } from '../shared/units.ts';

/** Mean temperature of the walls [estimate], K. @source combustion/wall-temperature */
export const WALL_K = 440;
/** Gas speed over the mean piston speed while a valve is open, and with both closed. @source combustion/woschni */
export const SWIRL_OPEN = 6.18;
/** @source combustion/woschni */
export const SWIRL_CLOSED = 2.28;
/** The combustion's own gas speed, m/(s·K). @source combustion/woschni */
export const COMBUSTION_SPEED = 3.24e-3;
/** Exponent of the pressure the cylinder would have without fire [estimate]. @source combustion/wall-temperature */
export const MOTORED_EXPONENT = 1.33;

/** W/(m²·K); bore in m, pressure in Pa, temperature in K. MECCA and Sandia print T^−0.53, not −0.55. @source combustion/woschni */
export const woschni = (bore: number, p: number, t: number, w: MetresPerS): number => 3.26 * bore ** -0.2 * (p / 1000) ** 0.8 * t ** -0.55 * w ** 0.8;
