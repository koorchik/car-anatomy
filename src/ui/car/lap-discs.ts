// The discs of a car on its lap (stage B7b): the heat of the first lap, from cold, and of the eighth in a row, along the
// circuit. The run is the brakes' own (src/brakes/runs/laps.ts) at the tyres' full limit, so the figures are those of the
// scene 'Heat' at the same place, where the link leads. The lap that the car plays is not changed by it. No DOM: the
// tests read the same numbers.

import { HEAT_STRIDE, heatCarChannel, heatWheelChannel, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import { S } from '../../brakes/units.ts';
import type { HeatRequest } from '../../data/brake-heat.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { toBase64Url } from '../../shared/base64url.ts';
import type { Metres } from '../../shared/units.ts';
import { BRAKE_PAGE_OF_CAR } from '../../vehicle/car-systems.ts';
import { lapDistanceParam } from '../../vehicle/lap-moment.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import type { HeatSetup } from '../brakes/heat-setup.ts';
import type { CarId } from '../../data/ids.ts';

/** The lap shown hot, counted from 1: the scene 'Heat' opens on as many. */
export const HOT_LAP = 8;
/** A value every so many metres of the lap. */
const EVERY_M = 5;

/** The run of a car's laps, or null for a car whose brakes the site has no record of. */
export const lapDiscsRequest = (car: CarId, tyre: TyreId): HeatRequest | null =>
  car in BRAKE_PAGE_OF_CAR ? { car, tyre, run: { kind: 'laps', laps: HOT_LAP, pace: 1 }, heat: { stand: S(0) } } : null;

/** The mean temperature of a front and of a rear disc's ring along one lap, °C. */
export interface DiscLap {
  front: Float32Array;
  rear: Float32Array;
}

export interface LapDiscs {
  everyM: number;
  cold: DiscLap;
  hot: DiscLap;
  /** The hottest of all, °C. */
  topC: number;
  /** The most the foot pressed on the hot lap, N, and what that lap lost against the first, s. */
  pedalN: number;
  lostS: number;
}

export function lapDiscs(r: HeatRecord, lengthM: number): LapDiscs {
  const laps = r.result.laps;
  const along = (lap: number): DiscLap => {
    const n = Math.ceil(lengthM / EVERY_M) + 1;
    const out = { front: new Float32Array(n), rear: new Float32Array(n) };
    const [s, count] = [heatCarChannel('lapS'), heatCarChannel('count')];
    const [front, rear] = [heatWheelChannel('bulk', 0), heatWheelChannel('bulk', RL)];
    let next = 0;
    let last = 0;
    for (let i = 0; i < r.samples; i++) {
      const row = i * HEAT_STRIDE;
      if (r.data[row + count] !== lap) continue;
      last = row;
      // Each mark takes the first sample at or past it.
      for (; next < n && next * EVERY_M <= r.data[row + s]!; next++) {
        out.front[next] = r.data[row + front]!;
        out.rear[next] = r.data[row + rear]!;
      }
    }
    out.front.fill(r.data[last + front]!, next);
    out.rear.fill(r.data[last + rear]!, next);
    return out;
  };
  const [first, hot] = [laps[0]!, laps.at(-1)!];
  return {
    everyM: EVERY_M,
    cold: along(0),
    hot: along(laps.length - 1),
    topC: Math.max(...first.hottest, ...hot.hottest),
    pedalN: hot.pedalN,
    lostS: hot.seconds - first.seconds,
  };
}

/** A disc's temperature `s` metres past the start, between two marks. */
export function discAt(curve: Float32Array, { everyM }: Pick<LapDiscs, 'everyM'>, s: number): number {
  const at = Math.min(curve.length - 1, Math.max(0, s / everyM));
  const i = Math.min(curve.length - 2, Math.floor(at));
  return curve[i]! + (curve[i + 1]! - curve[i]!) * (at - i);
}

/** The scene 'Heat' of the car's brakes at the same metre of the same hot lap on the same tyres; null for a car without a record. */
export function heatLapTarget(car: CarId, s: Metres, tyre: TyreId): RouteTarget<'brakes'> | null {
  const page = BRAKE_PAGE_OF_CAR[car];
  if (!page) return null;
  const laps: Partial<HeatSetup> = { run: 'laps', laps: HOT_LAP, pace: 1 };
  return { section: 'brakes', page: 'catalogue', path: [page], query: { s: 'heat', b: toBase64Url(JSON.stringify(laps)), t: tyre, ls: lapDistanceParam(s), car } };
}
