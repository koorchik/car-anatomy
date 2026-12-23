// What the chart of friction against the road's temperature draws: each type's curve, how far of it is measured, and the
// points of the tests that were read. Pure: the canvas is friction-view.ts.

import { testFriction } from '../../data/tyre-check.ts';
import { shownTests, type TyreTest } from '../../data/tyre-tests.ts';
import { Celsius, type FrictionCoefficient } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { roadTemperature } from './compare.ts';
import { TEMPERATURE } from './state.ts';

export interface ChartPoint {
  readonly test: TyreTest;
  readonly low: FrictionCoefficient;
  readonly high: FrictionCoefficient;
}

export interface FrictionCurve {
  readonly type: TyreId;
  /** The model at whole degrees from `from`, as far as this road goes. */
  readonly from: Celsius;
  readonly values: readonly FrictionCoefficient[];
  /** Half the width of the brand band, as a share of the friction: the tyres of one type differ by that much. */
  readonly band: number;
  /** The coldest and the warmest road of its tests: outside of it the curve is an estimate. Null when no test names one. */
  readonly measured: readonly [Celsius, Celsius] | null;
  readonly points: readonly ChartPoint[];
}

export function curveOf(type: TyreId, surface: RoadSurfaceId): FrictionCurve {
  const from = roadTemperature(surface, TEMPERATURE.min);
  const to = roadTemperature(surface, TEMPERATURE.max);
  const points = shownTests(type, surface).flatMap((test): ChartPoint[] => {
    const span = testFriction(test);
    return span ? [{ test, low: span[0], high: span[1] }] : [];
  });
  const roads = points.flatMap(({ test }) => (test.road ? [...test.road] : []));
  return {
    type,
    from,
    values: Array.from({ length: to - from + 1 }, (_, i) => surfaceGrip(type, surface, treadTemperature(surface, Celsius(from + i)))),
    band: TYRE_TYPES[type][surface].band.value,
    measured: roads.length ? [Celsius(Math.min(...roads)), Celsius(Math.max(...roads))] : null,
    points,
  };
}

/** Whether the curve lies between tests at this temperature of the road, or is an estimate there. */
export const isMeasured = ({ measured }: FrictionCurve, road: Celsius): boolean => measured !== null && road >= measured[0] && road <= measured[1];

/** The axis from a round step under everything drawn to one above it, in three to six steps: the curves lie close, so it does not start at nothing. */
export function axisOf(curves: readonly FrictionCurve[]): { low: number; high: number; step: number } {
  const all = curves.flatMap((c) => [...c.values.flatMap((v) => [v * (1 - c.band), v * (1 + c.band)]), ...c.points.flatMap((p) => [p.low, p.high])]);
  const least = Math.min(...all);
  const most = Math.max(...all);
  const step = [0.05, 0.1, 0.2].find((s) => (most - least) / s <= 4) ?? 0.4;
  return { low: Math.max(0, Math.floor(least / step + 1e-9)) * step, high: Math.ceil(most / step - 1e-9) * step, step };
}
