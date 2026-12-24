// A recorded K2 run (stages V2c1, V2c2): what the worker sends and a scene plays. Plain numbers at a fixed sample step, so
// the picture, the captions and the tests read the same ones, at any playback speed and in either direction. The run
// that fills it is k2-runs.ts; this file is light, for the page. No DOM, no text.

import { LOW_SPEED_MS } from '../vehicle/tyre.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { CrankNm, CrankRpm, Joules, Metres, MetresPerS, MetresPerS2, NewtonMetres, Newtons, Radians, RadPerS, Seconds } from '../shared/units.ts';

/** What is recorded of the car, in this order; SI, the axes and signs of BodyPose (road-chassis.ts). */
export const K2_CAR = [
  /** Road speed, m/s, position on the plane, m, heading, rad, and the acceleration along the car, m/s². In a turn the
   *  circle's centre stands at (0, radiusM), whatever way the car has gone before the record. */
  'v', 'x', 'y', 'yaw', 'ax',
  /** The sprung body: heave from design, m, roll (left side up), pitch (nose down), rad; the front wheels' steer, rad. */
  'heave', 'roll', 'pitch', 'steer',
  /** Engine speed, rpm, and the torque the car takes from the crank, N·m; the clutch's slip, rad/s. */
  'rpm', 'crankNm', 'clutchSlip',
  /** Torque in the shaft to the front and the rear axle, N·m, forward positive; 0 for an axle without one. */
  'shaftFrontNm', 'shaftRearNm',
  /** The forward gear that holds, an index into `gears`, −1 in none; 1 while the tyres and not the engine hold the thrust. */
  'gear', 'onLimit',
  /** The turn (stage V2c2): acceleration to the left, m/s², yaw rate, rad/s, side slip of the centre of mass, rad, the
   *  understeer angle δ − L·r/u, rad, as skidpad.ts has it, and how far the rear axle is outside its path, m. */
  'ay', 'yawRate', 'beta', 'understeer', 'offset',
  /** The driver's gas pedal, 0…1, on the circle, the tight turn and the launch of a car with motors; the driver of a
   *  launch with a clutch asks for torque, not travel: 0. */
  'pedal',
  /** Speed of the front and the rear axle's shaft at its final drive, rad/s; 0 for an axle without a shaft. */
  'shaftFrontRad', 'shaftRearRad',
  /** The torque the two axles hold against each other through a tied centre, N·m in the shaft to the rear axle on top of
   *  its share of the drive (windup.ts), and the energy it keeps in the two shafts, J. 0 with one driven axle. */
  'windupNm', 'windupJ',
  /** Up a ramp (stage V8b): what it pushes the car back with, and what the drive would push it on with were the front
   *  brakes off, N; 0 on every other run. */
  'slopeN', 'pullN',
  /** The coupling between the axles (stage W8): the torque its plates can hold, N·m, how much faster the front one of its two
   *  shafts turns, rad/s, and 1 while the axle behind it is cut off by a dog; 0 on a car without one. */
  'couplingNm', 'couplingSlip', 'apart',
] as const;

/** What is recorded of every wheel, FL, FR, RL, RR. */
export const K2_WHEEL = [
  /** Load and the tyre's forces in the wheel's frame, N; its slip κ over at least LOW_SPEED_MS, as the overlays count it: below
   *  that speed waySlip() gives the slip over the wheel's own way. */
  'fz', 'fx', 'fy', 'kappa',
  /** Halfshaft torque on the hub, N·m; speed, rad/s, and angle turned, rad; travel from design, bump positive, m. */
  'driveNm', 'omega', 'angle', 'travel',
  /** Speed of the wheel over the road along its own heading, m/s, and its slip angle, rad (stage V2c2). */
  'vx', 'alpha',
  /** What the wheel's brake is set to, N·m, and the heat it has taken since the first sample, J (stage V8c). */
  'brakeNm', 'brakeJ',
  /** The height of the road under the wheel, m (stage V8b). */
  'road',
  /** Capacity of the wheel's own clutch, N·m, and its friction power, W; 0 on an axle without them (vectoring-axle.ts). */
  'sideNm', 'sideW',
] as const;

export type K2CarChannel = (typeof K2_CAR)[number];
export type K2WheelChannel = (typeof K2_WHEEL)[number];

/** The channels that step: a moment between two samples takes the earlier one's. */
const STEPS: readonly K2CarChannel[] = ['gear', 'onLimit', 'apart'];

export const K2_STRIDE = K2_CAR.length + WHEELS * K2_WHEEL.length;
const CAR_AT = Object.fromEntries(K2_CAR.map((c, i) => [c, i])) as Record<K2CarChannel, number>;
const WHEEL_AT = Object.fromEntries(K2_WHEEL.map((c, i) => [c, K2_CAR.length + i * WHEELS])) as Record<K2WheelChannel, number>;

/** Where a channel stands within a sample. */
export const carChannel = (c: K2CarChannel): number => CAR_AT[c];
export const wheelChannel = (c: K2WheelChannel, wheel: number): number => WHEEL_AT[c] + wheel;

/** A blow of the driveline's backlash: when in the run, s, and its energy, J. */
export interface K2Knock {
  t: Seconds;
  joules: Joules;
}

export interface K2Record {
  /** Seconds between samples. The first, t = 0, is the moment the clutch starts to pass torque, and on the circle a
   *  moment of the steady state its run-up ended in. */
  sampleS: Seconds;
  samples: number;
  /** `samples` rows of K2_STRIDE numbers. */
  data: Float64Array;
  /** Names of the forward gears, first first; none for a car with motors (k2-electric.ts), whose crank, clutch and shafts to the axles are 0. */
  gears: string[];
  /** Seconds from t = 0 to 100 km/h and to 100 m; null for a mark the run did not reach. */
  to100KmhS: Seconds | null;
  to100MS: Seconds | null;
  /** The front wheels lifted and the car went over backwards (a high, light, tail-heavy one): the record ends there. */
  overturned: boolean;
  /** The car turned sideways to its way on the circle, or off the straight of a launch (SPUN_RAD): the record ends there. */
  spun: boolean;
  /** The circle's car held the speed asked for on its radius when the record began; false: its tyres or its engine did
   *  not let it, and the record shows what it did instead. True for every other run. */
  steady: boolean;
  /** What the backlash struck between one sample and the next, at the later one; only a run with backlash has them. */
  knocks?: K2Knock[];
}

/** What a moment says of the car, with the units the channels are recorded in; the record's own rows stay plain numbers. */
export interface K2CarMoment extends Record<K2CarChannel, number> {
  v: MetresPerS; x: Metres; y: Metres; yaw: Radians; ax: MetresPerS2;
  heave: Metres; roll: Radians; pitch: Radians; steer: Radians;
  rpm: CrankRpm; crankNm: CrankNm; clutchSlip: RadPerS;
  shaftFrontNm: NewtonMetres; shaftRearNm: NewtonMetres;
  ay: MetresPerS2; yawRate: RadPerS; beta: Radians; understeer: Radians; offset: Metres;
  shaftFrontRad: RadPerS; shaftRearRad: RadPerS;
  windupNm: NewtonMetres; windupJ: Joules;
  slopeN: Newtons; pullN: Newtons;
  couplingNm: NewtonMetres; couplingSlip: RadPerS;
}

export type K2Moment = K2CarMoment & Record<K2WheelChannel, Float64Array>;

export const newK2Moment = (): K2Moment =>
  Object.fromEntries([...K2_CAR.map((c) => [c, 0]), ...K2_WHEEL.map((c) => [c, new Float64Array(WHEELS)])]) as K2Moment;

/** Slower than this a wheel's slip is read at it, m/s: a car that hardly moves has no way to count the slip over. @source drivetrains/numerics */
const WAY_MIN_MS = 0.1;

/** A wheel's slip over its own way, ω·r/v − 1, at any speed: what the wind-up's closed forms are about (windup.ts). The
 *  recorded κ is less than this below LOW_SPEED_MS, where the tight turn runs. */
export function waySlip(m: K2Moment, wheel: number): number {
  const v = Math.abs(m.vx[wheel]!);
  return (m.kappa[wheel]! * Math.max(LOW_SPEED_MS, v)) / Math.max(WAY_MIN_MS, v);
}

export const k2Duration = (r: K2Record): Seconds => ((r.samples - 1) * r.sampleS) as Seconds;

/** The moment `t` seconds into the run, between two samples, written into `out`; before the start the first one, past the end the last. */
export function sampleK2(r: K2Record, t: Seconds, out: K2Moment): K2Moment {
  const last = r.samples - 1;
  const at = Math.min(Math.max(t / r.sampleS, 0), last);
  const i = Math.min(Math.floor(at), Math.max(0, last - 1));
  const f = last > 0 ? at - i : 0;
  const a = i * K2_STRIDE;
  const b = Math.min(i + 1, last) * K2_STRIDE;
  const d = r.data;
  const car: Record<K2CarChannel, number> = out;
  for (let c = 0; c < K2_CAR.length; c++) car[K2_CAR[c]!] = d[a + c]! + (d[b + c]! - d[a + c]!) * f;
  for (const c of STEPS) car[c] = d[(f < 1 ? a : b) + CAR_AT[c]]!;
  for (let c = 0; c < K2_WHEEL.length; c++) {
    const to = out[K2_WHEEL[c]!];
    const o = K2_CAR.length + c * WHEELS;
    for (let w = 0; w < WHEELS; w++) to[w] = d[a + o + w]! + (d[b + o + w]! - d[a + o + w]!) * f;
  }
  return out;
}
