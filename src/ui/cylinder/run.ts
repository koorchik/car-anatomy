// What the page computes: one cylinder of an engine at one operating point, its best spark, and the cycle for the spark
// the visitor sets. Pure, so the tests run it in Node; the page works it in pieces outside the frame.
//
// The point is full throttle at middling revs: there the flame has its hardest work and the spark matters most. The air
// is the performance model's for that engine at those revs (RpmPoint.fillRatio), so a boosted engine is boosted here too.

import { newRecord, runCycle, type CycleRecord } from '../../combustion/cycle.ts';
import type { ChargeState, Cylinder, Operating } from '../../combustion/cylinder.ts';
import { mbtSearch } from '../../combustion/mbt.ts';
import { PETROL } from '../../combustion/reference.ts';
import { evaluate } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/presets.ts';
import { airPerCylinder, chargedWith, cylinderOf } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { CrankRpm, Degrees, Joules, Kelvin, Pascals } from '../../shared/units.ts';

/** The spark's slider, whole degrees from firing TDC. */
export const SPARK_FROM = -60;
export const SPARK_TO = 10;

/** The page's revs, kept inside what the engine turns. */
const PAGE_RPM = 3000;
/** Under the bonnet the air comes in warmer than outside [estimate]; the exhaust stands a little over it. */
const INTAKE_AIR = 312 as Kelvin;
const EXHAUST = 1.05e5 as Pascals;
/** Where the search for the best spark starts, and what is shown until it is over. */
const FIRST_SPARK = -25 as Degrees;

export const pageRpm = (engine: Engine): CrankRpm =>
  Math.round(Math.min(engine.spec.redlineRpm * 0.7, Math.max(engine.spec.idleRpm * 1.5, PAGE_RPM)) / 100) * 100 as CrankRpm;

/** Kept on the slider. */
export const clampSpark = (spark: number): Degrees => Math.min(SPARK_TO, Math.max(SPARK_FROM, Math.round(spark))) as Degrees;

export class CylinderRun {
  readonly engine: Engine;
  readonly cylinder: Cylinder;
  readonly rpm: CrankRpm;
  /** Set once the charge has been found (prepare). */
  operating: Operating | null = null;
  /** The cycle on show, and the one before the visitor's last move of the slider. */
  shown: CycleRecord | null = null;
  before: CycleRecord | null = null;
  /** The spark on the slider. */
  spark: Degrees = FIRST_SPARK;
  /** The spark that gives the most work, a whole degree, and the work it gives; null until it has been found. */
  best: { spark: Degrees; work: Joules } | null = null;
  private from: ChargeState | null = null;
  private touched = false;

  constructor(engine: Engine) {
    this.engine = engine;
    this.cylinder = cylinderOf(engine);
    this.rpm = pageRpm(engine);
  }

  /** The work before the page has everything, a cycle or so between yields: the charge, a first cycle, the best spark. */
  *prepare(): Generator<void, void, void> {
    const { engine, cylinder, rpm } = this;
    const design = designFromSpec(engine.spec);
    const { points } = evaluate(design);
    const point = points.reduce((near, p) => (Math.abs(p.rpm - rpm) < Math.abs(near.rpm - rpm) ? p : near));
    yield;
    const open: Operating = {
      speed: rpm,
      intakePressure: (1.05e5 * Math.max(0.5, point.fillRatio)) as Pascals,
      intakeTemperature: INTAKE_AIR,
      exhaustPressure: EXHAUST,
      lambda: design.lambda,
      spark: FIRST_SPARK,
      fuel: PETROL,
    };
    this.operating = chargedWith(cylinder, open, airPerCylinder(engine, point.fillRatio));
    yield;
    this.compute(this.spark);
    yield;
    const search = mbtSearch(cylinder, this.operating);
    let step = search.next();
    while (!step.done) {
      yield;
      step = search.next();
    }
    const spark = clampSpark(step.value.spark);
    // The slider has whole degrees: the best of them is run itself, so that its share of the best work is 100 %.
    const record = runCycle(cylinder, { ...this.operating, spark }, step.value.record, step.value.record.sums.next);
    this.best = { spark, work: record.sums.netWork };
    if (!this.touched) {
      this.spark = spark;
      this.shown = record;
      this.from = record.sums.next;
    }
  }

  /**
   * The cycle for this spark. `fresh` begins a new move of the slider: what was on show until then stays as the cycle
   * before. The next runs of the same move only change the one on show.
   */
  setSpark(spark: Degrees, fresh: boolean): void {
    this.touched = true;
    this.spark = spark;
    if (!this.operating) return;
    if (fresh && this.shown) {
      const kept = this.before;
      this.before = this.shown;
      this.shown = kept;
    }
    this.compute(spark);
  }

  /** Its work over the best spark's, or null while that is not known. */
  get workShare(): number | null {
    return this.best && this.shown ? this.shown.sums.netWork / this.best.work : null;
  }

  private compute(spark: Degrees): void {
    const operating: Operating = { ...this.operating!, spark };
    const into = this.shown ?? newRecord(this.cylinder, operating);
    // Started from the last cycle's end the charge settles in two or three cycles, not in eight.
    this.shown = runCycle(this.cylinder, operating, into, this.from);
    this.from = this.shown.sums.next;
  }
}
