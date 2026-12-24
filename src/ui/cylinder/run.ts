// What the page computes: one cylinder of an engine at the setup the visitor asks for (setup.ts), the best spark there, the
// earliest one without knock, and the cycle itself with its knock. Pure, so the tests run it in Node; the page works it in
// pieces outside the frame, and everything here that takes more than a cycle is a generator that yields between them.
//
// The air of the engine as it left the factory is the performance model's at those revs with the throttle open
// (RpmPoint.fillRatio, its boost included): it knows the waves in the pipes, the cylinder does not. The pressure in front of
// the valves that brings this air in is found once for some revs; over the manifold's own it holds what the waves do. From
// there on the cylinder breathes by itself: a throttle, a boost or other valves change that pressure or its valves, and the
// charge is the cylinder's own answer. Another compression or fuel meets the same manifold, as it would in the metal.

import { earlyClosingSearch } from '../../combustion/breathing.ts';
import { runCycle, type CycleSums } from '../../combustion/cycle.ts';
import type { ChargeState, Cylinder, Operating } from '../../combustion/cylinder.ts';
import { knockOf } from '../../combustion/knock.ts';
import { knockSearch, mbtSearch } from '../../combustion/mbt.ts';
import { evaluate, valveClearance } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/presets.ts';
import { isTurbo, type Design } from '../../designer/design.ts';
import { airPerCylinder, chargeSearch, cylinderOf } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import { systemsOf } from '../../engine/systems-spec.ts';
import { exhaustBarFor } from '../../engine/torque-ripple.ts';
import { mmToM, type BarGauge, type CrankDegrees, type CrankRpm, type Joules, type Kilograms, type Millimetres, type Pascals } from '../../shared/units.ts';
import type { PageCycle, PageRun } from './kind.ts';
import { chargeTemperature, clampSetup, clampSpark, evaporationOf, pageRpm, petrolOf, PETROLS, samePoint, SPARK_FROM, SPARK_TO, type CylinderSetup, type PetrolId } from './setup.ts';

/** The outside's air, absolute bar. */
const OUTSIDE = 1.013;
/** With less in front of the valves the charge is mostly old gas, and the flame dies. */
const LEAST_INLET = 0.25e5 as Pascals;
/** Where the search for the best spark starts, and what is shown until it is over. */
const FIRST_SPARK = -25 as CrankDegrees;

/**
 * Less of the fuel's heat than this is a charge that never lit, though a charger's pressure may still push the piston a
 * little: to be a per cent of that says nothing. A designer's engine may be so.
 */
const LEAST_EFFICIENCY = 0.05;

/** The work of a cycle over the one its page opened with; null while there is none, or where that one did not work. */
export const shareOf = (cycle: PageCycle | null, opened: CycleSums | null): number | null =>
  cycle && opened && opened.efficiency > LEAST_EFFICIENCY ? cycle.record.sums.netWork / opened.netWork : null;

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

/** What stands in front of the engine's own valves with the throttle open, at some revs. */
interface Manifold {
  /** That brings in the performance model's air. */
  inlet: Pascals;
  /** Of the engine's own charger. */
  boost: BarGauge;
}

/** Valves that stay off the piston: open for a degree at firing TDC, far from the overlap. */
const SHUT = { intake: { intakeOpen: 0, intakeClose: 1 }, exhaust: { exhaustOpen: 0, exhaustClose: 1 } } as const;

type Breath = { rpm: number; fillRatio: number; boostBar: number };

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
  /** Of the pale cycle, where a demonstration has set the two side by side. */
  sparksBefore: Sparks | null = null;
  /** The work of a cycle as the page opens: its 100 %, and the spark of the most work there. */
  factoryWork: Joules | null = null;
  private opened: CycleSums | null = null;
  /** And its air. */
  factoryAir: Kilograms | null = null;
  anchor: CrankDegrees = FIRST_SPARK;
  /** When the intake shuts to take the throttled air without the throttle: found by the demonstration that needs it. */
  earlyClosing: CrankDegrees | null = null;
  private readonly design: Design;
  private points: ReadonlyArray<Breath> | null = null;
  private readonly manifolds = new Map<CrankRpm, Manifold>();
  private from: ChargeState | null = null;
  /** Setups searched lately, for the way back to one of them. */
  private readonly found: Array<{ setup: CylinderSetup; sparks: Sparks; from: ChargeState }> = [];

  constructor(engine: Engine, design: Design = designFromSpec(engine.spec)) {
    this.engine = engine;
    this.own = cylinderOf(engine);
    this.design = design;
    const { fuel, lambda } = this.design;
    const { intake, exhaust } = this.own;
    const mm = (metres: number): Millimetres => (metres * 1e3) as Millimetres;
    this.factory = clampSetup(
      {
        rpm: pageRpm(engine), compression: this.own.compression, lambda, fuel: PETROLS.includes(fuel as PetrolId) ? (fuel as PetrolId) : 'ai95', direct: this.design.directInjection, prechamber: false, spark: 'best', throttle: 1, boost: null,
        exhaustOpens: exhaust.opens, exhaustCloses: exhaust.closes, intakeOpens: intake.opens, intakeCloses: intake.closes, exhaustLift: mm(exhaust.lift), intakeLift: mm(intake.lift),
      },
      engine,
    );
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

  /** A turbine drives the charger, not the crank. */
  get turbocharged(): boolean {
    return isTurbo(this.design);
  }

  /** Its fuel comes with the air from a carburettor, not out of an injector. */
  get carburettor(): boolean {
    return systemsOf(this.engine.spec).fuelSystem === 'carburettor';
  }

  /** The pressure in front of the valves at a setup, or null while the page has not been at those revs. */
  inletAt({ rpm, throttle, boost }: CylinderSetup): Pascals | null {
    const open = this.manifolds.get(rpm);
    if (!open) return null;
    const pressed = (OUTSIDE + (boost ?? open.boost)) / (OUTSIDE + open.boost);
    return Math.max(LEAST_INLET, open.inlet * pressed * throttle) as Pascals;
  }

  /** The boost of a setup, the engine's own where the visitor has not set another. */
  boostAt({ rpm, boost }: CylinderSetup): BarGauge {
    return boost ?? this.manifolds.get(rpm)?.boost ?? (0 as BarGauge);
  }

  /**
   * How far a valve would go into the piston at the overlap, mm, by the designer's own measure; 0 where it clears it. The
   * factory's own reliefs in the crown are not known here, so only what goes past the engine's own events counts.
   */
  valveHit(setup: CylinderSetup): number {
    const { design, factory } = this;
    // The designer has one lift for both sides, so each is measured with the other one shut.
    const clear = (s: CylinderSetup): number => {
      const { compression } = s;
      const exhaust = valveClearance({ ...design, compression, lift: s.exhaustLift }, { exhaustOpen: s.exhaustOpens, exhaustClose: s.exhaustCloses, ...SHUT.intake });
      return Math.min(exhaust, valveClearance({ ...design, compression, lift: s.intakeLift }, { ...SHUT.exhaust, intakeOpen: s.intakeOpens, intakeClose: s.intakeCloses }));
    };
    return Math.max(0, Math.min(0, clear(factory)) - clear(setup));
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
    this.opened = this.shown!.record.sums;
    this.factoryWork = this.opened.netWork;
    this.factoryAir = this.shown!.record.sums.air;
    this.anchor = this.sparks!.most;
  }

  /**
   * Another setup: at once a cycle with the last spark that fits, then the sparks if the point moved, then the cycle with
   * its own. `fresh` begins a new move of the visitor's: what was on show until then stays as the cycle before.
   */
  *change(asked: CylinderSetup, fresh: boolean): Generator<void, void, void> {
    const kept = clampSetup(asked, this.engine);
    // An engine without a charger is back to its own where the slider says none.
    const setup = kept.boost === 0 && !this.boosted ? { ...kept, boost: null } : kept;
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
    const before = against ? yield* this.settled(against) : null;
    const { cycle, sparks } = yield* this.settled(asked);
    this.setup = cycle.setup;
    this.before = before?.cycle ?? null;
    this.sparksBefore = before?.sparks ?? null;
    this.shown = cycle;
    this.sparks = sparks;
  }

  /** When the intake valves of `wide` have to shut to take no more air than `narrow` does behind its throttle. */
  *sameAir(wide: CylinderSetup, narrow: CylinderSetup): Generator<void, CrankDegrees, void> {
    const { cycle } = yield* this.settled(narrow);
    const setup = clampSetup(wide, this.engine);
    // With the throttled charge's spark: it decides how warm the gas left over is, and so how much air has room.
    const point = { ...(yield* this.point(setup)), spark: cycle.record.operating.spark };
    return yield* earlyClosingSearch(this.cylinder(setup), point, cycle.record.sums.air);
  }

  share(cycle: CylinderCycle | null): number | null {
    return shareOf(cycle, this.opened);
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

  /** The engine's own cylinder with what the visitor changed: the sliders round, so an untouched value stays the engine's. */
  private cylinder(setup: CylinderSetup): Cylinder {
    const { own, factory } = this;
    const same = (['exhaustOpens', 'exhaustCloses', 'intakeOpens', 'intakeCloses', 'exhaustLift', 'intakeLift'] as const).every((key) => setup[key] === factory[key]);
    if (same && setup.compression === factory.compression) return own;
    const turn = (key: 'exhaustOpens' | 'exhaustCloses' | 'intakeOpens' | 'intakeCloses', is: CrankDegrees): CrankDegrees => (setup[key] === factory[key] ? is : setup[key]);
    const lift = (key: 'exhaustLift' | 'intakeLift', is: Cylinder['bore']): Cylinder['bore'] => (setup[key] === factory[key] ? is : mmToM(setup[key]));
    return {
      ...own,
      compression: setup.compression === factory.compression ? own.compression : setup.compression,
      exhaust: { ...own.exhaust, opens: turn('exhaustOpens', own.exhaust.opens), closes: turn('exhaustCloses', own.exhaust.closes), lift: lift('exhaustLift', own.exhaust.lift) },
      intake: { ...own.intake, opens: turn('intakeOpens', own.intake.opens), closes: turn('intakeCloses', own.intake.closes), lift: lift('intakeLift', own.intake.lift) },
    };
  }

  /** The exhaust stands a little over the outside; a turbine holds it at what it presses in, and so does one the visitor adds. */
  private operating(setup: CylinderSetup, intakePressure: Pascals, boost: BarGauge): Operating {
    const { rpm, lambda, fuel, throttle, direct, prechamber } = setup;
    const turbine = this.turbocharged || (!this.boosted && boost > 0);
    const exhaustPressure = (exhaustBarFor(throttle * (OUTSIDE + boost), turbine) * 1e5) as Pascals;
    return { speed: rpm, intakePressure, intakeTemperature: chargeTemperature(fuel), exhaustPressure, lambda, spark: FIRST_SPARK, fuel: petrolOf(fuel), evaporation: direct ? evaporationOf(fuel) : undefined, prechamber };
  }

  /** The operating point but for its spark; the first at some revs finds the pressure in front of the valves there. */
  private *point(setup: CylinderSetup): Generator<void, Operating, void> {
    const { engine, factory, manifolds } = this;
    if (!manifolds.has(setup.rpm)) {
      if (!this.points) {
        this.points = evaluate(this.design).points;
        yield;
      }
      const fill = atRevs(this.points, setup.rpm, 'fillRatio');
      const boost = Math.max(0, atRevs(this.points, setup.rpm, 'boostBar')) as BarGauge;
      const open = this.operating({ ...factory, rpm: setup.rpm }, (1.05e5 * Math.max(0.5, fill)) as Pascals, boost);
      const inlet = (yield* chargeSearch(this.own, open, airPerCylinder(engine, fill))).intakePressure;
      manifolds.set(setup.rpm, { inlet, boost });
    }
    return this.operating(setup, this.inletAt(setup)!, this.boostAt(setup));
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

/** A figure at some revs, on a straight line between the model's points. */
export function atRevs<K extends string>(points: ReadonlyArray<{ rpm: number } & Record<K, number>>, rpm: number, of: K): number {
  const next = points.findIndex((p) => p.rpm >= rpm);
  if (next <= 0) return points[next < 0 ? points.length - 1 : 0]![of];
  const a = points[next - 1]!;
  const b = points[next]!;
  return a[of] + ((b[of] - a[of]) * (rpm - a.rpm)) / (b.rpm - a.rpm);
}

/** Runs a piece of the page's work to its end: for the tests. */
export function finish(work: Generator<void, unknown, void>): void {
  while (!work.next().done);
}
