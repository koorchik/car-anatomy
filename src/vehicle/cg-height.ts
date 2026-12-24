// How high a car's centre of mass stands above the road, and how that is known. Makers do not publish it, so a record
// takes the best there is, in this order (docs/vehicle-model.md):
//  1. measured on a rig (NHTSA; Heydinger et al. 1999);
//  2. worked out from NHTSA's static stability factor, SSF = t/(2·h), of the car or of another one of the same body;
//  3. the estimate of its class, CG_CLASS_M.
// One car has one height: the record holds it and every section reads it there. No DOM and no text (audio worklet).

import { Metres } from '../shared/units.ts';

export type CgMethod = 'measured' | 'ssf' | 'class';

/** How a height is known; with 'ssf', NHTSA's factor and the car it rated. */
export type CgKnown =
  | { readonly method: 'measured' | 'class' }
  | { readonly method: 'ssf'; readonly factor: number; readonly ratedCar: string };

/**
 * Heights of the classes, m, for a car nobody measured or rated:
 * - sports: a low car, under 1.32 m to the roof. The one of them NHTSA rated, the Subaru BRZ of 2014-2020 (a rollover
 *   risk of 7.1 %, a factor of 1.66), stands at 0.46 m;
 * - passenger: saloons, hatches and coupés of an ordinary height. NHTSA measured 0.50-0.57 m, and the BMW 3 Series and
 *   the Civic come out of its ratings at 0.52-0.53 m;
 * - crossover: a tall car on a car's underpinnings (the Porsche Macan, which NHTSA never rated). 0.62 m gives the Macan
 *   a factor of 1.33, between a car's and the 1.24-1.27 of the Audi Q5s: it stands 4 cm lower than the newer one, on a
 *   wider track;
 * - lightOffRoader: short, on independent suspension, with a low flat floor (the LuAZ);
 * - frameOffRoader: tall, body on frame. 0.72 m gives the Land Cruiser 100 a factor of 1.12, among the 1.10-1.20 NHTSA
 *   gives Toyota's other cars of the kind.
 * @source vehicle/cg-classes
 */
export const CG_CLASS_M = { sports: 0.47, passenger: 0.52, crossover: 0.62, lightOffRoader: 0.65, frameOffRoader: 0.72 } as const;

/** The height a static stability factor means on the car's own tracks, m, to a centimetre: the factor has two decimals.
 * @source vehicle/cg-from-ssf */
export const ssfHeightM = (trackFrontM: Metres, trackRearM: Metres, factor: number): Metres =>
  Metres(Math.round((100 * (trackFrontM + trackRearM)) / 4 / factor) / 100);

/**
 * NHTSA's rollover risk in a single-vehicle crash of a car that did not tip in the test, by its static stability factor.
 * Its ratings publish the risk, not the factor; the curve goes through the 43 factors it published beside them
 * (docs/drivetrain-layout-model.md) and only falls, so a risk of three decimals means one factor, seldom two.
 * @source vehicle/rollover-risk
 */
export const rolloverRisk = (factor: number): number => 1 / (1 + Math.exp(2.8891 + 1.1686 * Math.log(factor - 0.9)));
