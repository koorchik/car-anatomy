// What the last change of the panel did to the run: the change → the rubber's temperature → the fastest lap → the lap it
// falls on. Two runs of the core before and after the change; nothing here knows what a setting ought to do.

import type { KelvinDifference, Seconds } from '../../shared/units.ts';
import type { AttackLap } from '../../tyres/attack.ts';
import type { AttackResult } from './attack-runner.ts';
import type { AttackSettings, Setting } from './attack-state.ts';
import { meanTread } from './attack-moment.ts';
import { stripOf, type StripLap } from './attack-strip.ts';

/** A finished run with the settings it came from. */
export interface SetRun {
  readonly settings: AttackSettings;
  readonly result: AttackResult;
}

export interface AttackChain {
  /** The setting that tells, and whether others moved with it. */
  readonly changed: Setting;
  readonly others: boolean;
  readonly before: AttackSettings;
  readonly after: AttackSettings;
  /** Of the four treads, mean over the fastest lap of the run after the change and the same lap of the run before; null where that run has no such lap. */
  readonly rubber: { readonly change: KelvinDifference; readonly lap: StripLap } | null;
  readonly time: Seconds;
  readonly bestBefore: StripLap;
  readonly bestAfter: StripLap;
}

/** The order they are named in when several moved at once, as from a link. */
export const ORDER: readonly Setting[] = ['car', 'tyre', 'wideFront', 'wideRear', 'pace', 'road', 'air', 'front', 'rear', 'laps'];

/** The same lap of another run: the one of this number among the laps against the clock. */
const lapLike = (laps: readonly AttackLap[], { number }: StripLap): AttackLap | undefined => laps.find((lap) => !lap.warming && lap.number === number);

export function attackChain(before: SetRun, after: SetRun): AttackChain | null {
  const moved = ORDER.filter((key) => before.settings[key] !== after.settings[key]);
  const bestBefore = stripOf(before.result.laps, null).best;
  const bestAfter = stripOf(after.result.laps, null).best;
  if (!moved.length || !bestBefore || !bestAfter) return null;
  const was = lapLike(before.result.laps, bestAfter);
  return {
    changed: moved[0]!,
    others: moved.length > 1,
    before: before.settings,
    after: after.settings,
    rubber: was ? { change: (meanTread(after.result.laps[bestAfter.index]!) - meanTread(was)) as KelvinDifference, lap: bestAfter } : null,
    time: (bestAfter.time - bestBefore.time) as Seconds,
    bestBefore,
    bestAfter,
  };
}
