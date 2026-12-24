// The cycles of a diesel's cylinder on the page: as run.ts works out a petrol one's, but there is no spark to look for, so
// every change is one cycle. The engine breathes as much air as the performance model gives it at those revs whatever the
// fuel: a diesel has no throttle, and λ sets only how much is injected.
//
// The head is flat and the injector in the middle, as in a direct-injection diesel; the bowl is the piston's
// (scene/cylinder/bowl.ts). The core knows only the volume of it.

import { runCycle, type CycleSums } from '../../combustion/cycle.ts';
import type { ChargeState, Cylinder, Injection, Operating } from '../../combustion/cylinder.ts';
import { DIESEL, holeOf, injectionOf } from '../../combustion/injector.ts';
import { isTurbo, type Design } from '../../designer/design.ts';
import { evaluate, type RpmPoint } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { shownSystems } from '../../designer/systems.ts';
import { airPerCylinder, chargeSearch, cylinderOf } from '../../engine/cylinder-of.ts';
import type { Engine } from '../../engine/kinematics.ts';
import { opensTwice, type FuelSystem } from '../../engine/systems-spec.ts';
import type { CrankDegrees, CrankRpm, Degrees, Joules, KgPerS, Kilograms, Metres, Pascals } from '../../shared/units.ts';
import { dieselLasts } from '../../systems/diesel-start.ts';
import { clampDiesel, DIESEL_AIR, startOf, type DieselSetup } from './diesel-setup.ts';
import type { PageCycle, PageRun } from './kind.ts';
import { atRevs, OUTSIDE, shareOf } from './run.ts';
import { pageRpm } from './setup.ts';

export type DieselCycle = PageCycle<DieselSetup>;

/** Behind the valves without a turbine. */
const EXHAUST = 1.05e5 as Pascals;

const flat = (engine: Engine): Cylinder => ({ ...cylinderOf(engine), roof: 0 as Degrees, plugOffset: 0 as Metres });

/** The fuel of a cylinder with this much air, kg. */
const fuelFor = (air: Kilograms, lambda: number): Kilograms => (air / (lambda * DIESEL.airPerFuel)) as Kilograms;

export class DieselRun implements PageRun<DieselSetup> {
  readonly engine: Engine;
  readonly own: Cylinder;
  readonly factory: DieselSetup;
  readonly design: Design;
  /** Its fuel lights in a chamber beside the cylinder (combustion/divided.ts); the picture still draws the injector in the middle. */
  readonly prechamber: boolean;
  setup: DieselSetup;
  shown: DieselCycle | null = null;
  before: DieselCycle | null = null;
  factoryWork: Joules | null = null;
  private opened: CycleSums | null = null;
  readonly searching = false;
  private points: ReadonlyArray<Pick<RpmPoint, 'rpm' | 'fillRatio' | 'backpressureBar'>> | null = null;
  readonly fuelSystem: FuelSystem;
  /** Its injectors can open twice in a cycle. */
  readonly opensTwice: boolean;
  private readonly pressures = new Map<CrankRpm, Pascals>();
  private from: ChargeState | null = null;
  /** The fuel of a full injection: the factory's at the page's revs. */
  private full = 0 as Kilograms;

  constructor(engine: Engine, design: Design = designFromSpec(engine.spec)) {
    this.engine = engine;
    this.own = flat(engine);
    this.design = design;
    this.prechamber = !this.design.directInjection;
    this.fuelSystem = shownSystems(this.design).fuelSystem;
    this.opensTwice = opensTwice(this.fuelSystem);
    this.factory = clampDiesel(
      { rpm: pageRpm(engine), compression: this.own.compression, lambda: this.design.lambda, start: 'own', pilot: this.opensTwice },
      engine,
    );
    this.setup = this.factory;
  }

  get isFactory(): boolean {
    const { setup: a, factory: b } = this;
    return a.rpm === b.rpm && a.compression === b.compression && a.lambda === b.lambda && a.start === b.start && a.pilot === b.pilot;
  }

  /** The bore of one of the nozzle's holes: what lets a full injection through in its time. */
  get hole(): Metres {
    const seconds = this.injection(this.factory, this.full, false).duration / (6 * this.factory.rpm);
    return holeOf((this.full / seconds) as KgPerS);
  }

  *prepare(): Generator<void, void, void> {
    yield* this.change(this.factory, false);
    this.opened = this.shown!.record.sums;
    this.factoryWork = this.opened.netWork;
  }

  *change(asked: DieselSetup, fresh: boolean): Generator<void, void, void> {
    this.setup = clampDiesel(asked, this.engine);
    const cycle = this.cycle(this.setup, yield* this.point(this.setup));
    if (fresh && this.shown) this.before = this.shown;
    this.shown = cycle;
  }

  *compare(asked: DieselSetup, against: DieselSetup | null): Generator<void, void, void> {
    const settled = function* (run: DieselRun, wanted: DieselSetup): Generator<void, DieselCycle, void> {
      const setup = clampDiesel(wanted, run.engine);
      const cycle = run.cycle(setup, yield* run.point(setup));
      yield;
      return cycle;
    };
    const before = against ? yield* settled(this, against) : null;
    const cycle = yield* settled(this, asked);
    this.setup = cycle.setup;
    this.before = before;
    this.shown = cycle;
  }

  share(cycle: DieselCycle | null): number | null {
    return shareOf(cycle, this.opened);
  }

  private air(rpm: CrankRpm): Kilograms {
    return airPerCylinder(this.engine, atRevs(this.points!, rpm, 'fillRatio'));
  }

  /** A turbine holds the exhaust where the performance model has it. */
  private behindValves(rpm: CrankRpm): Pascals {
    return isTurbo(this.design) ? (Math.max(EXHAUST, (OUTSIDE + atRevs(this.points!, rpm, 'backpressureBar')) * 1e5) as Pascals) : EXHAUST;
  }

  private injection(setup: DieselSetup, fuel: Kilograms, pilot: boolean): Injection {
    const revs = setup.rpm / this.engine.spec.redlineRpm;
    return injectionOf(fuel, this.full, startOf(this, setup), pilot, (share) => dieselLasts(revs, share, this.fuelSystem));
  }

  private operating(setup: DieselSetup, intakePressure: Pascals): Operating {
    return {
      speed: setup.rpm,
      intakePressure,
      intakeTemperature: DIESEL_AIR,
      exhaustPressure: this.behindValves(setup.rpm),
      lambda: setup.lambda,
      divided: this.prechamber,
      spark: 0 as CrankDegrees,
      fuel: DIESEL,
      injection: this.injection(setup, fuelFor(this.air(setup.rpm), setup.lambda), setup.pilot),
    };
  }

  /** The operating point; the first at some revs finds the pressure in the manifold there, with the engine as it left the factory. */
  private *point(setup: DieselSetup): Generator<void, Operating, void> {
    if (!this.points) {
      this.points = evaluate(this.design).points;
      this.full = fuelFor(this.air(this.factory.rpm), this.factory.lambda);
      yield;
    }
    let pressure = this.pressures.get(setup.rpm);
    if (pressure === undefined) {
      const fill = atRevs(this.points, setup.rpm, 'fillRatio');
      const open = this.operating({ ...this.factory, rpm: setup.rpm }, (1.05e5 * Math.max(0.5, fill)) as Pascals);
      pressure = (yield* chargeSearch(this.own, open, this.air(setup.rpm))).intakePressure;
      this.pressures.set(setup.rpm, pressure);
    }
    return this.operating(setup, pressure);
  }

  private cycle(setup: DieselSetup, point: Operating): DieselCycle {
    const cylinder = setup.compression === this.own.compression ? this.own : { ...this.own, compression: setup.compression };
    const record = runCycle(cylinder, point, null, this.from);
    this.from = record.sums.next;
    return { setup, record, knock: null };
  }
}
