// What a worn tread does (docs/tyre-model.md, «Тепло»). The depth falls with the work the rubber slides away over the
// tread's area; every effect goes by the share of the new depth that is gone, linear between the new tyre, where each
// factor is exactly 1, and the one worn state somebody measured:
//
//   60 % gone   +30 % cornering stiffness, +10 % dry peak (Flat-Trac, one road tyre): shorter blocks bend less;
//   9 → 4 mm    half the pull on snow (a winter tyre): the blocks and sipes that hold the snow are what is lost.
//
// The wet road takes the depth itself (water.ts). Ice and gravel stay as they are: nobody measured them worn.
//
// Nothing allocates, so a step may ask.

import type { Joules, Millimetres, SquareMetres } from '../shared/units.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { TYRE_TYPES } from './types.ts';

/**
 * Tread worn off by a joule of slip on a square metre, mm·m²/J, all estimates. 3·10⁻⁸ takes the 718 Cayman GT4's
 * semi-slick down by some 0.05 mm on a canonical lap, so a set lasts a few hundred kilometres of circuit; and a road tyre
 * at the 2 J a metre that everyday driving slides away by it some 45 000 km, which is what tests of life find. Real
 * rubber goes faster than its work when it slides hard, and a power of it is left out here.
 */
const WEAR_RATE: Readonly<Record<TyreId, number>> = {
  touring: 2.5e-8, street: 3e-8, track200: 3e-8, semi: 3e-8, slick: 5e-8, rain: 8e-8,
  allseason: 2.7e-8, winter: 3e-8, nordic: 3e-8, studded: 3e-8, offroad: 2.7e-8, classic: 3e-8,
};

/** How much of its tread `work` over the area takes off a tyre; the whole area wears, as a flat spot is not modelled. */
export const treadWorn = (id: TyreId, work: Joules, area: SquareMetres): Millimetres => ((WEAR_RATE[id] * work) / area) as Millimetres;

/** The share of a new tyre's tread that is gone, 0…1. */
export const treadLost = (id: TyreId, tread: Millimetres): number => Math.min(1, Math.max(0, 1 - tread / TYRE_TYPES[id].tread.value));

/** Cornering stiffness over the new tyre's [Flat-Trac]. */
export const wornStiffness = (lost: number): number => 1 + 0.5 * lost;

/** Dry peak over the new tyre's [Flat-Trac]. */
export const wornDryPeak = (lost: number): number => 1 + lost / 6;

/** A bald tyre is a slick: that is about a quarter of a winter tyre's friction on snow, TYRE_TYPES says, and no less is left. */
const BALD_ON_SNOW = 0.24;
/** Friction on snow over the new tyre's: half of it on 4 mm of a winter tyre's 9. */
export const wornOnSnow = (lost: number): number => Math.max(BALD_ON_SNOW, 1 - 0.9 * lost);
