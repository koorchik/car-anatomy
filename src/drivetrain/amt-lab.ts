// The automated manual against the driver on the same box (gearboxes plan, demonstration 15, stage K17b): the car of a
// record with two controls (GearboxRecord.amt) is driven twice from a standstill by the same quick driver (DriveStory),
// once shifting itself (foot off the gas, the auto clutch, the lever) and once with the actuator shifting while the
// foot stays down (control/amt.ts). The same EngineSim, LoadedCrank and VehicleLoad as the car on the page, stepped
// here on the main thread; what comes out is one upshift of each run on a common clock: the body's acceleration and the
// engine speed, how long the clutch carried no torque, and when it held again. Main thread, scripts and tests only.

import { synthConfig } from '../audio/synth-config.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { CrankRpm, MetresPerS, MetresPerS2, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { vehicleLoadSpec } from './car-load.ts';
import { carDriveOf, type CarDriveRecords } from './car-model.ts';
import { memberIndex } from './core.ts';
import type { AmtPhase } from './control/amt.ts';
import { DriveStory, defaultStory } from './drive-story.ts';
import { LOCKED } from './solver.ts';

/** The clutch carries "no torque" below this share of what it carried when the shift began. @source gearboxes/robot-shift */
export const GAP_SHARE = 0.05;

export interface ShiftRun {
  /** The actuator shifted ('amt') or the driver did ('manual'). */
  control: 'amt' | 'manual';
  /** Sample times from the start of the shift, s (negative before it), one per sample. */
  t: Seconds[];
  /** The body's acceleration, m/s², and the engine speed, rpm, at each sample. */
  accel: MetresPerS2[];
  rpm: CrankRpm[];
  /** The shift: from and to, the engine speed when it began, rpm, and the road speed, m/s. */
  from: string;
  to: string;
  rpmBefore: CrankRpm;
  speedBefore: MetresPerS;
  /** Seconds from the start of the shift: the clutch stops carrying torque, takes it up again, and locks. */
  gapStart: Seconds;
  gapEnd: Seconds;
  locked: Seconds;
  /** Engine speed when the clutch locked, rpm, and the gearbox output's speed times the new gear's ratio then, rpm. */
  rpmLocked: CrankRpm;
  rpmGearLocked: CrankRpm;
  /** The driven wheels' mean speed times the final drive and the new gear's ratio when the clutch locked, rpm. */
  rpmWheelsLocked: CrankRpm;
  /** Road speed at the end of the window (afterS from the start of the shift), m/s. */
  speedAfter: MetresPerS;
  /** For the actuator's run: how long each step of its shift lasted, s, in order. */
  steps: Array<{ phase: AmtPhase; s: Seconds }>;
}

export interface ShiftLabOptions {
  /** The upshift compared: from this gear to the next ('2' gives 2→3). */
  from?: string;
  /** Upshift at this engine speed, rpm; default the story's (90 % of the limit). */
  shiftRpm?: CrankRpm;
  /** The window shown: before and after the start of the shift, s. */
  beforeS?: Seconds;
  afterS?: Seconds;
  /** Simulation step, s, and samples kept per second. */
  dt?: Seconds;
  rate?: number;
}


/** One run: the car from rest to the shift compared and `afterS` past it. @source gearboxes/robot-shift */
export function shiftRun(records: CarDriveRecords, engine: EngineSpec, control: 'amt' | 'manual', o: ShiftLabOptions = {}): ShiftRun {
  const cd = carDriveOf(records);
  const spec = vehicleLoadSpec(cd);
  if (control === 'amt' && !spec.control.amt) throw new Error(`${cd.car.id}: its gearbox has no automated manual`);
  const load = new VehicleLoad(spec);
  const sim = new EngineSim(synthConfig(buildEngine(engine)).sim);
  sim.attach(new LoadedCrank(cd.map, load));
  load.command({ kind: 'vehicle', action: 'amt', on: control === 'amt' });
  const story = new DriveStory(cd, load, sim, { ...defaultStory(cd), idleS: Seconds(0.3), ...(o.shiftRpm ? { shiftRpm: o.shiftRpm } : {}), keepFoot: control === 'amt' });
  const from = o.from ?? '2';
  const at = cd.gears.findIndex((g) => g.name === from);
  if (at < 0 || at >= cd.gears.length - 1) throw new Error(`${cd.car.id}: no upshift from ${from}`);
  const dt = o.dt ?? 1 / 2000;
  const before = o.beforeS ?? 0.3;
  const after = o.afterS ?? 1;
  const every = Math.max(1, Math.round(1 / (dt * (o.rate ?? 500))));
  const solver = load.vehicle.solver;
  const clutch = spec.control.clutch;
  // A ring of the last `before` seconds, so the window can start ahead of the shift.
  const ring: Array<{ time: number; accel: number; rpm: number }> = [];
  const keep = Math.ceil(before / (dt * every)) + 1;
  const run: ShiftRun = {
    control, t: [], accel: [], rpm: [], from, to: cd.gears[at + 1]!.name, rpmBefore: CrankRpm(0), speedBefore: MetresPerS(0),
    gapStart: Seconds(Number.NaN), gapEnd: Seconds(Number.NaN), locked: Seconds(Number.NaN), rpmLocked: CrankRpm(Number.NaN), rpmGearLocked: CrankRpm(Number.NaN), rpmWheelsLocked: CrankRpm(Number.NaN), speedAfter: MetresPerS(Number.NaN), steps: [],
  };
  let start = Number.NaN;
  let carried = 0;
  let n = 0;
  let phase: AmtPhase = 'idle';
  let phaseAt = 0;
  const amt = load.amt;
  const output = memberIndex(spec.drivetrain, cd.box.spec.output);
  const newRatio = cd.gears[at + 1]!.ratio;
  // The driver's own shift begins when the foot comes off (the story's lift), the actuator's with the lever.
  while (story.time < 60) {
    story.drive(Seconds(dt));
    if (Number.isNaN(start) && ((story.phase === 'lift' && story.shifts.length === at) || (story.shifts.length === at + 1 && story.phase === 'shift' && control === 'amt'))) {
      start = story.time - dt;
      // Samples are counted from the start of the shift, so every run has the same ones, wherever its shift fell.
      n = 0;
      run.rpmBefore = sim.rpm;
      run.speedBefore = load.chassis.v;
      carried = Math.abs(solver.torque[clutch]!);
      for (const s of ring) {
        run.t.push(Seconds(s.time - start));
        run.accel.push(MetresPerS2(s.accel));
        run.rpm.push(CrankRpm(s.rpm));
      }
    }
    sim.step(Seconds(dt));
    const time = story.time;
    if (!Number.isNaN(start)) {
      const since = time - start;
      const torque = Math.abs(solver.torque[clutch]!);
      if (Number.isNaN(run.gapStart) && torque < GAP_SHARE * carried) run.gapStart = Seconds(since);
      else if (!Number.isNaN(run.gapStart) && Number.isNaN(run.gapEnd) && torque >= GAP_SHARE * carried) run.gapEnd = Seconds(since);
      const shifting = amt?.active || story.phase === 'lift' || story.phase === 'shift';
      if (Number.isNaN(run.locked) && !Number.isNaN(run.gapEnd) && solver.state[clutch] === LOCKED && !shifting) {
        run.locked = Seconds(since);
        run.rpmLocked = sim.rpm;
        run.rpmGearLocked = CrankRpm(solver.memberSpeed(output) * newRatio * RPM_PER_RAD_S);
        const bus = load.vehicle.bus;
        run.rpmWheelsLocked = CrankRpm((cd.driven.reduce((sum, i) => sum + bus.omega[i]!, 0) / cd.driven.length) * cd.axle.ratio * newRatio * RPM_PER_RAD_S);
      }
      if (amt && amt.phase !== phase) {
        if (phase !== 'idle') run.steps.push({ phase, s: Seconds(since - phaseAt) });
        phase = amt.phase;
        phaseAt = since;
      }
      if (n++ % every === 0) {
        run.t.push(Seconds(since));
        run.accel.push(load.chassis.ax);
        run.rpm.push(sim.rpm);
      }
      // Half a step of slack: the sum of the steps may fall a rounding short of the round second.
      const over = since >= after - dt / 2;
      if (over && Number.isNaN(run.speedAfter)) run.speedAfter = load.chassis.v;
      if (over && !Number.isNaN(run.locked)) break;
    } else if (n++ % every === 0) {
      ring.push({ time, accel: load.chassis.ax, rpm: sim.rpm });
      if (ring.length > keep) ring.shift();
    }
  }
  if (Number.isNaN(start)) throw new Error(`${cd.car.id}: the drive never shifted from ${from}`);
  return run;
}

/** The two runs of demonstration 15 on the same records. */
export function shiftComparison(records: CarDriveRecords, engine: EngineSpec, o: ShiftLabOptions = {}): { manual: ShiftRun; amt: ShiftRun } {
  return { manual: shiftRun(records, engine, 'manual', o), amt: shiftRun(records, engine, 'amt', o) };
}

