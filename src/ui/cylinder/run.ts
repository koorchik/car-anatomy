// What the page computes: one cylinder of an engine at the setup the visitor asks for (setup.ts), the best spark there, the
// earliest one without knock, and the cycle itself with its knock. Pure, so the tests run it in Node; the page works it in
// pieces outside the frame, and everything here that takes more than a cycle is a generator that yields between them.
//
// The throttle is open. The air is the performance model's for that engine at those revs (RpmPoint.fillRatio), so a boosted
// engine is boosted here too. The inlet pressure that brings it in is found with the engine as it left the factory and then
// stays: another compression or fuel meets the same manifold, as it would in the metal.

import { runCycle } from '../../combustion/cycle.ts';
import type { ChargeState, Cylinder, Operating } from '../../combustion/cylinder.ts';
import { knockOf } from '../../combustion/knock.ts';
import { knockSearch, mbtSearch } from '../../combustion/mbt.ts';
import { evaluate } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/presets.ts';
import type { Design } from '../../designer/design.ts';
import { airPerCylinder, chargeSearch, cylinderOf } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { CrankDegrees, CrankRpm, Joules, Pascals } from '../../shared/units.ts';
import type { PageCycle, PageRun } from './kind.ts';
import { chargeTemperature, clampSetup, clampSpark, pageRpm, petrolOf, PETROLS, SPARK_FROM, SPARK_TO, type CylinderSetup, type PetrolId } from './setup.ts';

/** The exhaust stands a little over the outside. */
const EXHAUST = 1.05e5 as Pascals;
/** Where the search for the best spark starts, and what is shown until it is over. */
const FIRST_SPARK = -25 as CrankDegrees;

export type CylinderCycle = PageCycle<CylinderSetup>;

/** The two sparks that depend on everything but the spark. */
export interface Sparks {
  /** Of the most work, knock or not. */
  most: CrankDegrees;
  /** The earliest without knock; null when none knocks. */
  limit: CrankDegrees | null;
  /**
   * The earliest that knocks, for the red band before the limit. Mostly the earliest there is, but a charge lit far too
   * early may burn out before the piston squeezes its rest.
   */
  loud: CrankDegrees | null;
  /** Every spark the page has knocks: `limit` is only the latest of them. */
  hopeless: boolean;
  /** Of the most work without knock: the later of the two. */
  best: CrankDegrees;
}

const samePoint = (a: CylinderSetup, b: CylinderSetup): boolean => a.rpm === b.rpm && a.compression === b.compression && a.lambda === b.lambda && a.fuel === b.fuel;

export class CylinderRun implements PageRun<CylinderSetup> {
  readonly engine: Engine;
  /** As the engine left the factory: what the page opens with, once prepared. */
  readonly own: Cylinder;
  readonly factory: CylinderSetup;
  /** What the visitor asks for. */
  setup: CylinderSetup;
  /** The cycle on show, and the one before the visitor's last move. */
  shown: CylinderCycle | null = null;
  before: CylinderCycle | null = null;
  /** For the setup on show; null while it is being found. */
  sparks: Sparks | null = null;
  /** The work of a cycle as the page opens: its 100 %, and the spark of the most work there. */
  factoryWork: Joules | null = null;
  anchor: CrankDegrees = FIRST_SPARK;
  private readonly design: Design;
  private points: ReadonlyArray<{ rpm: number; fillRatio: number }> | null = null;
  private readonly pressures = new Map<CrankRpm, Pascals>();
  private from: ChargeState | null = null;
  /** Setups searched lately, for the way back to one of them. */
  private readonly found: Array<{ setup: CylinderSetup; sparks: Sparks; from: ChargeState }> = [];

  constructor(engine: Engine) {
    this.engine = engine;
    this.own = cylinderOf(engine);
    this.design = designFromSpec(engine.spec);
    const { fuel, lambda } = this.design;
    this.factory = clampSetup({ rpm: pageRpm(engine), compression: this.own.compression, lambda, fuel: PETROLS.includes(fuel as PetrolId) ? (fuel as PetrolId) : 'ai95', spark: 'best' }, engine);
    this.setup = this.factory;
  }

  /** The cycle on show is the last spark's still: the page is looking for this setup's own. */
  get searching(): boolean {
    return typeof this.setup.spark !== 'number' && this.sparks === null;
  }

  /** A charger presses the air in: the charge stands less compression before it knocks. */
  get boosted(): boolean {
    return this.design.charger !== 'none';
  }

  /** As the page opens: nothing to put back. */
  get isFactory(): boolean {
    return samePoint(this.setup, this.factory) && this.setup.spark === this.factory.spark;
  }

  /** The spark of the cycle on show. */
  get spark(): CrankDegrees {
    return this.shown?.record.operating.spark ?? FIRST_SPARK;
  }

  /** The work before the page has everything: the charge, a first cycle, the sparks. */
  *prepare(): Generator<void, void, void> {
    yield* this.change(this.factory, false);
    this.factoryWork = this.shown!.record.sums.netWork;
    this.anchor = this.sparks!.most;
  }

  /**
   * Another setup: at once a cycle with the last spark that fits, then the sparks if the point moved, then the cycle with
   * its own. `fresh` begins a new move of the visitor's: what was on show until then stays as the cycle before.
   */
  *change(asked: CylinderSetup, fresh: boolean): Generator<void, void, void> {
    const setup = clampSetup(asked, this.engine);
    this.setup = setup;
    this.sparks = this.known(setup);
    const point = yield* this.point(setup);
    const guess = typeof setup.spark === 'number' ? setup.spark : this.sparks ? this.sparks[setup.spark] : this.spark;
    const first = this.sparks && typeof setup.spark !== 'number' ? this.asFound(setup, point, this.sparks) : this.cycle(setup, point, guess);
    // Until the page has found its own spark, a knock of the last one says nothing of this setup.
    this.put(this.searching ? { ...first, knock: null } : first, fresh);
    if (this.sparks) return;
    yield;
    const sparks = yield* this.search(setup, point, guess);
    this.sparks = sparks;
    if (typeof setup.spark !== 'number') this.put(this.asFound(setup, point, sparks), false);
  }

  /** Two setups side by side, for a demonstration: `setup` on show and `against` as the cycle before. Both come at once. */
  *compare(asked: CylinderSetup, against: CylinderSetup | null): Generator<void, void, void> {
    const before = against ? (yield* this.settled(against)).cycle : null;
    const { cycle, sparks } = yield* this.settled(asked);
    this.setup = cycle.setup;
    this.before = before;
    this.shown = cycle;
    this.sparks = sparks;
  }

  /** The work on show over the factory's, or null while that is not known. */
  share(cycle: CylinderCycle | null): number | null {
    return cycle && this.factoryWork ? cycle.record.sums.netWork / this.factoryWork : null;
  }

  private *settled(asked: CylinderSetup): Generator<void, { cycle: CylinderCycle; sparks: Sparks }, void> {
    const setup = clampSetup(asked, this.engine);
    const point = yield* this.point(setup);
    const sparks = this.known(setup) ?? (yield* this.search(setup, point, this.spark));
    const cycle = typeof setup.spark === 'number' ? this.cycle(setup, point, setup.spark) : this.asFound(setup, point, sparks);
    yield;
    return { cycle, sparks };
  }

  /** The cycle on a spark the page chose, from the charge it was found quiet on: beside the limit another start may knock. */
  private asFound(setup: CylinderSetup, point: Operating, sparks: Sparks): CylinderCycle {
    this.from = this.found.find((f) => f.sparks === sparks)?.from ?? this.from;
    return this.cycle(setup, point, setup.spark === 'most' ? sparks.most : sparks.best);
  }

  private put(cycle: CylinderCycle, fresh: boolean): void {
    if (fresh && this.shown) this.before = this.shown;
    this.shown = cycle;
  }

  private known(setup: CylinderSetup): Sparks | null {
    return this.found.find((f) => samePoint(f.setup, setup))?.sparks ?? null;
  }

  private cylinder(setup: CylinderSetup): Cylinder {
    return setup.compression === this.own.compression ? this.own : { ...this.own, compression: setup.compression };
  }

  private operating({ rpm, lambda, fuel }: CylinderSetup, intakePressure: Pascals): Operating {
    return { speed: rpm, intakePressure, intakeTemperature: chargeTemperature(fuel), exhaustPressure: EXHAUST, lambda, spark: FIRST_SPARK, fuel: petrolOf(fuel) };
  }

  /** The operating point but for its spark; the first at some revs finds the pressure in the manifold there. */
  private *point(setup: CylinderSetup): Generator<void, Operating, void> {
    const { engine, factory } = this;
    let pressure = this.pressures.get(setup.rpm);
    if (pressure === undefined) {
      if (!this.points) {
        this.points = evaluate(this.design).points;
        yield;
      }
      const fill = fillAt(this.points, setup.rpm);
      const open = this.operating({ ...factory, rpm: setup.rpm }, (1.05e5 * Math.max(0.5, fill)) as Pascals);
      pressure = (yield* chargeSearch(this.own, open, airPerCylinder(engine, fill))).intakePressure;
      this.pressures.set(setup.rpm, pressure);
    }
    return this.operating(setup, pressure);
  }

  private *search(setup: CylinderSetup, point: Operating, near: CrankDegrees): Generator<void, Sparks, void> {
    const cylinder = this.cylinder(setup);
    const best = yield* mbtSearch(cylinder, { ...point, spark: near });
    yield;
    const most = clampSpark(best.spark);
    const bound = yield* knockSearch(cylinder, { ...point, spark: most }, best.record.sums.next, SPARK_FROM as CrankDegrees);
    let from = this.from ?? best.record.sums.next;
    let limit: CrankDegrees | null = null;
    let loud: CrankDegrees | null = null;
    let hopeless = false;
    if (bound !== null) {
      // Whole degrees on the quiet side, and quiet with the step of the cycle on show, not only with the search's.
      limit = Math.min(SPARK_TO, Math.ceil(bound)) as CrankDegrees;
      const knocks = (spark: number): boolean => this.cycle(setup, point, spark as CrankDegrees).knock !== null;
      for (;;) {
        hopeless = knocks(limit);
        yield;
        // Once more from the charge that very spark leaves: near the limit a kelvin decides.
        if (!hopeless) {
          hopeless = knocks(limit);
          yield;
        }
        if (!hopeless || limit === SPARK_TO) break;
        limit = (limit + 1) as CrankDegrees;
      }
      from = this.from ?? from;
      loud = SPARK_FROM as CrankDegrees;
      if (!hopeless && limit - 2 > SPARK_FROM && !knocks(SPARK_FROM)) {
        let quiet = SPARK_FROM;
        loud = (limit - 2) as CrankDegrees;
        while (loud - quiet > 1) {
          yield;
          const middle = Math.floor((quiet + loud) / 2) as CrankDegrees;
          if (knocks(middle)) loud = middle;
          else quiet = middle;
        }
      }
    }
    const sparks: Sparks = { most, limit, loud, hopeless, best: Math.max(most, limit ?? most) as CrankDegrees };
    this.found.unshift({ setup, sparks, from });
    this.found.length = Math.min(this.found.length, 24);
    return sparks;
  }

  private cycle(setup: CylinderSetup, point: Operating, spark: CrankDegrees): CylinderCycle {
    // Started from the last cycle's end the charge settles in two or three cycles, not in eight.
    const record = runCycle(this.cylinder(setup), { ...point, spark }, null, this.from);
    this.from = record.sums.next;
    return { setup, record, knock: knockOf(record) };
  }
}

/** The fill ratio at some revs, on a straight line between the model's points. */
export function fillAt(points: ReadonlyArray<{ rpm: number; fillRatio: number }>, rpm: number): number {
  const next = points.findIndex((p) => p.rpm >= rpm);
  if (next <= 0) return points[next < 0 ? points.length - 1 : 0]!.fillRatio;
  const a = points[next - 1]!;
  const b = points[next]!;
  return a.fillRatio + ((b.fillRatio - a.fillRatio) * (rpm - a.rpm)) / (b.rpm - a.rpm);
}

/** Runs a piece of the page's work to its end: for the tests. */
export function finish(work: Generator<void, unknown, void>): void {
  while (!work.next().done);
}
