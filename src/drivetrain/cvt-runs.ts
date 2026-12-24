// A CVT car on the road with its real engine (stage K14): EngineSim on a LoadedCrank drives CvtLoad, the way it would
// on the audio thread. A standing start at full throttle in each mode, recorded for the tests, the scripts and the
// page's demonstration 12, which replays the record (decision 7 of the gearbox plan: labs are computed ahead).
// No DOM: the page computes the run in slices between frames (CvtRun.advance).

import { synthConfig } from '../audio/synth-config.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import { CrankRpm, KmPerH, Millimetres, NewtonMetres, type Radians, Rpm, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import { CvtLoad, type CvtReadings } from '../vehicle/cvt-load.ts';
import type { CvtMode } from './control/cvt.ts';
import { cvtLoadSpec, type CvtDrive } from './cvt-car.ts';
import { variatorPose } from './variator.ts';

/**
 * The cruising driver: eases from this far below the speed, m/s; pedal per second for a m/s short and for a m/s² too many.
 * @source gearboxes/cvt-run
 */
const CRUISE_FROM = 1.5;
/** @source gearboxes/cvt-run */
const CRUISE_KI = 0.06;
/** @source gearboxes/cvt-run */
const CRUISE_KP = 0.2;
/** @source gearboxes/cvt-run */
const CRUISE_FILTER_S = 0.3;

export interface CvtRig {
  cd: CvtDrive;
  sim: EngineSim;
  crank: LoadedCrank<CvtReadings>;
  load: CvtLoad;
  /** Step, s: the drivetrain's stable step, at most 1 ms. */
  dt: Seconds;
}

/** The car in D with the brake on and the engine running at idle. */
export function cvtRig(cd: CvtDrive, mode: CvtMode = 'sport'): CvtRig {
  const spec = cvtLoadSpec(cd);
  const load = new CvtLoad(spec);
  load.control.mode = mode;
  load.control.brake = 1;
  const sim = new EngineSim(synthConfig(buildEngine(cd.engine)).sim);
  const crank = new LoadedCrank<CvtReadings>(cd.map, load);
  sim.attach(crank);
  sim.startImmediately();
  return { cd, sim, crank, load, dt: Seconds(Math.min(0.001, spec.maxStepS)) };
}

/** One recorded instant of a run. */
export interface CvtSample {
  t: Seconds;
  /** Road speed, km/h. */
  kmh: KmPerH;
  /** The driver's pedal and the engine's charge, 0…1. */
  pedal: number;
  charge: number;
  /** Engine speed and the control's target, rpm. */
  rpm: CrankRpm;
  targetRpm: CrankRpm;
  /** Pulley ratio and the box's overall ratio. */
  ratio: number;
  overall: number;
  /** Working radii, mm, and the movable sheaves' travel from the smallest radius, mm. */
  rp: Millimetres;
  rs: Millimetres;
  primaryShift: Millimetres;
  secondaryShift: Millimetres;
  /** The chain's length at this pose, mm. */
  length: Millimetres;
  /** How far the chain has run since the start of the record, mm: the primary's turn times its working radius. */
  chainTravel: Millimetres;
  /** Converter slip, rpm (pump minus turbine), and whether the lock-up clutch holds or slips. */
  slipRpm: Rpm;
  /** Angles of the members the 3D turns, rad: the primary and secondary pulleys, the output shaft. */
  primaryAngle: Radians;
  secondaryAngle: Radians;
  outputAngle: Radians;
  /** The belt's capacity and the torque it carried, N·m. */
  capacityNm: NewtonMetres;
  beltNm: NewtonMetres;
}

export interface CvtRunOptions {
  mode: CvtMode;
  /** Length of the run after the brake is released, s. */
  seconds: Seconds;
  /** Time on the brake before the start, s. */
  holdS?: Seconds;
  /** The pedal after the brake lets go, 0…1: full throttle unless named. */
  pedal?: number;
  /** From this road speed on, km/h, the driver eases the pedal to hold it; Infinity (unless named) keeps the pedal. */
  cruiseKmh?: KmPerH;
  /** One sample every this many seconds. */
  every?: Seconds;
}

/**
 * A standing start, at full throttle unless `pedal` says otherwise, recorded: computed in slices (advance) so a page
 * can spread it over frames.
 * The brake holds the car for `holdS` with the pedal up, then lets go as the pedal goes down.
 * @source gearboxes/cvt-run
 */
export class CvtRun {
  readonly rig: CvtRig;
  readonly o: Required<CvtRunOptions>;
  readonly samples: CvtSample[] = [];
  /** Time to 100 km/h from the start, s; null until reached. */
  zeroTo100S: Seconds | null = null;
  /** The driver's foot in a cruise: 0 until the speed is reached, then the pedal held on average. */
  private foot = 0;
  private cruising = false;
  private t = 0;
  private next = 0;
  private lastV = 0;
  /** The car's acceleration as the driver feels it, low-passed, m/s². */
  private accel = 0;
  private travel = 0;
  private lastPrimary = Number.NaN;
  private lastRp = 0;
  private readonly members: { primary: number; secondary: number; output: number };

  constructor(cd: CvtDrive, o: CvtRunOptions) {
    this.o = { holdS: Seconds(1), every: Seconds(0.02), pedal: 1, cruiseKmh: KmPerH(Number.POSITIVE_INFINITY), ...o };
    this.rig = cvtRig(cd, o.mode);
    const core = this.rig.load.spec.drivetrain;
    const at = (id: string) => core.members.indexOf(id);
    this.members = { primary: at(cd.variator.primary), secondary: at(cd.variator.secondary), output: at(cd.box.spec.output) };
  }

  get done(): boolean {
    return this.t >= this.o.holdS + this.o.seconds - 1e-9;
  }

  /** Steps the run on by up to `seconds` of simulated time. */
  advance(seconds: Seconds): void {
    const r = this.rig;
    const end = Math.min(this.o.holdS + this.o.seconds, this.t + seconds);
    const c = r.load.control;
    while (this.t < end - 1e-12) {
      const started = this.t >= this.o.holdS;
      c.brake = started ? 0 : 1;
      r.sim.pedal = started ? this.pedal(r.load.chassis.v, r.dt) : 0;
      r.sim.step(r.dt);
      this.t += r.dt;
      const v = r.load.chassis.v;
      this.accel += (((v - this.lastV) / r.dt - this.accel) * r.dt) / CRUISE_FILTER_S;
      const since = this.t - this.o.holdS;
      if (started && this.zeroTo100S === null && v >= 100 / 3.6) this.zeroTo100S = Seconds(since - (r.dt * (v - 100 / 3.6)) / Math.max(v - this.lastV, 1e-9));
      this.lastV = v;
      if (this.t >= this.next - 1e-9) {
        this.samples.push(this.sample(since));
        this.next += this.o.every;
      }
    }
  }

  /**
   * The driver's pedal at this road speed, m/s: the run's own, and in a cruise one that holds its speed, more pedal when
   * slower, moving no faster than a foot that is in no hurry [estimates].
   */
  private pedal(v: number, h: number): number {
    const { pedal, cruiseKmh } = this.o;
    const error = cruiseKmh / 3.6 - v;
    if (!this.cruising) {
      // The foot starts to come up a little before the speed is there.
      if (error > CRUISE_FROM) return pedal;
      this.cruising = true;
      this.foot = pedal;
    }
    this.foot = Math.min(pedal, Math.max(0, this.foot + h * (CRUISE_KI * error - CRUISE_KP * this.accel)));
    return this.foot;
  }

  /** The whole run at once. */
  finish(): this {
    this.advance(Seconds(this.o.holdS + this.o.seconds));
    return this;
  }

  private sample(t: number): CvtSample {
    const r = this.rig;
    const s = r.load.vehicle.solver;
    const c = r.load.control;
    const sp = c.spec;
    const pose = variatorPose(r.cd.variator, c.ratio(s));
    const primaryAngle = s.memberAngle(this.members.primary);
    if (!Number.isNaN(this.lastPrimary)) this.travel += (primaryAngle - this.lastPrimary) * ((pose.rp + this.lastRp) / 2);
    this.lastPrimary = primaryAngle;
    this.lastRp = pose.rp;
    return {
      t: Seconds(t),
      kmh: KmPerH(r.load.chassis.v * 3.6),
      pedal: r.sim.pedal,
      charge: Math.min(1, r.crank.lastCharge),
      rpm: r.sim.rpm,
      targetRpm: CrankRpm(c.targetOmega * RPM_PER_RAD_S),
      ratio: pose.ratio,
      overall: pose.ratio * sp.reduction,
      rp: pose.rp,
      rs: pose.rs,
      primaryShift: pose.primaryShift,
      secondaryShift: pose.secondaryShift,
      length: pose.length,
      chainTravel: Millimetres(this.travel),
      slipRpm: Rpm((s.memberSpeed(sp.pump) - s.memberSpeed(sp.turbine)) * RPM_PER_RAD_S),
      primaryAngle,
      secondaryAngle: s.memberAngle(this.members.secondary),
      outputAngle: s.memberAngle(this.members.output),
      capacityNm: c.capacityNm,
      beltNm: NewtonMetres(s.torque[sp.variator]!),
    };
  }
}

/** A whole standing start at full throttle. */
export const cvtRun = (cd: CvtDrive, o: CvtRunOptions): CvtRun => new CvtRun(cd, o).finish();
