// The contact patch of one tyre under a load: how long and wide it is, how far the wheel sinks, and the shape a leaning
// wheel gives it (docs/tyre-model.md). The standing car (shod.ts) and the scene of one patch (src/ui/tyres/patch-reading.ts)
// both ask here, so the same tyre leaves the same print on both pages.

import { Metres, Millimetres, NewtonsPerMetre, SquareMillimetres, type BarGauge, type Newtons, type Radians } from '../shared/units.ts';
import { patchLengthM } from '../vehicle/patch-length.ts';
import { tyreVertical, verticalStiffness } from '../vehicle/tyre-data.ts';
import { sizedVertical, type TyreDims } from '../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { sizeFactors } from './size.ts';

/** The patch is some eight tenths of the section wide (research §3) [estimate]. @source tyres/patch-width */
const PATCH_OF_SECTION = 0.8;

export interface LoadedTyre {
  readonly type: TyreId;
  readonly size: TyreDims;
  /** The size the car was made with, the zero every other size is counted from. */
  readonly factory: TyreDims;
  readonly pressure: BarGauge;
  readonly load: Newtons;
}

export interface Print {
  readonly length: Millimetres;
  readonly width: Millimetres;
  /** How far the wheel sinks: the tyre flattened under the load. */
  readonly sag: Millimetres;
}

/** Vertical stiffness of a type in a size at a cold pressure. */
export const springOf = (type: TyreId, size: TyreDims, pressure: BarGauge): NewtonsPerMetre => NewtonsPerMetre(verticalStiffness(sizedVertical(type, size), pressure));

/**
 * The factory tyre's length comes from its deflection, by the Magic Formula 6.1 (patchLengthM), and another size or pressure
 * changes it by the load the patch has to carry, so the area stays what the weight and the pressure make it.
 */
export function printOf({ type, size, factory, pressure, load }: LoadedTyre): Print {
  const nominal = tyreVertical(type).nominalBar as BarGauge;
  const factors = sizeFactors(size, factory, pressure, nominal);
  const radius = outerDiameterM({ ...factory, speed: '' }) / 2;
  const own = 1000 * patchLengthM(radius, load / springOf(type, factory, nominal));
  return {
    length: Millimetres(own * factors.patchLength),
    width: Millimetres(PATCH_OF_SECTION * factory.widthMm * factors.patchWidth),
    sag: Millimetres((1000 * load) / springOf(type, size, pressure)),
  };
}

export const areaOf = ({ length, width }: Pick<Print, 'length' | 'width'>): SquareMillimetres => SquareMillimetres(length * width);

/** The lengths of a print along its two long edges: the one nearer the car and the one away from it. */
export interface PrintEdges {
  readonly inner: Millimetres;
  readonly outer: Millimetres;
}

/**
 * What a leaning wheel makes of its print: the edge it leans on sinks deeper and grows longer, the other shorter, each by
 * the sag it would have on a flat tread, while the area stays, for the weight and the pressure are the same. The carcass
 * of a real tyre gives way and evens some of it out, so this is the most the shape can change [estimate]. A negative
 * camber leans the top towards the car and presses the inner edge.
 */
export function printEdges({ length, width, sag }: Print, radius: Metres, camber: Radians): PrintEdges {
  if (camber === 0) return { inner: length, outer: length };
  const lean = (Math.tan(camber) * width) / 2;
  const at = (depth: number): number => patchLengthM(radius, Math.max(0, depth) / 1000);
  const [inner, outer] = [at(sag - lean), at(sag + lean)];
  const even = (2 * length) / (inner + outer);
  return { inner: Millimetres(inner * even), outer: Millimetres(outer * even) };
}
