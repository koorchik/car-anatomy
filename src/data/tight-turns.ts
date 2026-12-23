// The tight turn of each car that plays it (`?s=tight-turn`, stage V7d): the radius the middle of its rear axle runs on
// and the pace, for the K2 run (TightTurnRun, src/drive-layout/k2-runs.ts). A car whose maker gives the turning circle
// goes round at full lock; the Land Cruiser takes the turn the research works its figures out for (6 m,
// docs/research/drivetrains.md §4.1).

import { fullLockRadiusM } from '../drive-layout/tight-turn.ts';
import { carById } from './cars.ts';

export interface TightTurnCase {
  readonly radiusM: number;
  /** Whether that is as tight as the car turns. */
  readonly fullLock: boolean;
  readonly speedKmh: number;
}

/** The plant's owner's manual (1989, p. 5): 5 m by the middle of the outer front wheel's track, no more than 5.5 by the bumper. */
const LUAZ_TURN_M = 5;

const CASES: Readonly<Record<string, () => TightTurnCase>> = {
  'luaz-969m': () => {
    const { wheelbaseM, trackFrontM } = carById('luaz-969m')!.body;
    return { radiusM: fullLockRadiusM(LUAZ_TURN_M, wheelbaseM, trackFrontM), fullLock: true, speedKmh: 6 };
  },
  'toyota-land-cruiser-100': () => ({ radiusM: 6, fullLock: false, speedKmh: 8 }),
};

export function tightTurnOf(carId: string): TightTurnCase {
  const make = CASES[carId];
  if (!make) throw new Error(`${carId} has no tight turn`);
  return make();
}
