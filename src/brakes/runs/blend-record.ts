// A recorded braking with motors and pads (runs/blend.ts): what the worker sends and a scene plays at any speed. Plain numbers at a
// fixed sample step, SI. Light, for the page. No DOM, no text.

import { WHEELS } from '../../vehicle/wheel-bus.ts';
import type { Celsius, J, M, Ms, S, W } from '../units.ts';

/** What is recorded of the car, in this order. */
export const BLEND_CAR = [
  /** Speed, m/s, the way, m, the acceleration, m/s²; the body's heave from design, m, and pitch, nose down, rad. */
  'u', 'x', 'ax', 'heave', 'pitch',
  /** Over the car's weight: the braking asked for, the motors' part of it at the road, and the pads'. */
  'asked', 'motor', 'friction',
  /** What holds the motors' part: index into REGEN_LIMITS (blend.ts). */
  'limit',
  /** The foot on the brake pedal, N, and how far the pedal went, m. */
  'pedalN', 'pedalTravel',
  /** Power the motors take from the wheels, the electric power into the battery, and the most it would take, W. */
  'motorW', 'batteryW', 'acceptW',
  /** Charge, 0…1. */
  'soc',
  /** So far, J: taken by the motors from the wheels, put into the battery, turned to heat by the pads. */
  'motorJ', 'batteryJ', 'brakeJ',
] as const;

/** What is recorded of every wheel, FL, FR, RL, RR. */
export const BLEND_WHEEL = [
  /** Pressure, Pa; VALVE of the modulator (control.ts); torque of the pads and of the motor on the wheel, N·m, braking positive. */
  'pressure', 'valve', 'torqueNm', 'motorNm',
  /** Load and the tyre's force along the wheel, N; slip κ, −1 locked. */
  'fz', 'fx', 'slip',
  /** Speed, rad/s, angle turned, rad; travel from design, bump positive, m. */
  'omega', 'angle', 'travel',
  /** The rubbed face and the mean of the disc, °C. */
  'surface', 'bulk',
] as const;

export type BlendCarChannel = (typeof BLEND_CAR)[number];
export type BlendWheelChannel = (typeof BLEND_WHEEL)[number];

export const BLEND_STRIDE = BLEND_CAR.length + WHEELS * BLEND_WHEEL.length;

/** Where a channel stands within a sample. */
export const blendCarAt = (c: BlendCarChannel): number => BLEND_CAR.indexOf(c);
export const blendWheelAt = (c: BlendWheelChannel, wheel: number): number => BLEND_CAR.length + BLEND_WHEEL.indexOf(c) * WHEELS + wheel;

/** At rest; out of its time, as a car that only its motors brake rolls on; over on its side. */
export type BlendEnd = 'stopped' | 'time' | 'rollover';

export interface BlendResult {
  end: BlendEnd;
  metres: M;
  seconds: S;
  /** Where the car's energy went, J: the motors at the wheels, the pads, the tyres that slid, the air with the rolling. */
  motorJ: J;
  brakeJ: J;
  tyreJ: J;
  roadLoadJ: J;
  /** The energy the car, its wheels and its rotors lost, J: the sum of the four but for the body's rocking. */
  kineticJ: J;
  /** What of motorJ reached the battery. */
  batteryJ: J;
  /** The most of the run: power of the motors at the wheels, power into the battery. */
  motorW: W;
  batteryW: W;
  /** The hottest the discs were, face and mean, of a front and of a rear brake. */
  surface: [Celsius, Celsius];
  bulk: [Celsius, Celsius];
}

export interface BlendRecord {
  sampleS: number;
  samples: number;
  /** `samples` rows of BLEND_STRIDE numbers. */
  data: Float32Array;
  fromMs: Ms;
  result: BlendResult;
}

export type BlendMoment = Record<BlendCarChannel, number> & Record<BlendWheelChannel, Float64Array>;

export const newBlendMoment = (): BlendMoment =>
  Object.fromEntries([...BLEND_CAR.map((c) => [c, 0]), ...BLEND_WHEEL.map((c) => [c, new Float64Array(WHEELS)])]) as BlendMoment;

export const blendDuration = (r: BlendRecord): S => ((r.samples - 1) * r.sampleS) as S;

/** The moment `t` seconds into the record, between two samples, written into `out`; the codes are the earlier one's. */
export function sampleBlend(r: BlendRecord, t: number, out: BlendMoment): BlendMoment {
  const last = r.samples - 1;
  const at = Math.min(Math.max(t / r.sampleS, 0), last);
  const i = Math.min(Math.floor(at), Math.max(0, last - 1));
  const f = last > 0 ? at - i : 0;
  const a = i * BLEND_STRIDE;
  const b = Math.min(i + 1, last) * BLEND_STRIDE;
  const d = r.data;
  for (let c = 0; c < BLEND_CAR.length; c++) out[BLEND_CAR[c]!] = d[a + c]! + (d[b + c]! - d[a + c]!) * f;
  for (let c = 0; c < BLEND_WHEEL.length; c++) {
    const to = out[BLEND_WHEEL[c]!];
    const o = BLEND_CAR.length + c * WHEELS;
    for (let w = 0; w < WHEELS; w++) to[w] = d[a + o + w]! + (d[b + o + w]! - d[a + o + w]!) * f;
  }
  const from = f < 1 ? a : b;
  out.limit = d[from + LIMIT_AT]!;
  for (let w = 0; w < WHEELS; w++) out.valve[w] = d[from + VALVE_AT + w]!;
  return out;
}

const LIMIT_AT = blendCarAt('limit');
const VALVE_AT = blendWheelAt('valve', 0);
