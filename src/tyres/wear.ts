// What a worn tread does (docs/tyre-model.md). The depth falls with the work the rubber slides away over the
// tread's area; every effect goes by the share of the new depth that is gone, linear between the new tyre, where each
// factor is exactly 1, and the worn states somebody measured:
//
//   60 % gone   +30 % cornering stiffness, +10 % dry peak (Flat-Trac, one road tyre): shorter blocks bend less;
//   8 → 4 mm    a stop on snow 12 % longer and 9 % less pull, 8 → 2 mm 20 and 16 % (ADAC, five winter tyres): the blocks
//               and sipes that hold the snow are what is lost.
//
// The wet road takes the depth itself (water.ts). Ice and gravel stay as they are: nobody measured them worn.
//
// Nothing allocates, so a step may ask.

import type { Joules, Millimetres, SquareMetres } from '../shared/units.ts';
import type { Rubber } from './rubber.ts';

/**
 * How much of its tread `work` over the area takes off a tyre; the whole area wears, as a flat spot is not modelled.
 * @source tyres/wear-rate
 */
export const treadWorn = ({ wear }: Pick<Rubber, 'wear'>, work: Joules, area: SquareMetres): Millimetres => ((wear * work) / area) as Millimetres;

/** The share of a new tyre's tread that is gone, 0…1. */
export const treadLost = (rubber: Pick<Rubber, 'tread'>, tread: Millimetres): number => Math.min(1, Math.max(0, 1 - tread / rubber.tread));

/** Cornering stiffness over the new tyre's [Flat-Trac]. @source tyres/worn-tread */
export const wornStiffness = (lost: number): number => 1 + 0.5 * lost;

/** Dry peak over the new tyre's [Flat-Trac]. @source tyres/worn-tread */
export const wornDryPeak = (lost: number): number => 1 + lost / 6;

/**
 * A bald tyre is a slick: that is about a quarter of a winter tyre's friction on snow, types.ts says, and no less is left.
 * @source tyres/worn-tread
 */
const BALD_ON_SNOW = 0.24;
/**
 * Three quarters gone is the most anybody measured; from there to the bald tyre the line is ours [estimate].
 * @source tyres/worn-tread
 */
const MEASURED_LOSS = 0.75;
/** @source tyres/worn-tread */
const LOST_ON_SNOW = 0.22;
/** Friction on snow over the new tyre's [ADAC]. */
export const wornOnSnow = (lost: number): number => {
  const least = 1 - LOST_ON_SNOW * MEASURED_LOSS;
  return lost <= MEASURED_LOSS ? 1 - LOST_ON_SNOW * lost : least - ((least - BALD_ON_SNOW) * (lost - MEASURED_LOSS)) / (1 - MEASURED_LOSS);
};
