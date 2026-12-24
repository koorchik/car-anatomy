// What a car's heat and wear need to know of a type of tyre, taken out of the table once, before the car starts. Plain
// data: it crosses to the audio thread in place of the table, which would be some 4 kB of the worklet for two types.
// thermal.ts, car-heat.ts, wear.ts and friction.ts import only the shape; rubberOf and heatedTyre are for whoever writes
// a CarHeatSpec.

import { Metres, Millimetres, type BarGauge } from '../shared/units.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { iceFriction } from './friction.ts';
import type { HeatedTyre } from './thermal.ts';
import { REFERENCE, ROLLING_RESISTANCE, TYRE_TYPES, type TyreType } from './types.ts';

export interface Rubber extends Pick<TyreType, 'dry' | 'wet' | 'snow' | 'ice' | 'gravel'> {
  /** Friction on ice at its reference temperature. */
  readonly iceAtReference: number;
  /** Tread of a new tyre. */
  readonly tread: Millimetres;
  /** φ: the share of its tread that takes water out. */
  readonly grooves: number;
  /** Rolling resistance over the load. */
  readonly rolling: number;
  /** Tread worn off by a joule of slip on a square metre, mm·m²/J. */
  readonly wear: number;
}

/**
 * All estimates. 3·10⁻⁸ takes the 718 Cayman GT4's semi-slick down by some 0.05 mm on a canonical lap, so a set lasts a
 * few hundred kilometres of circuit; and a road tyre at the 2 J a metre that everyday driving slides away by it some
 * 45 000 km, which is what tests of life find. Real rubber goes faster than its work when it slides hard, and a power of
 * it is left out here. @source tyres/wear-rate
 */
const WEAR_RATE: Readonly<Record<TyreId, number>> = {
  touring: 2.5e-8, street: 3e-8, track200: 3e-8, semi: 3e-8, slick: 5e-8, rain: 8e-8,
  allseason: 2.7e-8, winter: 3e-8, nordic: 3e-8, studded: 3e-8, offroad: 2.7e-8, classic: 3e-8,
};

export function rubberOf(id: TyreId): Rubber {
  const { dry, wet, snow, ice, gravel, tread, grooves, rolling } = TYRE_TYPES[id];
  return {
    dry, wet, snow, ice, gravel,
    iceAtReference: iceFriction(ice, REFERENCE.ice),
    tread: tread.value, grooves: grooves.value, rolling: ROLLING_RESISTANCE[rolling.value], wear: WEAR_RATE[id],
  };
}

/** A new tyre of a type and a size, set to `pressure` cold. */
export const heatedTyre = (id: TyreId, size: TyreDims, pressure: BarGauge): HeatedTyre => ({
  rubber: rubberOf(id), width: Millimetres(size.widthMm), radius: Metres(outerDiameterM({ ...size, speed: '' }) / 2), pressure,
});
