// The ghosts of the laps against the clock: the same car on other types of tyre, on the same lap of the same day. They
// start every lap beside the visitor's car, so a gap is what this lap has given and the total what all of them have.
// Read from finished laps of the core. Pure, and ghostAhead allocates nothing.

import { Seconds, type Metres } from '../../shared/units.ts';
import { bestLap, type AttackLap } from '../../tyres/attack.ts';
import { newLapSample, sampleLap, timeAtDistance } from '../../vehicle/lap.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { SetRun } from './attack-chain.ts';

export interface GhostGap {
  /** How much sooner the ghost came to this metre of this lap; negative for one behind. */
  readonly lap: Seconds;
  /** The same with every lap before this one. */
  readonly total: Seconds;
}

const place = newLapSample();

/** Metres from the visitor's car, at `s` of its lap `time` after the start of it, to a ghost that began the lap beside it. */
export function ghostAhead(ghost: readonly AttackLap[], lap: number, time: Seconds, s: Metres): Metres | null {
  const own = ghost[lap];
  if (!own) return null;
  const { lapTime, track } = own.trace;
  if (time < lapTime) {
    sampleLap(own.trace, time, place);
    return (place.s - s) as Metres;
  }
  // Over the line first: it goes on into its next lap, or into this one again after the last.
  sampleLap((ghost[lap + 1] ?? own).trace, Seconds(time - lapTime), place);
  return (track.length + place.s - s) as Metres;
}

/** The gap at the metre the visitor's car is at: how much sooner the ghost was there. */
export function gapAt(own: readonly AttackLap[], ghost: readonly AttackLap[], lap: number, s: Metres): GhostGap | null {
  if (!own[lap] || !ghost[lap]) return null;
  const now = (timeAtDistance(own[lap].trace, s) - timeAtDistance(ghost[lap].trace, s)) as Seconds;
  let total: number = now;
  for (let k = 0; k < lap; k++) total += own[k]!.trace.lapTime - ghost[k]!.trace.lapTime;
  return { lap: now, total: total as Seconds };
}

export interface FirstLap {
  readonly tyre: TyreId;
  /** Slower than its own fastest lap by this. */
  readonly loses: Seconds;
}

/** What the first lap against the clock costs each of the runs beside its own fastest, the dearest first. */
export function firstLaps(runs: readonly SetRun[]): readonly FirstLap[] {
  return runs
    .flatMap(({ settings, result }): FirstLap[] => {
      const best = bestLap(result.laps);
      const first = result.laps.find((lap) => !lap.warming);
      return best && first ? [{ tyre: settings.tyre, loses: (first.trace.lapTime - best.trace.lapTime) as Seconds }] : [];
    })
    .sort((a, b) => b.loses - a.loses);
}
