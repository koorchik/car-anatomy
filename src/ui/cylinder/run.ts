// What the page computes: one cylinder of an engine at the setup the visitor asks for (setup.ts), the best spark there, the
// earliest one without knock, and the cycle itself with its knock. Pure, so the tests run it in Node; the page works it in
// pieces outside the frame, and everything here that takes more than a cycle is a generator that yields between them.
//
// The air of the engine as it left the factory is the performance model's at those revs with the throttle open
// (RpmPoint.fillRatio, its boost included): it knows the waves in the pipes, the cylinder does not. That model's valves,
// turbine and cooler come with its air: the phases and the cam the engine's computer has there, the pressure the turbine
// holds in front of it, and what the cooler leaves of the charger's heat. The pressure in front of the valves that brings
// this air in is found once for some revs; over the manifold's own it holds what the waves do. From
// there on the cylinder breathes by itself: a throttle, a boost or other valves change that pressure or its valves, and the
// charge is the cylinder's own answer. Another compression or fuel meets the same manifold, as it would in the metal.

import { earlyClosingSearch } from '../../combustion/breathing.ts';
import { runCycle, type CycleSums } from '../../combustion/cycle.ts';
import type { ChargeState, Cylinder, Operating } from '../../combustion/cylinder.ts';
import { knockOf } from '../../combustion/knock.ts';
import { knockSearch, mbtSearch } from '../../combustion/mbt.ts';
import { COMPRESSOR_EXP, evaluate, T_ATM, valveClearance, type RpmPoint } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { isTurbo, type Design } from '../../designer/design.ts';
import { airPerCylinder, chargeSearch, cylinderOf } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import { systemsOf } from '../../engine/systems-spec.ts';
import { exhaustBarFor } from '../../engine/torque-ripple.ts';
import { liveTiming, restingState, shiftAtLoad } from '../../engine/valve-control.ts';
import { BarAbsolute, type BarGauge, CrankDegrees, type CrankRpm, type Joules, type KelvinAbsolute, type Kilograms, type Millimetres, mmToM, type Pascals } from '../../shared/units.ts';
import type { PageCycle, PageRun } from './kind.ts';
import { chargeTemperature, clampSetup, clampSpark, evaporationOf, pageRpm, petrolOf, PETROLS, samePoint, SPARK_FROM, SPARK_TO, type CylinderSetup, type LiftKey, type ValveKey } from './setup.ts';
import { oneOf } from '../../shared/parse.ts';

/** The outside's air, absolute bar. */
export const OUTSIDE = 1.013;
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
  /** Its turbine holds in the exhaust. */
  back: BarGauge;
  /** Its air behind the cooler. */
  air: KelvinAbsolute;
}

const VALVES = ['exhaustOpens', 'exhaustCloses', 'intakeOpens', 'intakeCloses', 'exhaustLift', 'intakeLift'] as const satisfies ReadonlyArray<ValveKey | LiftKey>;
/** The engine's own valves at some revs and throttle. */
interface Gear {
  cylinder: Cylinder;
  /** The same as the sliders have it. */
  valves: Pick<CylinderSetup, ValveKey | LiftKey>;
}

/** Valves that stay off the piston: open for a degree at firing TDC, far from the overlap. */
const SHUT = {
  intake: { intakeOpen: CrankDegrees(0), intakeClose: CrankDegrees(1) },
  exhaust: { exhaustOpen: CrankDegrees(0), exhaustClose: CrankDegrees(1) },
} as const;

type Breath = Pick<RpmPoint, 'rpm' | 'fillRatio' | 'boostBar' | 'backpressureBar' | 'chargeAirK' | 'intakeShift' | 'exhaustShift'>;

/** The valves of a cylinder in the words of a setup. */
const valvesOf = ({ intake, exhaust }: Cylinder): Gear['valves'] => ({
  exhaustOpens: exhaust.opens,
  exhaustCloses: exhaust.closes,
  intakeOpens: intake.opens,
  intakeCloses: intake.closes,
  exhaustLift: (exhaust.lift * 1e3) as Millimetres,
  intakeLift: (intake.lift * 1e3) as Millimetres,
});

export class CylinderRun implements PageRun<CylinderSetup> {
  readonly engine: Engine;
  /** The cylinder and its valves at rest: the phasers parked, the main cam. */
  readonly own: Cylinder;
  /** As the engine left the factory: what the page opens with. Once prepared, with the valves its computer has at these revs. */
  factory: CylinderSetup;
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
  /** The same of an engine whose main cam does all the work. */
  private phases: ReadonlyArray<Breath> | null = null;
  private readonly manifolds = new Map<CrankRpm, Manifold>();
  private readonly gears = new Map<string, Gear>();
  private from: ChargeState | null = null;
  /** Setups searched lately, for the way back to one of them. */
  private readonly found: Array<{ setup: CylinderSetup; sparks: Sparks; from: ChargeState }> = [];

  constructor(engine: Engine, design: Design = designFromSpec(engine.spec)) {
    this.engine = engine;
    this.own = cylinderOf(engine);
    this.design = design;
    const { fuel, lambda } = this.design;
    this.factory = clampSetup(
      {
        rpm: pageRpm(engine), compression: this.own.compression, lambda, fuel: oneOf(PETROLS, fuel) ?? 'ai95', direct: this.design.directInjection, prechamber: false, spark: 'best', throttle: 1, boost: null,
        ...valvesOf(this.own),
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
   * The engine's own valves at some revs and throttle, as its computer has the phasers there; as they rest while the page
   * has not worked the engine out yet. A second, short cam stays out: the makers count its opening from a millimetre of lift
   * and the core from the seat, so on this cam the cylinder would never empty.
   */
  gearAt({ rpm, throttle }: Pick<CylinderSetup, 'rpm' | 'throttle'>): Gear {
    const key = `${rpm} ${throttle}`;
    const known = this.gears.get(key);
    if (known) return known;
    const { engine, phases } = this;
    const { vvt } = engine.spec;
    const shift = (part: CrankDegrees, full: 'intakeShift' | 'exhaustShift'): CrankDegrees => shiftAtLoad(part, CrankDegrees(atRevs(phases!, rpm, full)), throttle);
    const state = vvt && phases && { ...restingState(), intakeShift: shift(vvt.partIntake, 'intakeShift'), exhaustShift: shift(vvt.partExhaust, 'exhaustShift'), highCam: true };
    const cylinder = state ? cylinderOf(engine, liveTiming(engine.timing, vvt, state)) : this.own;
    const gear: Gear = { cylinder, valves: this.offered(cylinder) };
    if (phases) this.gears.set(key, gear);
    return gear;
  }

  /** The engine's valves with its phasers parked, as the sliders have them. */
  get resting(): Gear['valves'] {
    return this.offered(this.own);
  }

  /** The valves of a cylinder on the steps of the sliders. */
  private offered(cylinder: Cylinder): Gear['valves'] {
    const { exhaustOpens, exhaustCloses, intakeOpens, intakeCloses, exhaustLift, intakeLift } = clampSetup({ ...this.factory, ...valvesOf(cylinder) }, this.engine);
    return { exhaustOpens, exhaustCloses, intakeOpens, intakeCloses, exhaustLift, intakeLift };
  }

  /** The setup at other revs or another throttle: valves the visitor has not touched go where the engine's computer has them there. */
  drivenAt(setup: CylinderSetup, at: Partial<Pick<CylinderSetup, 'rpm' | 'throttle'>>): CylinderSetup {
    return this.moved({ ...setup, ...at }, this.gearAt(setup).valves);
  }

  /** With the engine's own valves of its revs and throttle in place of those that are still `were`. */
  private moved(setup: CylinderSetup, were: Gear['valves']): CylinderSetup {
    const own = this.gearAt(setup).valves;
    const out = { ...setup };
    for (const key of VALVES) if (setup[key] === were[key]) Object.assign(out, { [key]: own[key] });
    return out;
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
    return Math.max(0, Math.min(0, clear(factory), clear({ ...factory, ...this.gearAt(setup).valves })) - clear(setup));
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
    yield* this.ready(this.factory);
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
    const kept = clampSetup(yield* this.ready(asked), this.engine);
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

  /** The performance model's points, once: the factory setup and the one asked for get the valves the engine has at their revs. */
  private *ready(asked: CylinderSetup): Generator<void, CylinderSetup, void> {
    if (this.phases) return asked;
    const { factory } = this;
    this.points = evaluate(this.design).points;
    yield;
    this.phases = this.points;
    if (this.design.camSwitch !== 'none') {
      this.phases = evaluate({ ...this.design, camSwitch: 'none' }).points;
      yield;
    }
    this.factory = this.moved(factory, factory);
    this.setup = this.moved(this.setup, factory);
    return this.moved(asked, factory);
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
    const setup = clampSetup(yield* this.ready(wide), this.engine);
    // With the throttled charge's spark: it decides how warm the gas left over is, and so how much air has room.
    const point = { ...(yield* this.point(setup)), spark: cycle.record.operating.spark };
    return yield* earlyClosingSearch(this.cylinder(setup), point, cycle.record.sums.air);
  }

  share(cycle: CylinderCycle | null): number | null {
    return shareOf(cycle, this.opened);
  }

  private *settled(asked: CylinderSetup): Generator<void, { cycle: CylinderCycle; sparks: Sparks }, void> {
    const setup = clampSetup(yield* this.ready(asked), this.engine);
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
    const { factory } = this;
    const { cylinder: own, valves } = this.gearAt(setup);
    const same = VALVES.every((key) => setup[key] === valves[key]);
    if (same && setup.compression === factory.compression) return own;
    const turn = (key: 'exhaustOpens' | 'exhaustCloses' | 'intakeOpens' | 'intakeCloses', is: CrankDegrees): CrankDegrees => (setup[key] === valves[key] ? is : setup[key]);
    const lift = (key: 'exhaustLift' | 'intakeLift', is: Cylinder['bore']): Cylinder['bore'] => (setup[key] === valves[key] ? is : mmToM(setup[key]));
    return {
      ...own,
      compression: setup.compression === factory.compression ? own.compression : setup.compression,
      exhaust: { ...own.exhaust, opens: turn('exhaustOpens', own.exhaust.opens), closes: turn('exhaustCloses', own.exhaust.closes), lift: lift('exhaustLift', own.exhaust.lift) },
      intake: { ...own.intake, opens: turn('intakeOpens', own.intake.opens), closes: turn('intakeCloses', own.intake.closes), lift: lift('intakeLift', own.intake.lift) },
    };
  }

  /**
   * The exhaust stands a little over the outside. The engine's own turbine holds it where the performance model has it, and
   * follows the pressure it is asked to give; one the visitor adds holds it at what it presses in.
   */
  private operating(setup: CylinderSetup, intakePressure: Pascals, open: Omit<Manifold, 'inlet'>): Operating {
    const { rpm, lambda, fuel, throttle, direct, prechamber } = setup;
    const boost = setup.boost ?? open.boost;
    const pressed = (OUTSIDE + boost) / (OUTSIDE + open.boost);
    const turbine = this.turbocharged || (!this.boosted && boost > 0);
    const held = this.turbocharged ? (OUTSIDE + open.back) * pressed : OUTSIDE + boost;
    const exhaustPressure = (exhaustBarFor(BarAbsolute(throttle * held), turbine) * 1e5) as Pascals;
    // The heat of a compression goes with its pressure ratio; the cooler takes the same share of it.
    const heating = (bar: number): number => (1 + bar / OUTSIDE) ** COMPRESSOR_EXP - 1;
    const air = open.boost > 0 ? T_ATM + ((open.air - T_ATM) * heating(boost)) / heating(open.boost) : T_ATM;
    return { speed: rpm, intakePressure, intakeTemperature: chargeTemperature(fuel, air), exhaustPressure, lambda, spark: FIRST_SPARK, fuel: petrolOf(fuel), evaporation: direct ? evaporationOf(fuel) : undefined, prechamber };
  }

  /** The operating point but for its spark; the first at some revs finds the pressure in front of the valves there. */
  private *point(setup: CylinderSetup): Generator<void, Operating, void> {
    const { engine, factory, manifolds } = this;
    let open = manifolds.get(setup.rpm);
    if (!open) {
      const of = (key: 'fillRatio' | 'boostBar' | 'backpressureBar' | 'chargeAirK'): number => atRevs(this.points!, setup.rpm, key);
      const fill = of('fillRatio');
      const own = { boost: Math.max(0, of('boostBar')) as BarGauge, back: of('backpressureBar') as BarGauge, air: of('chargeAirK') as KelvinAbsolute };
      const trial = this.operating({ ...factory, rpm: setup.rpm }, (1.05e5 * Math.max(0.5, fill)) as Pascals, own);
      const inlet = (yield* chargeSearch(this.gearAt({ rpm: setup.rpm, throttle: factory.throttle }).cylinder, trial, airPerCylinder(engine, fill))).intakePressure;
      open = { inlet, ...own };
      manifolds.set(setup.rpm, open);
    }
    return this.operating(setup, this.inletAt(setup)!, open);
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
