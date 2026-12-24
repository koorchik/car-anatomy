// What the chart of the water draws where the five cars stand on one type of tyre: how fast each still holds the bend
// and how fast it floats up, against the depth of the water. The same model as the lanes', on a wet road whatever road
// the cars are on. Pure: the canvas is water-view.ts.

import { shownTests, type TyreTest } from '../../data/tyre-tests.ts';
import { Millimetres, mpsToKmh, type KmPerH } from '../../shared/units.ts';
import { bendSpeed, floatSpeed } from '../../tyres/shod.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { BEND } from './compare.ts';
import { lanesOf, roadOf } from './lanes.ts';
import type { CompareState } from './state.ts';
import { WATER } from './state-code.ts';

/** The depths the curves are worked out at. */
export const DEPTHS: readonly Millimetres[] = Array.from({ length: (WATER.max - WATER.min) / WATER.step + 1 }, (_, i) => Millimetres(WATER.min + i * WATER.step));

export interface WaterCurve {
  /** At each of DEPTHS: the highest speed in the bend, and the speed the first axle floats up at (infinite without water). */
  readonly holds: readonly KmPerH[];
  readonly floats: readonly KmPerH[];
}

/** The axis of speeds, km/h. */
export const SPEEDS = { min: 30, max: 110, step: 20 } as const;

export function waterCurves(state: CompareState): readonly WaterCurve[] {
  const wet = { ...state, surface: 'wet' } as const;
  return lanesOf(wet).map((car) => ({
    holds: DEPTHS.map((water) => mpsToKmh(bendSpeed(car, roadOf({ ...wet, water }), BEND.radius))),
    floats: DEPTHS.map((water) => mpsToKmh(floatSpeed(car, roadOf({ ...wet, water })))),
  }));
}

/** What the curves depend on: the water and the speed are the chart's own axes, and the road is wet here. */
export const waterKey = ({ car, types, differ, temperature, front, rear, profile, pressure, tread }: CompareState): string =>
  [car, types[0], differ, temperature, front, rear, profile, pressure, tread].join('|');

export interface FloatTest {
  readonly test: TyreTest;
  readonly water: Millimetres;
  readonly kmh: readonly [KmPerH, KmPerH];
}

/** The tests of this type that measured the speed it floats up at and name the depth. */
export const floatTests = (type: TyreId): readonly FloatTest[] =>
  shownTests(type, 'wet').flatMap((test) => (test.figure.kind === 'aquaplaning' && test.water !== undefined ? [{ test, water: test.water, kmh: test.figure.kmh }] : []));
