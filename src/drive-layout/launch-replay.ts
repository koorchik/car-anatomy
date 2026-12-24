// A launch as a page plays it (stage V5c), whichever model worked it out: the one-dimensional bound (launch-bound.ts),
// there at once, or the recorded run of the whole car (k2-record.ts), a second or two later. Both give the picture the same
// moment, the loads and the thrust of the axles against what their tyres hold, so the comparison page swaps one for the
// other and the launch scene of the layout pages reads the second. No DOM, no t().

import { type MetresPerS, type MetresPerS2, type Newtons, Seconds } from '../shared/units.ts';
import { launchAt, type LaunchCar, type LaunchLane, type LaunchMoment, type LaunchTrace } from './launch-bound.ts';
import { carChannel, k2Duration, K2_STRIDE, newK2Moment, sampleK2, type K2Moment, type K2Record } from './k2-record.ts';

/** One lane of a race, to be read at any moment. */
export interface LaneRun {
  readonly lane: LaunchLane;
  /** Seconds to 100 km/h and to 100 m from the start; null for a mark the run never reached. */
  readonly to100KmhS: Seconds | null;
  readonly to100MS: Seconds | null;
  /** The last moment there is, s. */
  readonly endS: Seconds;
  /** The front wheels lifted and the car went over: the run ends there. */
  readonly overturned: boolean;
  /** The car turned round on the straight: the run ends there. */
  readonly spun: boolean;
  at(t: Seconds, out: LaunchMoment): LaunchMoment;
  /** Acceleration along the road at a moment, m/s², evened out over a shaft's swing; null for the bound, whose curve is a formula. */
  readonly curve: AccelCurve | null;
}

/** Acceleration against speed along a run, a point every CURVE_EVERY samples. */
export interface AccelCurve {
  readonly stepS: Seconds;
  readonly v: Float64Array;
  readonly a: Float64Array;
}

/** Half the window the acceleration is taken over, s: the shafts of a hard launch swing some ten times a second. @source drivetrains/numerics */
const EVEN_S = 0.1;
/** @source drivetrains/numerics */
const CURVE_EVERY = 3;

/** The speed gained over a window round each point: the recorded acceleration itself carries every swing of the shafts. */
export function accelCurve(record: K2Record): AccelCurve {
  const { data, samples, sampleS } = record;
  const at = carChannel('v');
  const speed = (i: number): number => data[i * K2_STRIDE + at]!;
  const half = Math.max(1, Math.round(EVEN_S / sampleS));
  const n = Math.floor((samples - 1) / CURVE_EVERY) + 1;
  const v = new Float64Array(n);
  const a = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const i = k * CURVE_EVERY;
    const from = Math.max(0, i - half);
    const to = Math.min(samples - 1, i + half);
    v[k] = speed(i);
    a[k] = to > from ? (speed(to) - speed(from)) / ((to - from) * sampleS) : 0;
  }
  return { stepS: Seconds(CURVE_EVERY * sampleS), v, a };
}

function between(row: Float64Array, stepS: number, t: number): number {
  const at = Math.min(Math.max(t / stepS, 0), row.length - 1);
  const i = Math.min(Math.floor(at), Math.max(0, row.length - 2));
  return row.length < 2 ? (row[0] ?? 0) : row[i]! + (row[i + 1]! - row[i]!) * (at - i);
}

/** The curve's acceleration `t` seconds into the run, and its speed there. */
export const curveAt = ({ a, stepS }: AccelCurve, t: Seconds): MetresPerS2 => between(a, stepS, t) as MetresPerS2;
export const curveSpeedAt = ({ v, stepS }: AccelCurve, t: Seconds): MetresPerS => between(v, stepS, t) as MetresPerS;

export function boundRun(car: LaunchCar, trace: LaunchTrace, splitFront: number): LaneRun {
  return {
    lane: trace.lane,
    to100KmhS: trace.toSpeedS,
    to100MS: trace.toDistanceS,
    endS: Seconds((trace.x.length - 1) * trace.dt),
    overturned: false,
    spun: false,
    at: (t, out) => launchAt(car, trace, splitFront, t, out),
    curve: null,
  };
}

/** A recorded moment as the race draws it: the axles' loads, their thrust and the most their tyres hold at those loads. */
export function launchMomentOf(car: Pick<LaunchCar, 'peakMu'>, m: K2Moment, out: LaunchMoment): LaunchMoment {
  const cap = (k: number): number => (m.fz[k]! > 0 ? car.peakMu(m.fz[k]! as Newtons) * m.fz[k]! : 0);
  out.x = m.x;
  out.v = m.v;
  out.loadF = (m.fz[0]! + m.fz[1]!) as Newtons;
  out.loadR = (m.fz[2]! + m.fz[3]!) as Newtons;
  // A wheel that is not driven rolls with a little force back: that is no thrust.
  out.driveF = Math.max(0, m.fx[0]! + m.fx[1]!) as Newtons;
  out.driveR = Math.max(0, m.fx[2]! + m.fx[3]!) as Newtons;
  out.capF = (cap(0) + cap(1)) as Newtons;
  out.capR = (cap(2) + cap(3)) as Newtons;
  out.onLimit = m.onLimit > 0;
  return out;
}

export function recordRun(car: Pick<LaunchCar, 'peakMu'>, lane: LaunchLane, record: K2Record): LaneRun {
  const moment = newK2Moment();
  return {
    lane,
    to100KmhS: record.to100KmhS,
    to100MS: record.to100MS,
    endS: k2Duration(record),
    overturned: record.overturned,
    spun: record.spun,
    at: (t, out) => launchMomentOf(car, sampleK2(record, t, moment), out),
    curve: accelCurve(record),
  };
}

/** The runs of a race against the page's own drive. */
export interface RaceRuns {
  /** The whole car worked them out, not the bound. */
  readonly full: boolean;
  /** In the race's order of lanes. */
  readonly runs: readonly LaneRun[];
  /** 0–100 km/h against the car's own drive as made, s; null when either never gets there. */
  readonly deltaS: ReadonlyArray<Seconds | null>;
  /** The first lane over the strip and the last one, s; one that never gets there counts to its end. */
  readonly firstS: Seconds;
  readonly lastS: Seconds;
}

/** `referenceS` is the own drive's 0–100, s. */
export function raceRuns(full: boolean, runs: readonly LaneRun[], referenceS: Seconds | null): RaceRuns {
  const over = runs.map((r) => r.to100MS ?? r.endS);
  return {
    full,
    runs,
    deltaS: runs.map((r) => (r.to100KmhS === null || referenceS === null ? null : Seconds(r.to100KmhS - referenceS))),
    firstS: Seconds(Math.min(...over)),
    lastS: Seconds(Math.max(...over)),
  };
}
