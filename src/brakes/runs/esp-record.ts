// A recorded run of stability or traction control (esp-tape.ts): what the worker sends and the scene plays. The rows are a
// stop's (stop-record.ts), so its marks, forces and slips are read the same way; beside each stands what the electronics
// were about. Light, for the page. No DOM, no text.

import type { MooseEnd, MooseResult, MooseTrack } from '../../suspension/moose.ts';
import type { M, Ms, Rad } from '../units.ts';
import type { SineDwellResult } from './sine-dwell.ts';
import type { StopRows } from './stop-record.ts';

/** What is recorded beside the car's row, in this order. */
export const ESP_EXTRA = [
  /** The yaw rate the steering asks for, as the road allows it, rad/s: by the unit's own reckoning, on a car without one too. */
  'wanted',
  /** The wheel stability control brakes, in the order of wheel-bus.ts, −1 for none. */
  'wheel',
  /** What the engine or the motors give, N·m at their shafts, and 1 while the electronics hold it under what the pedal asks. */
  'engineNm', 'held',
] as const;
export type EspChannel = (typeof ESP_EXTRA)[number];
export const ESP_STRIDE = ESP_EXTRA.length;
export const espAt = (c: EspChannel): number => ESP_EXTRA.indexOf(c);

export type EspResult =
  /** `ratio`: the steering wheel's turn over the front wheels'. */
  | ({ event: 'dwell'; ratio: number } & SineDwellResult)
  /** `failX`: where along the track it left the lanes, m, NaN for a pass; the rows' places are the track's. */
  | { event: 'moose'; end: MooseEnd; failX: M; track: MooseTrack; slip: Rad }
  /** The speed at the end, and how far the nose turned from the way the car went, at most. `steady`: the car went as the
   *  run asks when the gas came; false for one that lost the bend while it gathered speed. */
  | { event: 'gas'; speed: Ms; slip: Rad; steady: boolean };

export interface EspRecord extends StopRows {
  /** `samples` rows of ESP_STRIDE numbers. */
  extra: Float32Array;
  result: EspResult;
}

/** The highest speed of the moose test and the first failed: no samples, only the answer. */
export interface EspLimits {
  data: Float32Array;
  limits: MooseResult;
}
