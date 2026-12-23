// What a worn tread does (docs/tyre-model.md). The depth falls with the work the rubber slides away over the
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
import type { Rubber } from './rubber.ts';

/** How much of its tread `work` over the area takes off a tyre; the whole area wears, as a flat spot is not modelled. */
export const treadWorn = ({ wear }: Pick<Rubber, 'wear'>, work: Joules, area: SquareMetres): Millimetres => ((wear * work) / area) as Millimetres;

/** The share of a new tyre's tread that is gone, 0…1. */
export const treadLost = (rubber: Pick<Rubber, 'tread'>, tread: Millimetres): number => Math.min(1, Math.max(0, 1 - tread / rubber.tread));

/** Cornering stiffness over the new tyre's [Flat-Trac]. */
export const wornStiffness = (lost: number): number => 1 + 0.5 * lost;

/** Dry peak over the new tyre's [Flat-Trac]. */
export const wornDryPeak = (lost: number): number => 1 + lost / 6;

/** A bald tyre is a slick: that is about a quarter of a winter tyre's friction on snow, types.ts says, and no less is left. */
const BALD_ON_SNOW = 0.24;
/** Friction on snow over the new tyre's: half of it on 4 mm of a winter tyre's 9. */
export const wornOnSnow = (lost: number): number => Math.max(BALD_ON_SNOW, 1 - 0.9 * lost);
