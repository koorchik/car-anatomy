// The physical quantities of the brakes' core. They are the site's own (src/shared/units.ts, which says how they are
// used and what the compiler refuses), under the short names the brakes' formulas have: `N(4634)` names a number's
// unit, and in code that runs every step `x as N` does it and leaves nothing in the program. Pascals and newtons, or
// the force on a wheel and on an axle, are easy to mix up in a brake, so a function of the core takes and gives these
// at its boundary (decision 4 of the brakes plan); the arrays of a hot loop stay plain numbers.
//
// This is the one place the core takes its quantities from.
//
// Ratios have no unit and stay plain numbers: a friction coefficient, a share of the brake force, and a deceleration z
// in g, which is the brake force over the car's weight.

export {
  Celsius, CubicMetres as M3, Degrees as Deg, Joules as J, KELVIN_AT_0C, Kilograms as Kg, KmPerH as Kmh, Metres as M, MetresPerS as Ms, MetresPerS2 as Ms2, NewtonMetres as Nm,
  Newtons as N, PA_PER_BAR, Pascals as Pa, Radians as Rad, RadPerS as RadS, Seconds as S, SquareMetres as M2, Watts as W,
} from '../shared/units.ts';
export type { Plain, Quantity } from '../shared/units.ts';
