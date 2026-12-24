// The car's lap replay (whole-car plan, the lap replay; stage C3b): ChassisSim in the prescribed mode plays the
// canonical lap, so the body heaves, rolls and pitches and each wheel carries its own load the way the springs, the
// dampers and the bars give it, not the quasi-static load the lap was worked out with.
//
// What it plays. The lap's accelerations after the chassis lag (LapTrace.axF, ayF: what the oil and the g-g meter see),
// not the quasi-static ones: the lap jumps from braking to cornering within a metre, which no tyre does, and a step of
// 1 g into the chassis rings its roll and pitch far past anything a car does. The speed is the lap's own.
//
// The tyre. The replay's chassis is the car's (the suspension catalogue's design with its bars), whose roll stiffness
// splits the lateral transfer otherwise than the lap's estimate (lap.ts, gripChassisFor). Its tyre is fitted to it by
// the lap's own rule (lapFitted through gripChassisOf): the whole replay car holds the lap's μ on a steady skidpad and
// braking straight, as the lap's car does. Without that, one car would be asked for the other's limit.
//
// Impossible samples. The lap asks each axle for no more than its friction ellipse at the quasi-static loads; the
// replay's loads swing past them (the body overshoots after a turn-in or a hard stop, the roll damping lets it), so an
// axle may briefly need more than it has at that moment. Each millisecond the replay asks axleUsageAtLoads what the
// lap's state needs at the replay's loads; a sample is impossible when that is more than IMPOSSIBLE_EXCESS over the
// ellipse (the nonlinear chassis' steady loads differ from the linear roll model's by about that much, so below it
// nothing is told apart). The replay counts them and their events; nothing is cut, the body plays on.
//
// A warm lap first, from the car at rest, then the recorded one, so the start carries the end's state as the lap's own
// three passes do. Deterministic: the same chassis, trace and tyre give the same numbers. No DOM, no allocation per step.

import type { Seconds } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { CHASSIS_STEP_S } from './chassis-sim.ts';
import { PrescribedSim } from './prescribed-sim.ts';
import { axleUsageAtLoads, gripChassisOf, newAxleUsage, type GripChassis } from './lap.ts';
import { newLapSample, sampleLap, type LapTrace } from '../vehicle/lap.ts';
import type { TyreSpec } from '../vehicle/vehicle.ts';

/** Interval of the recorded samples, s. @source suspension/numerics */
export const REPLAY_EVERY_S = 0.01;

/** Share over an axle's friction ellipse past which a sample of the replay is impossible (see the header).
 *  @source suspension/lap-transfer */
export const IMPOSSIBLE_EXCESS = 0.01;

/** A run of impossible samples. */
export interface ImpossibleEvent {
  /** Lap time it starts at and how long it lasts, s. */
  t: number;
  duration: number;
  /** The most any axle needed over its ellipse in it, as a share (0.02 is 2 %). */
  peak: number;
}

/** The lap as the chassis played it, one sample every REPLAY_EVERY_S from the start. Per corner FL, FR, RL, RR. */
export interface LapReplay {
  lapTime: number;
  every: number;
  n: number;
  /** Heave of the sprung centre of mass from design, m; roll (left side up) and pitch (nose down), rad. */
  z: Float32Array;
  roll: Float32Array;
  pitch: Float32Array;
  /** Per corner, sample-major [k·4 + corner]: travel from design (bump positive), m; tyre load, N. */
  travel: Float32Array;
  fz: Float32Array;
  /** How much of its friction circle each wheel uses, √((F_x/D_x)² + (F_y/D_y)²), and its two parts F_x/D_x (forward)
   *  and F_y/D_y (left): the axle's force shared between its two wheels by their peaks (the L2 lap's rule), so both
   *  wheels of an axle show the axle's share and a circle shows red only when its axle is past its ellipse. */
  usage: Float32Array;
  ux: Float32Array;
  uy: Float32Array;
  /** Bump stop force, N: positive on the bump stop, negative on the top-out stop. */
  stop: Float32Array;
  /** The most an axle needs over its ellipse at the replay's loads in each sample's interval, a share (negative: room). */
  excess: Float32Array;
  /** Impossible samples (excess over IMPOSSIBLE_EXCESS) and their runs. */
  impossible: Uint8Array;
  events: ImpossibleEvent[];
  /** Share of the lap's time that is impossible. */
  impossibleShare: number;
  /** The chassis went over (on tyres the replay's chassis cannot hold, ChassisSim.rolledOver), and when. */
  rolledOver: boolean;
  rolledAt: number;
  /** Each wheel's load standing still, N. */
  staticFz: Float32Array;
  /** Where the sprung centre of mass is ahead of the whole car's, m, and each contact point's x and y in the CG frame
   *  ([2·corner], [2·corner + 1]): what a picture needs to roll and pitch the body over the road. */
  sprungX: number;
  corners: Float32Array;
}

/** Plays a lap through a chassis in pieces (advance), so a page can spread the work; replayLap does it at once. */
export class LapReplayRunner {
  readonly replay: LapReplay;
  readonly gc: GripChassis;
  private readonly sim: PrescribedSim;
  private readonly trace: LapTrace;
  private readonly sample = newLapSample();
  private readonly usage = newAxleUsage();
  /** Steps done, of the warm lap and the recorded one. */
  private step = 0;
  private readonly warmSteps: number;
  private readonly totalSteps: number;
  private readonly perSample: number;
  private impossibleSteps = 0;
  private open: ImpossibleEvent | null = null;

  constructor(chassis: Chassis, trace: LapTrace, tyre: TyreSpec) {
    this.trace = trace;
    this.gc = gripChassisOf(chassis, tyre);
    this.sim = new PrescribedSim(chassis);
    this.sim.forces.tyres = [this.gc.tyres[0].set, this.gc.tyres[1].set];
    this.perSample = Math.round(REPLAY_EVERY_S / CHASSIS_STEP_S);
    const n = Math.ceil(trace.lapTime / REPLAY_EVERY_S);
    this.warmSteps = n * this.perSample;
    this.totalSteps = 2 * this.warmSteps;
    const f = (k: number): Float32Array => new Float32Array(k);
    this.replay = {
      lapTime: trace.lapTime, every: REPLAY_EVERY_S, n,
      z: f(n), roll: f(n), pitch: f(n), travel: f(4 * n), fz: f(4 * n), usage: f(4 * n), ux: f(4 * n), uy: f(4 * n), stop: f(4 * n), excess: f(n).fill(-Infinity),
      impossible: new Uint8Array(n), events: [], impossibleShare: 0, rolledOver: false, rolledAt: 0,
      staticFz: Float32Array.from(chassis.corners, (c) => c.staticN),
      sprungX: chassis.sprung.cgX,
      corners: Float32Array.from(chassis.corners.flatMap((c) => [c.x, c.y])),
    };
  }

  get done(): boolean {
    return this.step >= this.totalSteps;
  }

  /** Does up to `steps` milliseconds of the two laps; true once the replay is complete. */
  advance(steps: number): boolean {
    const { sim, trace, sample, replay } = this;
    const end = Math.min(this.totalSteps, this.step + steps);
    for (; this.step < end; this.step++) {
      const lapStep = this.step - (this.step >= this.warmSteps ? this.warmSteps : 0);
      const t = lapStep * CHASSIS_STEP_S;
      sampleLap(trace, t as Seconds, sample);
      sim.v = sample.v;
      sim.ax = sample.axF;
      sim.ay = sample.ayF;
      // The step's out describes the state it started from, at time t.
      sim.step();
      if (this.step < this.warmSteps) continue;
      const o = sim.out;
      if (sim.rolledOver) {
        if (!replay.rolledOver) {
          replay.rolledOver = true;
          replay.rolledAt = t;
        }
      }
      const k = Math.floor(lapStep / this.perSample);
      const excess = axleUsageAtLoads(this.gc, o.fz, sample.v, sample.axF, sample.ayF, this.usage).worst - 1;
      if (excess > replay.excess[k]!) replay.excess[k] = excess;
      if (excess > IMPOSSIBLE_EXCESS) {
        this.impossibleSteps++;
        replay.impossible[k] = 1;
        if (!this.open) {
          this.open = { t, duration: 0, peak: excess };
          replay.events.push(this.open);
        }
        this.open.duration = t + CHASSIS_STEP_S - this.open.t;
        if (excess > this.open.peak) this.open.peak = excess;
      } else {
        this.open = null;
      }
      if (lapStep % this.perSample === 0) {
        replay.z[k] = o.z;
        replay.roll[k] = o.roll;
        replay.pitch[k] = o.pitch;
        for (let i = 0; i < 4; i++) {
          const j = 4 * k + i;
          replay.travel[j] = o.travel[i]!;
          replay.fz[j] = o.fz[i]!;
          replay.stop[j] = o.stopN[i]!;
        }
        // Each axle's force shared between its wheels by their peaks, as the L2 lap shares it (lap-wheels.ts): both
        // wheels use the same share of their circles, the axle's. The chassis shares the side force by load, the
        // prescribed mode's rule for the body; by that rule the loaded outer wheel would show past its circle on an axle
        // that still has grip, which the L2 lap scene never shows.
        for (let a = 0; a < 2; a++) {
          const iL = 2 * a;
          const iR = iL + 1;
          const dx = o.limitXN[iL]! + o.limitXN[iR]!;
          const dy = o.limitYN[iL]! + o.limitYN[iR]!;
          // An axle with both wheels in the air has no force to make.
          const ux = dx > 0 ? (o.fx[iL]! + o.fx[iR]!) / dx : 0;
          const uy = dy > 0 ? (o.fy[iL]! + o.fy[iR]!) / dy : 0;
          const u = Math.sqrt(ux * ux + uy * uy);
          for (let i = iL; i <= iR; i++) {
            const j = 4 * k + i;
            // A wheel in the air makes no force and has none to make: shown empty, its axle's force on the other one.
            const air = o.limitXN[i]! <= 0 && o.limitYN[i]! <= 0;
            replay.ux[j] = air ? 0 : ux;
            replay.uy[j] = air ? 0 : uy;
            replay.usage[j] = air ? 0 : u;
          }
        }
      }
    }
    if (this.done) replay.impossibleShare = this.impossibleSteps / (this.totalSteps - this.warmSteps);
    return this.done;
  }
}

/** The lap `trace` played through `chassis` on `tyre` (see the header). */
export function replayLap(chassis: Chassis, trace: LapTrace, tyre: TyreSpec): LapReplay {
  const runner = new LapReplayRunner(chassis, trace, tyre);
  runner.advance(Infinity);
  return runner.replay;
}

/** What the replay shows at one moment: interpolated between samples, the wheels' numbers of the nearer sample. */
export interface ReplayState {
  z: number;
  roll: number;
  pitch: number;
  travel: Float64Array;
  fz: Float64Array;
  usage: Float64Array;
  ux: Float64Array;
  uy: Float64Array;
  /** Index of the nearer sample. */
  index: number;
}

export const newReplayState = (): ReplayState => ({ z: 0, roll: 0, pitch: 0, travel: new Float64Array(4), fz: new Float64Array(4), usage: new Float64Array(4), ux: new Float64Array(4), uy: new Float64Array(4), index: 0 });

/** The replay at lap time `time` (wrapped into the lap). Allocates nothing. */
export function replayAt(r: LapReplay, time: number, out: ReplayState): ReplayState {
  const T = r.lapTime;
  const tt = ((time % T) + T) % T;
  const x = tt / r.every;
  const i = Math.min(r.n - 1, Math.floor(x));
  const j = (i + 1) % r.n;
  const f = Math.min(1, Math.max(0, x - i));
  out.z = r.z[i]! + (r.z[j]! - r.z[i]!) * f;
  out.roll = r.roll[i]! + (r.roll[j]! - r.roll[i]!) * f;
  out.pitch = r.pitch[i]! + (r.pitch[j]! - r.pitch[i]!) * f;
  for (let c = 0; c < 4; c++) {
    const a = 4 * i + c;
    const b = 4 * j + c;
    out.travel[c] = r.travel[a]! + (r.travel[b]! - r.travel[a]!) * f;
    out.fz[c] = r.fz[a]! + (r.fz[b]! - r.fz[a]!) * f;
    out.usage[c] = r.usage[a]! + (r.usage[b]! - r.usage[a]!) * f;
    out.ux[c] = r.ux[a]! + (r.ux[b]! - r.ux[a]!) * f;
    out.uy[c] = r.uy[a]! + (r.uy[b]! - r.uy[a]!) * f;
  }
  out.index = f < 0.5 ? i : j;
  return out;
}
