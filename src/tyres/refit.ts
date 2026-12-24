// The tyres of an axle a visitor changed: the size on it now against the size it was made with, and its cold pressure. The
// builder of a car, the designer of a gearbox and the designer of a suspension all come through here, so one size does
// the same to the traction, to the chassis and to the lap (docs/tyre-model.md). An axle on its own size and pressure
// keeps the very tyre it had.

import { BarGauge } from '../shared/units.ts';
import { tyreVertical } from '../vehicle/tyre-data.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import type { Tyre } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { fitTyre, sizeFactors, type SizeFactors } from './size.ts';

export interface Refit {
  readonly size: TyreDims;
  /** The size the car's maker put on this axle: the zero of every rule. */
  readonly made: TyreDims;
  /** Cold; absent: the usual one of the type. */
  readonly pressure?: BarGauge;
}

/** The usual cold pressure of a type: no record of a car tells its own [estimate]. */
export const usualPressure = (type: TyreId): BarGauge => BarGauge(tyreVertical(type).nominalBar);

export const sameDims = (a: TyreDims, b: TyreDims): boolean => a.widthMm === b.widthMm && a.aspect === b.aspect && a.rimIn === b.rimIn;

export function refitFactors(type: TyreId, { size, made, pressure }: Refit): SizeFactors {
  const usual = usualPressure(type);
  return sizeFactors(size, made, pressure ?? usual, usual);
}

/** The factory tyre of an axle as it stands on it now. */
export const refit = (tyre: Tyre, change: Refit): Tyre => fitTyre(tyre, refitFactors(tyre.id, change));
