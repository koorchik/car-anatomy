// A recorded stop (runs/stop.ts): what the worker sends and a scene plays at any speed. Plain numbers at a fixed sample
// step, so the picture, the captions and the tests read the same ones. Light, for the page. No DOM, no text.

import { WHEELS } from '../../vehicle/wheel-bus.ts';
import type { Celsius, J, M, Ms, N, Rad, S } from '../units.ts';

/** What is recorded of the car, in this order; SI. */
export const STOP_CAR = [
  /** Speed along the car and across it, m/s; position on the plane, m; heading, rad; yaw rate, rad/s; acceleration, m/s². */
  'u', 'v', 'x', 'y', 'yaw', 'yawRate', 'ax', 'ay',
  /** The sprung body: heave from design, m, roll (left side up) and pitch (nose down), rad; the front wheels' steer, rad. */
  'heave', 'roll', 'pitch', 'steer',
  /** The speed the brakes' unit reckons with, m/s (0 without electronics), and the foot on the pedal, N. */
  'sensedSpeed', 'pedalN',
] as const;

/** What is recorded of every wheel, FL, FR, RL, RR. */
export const STOP_WHEEL = [
  /** Pressure at the wheel, Pa, and what the foot alone would give there; VALVE of the modulator (control.ts). */
  'pressure', 'driver', 'valve',
  /** Load and the tyre's forces in the wheel's frame, N; the force over the most the tyre has at this load and road. */
  'fz', 'fx', 'fy', 'use',
  /** Slip κ = ω·r/v − 1, −1 locked, and slip angle, rad. */
  'slip', 'alpha',
  /** Torque the brake holds the wheel with, N·m; speed, rad/s, angle turned, rad; travel from design, bump positive, m. */
  'torqueNm', 'omega', 'angle', 'travel',
  /** Heat so far, J: in the brake, and in the tyre that slides. */
  'brakeJ', 'tyreJ',
] as const;

export type StopCarChannel = (typeof STOP_CAR)[number];
export type StopWheelChannel = (typeof STOP_WHEEL)[number];

export const STOP_STRIDE = STOP_CAR.length + WHEELS * STOP_WHEEL.length;

/** Where a channel stands within a sample. */
export const stopCarAt = (c: StopCarChannel): number => STOP_CAR.indexOf(c);
export const stopWheelAt = (c: StopWheelChannel, wheel: number): number => STOP_CAR.length + STOP_WHEEL.indexOf(c) * WHEELS + wheel;
const VALVE_AT = stopWheelAt('valve', 0);

/** How a run ended: at rest, over on its side or its nose, or out of its time. */
export type StopEnd = 'stopped' | 'rollover' | 'time';

export interface StopResult {
  end: StopEnd;
  /** The way until the foot touches the pedal, from there to the end, along the road the car was on, and its time. Only
   *  of a run whose end is 'stopped' is it a stopping distance: a car that went over never stood. */
  reactionM: M;
  brakingM: M;
  brakingS: S;
  /** Heading at the end, and the furthest it went from the road's either way, rad. */
  yaw: Rad;
  maxYaw: Rad;
  /** When the modulator first took pressure off a wheel, s of the record; null if it never did. */
  releasedAtS: S | null;
  /**
   * Cycles of each wheel per second, counted from release to release (0 for fewer than two), and each wheel's mean
   * slip over the time the electronics worked it, sliding positive.
   */
  cyclesPerS: Float64Array;
  meanSlip: Float64Array;
  /** Where the car's energy went by the end, J: into the brakes, the tyres that slid, and the air with the rolling. */
  brakeJ: J;
  tyreJ: J;
  roadLoadJ: J;
  /** The energy of the car and its wheels when the brakes went on, J. */
  kineticJ: J;
}

/** The rows alone, whatever run wrote them (stop-row.ts). */
export interface StopRows {
  /** Seconds between samples. */
  sampleS: number;
  samples: number;
  /** `samples` rows of STOP_STRIDE numbers. */
  data: Float32Array;
}

/** The first sample is the start of the reaction. */
export interface StopRecord extends StopRows {
  /** When the foot touches the pedal, s. */
  brakeAtS: S;
  fromMs: Ms;
  result: StopResult;
  /** How the brakes were heated before this stop (hot-stop.ts); left out for one on cold brakes. */
  warm?: WarmBrakes;
}

/** What a row of stops before the recorded one did to the brakes: the rings of a front and of a rear one as it starts. */
export interface WarmBrakes {
  stops: number;
  /** The speed those stops were made from, on a dry road. */
  from: Ms;
  bulk: [Celsius, Celsius];
  /** The most the foot pressed in the last of them for all that the tyres have. */
  pedalN: N;
}

export type StopMoment = Record<StopCarChannel, number> & Record<StopWheelChannel, Float64Array>;

export const newStopMoment = (): StopMoment =>
  Object.fromEntries([...STOP_CAR.map((c) => [c, 0]), ...STOP_WHEEL.map((c) => [c, new Float64Array(WHEELS)])]) as StopMoment;

export const stopDuration = (r: StopRows): S => ((r.samples - 1) * r.sampleS) as S;

/** The moment `t` seconds into the record, between two samples, written into `out`; the valves are the earlier one's. */
export function sampleStop(r: StopRows, t: number, out: StopMoment): StopMoment {
  const last = r.samples - 1;
  const at = Math.min(Math.max(t / r.sampleS, 0), last);
  const i = Math.min(Math.floor(at), Math.max(0, last - 1));
  const f = last > 0 ? at - i : 0;
  const a = i * STOP_STRIDE;
  const b = Math.min(i + 1, last) * STOP_STRIDE;
  const d = r.data;
  for (let c = 0; c < STOP_CAR.length; c++) out[STOP_CAR[c]!] = d[a + c]! + (d[b + c]! - d[a + c]!) * f;
  for (let c = 0; c < STOP_WHEEL.length; c++) {
    const to = out[STOP_WHEEL[c]!];
    const o = STOP_CAR.length + c * WHEELS;
    for (let w = 0; w < WHEELS; w++) to[w] = d[a + o + w]! + (d[b + o + w]! - d[a + o + w]!) * f;
  }
  for (let w = 0; w < WHEELS; w++) out.valve[w] = d[(f < 1 ? a : b) + VALVE_AT + w]!;
  return out;
}

/**
 * The same stop with the car first shown rolling at its speed for `rolls` before the foot comes: moments added in front
 * of the record, for the picture. The stop itself is not run anew, so a scene that rolls in and a page that does not
 * show the same metres to the last bit. Only for a run without a reaction of its own.
 */
export function rolledIn(record: StopRecord, rolls: S): StopRecord {
  const { sampleS, samples, data, result, fromMs } = record;
  const extra = Math.round(rolls / sampleS);
  const seconds = extra * sampleS;
  const way = fromMs * seconds;
  const to = new Float32Array(data.length + extra * STOP_STRIDE);
  to.set(data, extra * STOP_STRIDE);
  // The car as it stands before the first step carries no loads yet: they come from the sample after it.
  const [FZ, X, OMEGA, ANGLE] = [stopWheelAt('fz', 0), stopCarAt('x'), stopWheelAt('omega', 0), stopWheelAt('angle', 0)];
  const first = data.slice(0, STOP_STRIDE);
  first.set(data.subarray(STOP_STRIDE + FZ, STOP_STRIDE + FZ + WHEELS), FZ);
  for (let i = 0; i <= extra; i++) to.set(first, i * STOP_STRIDE);
  for (let i = 0; i < samples + extra; i++) {
    const row = i * STOP_STRIDE;
    const before = Math.min(i, extra) * sampleS;
    to[row + X]! += fromMs * before;
    for (let w = 0; w < WHEELS; w++) to[row + ANGLE + w]! += first[OMEGA + w]! * before;
  }
  return {
    ...record,
    samples: samples + extra,
    data: to,
    brakeAtS: (record.brakeAtS + seconds) as S,
    result: { ...result, reactionM: (result.reactionM + way) as M, releasedAtS: result.releasedAtS === null ? null : ((result.releasedAtS + seconds) as S) },
  };
}

/** Share of the energy the brakes and the tyres took that the brakes took. */
export const brakeShare = (r: Pick<StopResult, 'brakeJ' | 'tyreJ'>): number => r.brakeJ / Math.max(1, r.brakeJ + r.tyreJ);

