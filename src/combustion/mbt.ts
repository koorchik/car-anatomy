// The best spark: the one that gives the most work over the whole cycle (MBT, minimum advance for best torque). And the
// earliest one the end gas stands: between the two an engine's computer picks the later.

import type { CrankDegrees } from '../shared/units.ts';
import { newRecord, runCycle, simulate, type CycleRecord } from './cycle.ts';
import { SPARK_EARLIEST, type ChargeState, type Cylinder, type Operating } from './cylinder.ts';
import { knockOf } from './knock.ts';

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

/** How early the search for the knock limit looks unless told otherwise, and how near it comes, degrees. */
const LIMIT_EARLIEST = -60 as CrankDegrees;
/** @source combustion/numerics */
const LIMIT_WITHIN = 0.25;

/**
 * The earliest spark without knock, within a quarter of a degree and on the quiet side of it: null where even a spark at
 * `earliest` does not knock, the latest spark tried (40) where everything does. It starts from operating.spark, so the best
 * spark or the last limit makes it short; `from` is the settled charge, as BestSpark.record.sums.next has it. Yields after
 * every cycle, as mbtSearch does.
 */
export function* knockSearch(cylinder: Cylinder, operating: Operating, from?: ChargeState | null, earliest: CrankDegrees = LIMIT_EARLIEST): Generator<void, CrankDegrees | null, void> {
  const trial: Operating = { ...operating, step: TRIAL_STEP };
  const scratch = newRecord(cylinder, trial);
  let charge: ChargeState | null = operating.trapped ?? from ?? null;
  for (let i = charge ? SETTLING : 0; i < SETTLING; i++) {
    charge = simulate(cylinder, trial, scratch, charge, 1).sums.next;
    yield;
  }
  const knocks = (spark: number): boolean => knockOf(simulate(cylinder, { ...trial, spark: spark as CrankDegrees }, scratch, charge, 1)) !== null;

  // Walk to a pair of sparks with the limit between them, then halve the way.
  let quiet = Math.min(SPARK_LATEST, Math.max(earliest, operating.spark as number));
  let loud = quiet;
  if (knocks(quiet)) {
    yield;
    for (;;) {
      if (quiet >= SPARK_LATEST) return SPARK_LATEST as CrankDegrees;
      loud = quiet;
      quiet = Math.min(SPARK_LATEST, quiet + COARSE);
      const still = knocks(quiet);
      yield;
      if (!still) break;
    }
  } else {
    yield;
    for (;;) {
      if (loud <= earliest) return null;
      quiet = loud;
      loud = Math.max(earliest, loud - COARSE);
      const now = knocks(loud);
      yield;
      if (now) break;
    }
  }
  while (quiet - loud > LIMIT_WITHIN) {
    const middle = (quiet + loud) / 2;
    if (knocks(middle)) loud = middle;
    else quiet = middle;
    yield;
  }
  return quiet as CrankDegrees;
}

/** knockSearch run to its end. */
export function knockLimitedSpark(cylinder: Cylinder, operating: Operating, from?: ChargeState | null): CrankDegrees | null {
  const search = knockSearch(cylinder, operating, from);
  for (;;) {
    const next = search.next();
    if (next.done) return next.value;
  }
}

export interface KnockLimit {
  /** The best spark's cycle, and how much later the first one without knock comes: 0 where the best does not knock. */
  best: CycleRecord;
  retard: CrankDegrees;
  record: CycleRecord;
}

/** What knock costs the best spark with petrol of this octane number; null when no spark is free of it. */
export function knockLimit(cylinder: Cylinder, operating: Operating, octane: number): KnockLimit | null {
  const burning: Operating = { ...operating, fuel: { ...operating.fuel, octane } };
  const { spark, record: best } = findMbt(cylinder, burning);
  if (!knockOf(best)) return { best, retard: 0 as CrankDegrees, record: best };
  const limit = knockLimitedSpark(cylinder, { ...burning, spark }, best.sums.next);
  if (limit === null || limit <= spark) return { best, retard: 0 as CrankDegrees, record: best };
  if (limit >= SPARK_LATEST) return null;
  return { best, retard: (limit - spark) as CrankDegrees, record: runCycle(cylinder, { ...burning, spark: limit }) };
}
