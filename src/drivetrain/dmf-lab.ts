// Why a dual-mass flywheel (gearboxes plan, demonstration 16, stage 18a): a car idling in neutral with the clutch up,
// once with the clutch disc's damper and once with a dual-mass flywheel, the crank turning with each firing's torque
// (torque-ripple.ts through LoadedCrank and CrankLoad.wantsRipple). The same EngineSim, LoadedCrank and VehicleLoad as
// the car on the page, stepped here on the main thread for a few seconds of simulated time; what comes out is the crank's
// and the input shaft's speed over a few engine cycles and how far each swings, and how often the loose gears strike
// in their backlash (gear-rattle.ts, stage 18b). Main thread, scripts and tests only.

import { synthConfig } from '../audio/synth-config.ts';
import { massesOf } from '../engine/balance-forces.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import type { EngineSpec } from '../engine/spec.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import { conditionsOf, tableSteps } from '../engine/pressure-table.ts';
import { rippleTable } from '../engine/torque-ripple.ts';
import { runAll } from '../shared/steps.ts';
import { CrankRpm, Degrees, Hertz, RadPerS, Rpm, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import type { VehicleReadings } from '../vehicle/vehicle-load.ts';
import { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { vehicleLoadSpec } from './car-load.ts';
import { carDriveOf, type CarDrive, type CarDriveRecords } from './car-model.ts';
import type { DamperDef } from './spec.ts';


/** A map's own with the ripple: its table takes the cylinder model some tenths of a second. */
const RIPPLED = new WeakMap<EngineTorqueMap, EngineTorqueMap>();

/** The torque map with the engine's crank torque table, cycle by cycle of the cylinder model. */
export function* rippleSteps(map: EngineTorqueMap, spec: EngineSpec): Generator<void, EngineTorqueMap, void> {
  if (map.ripple) return map;
  let rippled = RIPPLED.get(map);
  if (!rippled) {
    const engine = buildEngine(spec);
    const ripple = rippleTable(engine, massesOf(spec).reciprocatingKg, yield* tableSteps(engine, conditionsOf(map)));
    rippled = ripple ? { ...map, ripple } : map;
    RIPPLED.set(map, rippled);
  }
  return rippled;
}

/** rippleSteps run to its end: what a load that wants the ripple needs. */
export const mapWithRipple = (map: EngineTorqueMap, spec: EngineSpec): EngineTorqueMap => runAll(rippleSteps(map, spec));

/** Whether mapWithRipple has its answer at once. */
export const hasRipple = (map: EngineTorqueMap): boolean => map.ripple !== undefined || RIPPLED.has(map);

/**
 * The damper's mode with the clutch up in neutral, √(k(1/J₁ + 1/J₂))/2π, Hz: the engine against the mass behind the
 * spring with the disc's hub, the input shaft, the countershaft and every loose gear (tests/drivetrain-dynamics.test.ts).
 */
export function damperModeHz(cd: CarDrive, damper: DamperDef): Hertz {
  const core = cd.core;
  const input = core.coords.indexOf(cd.box.spec.input);
  const j2 = damper.inertia + core.mass[input * core.n + input]!;
  return Hertz(Math.sqrt(damper.stiffness * (1 / cd.map.inertia + 1 / j2)) / (2 * Math.PI));
}

/** Firing pulses per second of a four-stroke at this speed. */
export const firingHz = (rpm: CrankRpm, cylinders: number): Hertz => Hertz((rpm / 60) * (cylinders / 2));

export interface IdleTrace {
  damper: DamperDef;
  /** Sample times from the start of the window, s, one per step. */
  t: Seconds[];
  /** Crank and input shaft speed, rpm, at each sample. */
  crankRpm: CrankRpm[];
  inputRpm: Rpm[];
  /** Mean crank speed over the window, rpm. */
  meanRpm: CrankRpm;
  /** Half the swing of the speed about its mean over the cycle around each moment, rpm. */
  crankSwingRpm: CrankRpm;
  inputSwingRpm: Rpm;
  /** Half the swing of the angle about a steady turn, degrees: the irregularity LuK quotes. */
  crankDeg: Degrees;
  inputDeg: Degrees;
  /** The damper's mode with the clutch up in neutral, √(k(1/J₁ + 1/J₂))/2π, Hz, and the firing frequency, Hz. */
  modeHz: Hertz;
  firingHz: Hertz;
  /** The loose gears' strikes in their backlash over the window, per second, and their mean speed, rad/s (gear-rattle.ts). */
  rattlePerS: number;
  rattleSpeed: RadPerS;
  /** The fastest strike, rad/s. */
  rattlePeak: RadPerS;
}

export interface IdleOptions {
  /** Time for the idle governor and the damper to settle, s. */
  settleS?: Seconds;
  /** Engine cycles in the window. */
  cycles?: number;
  /** Step, s: at most the drivetrain's stable step. */
  dt?: Seconds;
}

/**
 * What is left of a speed once its mean over one engine cycle, centred on each sample, is taken away: the firing pulses
 * without the idle governor's slow hunting. `rpm` holds half a cycle more on each side than the result.
 */
function withinCycle(rpm: number[], perCycle: number): number[] {
  const half = Math.floor(perCycle / 2);
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < perCycle; i++) sum += rpm[i]!;
  for (let i = half; i + perCycle - half < rpm.length; i++) {
    out.push(rpm[i]! - sum / perCycle);
    sum += rpm[i + perCycle - half]! - rpm[i - half]!;
  }
  return out;
}

/** Half of max − min. */
const halfSwing = (values: number[]): number => (Math.max(...values) - Math.min(...values)) / 2;

/** Half the swing of the angle that a speed's ripple (rpm, sampled every `dt`) gives about a steady turn, degrees. */
function angleSwing(ripple: number[], dt: number): number {
  let at = 0;
  const angles = ripple.map((v) => (at += ((v / RPM_PER_RAD_S) * dt * 180) / Math.PI));
  return halfSwing(angles);
}

/** Steps of the car between two places where a page may stop. @source gearboxes/numerics */
const PAUSE_AFTER = 40;

/**
 * The car of `records` idling in neutral with the clutch up and `damper` between the crank and the gearbox. A dual-mass
 * flywheel's secondary comes on top of the engine's flywheel, as in the gearbox designer (docs/gearbox-model.md, the
 * primary mass).
 * @source gearboxes/flywheel-at-idle
 */
export function* idleSteps(records: CarDriveRecords, spec: EngineSpec, damper: DamperDef, o: IdleOptions = {}): Generator<void, IdleTrace, void> {
  const map = yield* rippleSteps(records.map, spec);
  const cd = carDriveOf({ ...records, map }, { damper });
  const loadSpec = { ...vehicleLoadSpec(cd), ripple: true };
  const load = new VehicleLoad(loadSpec);
  const sim = new EngineSim(synthConfig(buildEngine(spec)).sim);
  sim.attach(new LoadedCrank<VehicleReadings>(map, load));
  sim.startImmediately();
  sim.rpm = map.idleRpm;
  const dt = Math.min(o.dt ?? 0.0005, loadSpec.maxStepS);
  const solver = load.vehicle.solver;
  const input = loadSpec.control.input;
  let taken = 0;
  for (let time = 0; time < (o.settleS ?? 4); time += dt) {
    sim.step(Seconds(dt));
    if (++taken % PAUSE_AFTER === 0) yield;
  }

  const rattle = load.rattle;
  if (rattle) {
    rattle.impacts = 0;
    rattle.impactSpeed = RadPerS(0);
    rattle.peak = RadPerS(0);
  }
  const perCycle = Math.round(720 / (6 * map.idleRpm) / dt);
  const shown = (o.cycles ?? 4) * perCycle;
  const steps = shown + perCycle;
  const t: number[] = [];
  const crank: number[] = [];
  const shaft: number[] = [];
  for (let i = 0; i < steps; i++) {
    sim.step(Seconds(dt));
    t.push((i - Math.floor(perCycle / 2)) * dt);
    crank.push(sim.rpm);
    shaft.push(solver.memberSpeed(input) * RPM_PER_RAD_S);
    if (++taken % PAUSE_AFTER === 0) yield;
  }
  const crankRipple = withinCycle(crank, perCycle);
  const inputRipple = withinCycle(shaft, perCycle);
  const window = (values: number[]): number[] => values.slice(Math.floor(perCycle / 2), Math.floor(perCycle / 2) + crankRipple.length);
  return {
    damper,
    t: window(t) as Seconds[],
    crankRpm: window(crank) as CrankRpm[],
    inputRpm: window(shaft) as Rpm[],
    meanRpm: CrankRpm(crank.reduce((s, v) => s + v, 0) / crank.length),
    crankSwingRpm: CrankRpm(halfSwing(crankRipple)),
    inputSwingRpm: Rpm(halfSwing(inputRipple)),
    crankDeg: Degrees(angleSwing(crankRipple, dt)),
    inputDeg: Degrees(angleSwing(inputRipple, dt)),
    modeHz: damperModeHz(cd, damper),
    firingHz: firingHz(map.idleRpm, spec.firingOrder.length),
    rattlePerS: rattle ? rattle.impacts / (steps * dt) : 0,
    rattleSpeed: RadPerS(rattle && rattle.impacts > 0 ? rattle.impactSpeed / rattle.impacts : 0),
    rattlePeak: rattle?.peak ?? RadPerS(0),
  };
}

/** idleSteps run to its end. */
export const idleTrace = (records: CarDriveRecords, spec: EngineSpec, damper: DamperDef, o: IdleOptions = {}): IdleTrace => runAll(idleSteps(records, spec, damper, o));
