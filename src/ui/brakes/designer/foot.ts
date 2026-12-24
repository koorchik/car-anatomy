// The foot on the brakes of a design, live in the frame, on a car of rigid springs: what the hydraulics and the cold
// brakes ask of each axle (ColdStatics), what the tyres give of it, and which axle locks when nothing holds the pressure
// back. No electronics: the scene shows what they have to prevent. Pure algebra; no DOM, no text.

import { axleLoads, type BrakeCar, type TyreGrip } from '../../../brakes/balance.ts';
import { tyreGrip } from '../../../brakes/grip.ts';
import { PEDAL_MAX } from '../../../brakes/pedal.ts';
import { N } from '../../../brakes/units.ts';
import type { BrakeDonor } from '../../../brake-designer/donor.ts';
import type { ColdStatics } from '../../../brake-designer/statics.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { G } from '../../../vehicle/constants.ts';
import type { SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { RL } from '../../../vehicle/wheel-bus.ts';
import type { BodyCarId } from '../../../data/ids.ts';

/** What the tyres of the page hold in its scenes: as much as in its table and its findings, and a locked wheel its own share of that. */
export function gripOf(donor: BrakeDonor, car: BodyCarId, tyre: TyreId, surface: SurfaceId): TyreGrip {
  const { mu, slideMu } = tyreGrip(carBodyById(car)!, tyre, surface);
  return { mu: donor.tyreG, slideMu: (donor.tyreG * slideMu) / mu };
}

/** By axle, front and rear. */
export type Pair = [number, number];

export interface FootState {
  /** What the brakes ask of the tyres of an axle, N, what these give, their load and the most they hold under it. */
  asked: Pair;
  force: Pair;
  load: Pair;
  peak: Pair;
  locked: [boolean, boolean];
  /** Which axle locked first, where any did. */
  first: 0 | 1 | null;
  /** The deceleration that comes of it, g. */
  z: number;
}

export const newFootState = (): FootState => ({ asked: [0, 0], force: [0, 0], load: [0, 0], peak: [0, 0], locked: [false, false], first: null, z: 0 });

const ROUNDS = 24;

/** How far past its tyres a turning axle is asked, as a share of what they hold; 0 within it. */
const over = ({ asked, peak, locked }: FootState, a: 0 | 1): number => (locked[a] || asked[a] <= peak[a] ? 0 : asked[a] / Math.max(1, peak[a]));

/** The state at a foot, N, written into `out`. Loads and deceleration are found together, then the axle asked for more than its share locks, and once more for the other. */
export function footState(statics: ColdStatics, car: BrakeCar, grip: TyreGrip, foot: number, out: FootState): FootState {
  statics.press(N(foot));
  const { forceN } = statics;
  out.asked[0] = forceN[0]! + forceN[1]!;
  out.asked[1] = forceN[RL]! + forceN[RL + 1]!;
  out.locked[0] = out.locked[1] = false;
  out.first = null;
  const weight = car.massKg * G;
  for (let pass = 0; pass < 3; pass++) {
    let z = 0;
    for (let i = 0; i < ROUNDS; i++) {
      const loads = axleLoads(car, z);
      out.load[0] = Math.max(0, loads.front);
      out.load[1] = Math.max(0, loads.rear);
      for (let a = 0 as 0 | 1; a < 2; a++) {
        out.peak[a] = grip.mu * out.load[a];
        out.force[a] = out.locked[a] ? Math.min(out.asked[a], grip.slideMu * out.load[a]) : out.asked[a];
      }
      z = (out.force[0] + out.force[1]) / weight;
    }
    out.z = z;
    // The axle further past its tyres goes first: with it locked the car slows less, and the other may hold after all.
    const front = over(out, 0);
    const rear = over(out, 1);
    if (front === 0 && rear === 0) break;
    const worse = front >= rear ? 0 : 1;
    out.first ??= worse;
    out.locked[worse] = true;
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
  // A split close to the ideal has both locked at once, and the one that went first took the other along.
  const axle = at.first ?? 0;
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
