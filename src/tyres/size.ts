// What another size or pressure does to the tyre a car was made with (docs/tyre-model.md).
//
// The factory tyre is the zero of every rule here, and that is the size in the car's own record: the friction of the lap
// comes from tests of whole cars on their own widths, so the width is in it already. With the factory size and pressure
// every factor is exactly 1 and fitTyre hands back the very tyre it got.
//
//   - Peak friction. The patch carries the load by its pressure, F = k·p·w·L, so a wider tyre has a shorter patch of the
//     same area. In a longer patch a block of rubber slides further and gets hotter at the points it touches, and holds
//     less (Persson); that is why friction falls with load, and why a tyre of width w under the load F has the friction
//     the factory width w0 has under F·w0/w. No new constant: it is the set's own PDY2 and PDX2, read at another load.
//     Pressure does not move the peak: tests of road tyres find next to nothing (research §4).
//   - Cornering stiffness goes as the width [estimate: four public tyre files give more, but they are four tyres] and as
//     the square root of the pressure (Flat-Trac: 20 % more pressure, 10 % more stiffness).
//   - Vertical stiffness by the ratio of Rhyne's formula for the two sizes (tyre-rating.ts). What pressure does to it is
//     verticalStiffness's business (tyre-data.ts), so the factor holds the size alone.
//
// What follows from no source we have stays the factory tyre's: the slip stiffness along the road, the pneumatic trail,
// the relaxation, the answer to camber. The rim's width does not enter either.
//
// fitTyre makes a new tyre, so call it once per tyre and not in a step; stiffenInto changes one there is, for a step.

import type { BarGauge, FrictionCoefficient } from '../shared/units.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { rhyneStiffnessNm } from '../vehicle/tyre-rating.ts';
import { saturationAlpha, saturationKappa, type Tyre } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';

/** What a size and a pressure do next to the factory ones. Shares, all exactly 1 for the factory tyre. */
export interface SizeFactors {
  /** The peak: the tyre holds a load F as the factory one holds this share of F. Below 1 for a wider tyre, which holds more. */
  readonly peakLoad: number;
  readonly corneringStiffness: number;
  /** By the size only, on top of verticalStiffness (tyre-data.ts), which has the pressure. */
  readonly verticalStiffness: number;
  /** Length and width of the contact patch under the same load. */
  readonly patchLength: number;
  readonly patchWidth: number;
}

/** Cornering stiffness at a share of the pressure it was known at (Flat-Trac). A heated tyre asks it for its hot pressure. */
export const pressureStiffness = (bar: number): number => Math.sqrt(bar);

/**
 * The factors of a size at a cold pressure against the size and the pressure the car was made with.
 * @source tyres/size-factors
 */
export function sizeFactors(size: TyreDims, factorySize: TyreDims, pressure: BarGauge, factoryPressure: BarGauge): SizeFactors {
  const width = size.widthMm / factorySize.widthMm;
  const bar = pressure / factoryPressure;
  return {
    peakLoad: factorySize.widthMm / size.widthMm,
    corneringStiffness: width * pressureStiffness(bar),
    verticalStiffness: rhyneStiffnessNm(size, factoryPressure) / rhyneStiffnessNm(factorySize, factoryPressure),
    patchLength: 1 / (width * bar),
    patchWidth: width,
  };
}

/**
 * The factory tyre `tyre` (tyreAt, tyreFor, the lap's) in another size and pressure: its friction read at the load
 * peakLoad·F, its cornering stiffness multiplied. The set stays centred on the same load.
 */
export function fitTyre(tyre: Tyre, factors: SizeFactors): Tyre {
  if (factors.peakLoad === 1 && factors.corneringStiffness === 1) return tyre;
  const set = resized(tyre.set, factors);
  // A tyre that brakes on a set of its own (car-tyre.ts, onChassis) is the same rubber in the same size.
  return { ...tyre, set, mu: (tyre.mu * (set.PDY1 / tyre.set.PDY1)) as FrictionCoefficient, ...(tyre.braking ? { braking: resized(tyre.braking, factors) } : {}) };
}

/** A set in another size and pressure (fitTyre). */
function resized(p: MfSet, { peakLoad: r, corneringStiffness: stiffer }: SizeFactors): MfSet {
  // μ = p1 + p2·(r·F/F0 − 1) written again as p1' + p2'·(F/F0 − 1). The end of the range moves with it, so the friction
  // of the wider tyre stops falling where it is what the factory tyre's was there (tyre.ts, loadChange).
  const set: MfSet = {
    ...p,
    FZMAX: p.FZMAX / r,
    PDY1: p.PDY1 + p.PDY2 * (r - 1),
    PDY2: p.PDY2 * r,
    PDX1: p.PDX1 + p.PDX2 * (r - 1),
    PDX2: p.PDX2 * r,
    PKY1: p.PKY1 * stiffer,
    // The side force of a wheel rolling straight is K·PHY1: it stays the measured newtons, as in TYRE_SETS.
    PHY1: p.PHY1 / stiffer,
    PHY2: p.PHY2 / stiffer,
  };
  // The weights of combined slip act on slips over the one the tyre saturates at (tyreAt).
  set.RBX1 = p.RBX1 * (saturationAlpha(p) / saturationAlpha(set));
  set.RBY1 = p.RBY1 * (saturationKappa(p) / saturationKappa(set));
  return set;
}

/**
 * Writes into `out`, a copy of `tyre` with a set of its own, the same tyre with its cornering stiffness multiplied, as
 * fitTyre does: for a tyre whose heat and wear change it as it runs. Allocates nothing.
 */
export function stiffenInto(out: Tyre, tyre: Tyre, stiffer: number): void {
  const p = tyre.set;
  const set = out.set;
  set.PKY1 = p.PKY1 * stiffer;
  set.PHY1 = p.PHY1 / stiffer;
  set.PHY2 = p.PHY2 / stiffer;
  set.RBX1 = p.RBX1 * (saturationAlpha(p) / saturationAlpha(set));
}
