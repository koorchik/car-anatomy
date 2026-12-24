// Feel the shunt (gearboxes plan, demonstration 16, stage 18b): the car of the page rolling in a gear with the foot off,
// and then the gas pressed at once. The torque turns from coasting to driving, the driveline's backlash crosses its gap
// (Lagerberg's model in the solver) and closes with a knock, and the halfshafts and the propshaft's rubber coupling wind
// up and swing the car back and forth at the shunt's frequency, low in first and higher in the higher gears (LuK:
// 2–10 Hz). The same EngineSim, LoadedCrank and VehicleLoad as the car on the page, stepped on the main thread for a
// few seconds of simulated time. Main thread, scripts and tests only.

import { synthConfig } from '../audio/synth-config.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { CrankRadPerS, CrankRpm, DEG_PER_RAD, Degrees, Hertz, Joules, MetresPerS, MetresPerS2, NewtonMetres, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import type { VehicleReadings } from '../vehicle/vehicle-load.ts';
import { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { vehicleLoadSpec } from './car-load.ts';
import { carDriveOf, type CarDrive, type CarDriveRecords } from './car-model.ts';
import { CLUTCH } from './core.ts';
import { HALFSHAFT_LEFT, PROPSHAFT } from './final-drive.ts';
import { setRolling } from './runs.ts';
import { LOCKED } from './solver.ts';


/**
 * Where the demonstration presses the gas, and how far, 0…1 [estimate: a sharp press that the driven tyres still hold in
 * first. At 40 % the Civic's spin, and a spinning wheel swings at another frequency than the shunt].
 * @source gearboxes/shunt-press
 */
export const SHUNT_TIP = { rpm: CrankRpm(2000), pedal: 0.33 } as const;

export interface ShuntOptions {
  /** The gear, by name. */
  gear: string;
  /** Engine speed the car rolls at when the foot goes down, rpm. */
  rpm: CrankRpm;
  /** The pedal the foot presses at once, 0…1. */
  pedal: number;
  /** The driveline's backlash, times the usual (car-model.ts, lashScale). */
  lashScale: number;
  /** Seconds of coasting before the gas, and of the shunt after it. */
  coastS?: Seconds;
  afterS?: Seconds;
  /** Step, s: at most the drivetrain's stable step. */
  dt?: Seconds;
}

export interface ShuntRun {
  options: ShuntOptions;
  /** Sample times from the moment the foot goes down, s, and at each: */
  t: Seconds[];
  /** The body's acceleration, m/s², the engine's speed, rpm, and one halfshaft's torque, N·m. */
  accel: MetresPerS2[];
  rpm: CrankRpm[];
  halfshaftNm: NewtonMetres[];
  /** How far one halfshaft's steel is wound up, degrees (the backlash's travel left out). */
  halfshaftDeg: Degrees[];
  /** How far the propshaft's rubber coupling is wound up, degrees; empty without one. */
  couplingDeg: Degrees[];
  /** Times of the backlash's knocks after the foot went down, s, and their energy together, J. */
  knocks: Seconds[];
  knockJ: Joules;
  /**
   * Energy of the first clunk alone, J: the knocks within CLUNK_S of the first, as the propshaft's and the halfshafts'
   * gaps close one after the other. The later ones are the swing crossing zero again.
   */
  clunkJ: Joules;
  /** The first peak of the halfshaft torque after the foot went down, s. */
  firstPeakS: Seconds;
  /** Frequency of the swing after the step, Hz, from the halfshaft torque's peaks. */
  shuntHz: Hertz;
  /** Largest windup of a halfshaft's steel and of the coupling, degrees. */
  halfshaftPeakDeg: Degrees;
  couplingPeakDeg: Degrees;
  /** Largest and smallest acceleration after the step, m/s². */
  accelMax: MetresPerS2;
  accelMin: MetresPerS2;
}

/** Knocks this close after the first make one clunk, s [estimate: the gaps of one driveline close within it]. @source gearboxes/shunt-press */
const CLUNK_S = 0.03;

/** Shorter samples than this are not kept: the charts need no more, s. @source gearboxes/numerics */
const SAMPLE_S = 0.004;

/** The band the shunt is looked for in, Hz (LuK: 2–10 Hz; the tests allow 1.5–12), and the scan's step. @source gearboxes/driveline-modes */
const SHUNT_BAND: readonly [number, number] = [1.5, 15];
/** @source gearboxes/numerics */
const SCAN_HZ = 0.02;

/**
 * The frequency of a swing: where the spectrum of `values` (sampled every `dt` s) from index `from` on peaks within
 * SHUNT_BAND, Hz. The trend is taken out and a Hann window put on first, so the car's speeding up makes no peak of
 * its own; the backlash's knocks and the flywheel's mode, at 10 Hz and more, carry less than the shunt.
 */
export function swingHz(values: number[], dt: Seconds, from = 0): Hertz {
  const x = values.slice(from);
  const n = x.length;
  if (n < 8) return Hertz(Number.NaN);
  const mid = (n - 1) / 2;
  const mean = x.reduce((s, v) => s + v, 0) / n;
  const slope = x.reduce((s, v, i) => s + (i - mid) * (v - mean), 0) / x.reduce((s, _, i) => s + (i - mid) ** 2, 0);
  const y = x.map((v, i) => (v - mean - slope * (i - mid)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))));
  let best = Number.NaN;
  let bestPower = 0;
  for (let f = SHUNT_BAND[0]; f <= SHUNT_BAND[1]; f += SCAN_HZ) {
    const w = 2 * Math.PI * f * dt;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      re += y[i]! * Math.cos(w * i);
      im += y[i]! * Math.sin(w * i);
    }
    const power = re * re + im * im;
    if (power > bestPower) {
      bestPower = power;
      best = f;
    }
  }
  return Hertz(best);
}

/**
 * The car of `records` rolling in `o.gear` at `o.rpm` with the foot off for `coastS`, then the pedal at `o.pedal` at once
 * for `afterS`. The auto clutch stays closed; the car's own backlash is scaled by `o.lashScale`.
 * @source gearboxes/shunt-press
 */
export function shuntRun(records: CarDriveRecords, spec: EngineSpec, o: ShuntOptions): ShuntRun {
  const cd: CarDrive = carDriveOf(records, { lashScale: o.lashScale });
  const loadSpec = vehicleLoadSpec(cd);
  const load = new VehicleLoad(loadSpec);
  const sim = new EngineSim(synthConfig(buildEngine(spec)).sim);
  sim.attach(new LoadedCrank<VehicleReadings>(cd.map, load));
  const gi = cd.gears.findIndex((g) => g.name === o.gear);
  if (gi < 0) throw new Error(`${cd.car.id}: no gear ${o.gear}`);
  const gear = cd.gears[gi]!;
  const veh = load.vehicle;
  const solver = veh.solver;
  const core = solver.core;
  const wheelRadius = cd.radius[cd.driven[0]]!;
  setRolling(cd, veh, MetresPerS(((o.rpm / RPM_PER_RAD_S) / (gear.ratio * cd.axle.ratio)) * wheelRadius), gear);
  // In gear with the clutch closed from the start, as the control would leave it after a shift.
  const control = load.control;
  control.target = control.sleeve = control.gearIndex(o.gear)!;
  control.clamp = 1;
  control.phase = 'engaged';
  solver.state[core.elements.ids.indexOf(CLUTCH)] = LOCKED;
  solver.state[core.elements.ids.indexOf(gear.element)] = LOCKED;
  load.crankSpeed = CrankRadPerS(o.rpm / RPM_PER_RAD_S);
  sim.startImmediately();
  sim.rpm = o.rpm;
  sim.pedal = 0;

  const dt = Math.min(o.dt ?? 0.0005, loadSpec.maxStepS);
  const coast = o.coastS ?? 1.5;
  for (let time = 0; time < coast; time += dt) sim.step(Seconds(dt));
  solver.lashEnergy = Joules(0);
  solver.lashHits = 0;

  const half = core.springs.ids.indexOf(HALFSHAFT_LEFT);
  const prop = core.springs.ids.indexOf(PROPSHAFT);
  const halfSlot = core.springs.anchor[half]!;
  const S = core.springs;
  const couplingShare = (() => {
    const k = cd.drive.dynamics?.propshaft?.couplingNmPerRad;
    return prop >= 0 && k ? S.stiffness[prop]! / k : 0;
  })();
  const every = Math.max(1, Math.round(SAMPLE_S / dt));
  const run: ShuntRun = {
    options: o, t: [], accel: [], rpm: [], halfshaftNm: [], halfshaftDeg: [], couplingDeg: [], knocks: [], knockJ: Joules(0), clunkJ: Joules(0),
    firstPeakS: Seconds(Number.NaN), shuntHz: Hertz(Number.NaN), halfshaftPeakDeg: Degrees(0), couplingPeakDeg: Degrees(0), accelMax: MetresPerS2(-Infinity), accelMin: MetresPerS2(Infinity),
  };
  const ch = load.chassis;
  const bus = veh.bus;
  const fine: number[] = [];
  const after = o.afterS ?? 2;
  sim.pedal = o.pedal;
  const steps = Math.round(after / dt);
  for (let i = 0; i < steps; i++) {
    sim.step(Seconds(dt));
    const t = (i + 1) * dt;
    if (solver.lashHits > 0) {
      run.knocks.push(Seconds(t));
      run.knockJ = Joules(run.knockJ + solver.lashEnergy);
      if (t - run.knocks[0]! <= CLUNK_S) run.clunkJ = Joules(run.clunkJ + solver.lashEnergy);
      solver.lashHits = 0;
      solver.lashEnergy = Joules(0);
    }
    // Between steps the solver still holds the wheel's angle from the start of the last one, while the members have
    // moved on: the halfshaft's torque is what it passed the wheel, and its twist is taken against the wheel's new angle.
    const torque = solver.springApplied[half]!;
    fine.push(torque);
    const windup = solver.springTwist(half) + solver.anchorAngle[halfSlot]! - bus.angle[halfSlot]! - solver.backlash[half]!;
    const coupling = prop >= 0 ? (solver.springTwist(prop) - solver.backlash[prop]!) * couplingShare : 0;
    run.halfshaftPeakDeg = Degrees(Math.max(run.halfshaftPeakDeg, Math.abs(windup) * DEG_PER_RAD));
    run.couplingPeakDeg = Degrees(Math.max(run.couplingPeakDeg, Math.abs(coupling) * DEG_PER_RAD));
    run.accelMax = MetresPerS2(Math.max(run.accelMax, ch.ax));
    run.accelMin = MetresPerS2(Math.min(run.accelMin, ch.ax));
    if (i % every === 0) {
      run.t.push(Seconds(t));
      run.accel.push(ch.ax);
      run.rpm.push(sim.rpm);
      run.halfshaftNm.push(NewtonMetres(torque));
      run.halfshaftDeg.push(Degrees(windup * DEG_PER_RAD));
      if (couplingShare > 0) run.couplingDeg.push(Degrees(coupling * DEG_PER_RAD));
    }
  }
  // The first peak of the torque once it has risen past half its mean over the second half of the run.
  const tail = fine.slice(fine.length >> 1);
  const mean = tail.reduce((s, v) => s + v, 0) / tail.length;
  let rise = fine.findIndex((v) => v > mean / 2);
  if (rise < 0) rise = 0;
  for (let i = Math.max(1, rise); i < fine.length - 1; i++) {
    if (fine[i]! >= fine[i - 1]! && fine[i]! > fine[i + 1]!) {
      run.firstPeakS = Seconds((i + 1) * dt);
      break;
    }
  }
  run.shuntHz = swingHz(fine, Seconds(dt), rise);
  return run;
}
