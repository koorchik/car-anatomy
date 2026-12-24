// Published handling figures of real suspension cars, here only to keep the model honest (suspensions plan, tests,
// suspension-cars). Each row names its source and its level as docs/suspension-research/real_car_data.md grades it;
// a figure without a primary or a printed road-test source does not belong here.

import type { SuspensionCarId } from '../src/data/suspension-links.ts';

export interface RealSkidpad {
  /** The page and car (src/data/suspensions/<page>.ts) whose design the model runs. */
  page: string;
  car: SuspensionCarId;
  /** Lateral acceleration held on the skidpad, g, and the circle's diameter, ft. */
  g: number;
  diameterFt: number;
  source: string;
}

export const REAL_SKIDPADS: readonly RealSkidpad[] = [
  // Car and Driver's test of a pre-production 2016 MX-5 Club on 17-inch tyres, in a third-party reprint (level X in
  // real_car_data.md: the reprint, not C/D's own page).
  {
    page: 'double-wishbone',
    car: 'mazda-mx5-nd',
    g: 0.9,
    diameterFt: 300,
    source: 'https://integrityexports.com/wp-content/uploads/2015/06/2016-mazda-mx-5-miata-club-test-review',
  },
];

export interface RealBraking {
  page: string;
  car: SuspensionCarId;
  /** The speed braked from, m/s, and the distance to rest, m. */
  fromMs: number;
  distanceM: number;
  source: string;
}

export const REAL_BRAKING: readonly RealBraking[] = [
  // The same Car and Driver test as the skidpad above: 70–0 mph in 158 ft (level X, the reprint).
  {
    page: 'double-wishbone',
    car: 'mazda-mx5-nd',
    fromMs: 70 * 0.44704,
    distanceM: 158 * 0.3048,
    source: 'https://integrityexports.com/wp-content/uploads/2015/06/2016-mazda-mx-5-miata-club-test-review',
  },
];
