// The laps of a run side by side: which of them still warm the tyres, which is the fastest and which are already fading,
// against the lap without heat and the same laps of other runs: the ghosts' and one set aside. Pure; attack-strip-view.ts draws it.

import { Seconds } from '../../shared/units.ts';
import { bestLap, type AttackLap } from '../../tyres/attack.ts';

/** A lap this much slower than the fastest is still warming its tyres, or already losing them, and no nearer than that [our choice]. */
export const NEAR_S = Seconds(0.2);
/** The least span of the scale, so that laps a hundredth apart do not look like a fall. */
const LEAST_SPAN_S = 0.6;

export type LapMark = 'warming' | 'warm-up' | 'best' | 'fade' | 'near';

export interface StripLap {
  /** From 0 at the first lap driven. */
  readonly index: number;
  /** From 1 among the laps of its kind. */
  readonly number: number;
  readonly time: Seconds;
  readonly mark: LapMark;
  /** 0 the fastest end of the scale, 1 its slowest; a warming lap stands at the slow end, off the scale. */
  readonly at: number;
}

export interface Strip {
  readonly laps: readonly StripLap[];
  /** The fastest lap against the clock; null before the first. */
  readonly best: StripLap | null;
  /** The lap without heat on the same scale. */
  readonly canonical: { readonly time: Seconds; readonly at: number } | null;
  /** The laps against the clock of the runs beside this one, in their order, on the same scale. */
  readonly beside: readonly (readonly { readonly index: number; readonly at: number }[])[];
}

export function stripOf(laps: readonly AttackLap[], canonical: Seconds | null, beside: readonly (readonly AttackLap[])[] = []): Strip {
  const best = bestLap(laps);
  const first = laps.indexOf(best!);
  const times = [...[laps, ...beside].flat().filter((lap) => !lap.warming).map((lap) => lap.trace.lapTime), ...(canonical === null ? [] : [canonical])];
  const low = Math.min(...times);
  const high = Math.max(...times, low + LEAST_SPAN_S);
  const at = (time: number): number => Math.min(1, Math.max(0, (time - low) / (high - low)));
  const markOf = (lap: AttackLap, index: number): LapMark => {
    if (lap.warming) return 'warming';
    if (lap === best) return 'best';
    if (lap.trace.lapTime - best!.trace.lapTime <= NEAR_S) return 'near';
    return index < first ? 'warm-up' : 'fade';
  };
  const marked = laps.map((lap, index): StripLap => ({
    index, number: lap.number, time: Seconds(lap.trace.lapTime), mark: markOf(lap, index), at: lap.warming ? 1 : at(lap.trace.lapTime),
  }));
  // Lap one stands under lap one, whichever of the runs warmed its tyres first.
  const warming = laps.filter((lap) => lap.warming).length;
  return {
    laps: marked, best: marked[first] ?? null, canonical: canonical === null ? null : { time: canonical, at: at(canonical) },
    beside: beside.map((run) => run.filter((lap) => !lap.warming).map((lap) => ({ index: warming + lap.number - 1, at: at(lap.trace.lapTime) }))),
  };
}
