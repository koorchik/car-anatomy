// The skidpad (suspensions plan, the handling scene, steps 1–2; stage P12a): the free car on a circle of Car and
// Driver's 300 ft diameter (45.72 m radius; docs/suspension-research/real_car_data.md), turning left, the speed raised
// slowly so the lateral acceleration grows by SKIDPAD_RAMP_G_PER_S, until the car cannot hold the circle.
//
// What it gives (constant radius, as ISO 4138 describes the method):
// - the understeer angle δ − L/R_path against the lateral acceleration, R_path = u/r the radius the car actually drives,
//   so a driver who lets the car run a little wide does not bend the line; its slope over the linear range
//   (LINEAR_RANGE_G, where the linear compliance holds too) is the understeer gradient, rad per g;
// - the limit: the most lateral acceleration the car held (low-passed over FILTER_S) before it ran wide off the circle
//   (understeer), spun (oversteer) or went over.
//
// The run is computed ahead in portions (advance), like the roll scene's sweep, and recorded every SAMPLE_EVERY_S so a
// page can play it back at any speed. The step is a parameter: the same run at 1/3000 and 1/1000 s agrees within 1 %.
// No DOM.

import { G } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { CirclePath, DEFAULT_DRIVER, PathFollower, SpeedController, type DriverParams } from './driver.ts';
import type { FreeCar, FreeCarOptions } from './free-car.ts';
import { freeCarOf } from './own-tyres.ts';
import { newRollState, type RollState } from './roll.ts';

/** Car and Driver's skidpad: a circle 300 ft across, m. @source suspension/skidpad */
export const SKIDPAD_RADIUS_M = (300 * 0.3048) / 2;
/** Lateral acceleration the run starts at, g, the time it holds it to settle, s, and how fast it rises after, g/s.
 *  @source suspension/skidpad */
export const SKIDPAD_START_G = 0.05;
/** @source suspension/skidpad */
export const SKIDPAD_SETTLE_S = 1.5;
/** @source suspension/skidpad */
export const SKIDPAD_RAMP_G_PER_S = 0.05;
/** The understeer gradient is the slope over this range of lateral acceleration, g. @source suspension/understeer */
export const LINEAR_RANGE_G: readonly [number, number] = [0.1, 0.4];
/** Time constant of the low-pass filter on the lateral acceleration the limit reads, s. @source suspension/skidpad */
export const FILTER_S = 0.5;
/** Within this of the circle, m, the car still holds it: the limit counts only what it held there.
 *  @source suspension/skidpad */
export const HELD_M = 2;
/** Off the circle by this much, m, the car has run wide; sideways by this much, rad, it has spun.
 *  @source suspension/skidpad */
export const WIDE_M = 3;
/** @source suspension/skidpad */
export const SPIN_RAD = 0.25;
/** Interval of the recorded samples, s. @source suspension/numerics */
export const SAMPLE_EVERY_S = 0.02;
/** The longest run, s, and the lateral acceleration it stops asking more past, g. */
export const SKIDPAD_MAX_S = 60;
/** @source suspension/skidpad */
export const SKIDPAD_MAX_G = 1.8;

export type SkidpadEnd = 'running' | 'wide' | 'spin' | 'rollover' | 'end';

export interface SkidpadOptions {
  radiusM?: number;
  dt?: number;
  driver?: DriverParams;
  car?: FreeCarOptions;
  /** Stop asking for more lateral acceleration past this, g (the linear limit has no limit of its own). */
  maxG?: number;
  rampGPerS?: number;
  /** End the run ('end') once the filtered lateral acceleration passes this, g: the understeer breakdown needs only the
   *  linear range. */
  untilG?: number;
}

/** The recorded run, one sample every SAMPLE_EVERY_S. Per corner, sample-major: [k·4 + corner]. */
export interface SkidpadTrace {
  n: number;
  x: Float32Array;
  y: Float32Array;
  yaw: Float32Array;
  /** Speed along the car, m/s; side slip, rad; yaw rate, rad/s. */
  u: Float32Array;
  beta: Float32Array;
  r: Float32Array;
  /** Lateral acceleration, m/s², as the forces add up and low-passed. */
  ay: Float32Array;
  ayFiltered: Float32Array;
  /** The driver's front road-wheel steer and the understeer angle δ − L·r/u, rad. */
  steer: Float32Array;
  understeer: Float32Array;
  /** Off the circle, m (positive outside). */
  offset: Float32Array;
  z: Float32Array;
  roll: Float32Array;
  pitch: Float32Array;
  travel: Float32Array;
  fz: Float32Array;
  geometric: Float32Array;
  elastic: Float32Array;
  unsprung: Float32Array;
  camberRoad: Float32Array;
  /** Each wheel's steer and slip angle, rad, and its angle turned since the start, rad. */
  delta: Float32Array;
  alpha: Float32Array;
  spin: Float32Array;
}

/** What a run found. */
export interface SkidpadResult {
  /** Understeer gradient, rad per g, and the understeer angle at zero lateral acceleration it extrapolates to, rad;
   *  `linear` once the run has passed the whole linear range, so the fit no longer changes. */
  gradient: number;
  intercept: number;
  linear: boolean;
  /** The most lateral acceleration held, m/s², and when, s. */
  limitAy: number;
  limitT: number;
  end: SkidpadEnd;
}

const PER_CORNER = ['travel', 'fz', 'geometric', 'elastic', 'unsprung', 'camberRoad', 'delta', 'alpha', 'spin'] as const;
const SCALARS = ['x', 'y', 'yaw', 'u', 'beta', 'r', 'ay', 'ayFiltered', 'steer', 'understeer', 'offset', 'z', 'roll', 'pitch'] as const;

/** An empty trace for `capacity` samples; the manoeuvres of stage P12b record into the same shape (recordFreeCar), so
 *  one playback (sampleSkidpad) serves them all. */
export function newSkidpadTrace(capacity: number): SkidpadTrace {
  const t = { n: 0 } as SkidpadTrace;
  for (const k of SCALARS) t[k] = new Float32Array(capacity);
  for (const k of PER_CORNER) t[k] = new Float32Array(4 * capacity);
  return t;
}

/** Least squares of y on x: slope and intercept. */
function fitLine(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  if (n < 2) return { slope: Number.NaN, intercept: Number.NaN };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i]!;
    sy += ys[i]!;
  }
  const mx = sx / n;
  const my = sy / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i]! - mx) ** 2;
    sxy += (xs[i]! - mx) * (ys[i]! - my);
  }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx };
}

/** @source suspension/skidpad */
export class SkidpadRun {
  readonly chassis: Chassis;
  readonly car: FreeCar;
  readonly path: CirclePath;
  readonly radiusM: number;
  readonly dt: number;
  readonly trace: SkidpadTrace;
  end: SkidpadEnd = 'running';
  private readonly follower: PathFollower;
  private readonly speed: SpeedController;
  private readonly maxAy: number;
  private readonly ramp: number;
  private readonly untilAy: number;
  private ayF: number;
  private best = 0;
  private bestT = 0;
  private sinceSample = Infinity;

  constructor(chassis: Chassis, options: SkidpadOptions = {}) {
    this.chassis = chassis;
    const R = (this.radiusM = options.radiusM ?? SKIDPAD_RADIUS_M);
    this.dt = options.dt ?? 0.001;
    this.maxAy = (options.maxG ?? SKIDPAD_MAX_G) * G;
    this.ramp = (options.rampGPerS ?? SKIDPAD_RAMP_G_PER_S) * G;
    this.untilAy = (options.untilG ?? Infinity) * G;
    const driver = options.driver ?? DEFAULT_DRIVER;
    this.car = freeCarOf(chassis, options.car);
    // The circle's centre to the left of the start, the car on it heading along +x.
    this.path = new CirclePath(0, R, R);
    this.follower = new PathFollower(chassis.wheelbaseM, chassis.b, driver);
    this.speed = new SpeedController(driver);
    const u0 = Math.sqrt(SKIDPAD_START_G * G * R);
    this.car.steer = chassis.wheelbaseM / R;
    this.follower.reset(this.car.steer);
    this.car.place(0, 0, 0, u0, u0 / R);
    this.ayF = this.car.ay;
    this.trace = newSkidpadTrace(Math.ceil(SKIDPAD_MAX_S / SAMPLE_EVERY_S) + 2);
    this.record();
  }

  /** Lateral acceleration the run asks for at time t, m/s². */
  targetAy(t: number): number {
    return Math.min(this.maxAy, SKIDPAD_START_G * G + this.ramp * Math.max(0, t - SKIDPAD_SETTLE_S));
  }

  get done(): boolean {
    return this.end !== 'running';
  }

  /** Runs on for up to `budgetMs` of wall time (one sample at least); returns whether the run has ended. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    const steps = Math.max(1, Math.round(SAMPLE_EVERY_S / this.dt));
    while (!this.done) {
      for (let k = 0; k < steps && !this.done; k++) this.step();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  /** Runs to the end. */
  finish(): SkidpadResult {
    while (!this.advance(1000));
    return this.result();
  }

  private step(): void {
    const car = this.car;
    const dt = this.dt;
    const R = this.radiusM;
    const t = car.t;
    const target = this.targetAy(t);
    const ramping = t > SKIDPAD_SETTLE_S && target < this.maxAy;
    const vTarget = Math.sqrt(target * R);
    const vRate = ramping ? (this.ramp * R) / (2 * vTarget) : 0;
    car.setDrive(this.speed.accel(vTarget, vRate, car.u, dt));
    car.steer = this.follower.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
    car.step(dt);
    const w = dt / (FILTER_S + dt);
    this.ayF += w * (car.ay - this.ayF);
    if (Math.abs(this.follower.offset) < HELD_M && this.ayF > this.best) {
      this.best = this.ayF;
      this.bestT = car.t;
    }
    if (car.sim.rolledOver) this.end = 'rollover';
    else if (Math.abs(car.sideSlip) > SPIN_RAD || car.u <= 0) this.end = 'spin';
    else if (this.follower.offset > WIDE_M) this.end = 'wide';
    else if (car.t >= SKIDPAD_MAX_S || this.ayF > this.untilAy || (target >= this.maxAy && car.t > SKIDPAD_SETTLE_S + this.maxAy / this.ramp + 3)) this.end = 'end';
    this.sinceSample += dt;
    if (this.sinceSample >= SAMPLE_EVERY_S - 1e-9 || this.done) this.record();
  }

  private record(): void {
    if (this.trace.n >= this.trace.x.length) return;
    this.sinceSample = 0;
    recordFreeCar(this.trace, this.car, this.ayF, this.follower.offset);
  }

  /** Seconds the recorded run covers. */
  get seconds(): number {
    return Math.max(0, this.trace.n - 1) * SAMPLE_EVERY_S;
  }

  /** The gradient over the linear range and the limit, from what has been run so far. */
  result(): SkidpadResult {
    const tr = this.trace;
    const xs: number[] = [];
    const ys: number[] = [];
    const [lo, hi] = LINEAR_RANGE_G;
    for (let k = 0; k < tr.n; k++) {
      // The settling at the start is not part of the slow rise.
      if (k * SAMPLE_EVERY_S < SKIDPAD_SETTLE_S) continue;
      const g = tr.ay[k]! / G;
      // Only the first rise through the range: once the car has run wide or spun, a_y falls back through it with the
      // front wheels far past their peak, and those points say nothing of the gradient.
      if (g > hi) break;
      if (g >= lo) {
        xs.push(g);
        ys.push(tr.understeer[k]!);
      }
    }
    const fit = fitLine(xs, ys);
    const linear = this.done || this.ayF > hi * G;
    return { gradient: fit.slope, intercept: fit.intercept, linear, limitAy: this.best, limitT: this.bestT, end: this.end };
  }
}

/** Records the free car's present moment as the next sample of `tr` (with the filtered lateral acceleration and the
 *  offset from its path the run keeps), unless the trace is full. @source suspension/numerics */
export function recordFreeCar(tr: SkidpadTrace, car: FreeCar, ayFiltered: number, offset: number): void {
  if (tr.n >= tr.x.length) return;
  const o = car.sim.out;
  const k = tr.n;
  const L = car.chassis.wheelbaseM;
  tr.x[k] = car.x;
    tr.y[k] = car.y;
    tr.yaw[k] = car.yaw;
    tr.u[k] = car.u;
    tr.beta[k] = car.sideSlip;
    tr.r[k] = car.r;
    tr.ay[k] = car.ay;
    tr.ayFiltered[k] = ayFiltered;
    tr.steer[k] = car.steer;
    tr.understeer[k] = car.steer - (L * car.r) / Math.max(car.u, 0.1);
    tr.offset[k] = offset;
    tr.z[k] = o.z;
    tr.roll[k] = o.roll;
    tr.pitch[k] = o.pitch;
    const rest = car.chassis.restSupportN;
    for (let i = 0; i < 4; i++) {
      const j = 4 * k + i;
      tr.travel[j] = o.travel[i]!;
      tr.fz[j] = o.fz[i]!;
      tr.geometric[j] = o.geometricN[i]!;
      tr.elastic[j] = o.elasticN[i]! - rest[i]!;
      tr.unsprung[j] = o.unsprungN[i]! + o.antiN[i]!;
      tr.camberRoad[j] = o.camberRoad[i]!;
      tr.delta[j] = car.delta[i]!;
      tr.alpha[j] = car.alpha[i]!;
      tr.spin[j] = car.bus.angle[i]!;
    }
    tr.n = k + 1;
}

/** Runs a whole skidpad for a chassis. */
export const runSkidpad = (chassis: Chassis, options: SkidpadOptions = {}): { run: SkidpadRun; result: SkidpadResult } => {
  const run = new SkidpadRun(chassis, options);
  return { run, result: run.finish() };
};

/** One moment of a recorded run as a page draws it: the body as the roll scene's state, the car on the plane, the
 *  driver and the wheels. */
export interface SkidpadSample {
  roll: RollState;
  x: number;
  y: number;
  yaw: number;
  u: number;
  beta: number;
  /** Yaw rate, rad/s. */
  r: number;
  steer: number;
  understeer: number;
  offset: number;
  alpha: Float64Array;
  spin: Float64Array;
}

export const newSkidpadSample = (): SkidpadSample => ({
  roll: newRollState(), x: 0, y: 0, yaw: 0, u: 0, beta: 0, r: 0, steer: 0, understeer: 0, offset: 0,
  alpha: new Float64Array(4), spin: new Float64Array(4),
});

/** The run at `t` seconds (linear between samples, held past the end), into `out`. */
export function sampleSkidpad(trace: SkidpadTrace, t: number, out: SkidpadSample): SkidpadSample {
  const n = trace.n;
  const u = Math.min(Math.max(t / SAMPLE_EVERY_S, 0), Math.max(0, n - 1));
  const i = Math.min(Math.floor(u), Math.max(0, n - 2));
  const w = n > 1 ? u - i : 0;
  const j = Math.min(i + 1, n - 1);
  const l = (a: Float32Array, k: number, m: number): number => a[k]! + (a[m]! - a[k]!) * w;
  const s = out.roll;
  s.ay = l(trace.ay, i, j);
  s.z = l(trace.z, i, j);
  s.roll = l(trace.roll, i, j);
  s.pitch = l(trace.pitch, i, j);
  s.impossible = false;
  for (let c = 0; c < 4; c++) {
    const a = 4 * i + c;
    const b = 4 * j + c;
    s.travel[c] = l(trace.travel, a, b);
    s.fz[c] = l(trace.fz, a, b);
    s.geometric[c] = l(trace.geometric, a, b);
    s.elastic[c] = l(trace.elastic, a, b);
    s.unsprung[c] = l(trace.unsprung, a, b);
    s.camberRoad[c] = l(trace.camberRoad, a, b);
    out.alpha[c] = l(trace.alpha, a, b);
    out.spin[c] = l(trace.spin, a, b);
  }
  out.x = l(trace.x, i, j);
  out.y = l(trace.y, i, j);
  out.yaw = l(trace.yaw, i, j);
  out.u = l(trace.u, i, j);
  out.beta = l(trace.beta, i, j);
  out.r = l(trace.r, i, j);
  out.steer = l(trace.steer, i, j);
  out.understeer = l(trace.understeer, i, j);
  out.offset = l(trace.offset, i, j);
  return out;
}
