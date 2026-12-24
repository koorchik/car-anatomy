// The driver of the free car (suspensions plan, the free car; stage P12a): a speed controller and a path follower.
//
// Speed: a PI controller on the speed error with the target's own acceleration fed forward, its output the acceleration
// asked of the car (FreeCar.setDrive), held within ±ACCEL_LIMIT_G with the integral frozen while it is held.
//
// Path: pure pursuit (Coulter, CMU-RI-TR-92-01): from the rear axle, the arc tangent to the heading through the point
// of the path one look-ahead distance ahead has curvature κ = 2·y_l/ℓ², with y_l that point's offset across the car
// and ℓ its distance; the kinematic steer for it is atan(L·κ). A car that needs more steer than the kinematic one (any
// car that understeers) would settle outside the path with pure pursuit alone and weave about it, so an integral of the
// yaw-rate error u·κ − r adds what the tyres ask for: the car turns at the curvature pure pursuit wants as soon as it
// can, without first running wide; a slower integral of the cross-track error takes out the offset that a steadily
// rising demand (the skidpad's) would leave. The steer is held to a largest angle and a largest rate, as a human's
// hands are.
//
// The integral alone cannot carry what a fast car asks for. With an understeer gradient K, rad per m/s², a steady turn of
// curvature κ takes L·κ + K·u²·κ of steer, and at 300 km/h the second part is ten times the first. Pure pursuit gives only
// the first at once and the rest comes with the integral's lag, so the car swings about its line: from 180 km/h on that is
// hardly damped. The integral of the distance adds to it the more the faster the car goes, for one steer moves a fast car
// sideways sooner: with it the swing grows by itself from about 60 km/h on, on every car. So a driver who knows the car
// (PathFollower.understeer) steers for both parts at once and leaves the integral what is left, and one who drives fast
// goes without the integral of the distance (docs/vehicle-model.md, the section on steering the straight).
//
// The driver's parameters are part of the scenario (look-ahead time, its least distance, the steer rate, the gains)
// and are the same for every car it drives. No DOM, nothing allocated per step.

import type { State } from '../shared/state.ts';
import { G } from '../shared/units.ts';

export interface DriverParams {
  /** Look-ahead as time at the present speed, s, and its least distance, m. */
  previewS: number;
  previewMinM: number;
  /** Largest road-wheel steer, rad, and its largest rate, rad/s. */
  maxSteerRad: number;
  steerRateRad: number;
  /** Integral gains on the yaw-rate error, rad of steer per rad of yaw, and on the cross-track error, rad per (m·s). */
  yawIntegral: number;
  pathIntegral: number;
  /** Speed controller: proportional gain, 1/s, and integral gain, 1/s². */
  speedGain: number;
  speedIntegral: number;
  /** How fast the steering's integral fades, 1/s (absent: it does not): the lap's driver (stage C6b) leaves a corner's
   *  steer behind on the straight after it instead of weaving with it. */
  steerLeak?: number;
}

/** The driver of the scenes [our choice, not a measured driver]: 1 s of look-ahead and at least 6 m, 30° of road-wheel
 *  steer at 25°/s, the yaw rate caught up in about half a second, the speed held within a few tenths of a metre per
 *  second. For the seconds and the speeds of a skidpad: on a long straight from 60 km/h on it weaves (see the header).
 *  @source suspension/driver */
export const DEFAULT_DRIVER: DriverParams = Object.freeze({
  previewS: 1,
  previewMinM: 6,
  maxSteerRad: (30 * Math.PI) / 180,
  steerRateRad: (25 * Math.PI) / 180,
  yawIntegral: 0.3,
  pathIntegral: 0.08,
  speedGain: 1.5,
  speedIntegral: 0.5,
});

/** The acceleration the speed controller may ask, as a share of g either way. @source suspension/driver */
export const ACCEL_LIMIT_G = 0.6;

export class SpeedController {
  readonly params: DriverParams;
  private integral = 0;

  constructor(params: DriverParams = DEFAULT_DRIVER) {
    this.params = params;
  }

  reset(): void {
    this.integral = 0;
  }

  /** Acceleration to ask, m/s², for target speed `target` (m/s, rising at `targetRate` m/s²) at speed `v`. */
  accel(target: number, targetRate: number, v: number, dt: number): number {
    const p = this.params;
    const e = target - v;
    const limit = ACCEL_LIMIT_G * G;
    const raw = targetRate + p.speedGain * e + this.integral;
    // The integral grows only while the output is free: no wind-up against the limit.
    if (Math.abs(raw) < limit || Math.sign(e) !== Math.sign(raw)) this.integral += dt * p.speedIntegral * e;
    return Math.max(-limit, Math.min(limit, targetRate + p.speedGain * e + this.integral));
  }
}

/** The creeping driver's speed, m/s, how fast it picks it up and slows for its stop, and the deceleration its brakes hold
 *  the car with, m/s² [our choice: a walking pace on which the springs follow the road as if it stood still].
 *  @source suspension/driver */
export const CREEP_MS = 0.4;
/** @source suspension/driver */
const CREEP_CHANGE = 0.3;
/** @source suspension/driver */
const CREEP_HOLD = 4;
/** The slowest it approaches the stop, m/s, so it gets there. @source suspension/driver */
const CREEP_LAST_MS = 0.05;
/** Distance from the stop at which the creeping driver puts the brakes on, m. @source suspension/driver */
const CREEP_STOP_M = 0.005;
/** The creeping driver's gains [our choice]. The foot of a 20° ramp asks 0.36·F_z of a wheel within a patch length,
 *  under half a second at this pace: the scenes' slower gains stall the car there for ten seconds and let it run off
 *  over the top at 2 m/s. These settle in about a third of a second. @source suspension/driver */
const CREEP_DRIVER: DriverParams = Object.freeze({ ...DEFAULT_DRIVER, speedGain: 8, speedIntegral: 25 });

/** Creeps to a place and holds the car there on its brakes (drivetrains plan, stage V2d): onto a ramp, into a ditch.
 *  The speed controller finds the drive the slope asks for. */
export class CreepDriver {
  /** Where to stop, m along the straight; Infinity creeps on. */
  readonly stopAt: number;
  readonly speedMs: number;
  /** The brakes are on, to stay. */
  holding = false;
  /** The speed it aims at now, m/s: it picks up from rest gently. */
  private aim = 0;
  private readonly speed = new SpeedController(CREEP_DRIVER);

  constructor(stopAt = Infinity, speedMs = CREEP_MS) {
    this.stopAt = stopAt;
    this.speedMs = speedMs;
  }

  /** Acceleration to ask, m/s², of a car at distance `x` moving at `u`. */
  accel(x: number, u: number, dt: number): number {
    const left = this.stopAt - x;
    if (left <= CREEP_STOP_M) this.holding = true;
    if (this.holding) return -CREEP_HOLD;
    const inTime = Math.max(CREEP_LAST_MS, Math.sqrt(2 * CREEP_CHANGE * left));
    this.aim = Math.min(this.speedMs, inTime, this.aim + CREEP_CHANGE * dt);
    return this.speed.accel(this.aim, 0, u, dt);
  }
}

/** Where a car stands relative to a path. */
export interface PathPoint {
  /** Distance along the path, m, and the signed distance off it, m (positive to the right of the path's direction). */
  s: number;
  offset: number;
}

/** A path on the plane, followed in the direction of growing s. */
export interface Path {
  /** The nearest point to (x, y), into `out`. */
  locate(x: number, y: number, out: PathPoint): PathPoint;
  /** The point at distance s along the path, into `out` as [x, y]. */
  point(s: number, out: Float64Array): Float64Array;
}

/** A circle of radius R about (cx, cy), driven anticlockwise (a left turn) from its point at angle `start`. */
export class CirclePath implements Path {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly start: number;

  constructor(cx: number, cy: number, radius: number, start = -Math.PI / 2) {
    this.cx = cx;
    this.cy = cy;
    this.radius = radius;
    this.start = start;
  }

  locate(x: number, y: number, out: PathPoint): PathPoint {
    const dx = x - this.cx;
    const dy = y - this.cy;
    let a = Math.atan2(dy, dx) - this.start;
    a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI));
    out.s = a * this.radius;
    // Outside an anticlockwise circle is to the right of its direction.
    out.offset = Math.sqrt(dx * dx + dy * dy) - this.radius;
    return out;
  }

  point(s: number, out: Float64Array): Float64Array {
    const a = this.start + s / this.radius;
    out[0] = this.cx + this.radius * Math.cos(a);
    out[1] = this.cy + this.radius * Math.sin(a);
    return out;
  }
}

/** The x axis, driven toward +x: the drive's straight (stage C6a). */
export class StraightPath implements Path {
  locate(x: number, y: number, out: PathPoint): PathPoint {
    out.s = x;
    // Left of the direction is +y, so the right is −y.
    out.offset = -y;
    return out;
  }

  point(s: number, out: Float64Array): Float64Array {
    out[0] = s;
    out[1] = 0;
    return out;
  }
}

/** The driver knows the car's understeer up to this lateral acceleration, m/s²: the end of the range its gradient is taken
 *  over (LINEAR_RANGE_G of skidpad.ts). Past it only the integral answers. @source vehicle/straight-steering */
export const KNOWN_ACC = 0.4 * G;

/** Pure pursuit with an integral of the cross-track error, a steer limit and a steer rate limit. */
export class PathFollower {
  readonly params: DriverParams;
  readonly wheelbaseM: number;
  /** Distance from the centre of mass back to the rear axle, m: pure pursuit steers the rear axle along the path. */
  readonly rearM: number;
  /** The car's understeer gradient as the driver knows it, rad per m/s²: 0 for one who has to find it out. */
  readonly understeer: number;
  /** The road-wheel steer it holds, rad. */
  steer = 0;
  /** The last cross-track error, m (positive: right of the path). */
  offset = 0;
  private integral = 0;
  private readonly at: PathPoint = { s: 0, offset: 0 };
  private readonly p = new Float64Array(2);

  constructor(wheelbaseM: number, rearM: number, params: DriverParams = DEFAULT_DRIVER, understeer = 0) {
    this.params = params;
    this.understeer = understeer;
    this.wheelbaseM = wheelbaseM;
    this.rearM = rearM;
  }

  /** Starts holding `steer` with nothing integrated. */
  reset(steer = 0): void {
    this.steer = steer;
    this.integral = 0;
    this.offset = 0;
  }

  /** For the hand-over between threads (stage C6a). */
  carry(state: State): void {
    this.steer = state.num(this.steer);
    this.integral = state.num(this.integral);
    this.offset = state.num(this.offset);
  }

  /** The steer for a car at (x, y) heading `yaw` at speed `u` turning at `yawRate`, after `dt` seconds of steering
   *  toward it. */
  update(path: Path, x: number, y: number, yaw: number, u: number, yawRate: number, dt: number): number {
    const p = this.params;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rx = x - this.rearM * cy;
    const ry = y - this.rearM * sy;
    path.locate(rx, ry, this.at);
    this.offset = this.at.offset;
    const ahead = Math.max(p.previewMinM, p.previewS * Math.abs(u));
    path.point(this.at.s + ahead, this.p);
    const dx = this.p[0]! - rx;
    const dy = this.p[1]! - ry;
    const lateral = -sy * dx + cy * dy;
    const l2 = dx * dx + dy * dy;
    const curvature = (2 * lateral) / Math.max(l2, 1e-6);
    // The steer of a steady turn on that curvature: the kinematic one and what the car's understeer adds.
    const pull = Math.max(-KNOWN_ACC, Math.min(KNOWN_ACC, u * u * curvature));
    const known = Math.atan(this.wheelbaseM * curvature) + this.understeer * pull;
    // Turning slower than the curvature asks, steer more; the integral stops growing while the steer is held at its
    // limit.
    if (p.steerLeak) this.integral -= this.integral * Math.min(1, p.steerLeak * dt);
    const want = known + this.integral;
    if (Math.abs(want) < p.maxSteerRad) this.integral += dt * (p.yawIntegral * (u * curvature - yawRate) + p.pathIntegral * this.offset);
    const target = Math.max(-p.maxSteerRad, Math.min(p.maxSteerRad, known + this.integral));
    const step = p.steerRateRad * dt;
    this.steer += Math.max(-step, Math.min(step, target - this.steer));
    return this.steer;
  }
}
