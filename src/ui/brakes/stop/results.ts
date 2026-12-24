// What the page makes of the recorded stops: the reaction put before each one, where a car is at any moment, how fast it
// still goes where another has stopped, and what the heat of the brakes changed. Pure, so the tests read the numbers the
// page writes.
//
// The reaction is not simulated: at a held speed it is v·t, so the slider of the reaction needs no new run. A record
// starts with the foot on the pedal.

import { newStopMoment, sampleStop, stopCarAt, stopDuration, stopWheelAt, STOP_STRIDE, type StopMoment, type StopRecord } from '../../../brakes/runs/stop-record.ts';
import { M, Ms, S, type Kmh, type N } from '../../../brakes/units.ts';
import { roadShare } from '../../../brakes/grip.ts';
import { TYRE_MU } from '../../../vehicle/tyre-data.ts';
import { tailLimitOf, type Lane } from './comparison.ts';

export interface LaneResult {
  lane: Lane;
  fromMs: Ms;
  reactionS: S;
  /** v·t. */
  reactionM: M;
  /** Null until the run has come, and for a car that never came to a standstill on its wheels. */
  stop: StopRecord | null;
  /** The run as far as the car stayed on its wheels, when it went over: it has no distance, only the place. */
  tipped: StopRecord | null;
  /** There will be no distance: the run failed or the car went over. */
  failed: boolean;
}

export const reactionMetres = (speedKmh: Kmh, reactionS: S): M => M((speedKmh / 3.6) * reactionS);

/** A run whose car stands on its wheels at the end: only that has a distance. */
export const stoppedOnly = (run: StopRecord | null): StopRecord | null => (run?.result.end === 'stopped' ? run : null);

export function laneResult(lane: Lane, speedKmh: Kmh, reactionS: S, run: StopRecord | null, failed = false): LaneResult {
  const stop = stoppedOnly(run);
  const tipped = run?.result.end === 'rollover' ? run : null;
  return { lane, fromMs: Ms(speedKmh / 3.6), reactionS, reactionM: reactionMetres(speedKmh, reactionS), stop, tipped, failed: failed || (run !== null && !stop) };
}

/** From the moment the driver sees the obstacle to a standstill, m and s; null while the run is being worked out. */
export const totalM = (r: LaneResult): M | null => (r.stop ? M(r.reactionM + r.stop.result.brakingM) : null);
export const totalS = (r: LaneResult): S | null => (r.stop ? S(r.reactionS + stopDuration(r.stop)) : null);

/** How far and how long there is something of a lane to show: to the standstill, or to where the car went over. */
export const shownM = (r: LaneResult): number => r.reactionM + ((r.stop ?? r.tipped)?.result.brakingM ?? 0);
export const shownS = (r: LaneResult): number => {
  const run = r.stop ?? r.tipped;
  return r.reactionS + (run ? stopDuration(run) : 0);
};

/** The lanes from the shortest way to the longest, the ones still being worked out last. */
export const standings = (results: readonly LaneResult[]): number[] => results.map((_, i) => i).sort((a, b) => (totalM(results[a]!) ?? Infinity) - (totalM(results[b]!) ?? Infinity) || a - b);

export interface LaneMoment {
  /** From where the driver saw the obstacle. */
  x: number;
  /** Speed, m/s. */
  v: number;
  phase: 'reaction' | 'waiting' | 'braking' | 'stopped' | 'tipped';
  /** What the record says of the car; only while braking and after. */
  stop: StopMoment;
}

export const newLaneMoment = (): LaneMoment => ({ x: 0, v: 0, phase: 'reaction', stop: newStopMoment() });

/** The lane `t` seconds after the driver saw the obstacle. A car whose run has not come waits where its foot meets the pedal. */
export function laneAt(r: LaneResult, t: number, out: LaneMoment): LaneMoment {
  const s = Math.max(0, t);
  const run = r.stop ?? r.tipped;
  if (s < r.reactionS || !run) {
    out.phase = s < r.reactionS ? 'reaction' : 'waiting';
    out.x = r.fromMs * Math.min(s, r.reactionS);
    out.v = r.fromMs;
    return out;
  }
  const at = s - r.reactionS;
  const m = sampleStop(run, at, out.stop);
  const over = at >= stopDuration(run);
  out.phase = !over ? 'braking' : r.tipped ? 'tipped' : 'stopped';
  // The last sample is the car at rest but for its rocking.
  out.x = r.reactionM + (over ? run.result.brakingM : Math.min(m.x, run.result.brakingM));
  out.v = over ? 0 : Math.max(0, m.u);
  return out;
}

/** How fast the lane's car still goes `metres` after the driver saw the obstacle, m/s: 0 where it already stands. */
export function speedAt(r: LaneResult, metres: number): number {
  if (metres <= r.reactionM) return r.fromMs;
  if (!r.stop || metres >= totalM(r)!) return 0;
  const { data, samples } = r.stop;
  const want = metres - r.reactionM;
  const at = (i: number, c: 'x' | 'u'): number => data[i * STOP_STRIDE + stopCarAt(c)]!;
  let i = 1;
  while (i < samples - 1 && at(i, 'x') < want) i++;
  const span = at(i, 'x') - at(i - 1, 'x');
  const f = span > 1e-6 ? Math.min(1, Math.max(0, (want - at(i - 1, 'x')) / span)) : 0;
  return Math.max(0, at(i - 1, 'u') + (at(i, 'u') - at(i - 1, 'u')) * f);
}

/** A wheel past this slip slides more than it rolls: it draws a mark on the road. */
const SKID_SLIP = -0.5;

/** Where each wheel slid, m from the start of the braking: pairs of from and to. Slides shorter than a tyre's print are left out. */
export function skidsOf({ data, samples }: StopRecord): Array<Array<readonly [from: number, to: number]>> {
  return [0, 1, 2, 3].map((w) => {
    const out: Array<readonly [number, number]> = [];
    let from: number | null = null;
    for (let i = 0; i < samples; i++) {
      const x = data[i * STOP_STRIDE + stopCarAt('x')]!;
      const slides = i < samples - 1 && data[i * STOP_STRIDE + stopWheelAt('slip', w)]! < SKID_SLIP;
      if (slides) from ??= x;
      else if (from !== null) {
        if (x - from > 0.2) out.push([from, x]);
        from = null;
      }
    }
    return out;
  });
}

/** What held an axle's braking back, over most of its way: the tyres (a wheel locked, or the ABS letting pressure off) or the brakes themselves. */
export function limitOf({ data, samples }: StopRecord, axle: 'front' | 'rear'): 'locked' | 'abs' | 'brakes' {
  const wheel = axle === 'front' ? 0 : 2;
  let metres = 0;
  let locked = 0;
  let eased = 0;
  for (let i = 1; i < samples; i++) {
    const o = i * STOP_STRIDE;
    const dx = data[o + stopCarAt('x')]! - data[o - STOP_STRIDE + stopCarAt('x')]!;
    metres += dx;
    if (data[o + stopWheelAt('slip', wheel)]! < SKID_SLIP) locked += dx;
    else if (data[o + stopWheelAt('pressure', wheel)]! < 0.98 * data[o + stopWheelAt('driver', wheel)]!) eased += dx;
  }
  return locked > metres / 2 ? 'locked' : locked + eased > metres / 2 ? 'abs' : 'brakes';
}

/** What ten stops before did to a lane's stop. */
export interface HeatEffect {
  /**
   * The way is about the same because: `spare`, the pedal had force left; `enough`, the foot already pressed all it has
   * in the row on a dry road, but this stop asks less; `locks`, the wheels lock all the same, and then only the tyres
   * decide; `edge`, the brakes only just no longer reach what the tyres hold.
   * The way is another because: `slower-abs`, weaker pads bring the wheels back to the limit later; `rolls`, the wheels no
   * longer lock and hold better for it; `faded`, the brakes themselves are the limit now.
   */
  kind: 'spare' | 'enough' | 'locks' | 'edge' | 'slower-abs' | 'rolls' | 'faded';
  /** Braking metres more than on cold brakes. */
  moreM: number;
  /** The rings or drums as the stop began, °C, front and rear. */
  bulk: readonly [number, number];
  /** The foot in the last of the stops before, and the most a driver has. */
  pedalN: N;
  /** Cycles of the ABS at a front wheel per second, cold and hot. */
  cycles: readonly [cold: number, hot: number];
}

/** A difference below this share of the way, or below this many metres, is within what one stop differs from the next. */
const SAME = 0.02;
const SAME_M = 0.5;

export function heatEffect(cold: StopRecord, hot: StopRecord): HeatEffect {
  const moreM = hot.result.brakingM - cold.result.brakingM;
  const { bulk, pedalN } = hot.warm!;
  const same = Math.abs(moreM) < Math.max(SAME_M, SAME * cold.result.brakingM);
  const kind = (): HeatEffect['kind'] => {
    switch (limitOf(hot, 'front')) {
      case 'locked': return 'locks';
      case 'brakes': return same ? 'edge' : moreM < 0 ? 'rolls' : 'faded';
      case 'abs': return !same && moreM > 0 ? 'slower-abs' : pedalN < 0.98 * FOOT_N ? 'spare' : 'enough';
    }
  };
  return { kind: kind(), moreM, bulk, pedalN, cycles: [cold.result.cyclesPerS[0]!, hot.result.cyclesPerS[0]!] };
}

/** The most the foot presses, N: PEDAL_MAX of the runs, which the page would fetch the whole model for. */
export const FOOT_N = 500;
/** How long the pressure takes to rise, as a delay at full speed, s: half of the runs' BRAKE_RAMP_S. */
export const RISE_S = 0.1;

/** The share of the car's energy that the air and the rolling took, not the brakes and the tyres. */
export const roadLoadShare = ({ result }: StopRecord): number => result.roadLoadJ / result.kineticJ;

/** A road on which the tyres hold so little that the air matters at any speed. */
export const isSlippery = (r: LaneResult): boolean => roadShare(r.lane.tyre, r.lane.surface) * TYRE_MU[r.lane.tyre] < 0.5;

/** q of ln(1 + q) = q·(1 − share): the air at the speed of the run over what the tyres hold. */
function airOverTyres(share: number): number {
  if (share < 1e-3) return 0;
  let q = 3 * share;
  for (let i = 0; i < 30; i++) q = Math.log1p(q) / (1 - share);
  return q;
}

/**
 * The way at another speed through the computed stop: v·t of the reaction and of the pressure's rise, then the braking
 * by the law of the square, v²/2a, bent by the air. The air helps a fast car more, and on ice it does much of the work:
 * with a resistance k·v² beside the tyres' steady a the way is ln(1 + k·v²/a)/2k, and the run says how much was whose. A
 * driver who keeps the tail of a short, tall car down holds what the air and the brakes make together: the square alone.
 */
export function curveM(r: LaneResult, kmh: number): number {
  const v = kmh / 3.6;
  const stop = r.stop!;
  const from = r.fromMs;
  const braked = stop.result.brakingM - from * RISE_S;
  const q = !r.lane.hot && tailLimitOf(r.lane) !== null ? 0 : airOverTyres(roadLoadShare(stop));
  const ratio = (v / from) ** 2;
  const part = q === 0 ? ratio : Math.log1p(q * ratio) / Math.log1p(q);
  return v * (r.reactionS + RISE_S) + braked * part;
}
