// A run set aside as A beside the one on the page: the same lap of both, lap by lap, so that what a change cost is seen
// where it was paid. Pure.

import type { Seconds } from '../../shared/units.ts';
import type { AttackLap } from '../../tyres/attack.ts';
import { ORDER, type SetRun } from './attack-chain.ts';
import type { Setting } from './attack-state.ts';

export interface ComparedLap {
  /** From 1 among the laps against the clock. */
  readonly number: number;
  readonly a: Seconds;
  readonly now: Seconds;
}

export interface Compared {
  /** The settings that differ, in the order they are named in. */
  readonly differs: readonly Setting[];
  readonly laps: readonly ComparedLap[];
  /** Over all these laps: positive where the run now is the slower. */
  readonly total: Seconds;
}

const timed = (laps: readonly AttackLap[]): readonly AttackLap[] => laps.filter((lap) => !lap.warming);

export function compareRuns(a: SetRun, now: SetRun): Compared {
  const [was, is] = [timed(a.result.laps), timed(now.result.laps)];
  const laps = was.slice(0, is.length).map((lap, k): ComparedLap => ({ number: lap.number, a: lap.trace.lapTime as Seconds, now: is[k]!.trace.lapTime as Seconds }));
  return {
    differs: ORDER.filter((key) => a.settings[key] !== now.settings[key]),
    laps,
    total: laps.reduce((sum, lap) => sum + lap.now - lap.a, 0) as Seconds,
  };
}
