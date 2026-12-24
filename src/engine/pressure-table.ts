// The pressure in an engine's cylinder over the cycle, from the cylinder model of src/combustion/, at a few speeds and
// charges: what the crank torque of torque-ripple.ts is made of. The main thread runs it once, when something asks for it,
// and what comes out is plain arrays: the audio thread gets the finished torque table and never loads the cylinder.
//
// A petrol engine burns at its best spark, or at the earliest the end gas stands where that one knocks. A diesel's fuel
// goes in when the fuel layer draws it (dieselStart), and its amount follows the charge.
//
// Charge is LoadedCrank's: the trapped charge over a full one at atmospheric pressure. A petrol engine's sets the pressure
// in front of the valves. A diesel has no throttle: its charge is its fuel, and its air never falls below the atmosphere's,
// but rises over it with the boost.

import type { ChargeState, Cylinder, Diesel, Operating, Petrol } from '../combustion/cylinder.ts';
import { newRecord, runCycle, samplesFor, type CycleRecord } from '../combustion/cycle.ts';
import { DIESEL, injectionOf } from '../combustion/injector.ts';
import { knockOf } from '../combustion/knock.ts';
import { findMbt, knockLimitedSpark } from '../combustion/mbt.ts';
import { PETROL } from '../combustion/reference.ts';
import { dieselStart } from '../systems/diesel-start.ts';
import { PA_PER_BAR, type BarAbsolute, type CrankDegrees, type CrankRpm, type Degrees, type KelvinAbsolute, type Kilograms, type Metres, type Pascals } from '../shared/units.ts';
import { cylinderOf } from './cylinder-of.ts';
import type { Engine } from './kinematics.ts';
import { hasPetrolRail, opensTwice } from './systems-spec.ts';
import { airOf, exhaustBarFor } from './torque-ripple.ts';
import { IDLE_PARK, interpolate, liveTiming, restingState, shiftAtLoad } from './valve-control.ts';

/** What the cylinder is given besides the engine's own metal. */
export interface PressureConditions {
  /** The highest charge: the manifold's pressure at full load over the atmosphere's, 1 without a charger. */
  top?: number;
  /** Of a petrol engine at any load, and of a diesel at full load. */
  lambda?: number;
  fuel?: Petrol | Diesel;
}

/** Pressures by the cylinder's own angle, from its firing TDC on, one value per `step` over the 720°. */
export interface PressureTable {
  step: CrankDegrees;
  /** The grid, each ascending: speeds, the charges of the fired cycles and the air of the unfired ones, over the atmosphere's. */
  rpm: CrankRpm[];
  charge: number[];
  air: number[];
  /** Pa, a row for speed i and charge j at i · charge.length + j. */
  fired: number[][];
  /** The same without fire, for speed i and air j. Every charge's air is among them (airOf). */
  unfired: number[][];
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
/** How much petrol sprayed into the cylinder cools the charge there, which the core counts as cooler air: the designer's DIRECT_COOLER, measured. @source combustion/pressure-conditions */
const SPRAY_COOLS = 14;
/** The lowest charge of the grid, about a warm engine's idle: with less a petrol flame dies, and a diesel's fuel is a drop. @source combustion/pressure-grid */
const LOW = 0.3;
/** Where the search for the best spark starts, at idle; each point goes on from the last one's. @source combustion/pressure-grid */
const FIRST_SPARK = -16 as CrankDegrees;
/**
 * The latest an engine burns half of its charge, degrees after TDC: neither Honda's L15B7 nor Sandia's engine does it later at
 * their knock limit. Past it a computer takes boost off or adds fuel, which this grid does not know. @source combustion/pressure-grid
 */
export const LATEST_HALF = 30;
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
    const shift = (part: number, full: number[]): number => shiftAtLoad(part, interpolate(vvt.wotRpm, full, speed), load);
    const state = { ...restingState(), intakeShift: shift(vvt.partIntake, vvt.wotIntake), exhaustShift: shift(vvt.partExhaust, vvt.wotExhaust), highCam: true };
    return cylinderOf(this.engine, liveTiming(timing, vvt, state));
  }

  private point(speed: CrankRpm, air: number): Operating {
    const intake = (air * ATM_BAR) as BarAbsolute;
    return {
      speed, lambda: this.lambda, fuel: this.fuel, spark: this.spark, step: STEP, intakeTemperature: this.intakeTemperature,
      intakePressure: (intake * PA_PER_BAR) as Pascals, exhaustPressure: (exhaustBarFor(intake, this.turbo) * PA_PER_BAR) as Pascals,
    };
  }

  unfired(speed: CrankRpm, air: number): CycleRecord {
    return runCycle(this.cylinder(speed, air), { ...this.point(speed, air), fire: false }, this.scratch);
  }

  fired(speed: CrankRpm, charge: number): CycleRecord {
    return this.diesel ? this.injected(speed, charge) : this.sparked(speed, charge);
  }

  private sparked(speed: CrankRpm, charge: number): CycleRecord {
    const cylinder = this.cylinder(speed, charge);
    const point = this.point(speed, charge);
    const { spark, record } = findMbt(cylinder, point, this.scratch);
    this.spark = spark;
    if (!knockOf(record)) return record;
    const from: ChargeState = record.sums.next;
    let late = knockLimitedSpark(cylinder, point, from) ?? spark;
    if (late <= spark) return record;
    let run = runCycle(cylinder, { ...point, spark: late as CrankDegrees }, this.scratch, from);
    for (let i = 0; i < 3 && (run.sums.ca50 ?? BURN_ENDS) > LATEST_HALF + 1; i++) {
      late = Math.max(spark, late - ((run.sums.ca50 ?? BURN_ENDS) - LATEST_HALF) / HALF_PER_SPARK) as CrankDegrees;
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
    const start = -dieselStart(charge / this.top, speed, this.engine.spec.redlineRpm) as CrankDegrees;
    const pilot = opensTwice(this.engine.spec.systems?.fuelSystem ?? 'diesel-pump');
    return runCycle(this.own, { ...point, lambda, injection: injectionOf(fuel, full, start, pilot) }, this.scratch);
  }
}

/** The cylinder's pressures at these speeds and charges; null for a rotary, which has no such cylinder. @source combustion/pressure-grid */
export function pressuresAt(engine: Engine, rpm: readonly number[], charge: readonly number[], o: PressureConditions = {}): PressureTable | null {
  if (engine.isRotary || engine.cycle !== 720) return null;
  const diesel = engine.spec.fuel === 'diesel';
  const bench = new Bench(engine, o);
  const air = [...new Set(charge.map((c) => airOf(c, diesel)))];
  const samples = samplesFor(STEP);
  const row = (r: CycleRecord): number[] => Array.from({ length: samples }, (_, i) => r.pressure[i]!);
  const speeds = rpm as readonly CrankRpm[];
  return {
    step: STEP,
    rpm: [...speeds],
    charge: [...charge],
    air,
    fired: speeds.flatMap((n) => charge.map((c) => row(bench.fired(n, c)))),
    unfired: speeds.flatMap((n) => air.map((a) => row(bench.unfired(n, a)))),
  };
}

/** Four speeds from idle to the red line, evenly by their ratio, and three charges from idle's to the highest. @source combustion/pressure-grid */
export function pressureTable(engine: Engine, o: PressureConditions = {}): PressureTable | null {
  const { idleRpm, redlineRpm } = engine.spec;
  const first = Math.max(SLOWEST, idleRpm);
  const rpm = [0, 1, 2, 3].map((i) => first * (redlineRpm / first) ** (i / 3));
  const top = Math.max(1, o.top ?? 1);
  // The exhaust's pressure rises with the charge only over the atmosphere's, so a charged engine's grid has a point there.
  return pressuresAt(engine, rpm, [LOW, top > 1.2 ? 1 : (LOW + top) / 2, top], o);
}
