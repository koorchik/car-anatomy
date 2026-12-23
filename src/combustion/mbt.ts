// The best spark: the one that gives the most work over the whole cycle (MBT, minimum advance for best torque).

import type { CrankDegrees } from '../shared/units.ts';
import { newRecord, runCycle, simulate, type CycleRecord } from './cycle.ts';
import { SPARK_EARLIEST, type ChargeState, type Cylinder, type Operating } from './cylinder.ts';

export interface BestSpark {
  spark: CrankDegrees;
  /** The settled cycle at that spark, with the step asked for. */
  record: CycleRecord;
}

/** Coarse step, the finer one around its best point, and the crank step of the trial cycles, degrees. @source combustion/numerics */
const COARSE = 8;
/** @source combustion/numerics */
const FINE = 4;
const TRIAL_STEP = 1 as CrankDegrees;
/** @source combustion/numerics */
const SPARK_LATEST = 40;
/** Cycles that settle the charge before the trials, all of which then start from the same one. @source combustion/numerics */
const SETTLING = 3;

/** Where the parabola through three points at x − d, x, x + d is highest, kept between them. */
function crest(x: number, d: number, before: number, at: number, after: number): number {
  const bend = before - 2 * at + after;
  return bend < 0 ? x + Math.max(-1, Math.min(1, (before - after) / (2 * bend))) * d : x;
}

/**
 * The search as a generator: it yields after every cycle (about ten of them, then the last at the full step), so a page can
 * stop between them. It walks from operating.spark by COARSE steps to the hill's top, then fits a parabola with FINE ones.
 * @source combustion/best-spark
 */
export function* mbtSearch(cylinder: Cylinder, operating: Operating, out?: CycleRecord | null): Generator<void, BestSpark, void> {
  const trial: Operating = { ...operating, step: TRIAL_STEP };
  const scratch = newRecord(cylinder, trial);
  let charge: ChargeState | null = operating.trapped ?? null;
  if (!charge) {
    for (let i = 0; i < SETTLING; i++) {
      charge = simulate(cylinder, trial, scratch, charge, 1).sums.next;
      yield;
    }
  }
  const known = new Map<number, number>();
  const work = function* (spark: number): Generator<void, number, void> {
    const before = known.get(spark);
    if (before !== undefined) return before;
    const w = simulate(cylinder, { ...trial, spark: spark as CrankDegrees }, scratch, charge, 1).sums.netWork;
    known.set(spark, w);
    yield;
    return w;
  };

  let best = Math.round(Math.max(SPARK_EARLIEST, Math.min(SPARK_LATEST, operating.spark)) / COARSE) * COARSE;
  let top = yield* work(best);
  for (;;) {
    const early = best - COARSE >= SPARK_EARLIEST ? yield* work(best - COARSE) : -Infinity;
    const late = best + COARSE <= SPARK_LATEST ? yield* work(best + COARSE) : -Infinity;
    // Written so that a cycle without a number (NaN) ends the walk instead of leading it on for ever.
    if (!(early > top || late > top)) {
      if (Number.isFinite(early) && Number.isFinite(late)) best = crest(best, COARSE, early, top, late);
      break;
    }
    best += early > late ? -COARSE : COARSE;
    top = Math.max(early, late);
  }
  const middle = yield* work(best);
  best = crest(best, FINE, yield* work(best - FINE), middle, yield* work(best + FINE));

  const spark = best as CrankDegrees;
  return { spark, record: runCycle(cylinder, { ...operating, spark }, out, charge) };
}

/** mbtSearch run to its end. */
export function findMbt(cylinder: Cylinder, operating: Operating, out?: CycleRecord | null): BestSpark {
  const search = mbtSearch(cylinder, operating, out);
  for (;;) {
    const next = search.next();
    if (next.done) return next.value;
  }
}
