// The foot on the brakes of a design, live in the frame, on a car of rigid springs: what the hydraulics and the cold
// brakes ask of each axle (ColdStatics), what the tyres give of it, and which axle locks when nothing holds the pressure
// back. No electronics: the scene shows what they have to prevent. Pure algebra; no DOM, no text.

import { axleLoads, type BrakeCar, type TyreGrip } from '../../../brakes/balance.ts';
import { PEDAL_MAX } from '../../../brakes/runs/quasi.ts';
import { N } from '../../../brakes/units.ts';
import type { ColdStatics } from '../../../brake-designer/statics.ts';
import { G } from '../../../vehicle/constants.ts';
import { RL } from '../../../vehicle/wheel-bus.ts';

/** By axle, front and rear. */
export type Pair = [number, number];

export interface FootState {
  /** What the brakes ask of the tyres of an axle, N, what these give, their load and the most they hold under it. */
  asked: Pair;
  force: Pair;
  load: Pair;
  peak: Pair;
  locked: [boolean, boolean];
  /** The deceleration that comes of it, g. */
  z: number;
}

export const newFootState = (): FootState => ({ asked: [0, 0], force: [0, 0], load: [0, 0], peak: [0, 0], locked: [false, false], z: 0 });

const ROUNDS = 24;

/** The state at a foot, N, written into `out`. Loads and deceleration are found together, then the axle asked for more than its share locks, and once more for the other. */
export function footState(statics: ColdStatics, car: BrakeCar, grip: TyreGrip, foot: number, out: FootState): FootState {
  statics.press(N(foot));
  const { forceN } = statics;
  out.asked[0] = forceN[0]! + forceN[1]!;
  out.asked[1] = forceN[RL]! + forceN[RL + 1]!;
  out.locked[0] = out.locked[1] = false;
  const weight = car.massKg * G;
  for (let pass = 0; pass < 3; pass++) {
    let z = 0;
    for (let i = 0; i < ROUNDS; i++) {
      const loads = axleLoads(car, z);
      out.load[0] = Math.max(0, loads.front);
      out.load[1] = Math.max(0, loads.rear);
      for (const a of [0, 1] as const) {
        out.peak[a] = grip.mu * out.load[a];
        out.force[a] = out.locked[a] ? Math.min(out.asked[a], grip.slideMu * out.load[a]) : out.asked[a];
      }
      z = (out.force[0] + out.force[1]) / weight;
    }
    out.z = z;
    // The axle further past its tyres goes first: with it locked the car slows less, and the other may hold after all.
    const over = ([0, 1] as const).map((a) => (out.locked[a] || out.asked[a] <= out.peak[a] ? 0 : out.asked[a] / Math.max(1, out.peak[a])));
    if (over[0] === 0 && over[1] === 0) break;
    out.locked[over[0]! >= over[1]! ? 0 : 1] = true;
  }
  return out;
}

/** The least foot at which an axle locks, N, and which; null when the strongest leg locks none. */
export function firstLock(statics: ColdStatics, car: BrakeCar, grip: TyreGrip): { footN: number; axle: 0 | 1; z: number } | null {
  const at = newFootState();
  const locks = (foot: number): boolean => {
    const { locked } = footState(statics, car, grip, foot, at);
    return locked[0] || locked[1];
  };
  if (!locks(PEDAL_MAX)) return null;
  let [lo, hi] = [0, PEDAL_MAX as number];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (locks(mid)) hi = mid;
    else lo = mid;
  }
  locks(hi);
  const axle = at.locked[1] && !at.locked[0] ? 1 : 0;
  footState(statics, car, grip, lo, at);
  return { footN: hi, axle, z: at.z };
}

/** How busy the tyres of each axle are at each deceleration while nothing slides, per cent of what they hold; NaN past what the leg gives. */
export function busyLines(statics: ColdStatics, car: BrakeCar, mu: number, mostG: number, samples: number): { front: Float64Array; rear: Float64Array } {
  const front = new Float64Array(samples).fill(Number.NaN);
  const rear = new Float64Array(samples).fill(Number.NaN);
  front[0] = rear[0] = 0;
  const full = statics.fullFootG();
  for (let i = 1; i < samples; i++) {
    const z = (mostG * i) / (samples - 1);
    if (z > full) break;
    const foot = statics.footFor(z);
    if (foot === null) break;
    statics.press(foot);
    const { forceN } = statics;
    const loads = axleLoads(car, z);
    front[i] = (100 * (forceN[0]! + forceN[1]!)) / (mu * Math.max(1, loads.front));
    rear[i] = (100 * (forceN[RL]! + forceN[RL + 1]!)) / (mu * Math.max(1, loads.rear));
  }
  return { front, rear };
}
