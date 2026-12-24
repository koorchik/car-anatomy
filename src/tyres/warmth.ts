// Where a tread's temperature stands in its type's window: below it, in it, past it. The 3D colours a tyre by this and
// a gauge draws its marks from it, so both say the same. Dry road only: water, snow and ice keep the tread at the
// road's temperature (docs/tyre-model.md). Allocates nothing.

import type { Celsius } from '../shared/units.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { TYRE_TYPES } from './types.ts';

export type TreadState = 'cold' | 'working' | 'overheated';

/**
 * A tread works while it gives away no more than this share of its best friction [estimate: cornering speed goes as √μ, so it costs about 1 % of a lap's time].
 * @source tyres/working-window
 */
export const WORKING_LOSS = 0.02;
/** And it is as cold, or as hot, as the scale shows once it has lost this much [estimate]. @source tyres/working-window */
export const FULL_LOSS = 0.08;

// Friction is 1 − x² at x half-widths from the optimum (grip.ts), so a loss of L is √L half-widths away.
const WORKING_AT = Math.sqrt(WORKING_LOSS);
const FULL_AT = Math.sqrt(FULL_LOSS);

const optimumOf = (id: TyreId): { optimum: Celsius; halfWidth: number } => {
  const window = TYRE_TYPES[id].dry.window.value;
  if (!window) throw new Error(`${id} has no window of temperatures on a dry road`);
  return window;
};

/** The temperatures of a gauge: fully cold, the working window's two ends, fully overheated. */
export interface TreadMarks {
  cold: Celsius;
  from: Celsius;
  to: Celsius;
  overheated: Celsius;
}

export function treadMarks(id: TyreId): TreadMarks {
  const { optimum, halfWidth } = optimumOf(id);
  const at = (x: number): Celsius => (optimum + x * halfWidth) as Celsius;
  return { cold: at(-FULL_AT), from: at(-WORKING_AT), to: at(WORKING_AT), overheated: at(FULL_AT) };
}

/** −1 fully cold, 0 anywhere in the working window, 1 fully overheated; straight between, and never falling as it gets hotter. */
export function treadWarmth(id: TyreId, tread: Celsius): number {
  const { optimum, halfWidth } = optimumOf(id);
  const x = (tread - optimum) / halfWidth;
  const past = Math.min(1, Math.max(0, (Math.abs(x) - WORKING_AT) / (FULL_AT - WORKING_AT)));
  return x < 0 ? -past : past;
}

export function treadState(id: TyreId, tread: Celsius): TreadState {
  const warmth = treadWarmth(id, tread);
  return warmth < 0 ? 'cold' : warmth > 0 ? 'overheated' : 'working';
}
