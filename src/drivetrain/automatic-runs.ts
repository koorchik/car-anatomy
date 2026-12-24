// A car with a planetary automatic on the road with its real engine (stage K12b): EngineSim on a LoadedCrank drives
// AutomaticLoad, exactly as on the page. A standing start with the pedal floored in D, top speed with and without the
// limiter, and a kickdown. Scripts and tests only.

import { synthConfig } from '../audio/synth-config.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { EngineSim } from '../engine/sim.ts';
import { CrankRpm, KmPerH, Seconds } from '../shared/units.ts';
import { AutomaticLoad, type AutomaticReadings } from '../vehicle/automatic-load.ts';
import { automaticLoadSpec, type AutomaticDrive } from './automatic-car.ts';
import type { Selector } from './control/automatic.ts';

const RAD = Math.PI / 30;

export interface AutomaticRig {
  ad: AutomaticDrive;
  sim: EngineSim;
  crank: LoadedCrank<AutomaticReadings>;
  load: AutomaticLoad;
  /** Step, s: the drivetrain's stable step, at most 1 ms. */
  dt: Seconds;
}

/** The car standing with the engine idling and the selector at `selector` (D by default), the brake off. */
export function automaticRig(ad: AutomaticDrive, engine: EngineSpec, o: { selector?: Selector; cap?: boolean } = {}): AutomaticRig {
  const spec = automaticLoadSpec(ad);
  const load = new AutomaticLoad(spec);
  load.control.capOn = o.cap ?? true;
  const sim = new EngineSim(synthConfig(buildEngine(engine)).sim);
  const crank = new LoadedCrank<AutomaticReadings>(ad.map, load);
  sim.attach(crank);
  sim.startImmediately();
  sim.rpm = ad.map.idleRpm;
  // The pump turns with the crank; the box stands with the car.
  const s = load.vehicle.solver;
  const pump = s.core.coords.indexOf('pump');
  if (pump >= 0) s.phiDot[pump] = ad.map.idleRpm * RAD;
  const r = { ad, sim, crank, load, dt: Seconds(Math.min(0.001, spec.maxStepS)) };
  load.control.select(o.selector ?? 'D', s);
  runAutomatic(r, Seconds(1));
  return r;
}

/** Steps the rig for `seconds`; `each` sees it after every step and may stop it by returning true. */
export function runAutomatic(r: AutomaticRig, seconds: Seconds, each?: (r: AutomaticRig) => boolean | void): void {
  const steps = Math.round(seconds / r.dt);
  for (let i = 0; i < steps; i++) {
    r.sim.step(r.dt);
    if (each?.(r)) return;
  }
}

export interface AutomaticRunResult {
  /** Time to 100 km/h, s; null if not reached. */
  zeroTo100S: Seconds | null;
  /** Road speed at the end, km/h, and how much it still rose over the last 10 s. */
  endKmh: KmPerH;
  driftKmh: KmPerH;
  /** The gears in the order the car went through them, and the highest engine speed, rpm. */
  gears: string[];
  maxRpm: CrankRpm;
}

/** Floors the pedal from rest in D for `seconds` and records the run. `cap: false` lifts the limited top speed. @source gearboxes/runs-from-rest */
export function automaticRun(ad: AutomaticDrive, engine: EngineSpec, o: { cap?: boolean; seconds?: Seconds; observe?: (r: AutomaticRig) => void } = {}): AutomaticRunResult {
  const r = automaticRig(ad, engine, { cap: o.cap ?? true });
  const seconds = o.seconds ?? Seconds(20);
  r.sim.pedal = 1;
  let t = 0;
  let zeroTo100S: number | null = null;
  let before = 0;
  let v0 = 0;
  let maxRpm = 0;
  const gears: string[] = [];
  runAutomatic(r, seconds, () => {
    t += r.dt;
    o.observe?.(r);
    const v = r.load.chassis.v;
    if (zeroTo100S === null && v >= 100 / 3.6) zeroTo100S = t - (r.dt * (v - 100 / 3.6)) / Math.max(v - v0, 1e-9);
    if (before === 0 && t >= seconds - 10) before = v;
    const g = r.load.control.gearIn(r.load.vehicle.solver);
    if (g !== 'N' && gears.at(-1) !== g) gears.push(g);
    maxRpm = Math.max(maxRpm, r.sim.rpm);
    v0 = v;
  });
  const end = r.load.chassis.v;
  return { zeroTo100S, endKmh: KmPerH(end * 3.6), driftKmh: KmPerH((end - before) * 3.6), gears, maxRpm: CrankRpm(maxRpm) };
}
