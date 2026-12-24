// What else sets two cars apart beside their drives, where no record of the site holds it: the overall steering ratio and
// a lock in the rear differential that could be ordered. The pair page's scenes on the move say it beside their runs
// (src/ui/drivetrains/pair/motion-words.ts); no run reads it. See also docs/research/awd-layouts.md §1.4.

import { statedOf, type Stated } from '../shared/stated.ts';
import { STATED } from './stated/pair-extras.ts';
import type { BodyCarId } from './ids.ts';

export interface PairExtras {
  /** Turns of the steering wheel per turn of the road wheels about their kingpins, near straight ahead. */
  readonly steeringRatio: number;
  /** A lock of the rear differential that was an option, by the maker's name for it. */
  readonly rearLockOption?: string;
}

const RECORDS: Readonly<Partial<Record<BodyCarId, PairExtras>>> = {
  'audi-q5-8r': { steeringRatio: 16.3 },
  'audi-q5-fy': { steeringRatio: 15.9 },
  'porsche-macan-95b': { steeringRatio: 14.3, rearLockOption: 'PTV Plus' },
};

export const PAIR_EXTRAS: Readonly<Record<string, PairExtras & Stated>> = Object.fromEntries(
  Object.entries(RECORDS).map(([car, extras]) => [car, { ...extras, ...statedOf(STATED, car) }]),
);
