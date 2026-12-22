// A recorded K2 run (stage V2c1): what the worker sends and a scene plays. Plain numbers at a fixed sample step, so
// the picture, the captions and the tests read the same ones, at any playback speed and in either direction. The run
// that fills it is k2-runs.ts; this file is light, for the page. No DOM, no text.

import { WHEELS } from '../vehicle/wheel-bus.ts';

/** What is recorded of the car, in this order; SI, the axes and signs of BodyPose (road-chassis.ts). */
export const K2_CAR = [
  /** Road speed, m/s, position on the plane, m, heading, rad, and the acceleration along the car, m/s². */
  'v', 'x', 'y', 'yaw', 'ax',
  /** The sprung body: heave from design, m, roll (left side up), pitch (nose down), rad; the front wheels' steer, rad. */
  'heave', 'roll', 'pitch', 'steer',
  /** Engine speed, rpm, and the torque the car takes from the crank, N·m; the clutch's slip, rad/s. */
  'rpm', 'crankNm', 'clutchSlip',
  /** Torque in the shaft to the front and the rear axle, N·m, forward positive; 0 for an axle without one. */
  'shaftFrontNm', 'shaftRearNm',
  /** The forward gear that holds, an index into `gears`, −1 in none; 1 while the tyres and not the engine hold the thrust. */
  'gear', 'onLimit',
] as const;

/** What is recorded of every wheel, FL, FR, RL, RR. */
export const K2_WHEEL = [
  /** Load and the tyre's forces in the wheel's frame, N; its slip κ over at least LOW_SPEED_MS, as the overlays count it. */
  'fz', 'fx', 'fy', 'kappa',
  /** Halfshaft torque on the hub, N·m; speed, rad/s, and angle turned, rad; travel from design, bump positive, m. */
  'driveNm', 'omega', 'angle', 'travel',
] as const;

export type K2CarChannel = (typeof K2_CAR)[number];
export type K2WheelChannel = (typeof K2_WHEEL)[number];

/** The channels that step: a moment between two samples takes the earlier one's. */
const STEPS: readonly K2CarChannel[] = ['gear', 'onLimit'];

export const K2_STRIDE = K2_CAR.length + WHEELS * K2_WHEEL.length;
const CAR_AT = Object.fromEntries(K2_CAR.map((c, i) => [c, i])) as Record<K2CarChannel, number>;
const WHEEL_AT = Object.fromEntries(K2_WHEEL.map((c, i) => [c, K2_CAR.length + i * WHEELS])) as Record<K2WheelChannel, number>;

/** Where a channel stands within a sample. */
export const carChannel = (c: K2CarChannel): number => CAR_AT[c];
export const wheelChannel = (c: K2WheelChannel, wheel: number): number => WHEEL_AT[c] + wheel;

export interface K2Record {
  /** Seconds between samples; the first is the moment the clutch starts to pass torque, t = 0. */
  sampleS: number;
  samples: number;
  /** `samples` rows of K2_STRIDE numbers. */
  data: Float64Array;
  /** Names of the forward gears, first first; none for a car with motors (k2-electric.ts), whose crank, clutch and shafts to the axles are 0. */
  gears: string[];
  /** Seconds from t = 0 to 100 km/h and to 100 m; null for a mark the run did not reach. */
  to100KmhS: number | null;
  to100MS: number | null;
  /** The front wheels lifted and the car went over backwards (a high, light, tail-heavy one): the record ends there. */
  overturned: boolean;
}

export type K2Moment = Record<K2CarChannel, number> & Record<K2WheelChannel, Float64Array>;

export const newK2Moment = (): K2Moment =>
  Object.fromEntries([...K2_CAR.map((c) => [c, 0]), ...K2_WHEEL.map((c) => [c, new Float64Array(WHEELS)])]) as K2Moment;

export const k2Duration = (r: K2Record): number => (r.samples - 1) * r.sampleS;

/** The moment `t` seconds into the run, between two samples, written into `out`; before the start the first one, past the end the last. */
export function sampleK2(r: K2Record, t: number, out: K2Moment): K2Moment {
  const last = r.samples - 1;
  const at = Math.min(Math.max(t / r.sampleS, 0), last);
  const i = Math.min(Math.floor(at), Math.max(0, last - 1));
  const f = last > 0 ? at - i : 0;
  const a = i * K2_STRIDE;
  const b = Math.min(i + 1, last) * K2_STRIDE;
  const d = r.data;
  for (let c = 0; c < K2_CAR.length; c++) out[K2_CAR[c]!] = d[a + c]! + (d[b + c]! - d[a + c]!) * f;
  for (const c of STEPS) out[c] = d[(f < 1 ? a : b) + CAR_AT[c]]!;
  for (let c = 0; c < K2_WHEEL.length; c++) {
    const to = out[K2_WHEEL[c]!];
    const o = K2_CAR.length + c * WHEELS;
    for (let w = 0; w < WHEELS; w++) to[w] = d[a + o + w]! + (d[b + o + w]! - d[a + o + w]!) * f;
  }
  return out;
}
