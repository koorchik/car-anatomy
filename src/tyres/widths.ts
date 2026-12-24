// Which other sizes a wheel may take (docs/tyre-model.md): a tyre so much wider or narrower than the factory one, of the
// profile whose outer diameter is nearest to the factory's. The diameter may change by 3 % at the most, or the
// speedometer, the gears and the anti-lock would count wrong; profiles go in steps of 5 and widths in steps of 10 mm, as
// they are made. Every bound comes with its reason, a code: the page has the words.
//
// The factory width with the factory profile gives the factory's own dimensions back, so nothing changes by a bit.

import { Millimetres, mToMm } from '../shared/units.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../vehicle/tyre-size.ts';

/** How far the outer diameter may go from the factory's, a share of it. @source tyres/sizes-offered */
export const DIAMETER_TOLERANCE = 0.03;
/**
 * How far the site takes a width from the factory's: more would not sit on the same rim [estimate].
 * @source tyres/sizes-offered
 */
export const WIDTH_CHANGE = { min: Millimetres(-40), max: Millimetres(40), step: 10 } as const;
/** Road tyres are hardly made narrower or wider than this [estimate], and in no other profiles. @source tyres/sizes-offered */
const MADE = { widthMm: { min: 125, max: 365 }, aspect: { min: 25, max: 85, step: 5 } } as const;

/** Why a width goes no further: the rim, no such width made, or no profile that keeps the diameter. */
export type WidthReason = 'rim' | 'narrowest' | 'widest' | 'diameter';

export interface WidthRange {
  readonly min: Millimetres;
  readonly max: Millimetres;
  readonly why: { readonly min: WidthReason; readonly max: WidthReason };
}

const diameterMm = (s: TyreDims): Millimetres => mToMm(outerDiameterM({ ...s, speed: '' }));

/** How far this size's diameter is from the factory's, a share of it: positive for a larger tyre. */
export const diameterChange = (size: TyreDims, factory: TyreDims): number => (size === factory ? 0 : diameterMm(size) / diameterMm(factory) - 1);

/** The profiles a width may have beside this factory tyre, the one of the nearest diameter first; empty where none keeps it. */
function profiles(factory: TyreDims, widthMm: number): readonly number[] {
  const own = widthMm === factory.widthMm ? [factory.aspect] : [];
  const { min, max, step } = MADE.aspect;
  const made: number[] = [];
  for (let aspect: number = min; aspect <= Math.max(max, factory.aspect); aspect += step) if (!own.includes(aspect)) made.push(aspect);
  const off = (aspect: number): number => Math.abs(diameterChange({ ...factory, widthMm: Millimetres(widthMm), aspect }, factory));
  return [...own, ...made].filter((aspect) => off(aspect) <= DIAMETER_TOLERANCE).sort((a, b) => off(a) - off(b));
}

/**
 * The size `change` over the factory width whose profile is `step` steps of 5 off the one of the nearest diameter. A step
 * that leaves the tolerance is not taken: profileSteps tells which there are.
 */
export function sizeAt(factory: TyreDims, change: Millimetres, step = 0): TyreDims {
  const widthMm = factory.widthMm + change;
  const [nearest = factory.aspect] = profiles(factory, widthMm);
  const aspect = nearest + (profileSteps(factory, change).includes(step) ? step : 0) * MADE.aspect.step;
  return widthMm === factory.widthMm && aspect === factory.aspect ? factory : { widthMm: Millimetres(widthMm), aspect, rimIn: factory.rimIn };
}

/** The steps of the profile this width allows, from the lowest: at least 0, the nearest diameter. */
export function profileSteps(factory: TyreDims, change: Millimetres): readonly number[] {
  const all = profiles(factory, factory.widthMm + change);
  const [nearest = factory.aspect] = all;
  return all.map((aspect) => (aspect - nearest) / MADE.aspect.step).filter(Number.isInteger).sort((a, b) => a - b);
}

/** How far the width of this factory tyre may go either way, and why no further. */
export function widthRange(factory: TyreDims): WidthRange {
  const end = (sign: -1 | 1): { at: Millimetres; why: WidthReason } => {
    const last = sign < 0 ? WIDTH_CHANGE.min : WIDTH_CHANGE.max;
    let at = Millimetres(0);
    while (at !== last) {
      const next = Millimetres(at + sign * WIDTH_CHANGE.step);
      const widthMm = factory.widthMm + next;
      if (widthMm < MADE.widthMm.min) return { at, why: 'narrowest' };
      if (widthMm > MADE.widthMm.max) return { at, why: 'widest' };
      if (!profiles(factory, widthMm).length) return { at, why: 'diameter' };
      at = next;
    }
    return { at, why: 'rim' };
  };
  const low = end(-1);
  const high = end(1);
  return { min: low.at, max: high.at, why: { min: low.why, max: high.why } };
}
