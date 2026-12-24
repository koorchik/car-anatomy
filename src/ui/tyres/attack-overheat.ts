// Which axle of a car overheats its tyres first on the laps against the clock, and whether it is the one that drives it. Pure.

import type { AttackLap } from '../../tyres/attack.ts';
import { treadState } from '../../tyres/warmth.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { wheelTreads } from './attack-moment.ts';

export interface OverheatFirst {
  readonly axle: 'front' | 'rear';
  /** The number of the lap against the clock on which its hotter tyre is past its window, on average over the lap. */
  readonly lap: number;
}

/** Null where no axle overheats, or both do on the same lap. */
export function overheatsFirst(laps: readonly AttackLap[], tyre: TyreId): OverheatFirst | null {
  for (const lap of laps) {
    if (lap.warming) continue;
    const [fl, fr, rl, rr] = wheelTreads(lap).map((tread) => treadState(tyre, tread) === 'overheated');
    const [front, rear] = [fl || fr, rl || rr];
    if (front && rear) return null;
    if (front || rear) return { axle: front ? 'front' : 'rear', lap: lap.number };
  }
  return null;
}
