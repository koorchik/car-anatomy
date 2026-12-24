// Heat to the walls by Woschni, with the constants as MECCA (CTU Prague) and SAND2015 (Sandia) print them:
//   h = 3.26·B^−0.2·p^0.8·T^−0.53·w^0.8   W/(m²·K), with B in m, p in kPa, T in K, w in m/s.

import type { KelvinAbsolute, MetresPerS, SquareMetres } from '../shared/units.ts';

/** The roof and the piston's crown at full load, K: the middle of the 550 to 600 K that Gamma Technologies starts with (Polito). @source combustion/wall-temperature */
export const CROWN_K = 575;
/** The liner, K, from the same table. @source combustion/wall-temperature */
export const LINER_K = 400;
/** Mean temperature of the walls the gas touches now: nearly the crown and the roof alone at TDC, mostly the liner at BDC. @source combustion/wall-temperature */
export const wallTemperature = (crown: SquareMetres, liner: number): KelvinAbsolute => ((CROWN_K * crown + LINER_K * liner) / (crown + liner)) as KelvinAbsolute;
/** Gas speed over the mean piston speed while a valve is open, and with both closed. @source combustion/woschni */
export const SWIRL_OPEN = 6.18;
/** @source combustion/woschni */
export const SWIRL_CLOSED = 2.28;
/** The combustion's own gas speed, m/(s·K). @source combustion/woschni */
export const COMBUSTION_SPEED = 3.24e-3;
/** Exponent of the pressure the cylinder would have without fire [estimate]. @source combustion/wall-temperature */
export const MOTORED_EXPONENT = 1.33;

/** W/(m²·K); bore in m, pressure in Pa, temperature in K. As MECCA and Sandia print it. @source combustion/woschni */
export const woschni = (bore: number, p: number, t: number, w: MetresPerS): number => 3.26 * bore ** -0.2 * (p / 1000) ** 0.8 * t ** -0.53 * w ** 0.8;
