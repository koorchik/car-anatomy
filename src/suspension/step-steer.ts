// The step steer (suspensions plan, the handling scene; stage P12b), after ISO 7401: the car runs straight at 100 km/h,
// the front wheels are turned in one quick ramp to the angle that gives 4 m/s² of lateral acceleration once the car
// has settled, and held there. Open loop: no driver steers, and the throttle stays where it held the speed straight
// [our reading; the standard's own rule for the throttle was not verified]. The conditions, 100 km/h, 4 m/s² and the
// steer from 10 to 90 % in no more than 0.15 s, are those of docs/research/suspensions.md, 6 [primary fragment].
//
// What it gives, as the standard defines them (docs/suspension-research/metrics_scenarios.md, ISO 7401): the time from
// half the steer to 90 % of the steady yaw rate (the response time) and to its peak, the overshoot of the peak over the
// steady value, the same response time for the lateral acceleration, and the gains: steady yaw rate and lateral
// acceleration per radian of road-wheel steer (the standard divides by the steering-wheel angle; there is no steering
// wheel here, so the gains are per road-wheel angle).
//
// The angle is found first: three open-loop turns of 3 s, each scaled by how far its lateral acceleration fell from
// 4 m/s². The step itself is recorded for playback (as the skidpad's trace) and, every step, the yaw rate and the
// lateral acceleration, which the times are read from. In portions (advance), as the scene asks. No DOM.

import type { Metres, MetresPerS2 } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { SpeedController } from './driver.ts';
import type { FreeCar, FreeCarOptions } from './free-car.ts';
import { freeCarOf } from './own-tyres.ts';
import { newSkidpadTrace, recordFreeCar, SAMPLE_EVERY_S, type SkidpadTrace } from './skidpad.ts';

/** ISO 7401's speed, m/s, and steady lateral acceleration, m/s². */
export const STEP_SPEED_MS = 100 / 3.6;
/** @source suspension/step-steer */
export const STEP_AY = 4;
/** The steer ramps from nothing to the whole angle in this long, s: 10 to 90 % in 0.8 of it, inside the 0.15 s.
 *  @source suspension/step-steer */
export const STEP_RAMP_S = 0.1;
/** Straight before the step, s, and held after it, s. */
export const STEP_LEAD_S = 1;
/** @source suspension/step-steer */
export const STEP_HOLD_S = 4;
/** The trimming turns that find the angle: how many, and how long each holds, s. @source suspension/numerics */
const TRIM_TURNS = 3;
/** @source suspension/numerics */
const TRIM_HOLD_S = 3;
/** The steady values are the mean over this last stretch of the hold, s. */
const STEADY_S = 1;

export interface StepSteerOptions {
  dt?: number;
  car?: FreeCarOptions;
  speedMs?: number;
  ay?: number;
}

export interface StepSteerResult {
  /** The road-wheel angle of the step, rad, and the steady yaw rate, rad/s, and lateral acceleration, m/s², it gave. */
  steer: number;
  yawRate: number;
  ay: number;
  /** From half the steer: to 90 % of the steady yaw rate, to its peak, and to 90 % of the steady lateral acceleration, s. */
  responseTime: number;
  peakTime: number;
  ayResponseTime: number;
  /** The yaw rate's peak over its steady value, less one. */
  overshoot: number;
  /** Steady yaw rate per radian of steer, 1/s, and lateral acceleration per radian, m/s². */
  yawGain: number;
  ayGain: number;
  /** The steer's rise from 10 to 90 %, s. */
  steerRise: number;
}

/** When `a` first rises through `level` at or after `from` seconds, s, interpolated between its samples `dt` apart. */
export function crossing(a: ArrayLike<number>, level: number, dt: number, from = 0): number {
  for (let k = Math.max(1, Math.ceil(from / dt)); k < a.length; k++) {
    if (a[k]! >= level && a[k - 1]! < level) return (k - 1 + (level - a[k - 1]!) / (a[k]! - a[k - 1]!)) * dt;
  }
  return Number.NaN;
}

/** @source suspension/step-steer */
export class StepSteerRun {
  readonly chassis: Chassis;
  readonly dt: number;
  readonly speedMs: number;
  readonly targetAy: number;
  readonly car: FreeCar;
  /** The recorded step, for playback. */
  readonly trace: SkidpadTrace;
  /** Every step of the step run: the steer, rad, the yaw rate, rad/s, and the lateral acceleration, m/s². */
  readonly steerAt: Float32Array;
  readonly yawAt: Float32Array;
  readonly ayAt: Float32Array;
  /** The road-wheel angle the step goes to, rad: trimmed until the run's own is set. */
  steer = 0;
  private readonly options: FreeCarOptions;
  private readonly speed = new SpeedController();
  private trims = 0;
  /** The trimming turn's lateral acceleration summed over its steady stretch, and how many steps. */
  private sum = 0;
  private count = 0;
  private trimCar: FreeCar | null = null;
  private drive = 0;
  private k = 0;
  private sinceSample = Infinity;
  private finished = false;

  constructor(chassis: Chassis, options: StepSteerOptions = {}) {
    this.chassis = chassis;
    this.dt = options.dt ?? 0.001;
    this.speedMs = options.speedMs ?? STEP_SPEED_MS;
    this.targetAy = options.ay ?? STEP_AY;
    this.options = options.car ?? {};
    this.car = freeCarOf(chassis, this.options);
    const steps = Math.round((STEP_LEAD_S + STEP_HOLD_S) / this.dt) + 1;
    this.steerAt = new Float32Array(steps);
    this.yawAt = new Float32Array(steps);
    this.ayAt = new Float32Array(steps);
    this.trace = newSkidpadTrace(Math.ceil((STEP_LEAD_S + STEP_HOLD_S) / SAMPLE_EVERY_S) + 2);
    // The first guess: the kinematic angle for the radius of the turn and 2°/g of understeer.
    const R = (this.speedMs * this.speedMs) / this.targetAy;
    this.steer = chassis.wheelbaseM / R + ((2 * Math.PI) / 180) * (this.targetAy / 9.81);
  }

  get done(): boolean {
    return this.finished;
  }

  /** Seconds the recorded step covers. */
  get seconds(): number {
    return Math.max(0, this.trace.n - 1) * SAMPLE_EVERY_S;
  }

  /** The steer the step asks at `t` seconds of the step run. */
  steerOf(t: number): number {
    return this.steer * Math.min(1, Math.max(0, (t - STEP_LEAD_S) / STEP_RAMP_S));
  }

  /** Runs on for up to `budgetMs` of wall time; returns whether the run is done. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    const chunk = Math.max(1, Math.round(SAMPLE_EVERY_S / this.dt));
    while (!this.finished) {
      for (let n = 0; n < chunk && !this.finished; n++) {
        if (this.trims < TRIM_TURNS) this.trimStep();
        else this.stepStep();
      }
      if (performance.now() >= until) break;
    }
    return this.finished;
  }

  finish(): StepSteerResult {
    while (!this.advance(1000));
    return this.result()!;
  }

  /** A car straight at speed with its throttle found by the speed controller holding it there. */
  private straightCar(car: FreeCar): number {
    car.steer = 0;
    car.place(0, 0, 0, this.speedMs, 0);
    this.speed.reset();
    let accel = 0;
    for (let t = 0; t < 1; t += this.dt) {
      accel = this.speed.accel(this.speedMs, 0, car.u, this.dt);
      car.setDrive(accel);
      car.step(this.dt);
    }
    // Back on the start line at the speed, the throttle kept.
    car.place(0, 0, 0, this.speedMs, 0);
    return accel;
  }

  private trimStep(): void {
    let car = this.trimCar;
    if (!car) {
      car = this.trimCar = freeCarOf(this.chassis, this.options);
      this.drive = this.straightCar(car);
      this.k = 0;
    }
    const t = this.k * this.dt;
    car.steer = this.steer * Math.min(1, t / STEP_RAMP_S);
    car.setDrive(this.drive);
    car.step(this.dt);
    this.k++;
    if (t >= TRIM_HOLD_S - STEADY_S) {
      this.sum += car.ay;
      this.count++;
    }
    if (t >= TRIM_HOLD_S || car.sim.rolledOver) {
      const ay = this.sum / Math.max(1, this.count);
      // Scaled toward the target; a turn that failed (spun, rolled) halves the angle instead.
      this.steer *= ay > 0.1 && Number.isFinite(ay) && !car.sim.rolledOver ? Math.min(2, this.targetAy / ay) : 0.5;
      this.sum = 0;
      this.count = 0;
      this.trims++;
      this.trimCar = null;
      if (this.trims === TRIM_TURNS) {
        this.drive = this.straightCar(this.car);
        this.k = 0;
        this.record();
      }
    }
  }

  private stepStep(): void {
    const car = this.car;
    const t = this.k * this.dt;
    car.steer = this.steerOf(t);
    car.setDrive(this.drive);
    car.step(this.dt);
    this.k++;
    if (this.k < this.steerAt.length) {
      this.steerAt[this.k] = car.steer;
      this.yawAt[this.k] = car.r;
      this.ayAt[this.k] = car.ay;
    }
    this.sinceSample += this.dt;
    if (this.k >= this.steerAt.length - 1 || car.sim.rolledOver) this.finished = true;
    if (this.sinceSample >= SAMPLE_EVERY_S - 1e-9 || this.finished) this.record();
  }

  private record(): void {
    this.sinceSample = 0;
    recordFreeCar(this.trace, this.car, this.car.ay as MetresPerS2, 0 as Metres);
  }

  /** The step's numbers, once it is done; null before. */
  result(): StepSteerResult | null {
    if (!this.finished) return null;
    const dt = this.dt;
    const n = this.k;
    const steady = (a: Float32Array): number => {
      const from = Math.max(0, n - Math.round(STEADY_S / dt));
      let s = 0;
      for (let k = from; k < n; k++) s += a[k]!;
      return s / Math.max(1, n - from);
    };
    const r = steady(this.yawAt);
    const ay = steady(this.ayAt);
    const half = crossing(this.steerAt, 0.5 * this.steer, dt);
    let peak = 0;
    let peakK = 0;
    for (let k = 0; k < n; k++) {
      if (this.yawAt[k]! > peak) {
        peak = this.yawAt[k]!;
        peakK = k;
      }
    }
    return {
      steer: this.steer,
      yawRate: r,
      ay,
      responseTime: crossing(this.yawAt, 0.9 * r, dt, half) - half,
      peakTime: peakK * dt - half,
      ayResponseTime: crossing(this.ayAt, 0.9 * ay, dt, half) - half,
      overshoot: peak / r - 1,
      yawGain: r / this.steer,
      ayGain: ay / this.steer,
      steerRise: crossing(this.steerAt, 0.9 * this.steer, dt) - crossing(this.steerAt, 0.1 * this.steer, dt),
    };
  }
}

/** Runs a whole step steer for a chassis. */
export const runStepSteer = (chassis: Chassis, options: StepSteerOptions = {}): { run: StepSteerRun; result: StepSteerResult } => {
  const run = new StepSteerRun(chassis, options);
  return { run, result: run.finish() };
};
