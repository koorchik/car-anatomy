// What a heat run gives (ten-stops.ts, descent.ts, laps.ts): samples with their own times, for a run brakes for seconds and
// then cools for half an hour, and the figures of its stops and laps. Plain numbers, so that the worker hands them over and
// a scene plays them at any speed in either direction. This file is light, for the page. No DOM, no text.

import { WHEELS } from '../../vehicle/wheel-bus.ts';
import type { Celsius, J, M, Ms2, N, S } from '../units.ts';

/** What is recorded of the car, in this order, SI. */
export const HEAT_CAR = [
  /** Time, and the way since the start, m. */
  't', 'x',
  /** Speed, m/s, and deceleration along the road, m/s², braking positive. */
  'v', 'decel',
  /** The foot: its force, N, how far the pedal went, m, and 1 when it stands on the floor. */
  'pedalN', 'pedalTravel', 'floored',
  /** The hold of the engine on the driven tyres, N, and the gear it goes through, 0-based; −1 with the clutch open. */
  'engineN', 'gear',
  /**
   * Deceleration that the driver wanted and the tyres had, but the brakes did not give, m/s²: the leg has no more. On a
   * lap also what a car without an anti-lock gives away, for its first axle locks while the other still holds.
   */
  'missing',
  /** PHASES of the run now, and which stop or lap it is, from 0. */
  'phase', 'count',
  /** Distance from the start line of the lap, m; 0 in the other runs. */
  'lapS',
] as const;

/** What is recorded of every wheel, FL, FR, RL, RR. */
export const HEAT_WHEEL = [
  /** Pressure, Pa, the torque of the brake, N·m, and its power, W. */
  'pressure', 'torqueNm', 'powerW',
  /** Friction of the pads. */
  'mu',
  /** °C: the rubbed face, the mean of the ring and the hottest it has been (the paint), the hub, the pads, the calliper, the fluid. */
  'surface', 'bulk', 'hottest', 'hub', 'pad', 'calliper', 'fluid',
  /** Vapour in the calliper, m³ at the atmosphere's pressure. */
  'vapour',
  /** °C through the cheek from the rubbed face inwards, at DEPTHS of it: with 'surface' an even row for the drawing. */
  'third', 'twoThirds', 'inside',
  /** Where the disc's heat goes, W: the channels, the faces with the rim and the hat, by its own light, the hub, the pads; and into the fluid. */
  'toVanes', 'toAir', 'toLight', 'toHub', 'toPads', 'toFluid',
] as const;

/** The depths of the channels 'third', 'twoThirds' and 'inside', shares of the cheek. */
export const DEPTHS = { third: 1 / 3, twoThirds: 2 / 3, inside: 1 } as const;

export type HeatCarChannel = (typeof HEAT_CAR)[number];
export type HeatWheelChannel = (typeof HEAT_WHEEL)[number];

/** What the car does in a part of a run. 'lap' is all of a lap; 'stand' has the brakes off and no wind. */
export const PHASES = ['brake', 'accelerate', 'descend', 'lap', 'stand'] as const;
export type HeatPhase = (typeof PHASES)[number];

export const HEAT_STRIDE = HEAT_CAR.length + WHEELS * HEAT_WHEEL.length;
const CAR_AT = Object.fromEntries(HEAT_CAR.map((c, i) => [c, i])) as Record<HeatCarChannel, number>;
const WHEEL_AT = Object.fromEntries(HEAT_WHEEL.map((c, i) => [c, HEAT_CAR.length + i * WHEELS])) as Record<HeatWheelChannel, number>;

/** Where a channel stands within a sample. */
export const heatCarChannel = (c: HeatCarChannel): number => CAR_AT[c];
export const heatWheelChannel = (c: HeatWheelChannel, wheel: number): number => WHEEL_AT[c] + wheel;

/** The channels that step or start again: a moment between two samples takes the earlier one's. */
const STEPS: readonly HeatCarChannel[] = ['phase', 'count', 'gear', 'floored', 'lapS'];

/** One stop of a row of them. */
export interface StopFigures {
  at: S;
  metres: M;
  seconds: S;
  /** The most the foot pressed, and the most deceleration the brakes owed the driver. */
  pedalN: N;
  missing: Ms2;
  /** The ring of a front and of a rear brake, before and after. */
  before: [Celsius, Celsius];
  after: [Celsius, Celsius];
  /** The rubbed faces at their hottest. */
  face: [Celsius, Celsius];
}

/** One lap: the coldest and the hottest of a front and of a rear ring, and what the foot had to do. */
export interface LapFigures {
  at: S;
  seconds: S;
  coldest: [Celsius, Celsius];
  hottest: [Celsius, Celsius];
  pedalN: N;
  missing: Ms2;
  /** How long the car was on the way to each corner and through it, by the index of the track's sector; 0 for the sectors without a bend. */
  corners: readonly S[];
  /** The slow lap after the fast ones (LapsProtocol.coolDown). */
  cool?: true;
}

/** Where the energy of the braking went, over the whole run, J. The first two came in, the rest took them. */
export interface HeatEnergy {
  kinetic: J;
  /** What the slope gave while the brakes or the engine held the car. */
  grade: J;
  brakes: J;
  tyres: J;
  /** Air and rolling. */
  drag: J;
  engine: J;
}

export interface HeatResult {
  stops: StopFigures[];
  laps: LapFigures[];
  energy: HeatEnergy;
  /** When the fluid was the hottest, at whichever axle, and how hot. */
  fluidAt: S;
  fluidMax: Celsius;
  /** When the car could no longer be held at the speed of a descent, for its brakes or for its tyres; null: it was. */
  lostAt: S | null;
  /** When the car stopped to stand; null for a run without it. */
  standsAt: S | null;
}

export interface HeatRecord {
  samples: number;
  /**
   * `samples` rows of HEAT_STRIDE numbers, their times rising. Where a phase ends, two rows may have one time: the last
   * of the old phase and the first of the new, so that a force that jumps there is not drawn as a slope.
   */
  data: Float32Array;
  result: HeatResult;
}

export type HeatMoment = Record<HeatCarChannel, number> & Record<HeatWheelChannel, Float64Array>;

export const newHeatMoment = (): HeatMoment =>
  Object.fromEntries([...HEAT_CAR.map((c) => [c, 0]), ...HEAT_WHEEL.map((c) => [c, new Float64Array(WHEELS)])]) as HeatMoment;

export const heatDuration = (r: HeatRecord): S => r.data[(r.samples - 1) * HEAT_STRIDE]! as S;

/** The moment `t` seconds into a run, between two samples, written into `out`; before the start the first, past the end the last. */
export function sampleHeat(r: HeatRecord, t: number, out: HeatMoment): HeatMoment {
  const d = r.data;
  let lo = 0;
  let hi = r.samples - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (d[mid * HEAT_STRIDE]! <= t) lo = mid;
    else hi = mid;
  }
  const a = lo * HEAT_STRIDE;
  const b = hi * HEAT_STRIDE;
  const span = d[b]! - d[a]!;
  const f = span > 0 ? Math.min(1, Math.max(0, (t - d[a]!) / span)) : 0;
  for (let c = 0; c < HEAT_CAR.length; c++) out[HEAT_CAR[c]!] = d[a + c]! + (d[b + c]! - d[a + c]!) * f;
  for (const c of STEPS) out[c] = d[(f < 1 ? a : b) + CAR_AT[c]]!;
  for (let c = 0; c < HEAT_WHEEL.length; c++) {
    const to = out[HEAT_WHEEL[c]!];
    const o = HEAT_CAR.length + c * WHEELS;
    for (let w = 0; w < WHEELS; w++) to[w] = d[a + o + w]! + (d[b + o + w]! - d[a + o + w]!) * f;
  }
  return out;
}
