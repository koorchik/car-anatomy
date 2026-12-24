// The pressure in an engine's cylinder over the cycle, from the cylinder model of src/combustion/, at a few speeds and
// charges: what the crank torque of torque-ripple.ts is made of. The main thread runs it once, when something asks for it,
// and what comes out is plain arrays: the audio thread gets the finished torque table and never loads the cylinder. It takes
// some tenths of a second, so the work also comes in steps (tableSteps) for a page that must go on drawing.
//
// A petrol engine burns at its best spark, or at the earliest the end gas stands where that one knocks. A diesel's fuel
// goes in when the fuel layer draws it (dieselStart), and its amount follows the charge. One whose fuel burns first beside the
// cylinder burns slower and heats the walls more (divided.ts of the core).
//
// Charge is LoadedCrank's: the trapped charge over a full one at atmospheric pressure. A petrol engine's sets the pressure
// in front of the valves. A diesel has no throttle: its charge is its fuel, and its air never falls below the atmosphere's,
// but rises over it with the boost.

import type { ChargeState, Cylinder, Diesel, Operating, Petrol } from '../combustion/cylinder.ts';
import { newRecord, runCycle, samplesFor, type CycleRecord } from '../combustion/cycle.ts';
import { DIESEL, injectionOf } from '../combustion/injector.ts';
import { knockOf } from '../combustion/knock.ts';
import { knockSearch, mbtSearch } from '../combustion/mbt.ts';
import { PETROL } from '../combustion/reference.ts';
import { dieselLasts, dieselStart } from '../systems/diesel-start.ts';
import { type BarAbsolute, CrankDegrees, type CrankRpm, type Degrees, type KelvinAbsolute, type Kilograms, type Metres, PA_PER_BAR, type Pascals } from '../shared/units.ts';
import { runAll } from '../shared/steps.ts';
import { cylinderOf } from './cylinder-of.ts';
import type { Engine } from './kinematics.ts';
import { hasPetrolRail, opensTwice } from './systems-spec.ts';
import type { EngineTorqueMap } from './torque-map.ts';
import { airOf, exhaustBarFor } from './torque-ripple.ts';
import { IDLE_PARK, interpolate, liveTiming, restingState, shiftAtLoad } from './valve-control.ts';

/** What the cylinder is given besides the engine's own metal. */
export interface PressureConditions {
  /** The highest charge: the manifold's pressure at full load over the atmosphere's, 1 without a charger. */
  top?: number;
  /** Of a petrol engine at any load, and of a diesel at full load. */
  lambda?: number;
  fuel?: Petrol | Diesel;
  /** Pressure in front of a turbo engine's turbine over the manifold's, by speed, from the performance model (EngineTorqueMap); alike without it. */
  turbine?: { rpm: CrankRpm[]; ratio: number[] };
}

/** What an engine's torque map says of its manifold and its turbine. */
export const conditionsOf = (map: EngineTorqueMap): Pick<PressureConditions, 'top' | 'turbine'> => ({
  top: map.topPressureRatio,
  turbine: map.turbineRatio && { rpm: map.rpm, ratio: map.turbineRatio },
});

/** Pressures by the cylinder's own angle, from its firing TDC on, one value per `step` over the 720°. */
export interface PressureTable {
  step: CrankDegrees;
  /** The grid, each ascending: speeds, the charges of the fired cycles and the air of the unfired ones, over the atmosphere's. */
  rpm: CrankRpm[];
  charge: number[];
  air: number[];
  /** Pa, a row for speed i and charge j at i · charge.length + j. */
  fired: Pascals[][];
  /** The same without fire, for speed i and air j. Every charge's air is among them (airOf). */
  unfired: Pascals[][];
}

/** @source combustion/pressure-conditions */
const ATM_BAR = 1.013;
const STEP = 1 as CrankDegrees;
/**
 * What an engine is given that nobody described: petrol of 95 octane, or 98 where a charger squeezes it first, a little rich
 * as at full load, and for a diesel air enough to stay clear of smoke [estimates]. @source combustion/pressure-conditions
 */
const RON = { na: 95, charged: 98 };
/** @source combustion/pressure-conditions */
const PETROL_LAMBDA = 0.92;
/** @source combustion/pressure-conditions */
export const DIESEL_LAMBDA = 1.4;
/** In front of the valves: under a bonnet, or behind the charger's cooler [estimate]. @source combustion/pressure-conditions */
const INTAKE_K = 315 as KelvinAbsolute;
/** How much petrol sprayed into the cylinder cools the charge there, which the core counts as cooler air: the designer's number (PETROL_COOLS), measured. @source combustion/pressure-conditions */
const SPRAY_COOLS = 14;
/** The lowest charge of the grid, about a warm engine's idle: with less a petrol flame dies, and a diesel's fuel is a drop. @source combustion/pressure-grid */
const LOW = 0.3;
/** Where the search for the best spark starts, at idle; each point goes on from the last one's. @source combustion/pressure-grid */
const FIRST_SPARK = -16 as CrankDegrees;
/**
 * The latest an engine burns half of its charge, degrees after TDC: neither Honda's L15B7 nor Sandia's engine does it later at
 * their knock limit. Past it a computer takes boost off or adds fuel, which this grid does not know. @source combustion/pressure-grid
 */
export const LATEST_HALF = CrankDegrees(30);
/** How far the half goes with a degree of a late spark, about; and where it is counted when the flame dies before it [estimate]. @source combustion/pressure-grid */
const HALF_PER_SPARK = 1.4;
const BURN_ENDS = 60;
/** Slower than this a diesel's delay was never measured (LEAST_RPM of the core), and neither engine idles there. @source combustion/pressure-grid */
const SLOWEST = 500;

/** One engine's cylinder, run at one speed and charge after another. */
class Bench {
  private readonly engine: Engine;
  /** With the valves as they rest. */
  private readonly own: Cylinder;
  private readonly diesel: boolean;
  private readonly turbo: boolean;
  private readonly turbine: PressureConditions['turbine'];
  private readonly intakeTemperature: KelvinAbsolute;
  private readonly fuel: Petrol | Diesel;
  private readonly lambda: number;
  private readonly top: number;
  private spark = FIRST_SPARK;
  private readonly scratch: CycleRecord;

  constructor(engine: Engine, o: PressureConditions) {
    this.engine = engine;
    const { spec } = engine;
    this.diesel = spec.fuel === 'diesel';
    const own = cylinderOf(engine);
    // A direct-injection diesel has a flat head with the injector in the middle; the bowl is only its volume.
    this.own = this.diesel ? { ...own, roof: 0 as Degrees, plugOffset: 0 as Metres } : own;
    this.turbo = spec.aspiration.includes('turbo');
    this.turbine = o.turbine;
    this.intakeTemperature = (INTAKE_K - (hasPetrolRail(spec.systems?.fuelSystem ?? 'port') ? SPRAY_COOLS : 0)) as KelvinAbsolute;
    this.fuel = o.fuel ?? (this.diesel ? DIESEL : { ...PETROL, octane: spec.aspiration === 'na' ? RON.na : RON.charged });
    this.lambda = o.lambda ?? (this.diesel ? DIESEL_LAMBDA : PETROL_LAMBDA);
    this.top = Math.max(1, o.top ?? 1);
    this.scratch = newRecord(this.own, this.point(1000 as CrankRpm, 1));
  }

  /** With the phasers where the engine's computer has them: at rest at the idle speed, whatever the charge. A second, short cam stays out, as on the cylinder's page. @source combustion/pressure-grid */
  private cylinder(speed: CrankRpm, charge: number): Cylinder {
    const { spec, timing } = this.engine;
    const { vvt } = spec;
    if (!vvt || vvt.phaser === 'none' || speed < spec.idleRpm * IDLE_PARK) return this.own;
    // The lowest charge is an idling engine's, which carries no load.
    const load = Math.max(0, (charge - LOW) / (this.top - LOW));
    const shift = (part: CrankDegrees, full: CrankDegrees[]): CrankDegrees => shiftAtLoad(part, CrankDegrees(interpolate(vvt.wotRpm, full, speed)), load);
    const state = { ...restingState(), intakeShift: shift(vvt.partIntake, vvt.wotIntake), exhaustShift: shift(vvt.partExhaust, vvt.wotExhaust), highCam: true };
    return cylinderOf(this.engine, liveTiming(timing, vvt, state));
  }

  private point(speed: CrankRpm, air: number): Operating {
    const intake = (air * ATM_BAR) as BarAbsolute;
    const ratio = this.turbine && interpolate(this.turbine.rpm, this.turbine.ratio, speed);
    return {
      speed, lambda: this.lambda, fuel: this.fuel, spark: this.spark, step: STEP, intakeTemperature: this.intakeTemperature,
      intakePressure: (intake * PA_PER_BAR) as Pascals, exhaustPressure: (exhaustBarFor(intake, this.turbo, ratio) * PA_PER_BAR) as Pascals,
    };
  }

  unfired(speed: CrankRpm, air: number): CycleRecord {
    return runCycle(this.cylinder(speed, air), { ...this.point(speed, air), fire: false }, this.scratch);
  }

  /** Yields after every cycle of the search for the spark; a diesel has nothing to look for. */
  *fired(speed: CrankRpm, charge: number): Generator<void, CycleRecord, void> {
    return this.diesel ? this.injected(speed, charge) : yield* this.sparked(speed, charge);
  }

  private *sparked(speed: CrankRpm, charge: number): Generator<void, CycleRecord, void> {
    const cylinder = this.cylinder(speed, charge);
    const point = this.point(speed, charge);
    const { spark, record } = yield* mbtSearch(cylinder, point, this.scratch);
    this.spark = spark;
    if (!knockOf(record)) return record;
    const from: ChargeState = record.sums.next;
    let late = (yield* knockSearch(cylinder, point, from)) ?? spark;
    if (late <= spark) return record;
    let run = runCycle(cylinder, { ...point, spark: late as CrankDegrees }, this.scratch, from);
    for (let i = 0; i < 3 && (run.sums.ca50 ?? BURN_ENDS) > LATEST_HALF + 1; i++) {
      late = Math.max(spark, late - ((run.sums.ca50 ?? BURN_ENDS) - LATEST_HALF) / HALF_PER_SPARK) as CrankDegrees;
      yield;
      run = runCycle(cylinder, { ...point, spark: late }, this.scratch, from);
    }
    return run;
  }

  private injected(speed: CrankRpm, charge: number): CycleRecord {
    const air = airOf(charge, true);
    const lambda = (this.lambda * air) / charge;
    const point = this.point(speed, air);
    const taken = this.unfired(speed, air).sums.air;
    const fuel = (taken / (this.fuel.airPerFuel * lambda)) as Kilograms;
    // The full fuel is that of the highest charge: as much more as the charge is.
    const full = ((fuel * this.top) / charge) as Kilograms;
    const system = this.engine.spec.systems?.fuelSystem ?? 'diesel-pump';
    const pilot = opensTwice(system);
    const revs = speed / this.engine.spec.redlineRpm;
    const start = -dieselStart(revs, charge / this.top, system) as CrankDegrees;
    const injection = injectionOf(fuel, full, start, pilot, (share) => dieselLasts(revs, share, system));
    return runCycle(this.own, { ...point, lambda, divided: system === 'diesel-idi', injection }, this.scratch);
  }
}

/** The cylinder's pressures at these speeds and charges, cycle by cycle; null for a rotary, which has no such cylinder. @source combustion/pressure-grid */
export function* pressureSteps(engine: Engine, rpm: readonly CrankRpm[], charge: readonly number[], o: PressureConditions = {}): Generator<void, PressureTable | null, void> {
  if (engine.isRotary || engine.cycle !== 720) return null;
  const diesel = engine.spec.fuel === 'diesel';
  const bench = new Bench(engine, o);
  const air = [...new Set(charge.map((c) => airOf(c, diesel)))];
  const samples = samplesFor(STEP);
  const row = (r: CycleRecord): number[] => Array.from({ length: samples }, (_, i) => r.pressure[i]!);
  const speeds = rpm;
  const fired: number[][] = [];
  const unfired: number[][] = [];
  for (const n of speeds) {
    for (const c of charge) {
      fired.push(row(yield* bench.fired(n, c)));
      yield;
    }
  }
  for (const n of speeds) {
    for (const a of air) {
      unfired.push(row(bench.unfired(n, a)));
      yield;
    }
  }
  return { step: STEP, rpm: [...speeds], charge: [...charge], air, fired: fired as Pascals[][], unfired: unfired as Pascals[][] };
}

/** pressureSteps run to its end. */
export const pressuresAt = (engine: Engine, rpm: readonly CrankRpm[], charge: readonly number[], o: PressureConditions = {}): PressureTable | null => runAll(pressureSteps(engine, rpm, charge, o));

/** Four speeds from idle to the red line, evenly by their ratio, and three charges from idle's to the highest. @source combustion/pressure-grid */
export function tableSteps(engine: Engine, o: PressureConditions = {}): Generator<void, PressureTable | null, void> {
  const { idleRpm, redlineRpm } = engine.spec;
  const first = Math.max(SLOWEST, idleRpm);
  const rpm = [0, 1, 2, 3].map((i) => first * (redlineRpm / first) ** (i / 3));
  const top = Math.max(1, o.top ?? 1);
  // The exhaust's pressure rises with the charge only over the atmosphere's, so a charged engine's grid has a point there.
  return pressureSteps(engine, rpm as CrankRpm[], [LOW, top > 1.2 ? 1 : (LOW + top) / 2, top], o);
}

/** tableSteps run to its end. */
export const pressureTable = (engine: Engine, o: PressureConditions = {}): PressureTable | null => runAll(tableSteps(engine, o));
