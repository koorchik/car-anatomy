// The tight turn of each car that plays it (`?s=tight-turn`, stage V7d): the radius the middle of its rear axle runs on
// and the pace, for the K2 run (TightTurnRun, src/drive-layout/k2-runs.ts). A car whose maker gives the turning circle
// goes round at full lock; the Land Cruiser takes the turn the research works its figures out for (6 m,
// docs/research/drivetrains.md §4.1).

import { fullLockRadiusM } from '../drive-layout/tight-turn.ts';
import { Metres } from '../shared/units.ts';
import { carById } from './cars.ts';
import type { BodyCarId } from './ids.ts';

export interface TightTurnCase {
  readonly radiusM: number;
  /** Whether that is as tight as the car turns. */
  readonly fullLock: boolean;
  readonly speedKmh: number;
}

/** Radius of the turning circle kerb to kerb, by the outer front wheel, m. */
const KERB_RADIUS_M: Readonly<Partial<Record<BodyCarId, number>>> = {
  // The plant's owner's manual (1989, p. 5): 5 m by the middle of the outer front wheel's track, no more than 5.5 by the bumper.
  'luaz-969m': 5,
  // Ford of Europe's technical specifications of the car, its record's source: 11.8 m kerb to kerb.
  'ford-focus-rs-mk3': 11.8 / 2,
  // Porsche's US technical specifications of 2020: 37.5 ft; that it is kerb to kerb is our reading (its chassis file).
  'porsche-718-cayman-gt4': (37.5 * 0.3048) / 2,
};

/** The tightest circle the car can go round, by the middle of its rear axle, m; null where the maker's figure is not on the site. */
export function tightestRadiusM(carId: BodyCarId): number | null {
  const kerb = KERB_RADIUS_M[carId];
  if (kerb === undefined) return null;
  const { wheelbaseM, trackFrontM } = carById(carId)!.body;
  return fullLockRadiusM(Metres(kerb), wheelbaseM, trackFrontM);
}

const CASES: Readonly<Partial<Record<BodyCarId, () => TightTurnCase>>> = {
  'luaz-969m': () => ({ radiusM: tightestRadiusM('luaz-969m')!, fullLock: true, speedKmh: 6 }),
  'toyota-land-cruiser-100': () => ({ radiusM: 6, fullLock: false, speedKmh: 8 }),
};

export function tightTurnOf(carId: BodyCarId): TightTurnCase {
  const make = CASES[carId];
  if (!make) throw new Error(`${carId} has no tight turn`);
  return make();
}
