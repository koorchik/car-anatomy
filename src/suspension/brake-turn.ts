// Braking (suspensions plan, the handling scene; stage P12b): braking in a turn, after ISO 7975, and a straight stop
// to compare with road tests.
//
// Braking in a turn, open loop as ISO 7975 is (docs/suspension-research/metrics_scenarios.md: "an open-loop test of how
// braking in a turn affects course holding"): the steer that holds a circle of BRAKE_RADIUS_M at BRAKE_AY is found by
// three trimming turns, as the step steer finds its angle; the car then drives the circle with that steer held and the
// speed held by the throttle, and at BRAKE_SETTLE_S the throttle closes and the brakes go on, ramping to the
// deceleration asked in BRAKE_RAMP_S, the steer still held. Its conditions here (100 m, 4 m/s², the decelerations offered) are our choice; the standard's
// own were not read [unverified]. A second after the brakes go on the run reads how far the car has left the circle it
// drove as they went on (outward positive: the front gave up first and it ran wide; inward: the rear lightened and the car tucked in) and how
// its yaw rate compares with what the circle would ask at the speed it has then.
//
// Every run brakes through a simple anti-lock (ABS): each wheel's brake torque is scaled down while its slip is past
// the slip of the tyre's peak force along the road at its static load, on the surface the wheel is on, and back up while
// under it [our model; real ABS works on wheel deceleration with pressure steps, and its laws are not published]. It
// knows the road, as no unit does: on ice a tyre holds the most at a tenth of the slip it takes on a dry road. The straight stop brakes from a
// speed to rest with a demand beyond the tyres, so the anti-lock sets the deceleration: its distance compares with
// road tests (tests/suspension-cars.test.ts). No DOM.

import type { Chassis } from './chassis.ts';
import { CirclePath, DEFAULT_DRIVER, SpeedController, type DriverParams, type PathPoint } from './driver.ts';
import { G } from './forces.ts';
import { FreeCar, type FreeCarOptions } from './free-car.ts';
import { newSkidpadTrace, recordFreeCar, SAMPLE_EVERY_S, type SkidpadTrace } from './skidpad.ts';
import { mfEval, newMfForces, type Tyre } from '../vehicle/tyre.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { SURFACE_MU, SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';

/** The circle, m, and the lateral acceleration on it before the brakes, m/s² [our choice, see the header]. */
export const BRAKE_RADIUS_M = 100;
/** @source suspension/brake-turn */
export const BRAKE_AY = 4;
/** The run holds the circle for this long before the brakes, s; the brakes then ramp in this long, s, and the run goes
 *  on for BRAKE_RUN_S. @source suspension/brake-turn */
export const BRAKE_SETTLE_S = 2;
/** @source suspension/brake-turn */
export const BRAKE_RAMP_S = 0.2;
/** @source suspension/brake-turn */
export const BRAKE_RUN_S = 2.5;
/** When the run reads its numbers, s after the brakes go on (ISO 7975 reads at one second [unverified]). */
export const BRAKE_READ_S = 1;
/** The pedal to the floor: asks FLOORED_OVER_GRIP of what the car's own tyres hold along the road, whatever they are,
 *  so the anti-lock sets the deceleration on every one of them. */
export const BRAKE_FLOORED = Infinity;
/** @source suspension/brake-turn */
const FLOORED_OVER_GRIP = 1.5;
/** The decelerations the scene offers, g. @source suspension/brake-turn */
export const BRAKE_DECELS_G: readonly number[] = [0.3, 0.5, 0.7, BRAKE_FLOORED];

/** How fast the anti-lock takes a wheel's brake off past the peak slip and gives it back under it, per second, as a
 *  share of the torque asked per unit of slip error over the peak slip. @source suspension/brake-turn */
const ABS_GAIN = 30;
/** The trimming turns that find the circle's steer: how many, and how long each, s. @source suspension/numerics */
const TRIM_TURNS = 3;
/** @source suspension/numerics */
const TRIM_HOLD_S = 3;

/** A tyre's peak braking force at load `fz` on a surface with this share of dry friction, and its slip there, by a scan
 *  of its Magic Formula. The slip stiffness does not depend on the road, so the peak moves in with the friction, and the
 *  scan with it. @source suspension/brake-turn */
function brakingPeak(tyre: Tyre, fz: number, surfaceMu = 1): { slip: number; forceN: number } {
  const o = newMfForces();
  let best = 0;
  let at = 0.1 * surfaceMu;
  for (let k = 0.01; k <= 0.4; k += 0.005) {
    mfEval(tyre.set, -k * surfaceMu, 0, 0, fz, surfaceMu, o);
    if (-o.fx > best) {
      best = -o.fx;
      at = k * surfaceMu;
    }
  }
  return { slip: at, forceN: best };
}

/** The slip of a tyre's peak force along the road at load `fz`, on a surface with this share of dry friction. */
export const peakSlip = (tyre: Tyre, fz: number, surfaceMu = 1): number => brakingPeak(tyre, fz, surfaceMu).slip;

/** What the car's four tyres hold along the road standing on them, m/s². */
const gripAlong = (car: FreeCar): number =>
  car.chassis.corners.reduce((sum, c, i) => sum + brakingPeak(car.tyres[i < 2 ? 0 : 1], c.staticN).forceN, 0) / car.chassis.massKg;

/** The anti-lock of the header: per wheel, the share of the asked brake torque it lets through. */
export class AntiLock {
  readonly share = new Float64Array(WHEELS).fill(1);
  private readonly target = new Float64Array(WHEELS);
  /** The surface each target is of. */
  private readonly surfaceMu = new Float64Array(WHEELS);

  constructor(car: FreeCar) {
    this.aim(car);
  }

  /** The slip to hold on the surface each wheel is on now. */
  private aim(car: FreeCar): void {
    for (let i = 0; i < WHEELS; i++) {
      const mu = car.sim.surfaceMu[i]!;
      if (mu === this.surfaceMu[i]) continue;
      this.surfaceMu[i] = mu;
      this.target[i] = peakSlip(car.tyres[i < 2 ? 0 : 1], car.chassis.corners[i]!.staticN, mu);
    }
  }

  reset(): void {
    this.share.fill(1);
  }

  /** Scales the brake torques the drive set on the car's bus, from each wheel's slip at the start of the step. */
  apply(car: FreeCar, dt: number): void {
    const bus = car.bus;
    this.aim(car);
    for (let i = 0; i < WHEELS; i++) {
      const vx = bus.vx[i]!;
      const slip = vx > 1 ? (bus.omega[i]! * bus.rEff[i]! - vx) / vx : 0;
      const target = this.target[i]!;
      const s = this.share[i]! + (dt * ABS_GAIN * (target + Math.min(0, slip))) / target;
      this.share[i] = Math.min(1, Math.max(0, s));
      bus.brakeNm[i] = bus.brakeNm[i]! * this.share[i]!;
    }
  }
}

export interface BrakeTurnOptions {
  dt?: number;
  car?: FreeCarOptions;
  driver?: DriverParams;
  /** Deceleration asked, g; BRAKE_FLOORED for the pedal to the floor. */
  decelG?: number;
}

export interface BrakeTurnResult {
  /** BRAKE_READ_S after the brakes go on: off the circle, m (outward positive), the yaw rate over the circle's at that
   *  speed (u/R) less one, and the side slip's change, rad. */
  offsetM: number;
  yawRatio: number;
  slipChange: number;
  /** The deceleration the car reached, m/s² (mean over the read second), and whether the anti-lock worked. */
  decel: number;
  absActive: boolean;
}

/** @source suspension/brake-turn */
export class BrakeTurnRun {
  readonly chassis: Chassis;
  readonly dt: number;
  readonly decel: number;
  readonly car: FreeCar;
  readonly trace: SkidpadTrace;
  /** The circle the car drove when the brakes went on (null before). */
  path: CirclePath | null = null;
  /** The steer held through the run, rad: trimmed until the run's own starts. */
  steer: number;
  private readonly options: FreeCarOptions;
  private readonly speed: SpeedController;
  private readonly abs: AntiLock;
  private readonly u0: number;
  private readonly at: PathPoint = { s: 0, offset: 0 };
  private trims = 0;
  private trimCar: FreeCar | null = null;
  private sum = 0;
  private count = 0;
  private brakeAt = Number.NaN;
  private offset = 0;
  private sinceSample = Infinity;
  private finished = false;
  private readAt: { offset: number; yaw: number; slip: number; u: number } | null = null;
  private startSlip = 0;
  private startU = 0;
  private absWorked = false;

  constructor(chassis: Chassis, options: BrakeTurnOptions = {}) {
    this.chassis = chassis;
    this.dt = options.dt ?? 0.001;
    this.options = options.car ?? {};
    this.car = new FreeCar(chassis, this.options);
    this.decel = Math.min((options.decelG ?? 0.5) * G, FLOORED_OVER_GRIP * gripAlong(this.car));
    this.speed = new SpeedController(options.driver ?? DEFAULT_DRIVER);
    this.abs = new AntiLock(this.car);
    this.u0 = Math.sqrt(BRAKE_AY * BRAKE_RADIUS_M);
    // The steer of the circle with a typical understeer of 3°/g: the first guess the trimming turns correct.
    this.steer = chassis.wheelbaseM / BRAKE_RADIUS_M + ((3 * Math.PI) / 180) * (BRAKE_AY / G);
    this.trace = newSkidpadTrace(Math.ceil((BRAKE_SETTLE_S + BRAKE_RUN_S) / SAMPLE_EVERY_S) + 2);
  }

  get done(): boolean {
    return this.finished;
  }

  get seconds(): number {
    return Math.max(0, this.trace.n - 1) * SAMPLE_EVERY_S;
  }

  /** When the brakes went on, s of the recorded run (NaN before). */
  get brakeTime(): number {
    return this.brakeAt;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    const chunk = Math.max(1, Math.round(SAMPLE_EVERY_S / this.dt));
    while (!this.finished) {
      for (let k = 0; k < chunk && !this.finished; k++) {
        if (this.trims < TRIM_TURNS) this.trimStep();
        else this.step();
      }
      if (performance.now() >= until) break;
    }
    return this.finished;
  }

  finish(): BrakeTurnResult {
    while (!this.advance(1000));
    return this.result()!;
  }

  /** Puts a car on the circle at its speed, turning at its yaw rate, with the steer held. */
  private start(car: FreeCar): void {
    car.steer = this.steer;
    car.place(0, 0, 0, this.u0, this.u0 / BRAKE_RADIUS_M);
    this.speed.reset();
  }

  /** The trimming turns, open loop as the run itself: the steer scaled until the car turns at the circle's yaw rate. */
  private trimStep(): void {
    let car = this.trimCar;
    if (!car) {
      car = this.trimCar = new FreeCar(this.chassis, this.options);
      this.start(car);
    }
    car.setDrive(this.speed.accel(this.u0, 0, car.u, this.dt));
    car.step(this.dt);
    if (car.t >= TRIM_HOLD_S - 1) {
      this.sum += car.r;
      this.count++;
    }
    if (car.t >= TRIM_HOLD_S || car.sim.rolledOver) {
      const r = this.sum / Math.max(1, this.count);
      const want = this.u0 / BRAKE_RADIUS_M;
      this.steer *= r > 0.2 * want && !car.sim.rolledOver ? Math.min(2, want / r) : 0.5;
      this.sum = this.count = 0;
      this.trims++;
      this.trimCar = null;
      if (this.trims === TRIM_TURNS) {
        this.start(this.car);
        this.record();
      }
    }
  }

  private step(): void {
    const car = this.car;
    const dt = this.dt;
    const t = car.t;
    car.steer = this.steer;
    if (t < BRAKE_SETTLE_S) {
      car.setDrive(this.speed.accel(this.u0, 0, car.u, dt));
    } else {
      if (Number.isNaN(this.brakeAt)) this.beginBraking();
      const since = t - this.brakeAt;
      car.setDrive(-this.decel * Math.min(1, since / BRAKE_RAMP_S));
      this.abs.apply(car, dt);
      for (let i = 0; i < WHEELS; i++) if (this.abs.share[i]! < 0.999) this.absWorked = true;
      this.offset = this.path!.locate(car.x, car.y, this.at).offset;
      if (!this.readAt && since >= BRAKE_READ_S) this.readAt = { offset: this.offset, yaw: car.r, slip: car.sideSlip, u: car.u };
      if (since >= BRAKE_RUN_S || car.u < 1) this.finished = true;
    }
    car.step(dt);
    if (car.sim.rolledOver || Math.abs(car.sideSlip) > 0.6) this.finished = true;
    this.sinceSample += dt;
    if (this.sinceSample >= SAMPLE_EVERY_S - 1e-9 || this.finished) this.record();
  }

  /** The circle the car drives at this moment: its radius u/r about the point to its left. */
  private beginBraking(): void {
    const car = this.car;
    this.brakeAt = car.t;
    this.startSlip = car.sideSlip;
    this.startU = car.u;
    const radius = car.u / Math.max(car.r, 1e-6);
    const heading = car.yaw + car.sideSlip;
    const cx = car.x - radius * Math.sin(heading);
    const cy = car.y + radius * Math.cos(heading);
    this.path = new CirclePath(cx, cy, radius, Math.atan2(car.y - cy, car.x - cx));
  }

  private record(): void {
    this.sinceSample = 0;
    recordFreeCar(this.trace, this.car, this.car.ay, this.offset);
  }

  result(): BrakeTurnResult | null {
    if (!this.finished || !this.path) return null;
    const at = this.readAt ?? { offset: this.offset, yaw: this.car.r, slip: this.car.sideSlip, u: this.car.u };
    return {
      offsetM: at.offset,
      yawRatio: at.yaw / Math.max(at.u / this.path.radius, 1e-6) - 1,
      slipChange: at.slip - this.startSlip,
      decel: (this.startU - at.u) / BRAKE_READ_S,
      absActive: this.absWorked,
    };
  }
}

export interface BrakingDistanceOptions {
  dt?: number;
  car?: FreeCarOptions;
  /** What all four wheels stand on; a dry road by default. */
  surface?: SurfaceId;
  /** No anti-lock: every wheel locks and slides. */
  locked?: boolean;
}

/** Asked of the brakes, this locks every wheel on any tyre, g. @source suspension/brake-turn */
const LOCKING_G = 3;

/** Stops the car straight from `fromMs` with every brake beyond the tyres and the anti-lock; the distance, m, or null for
 *  a car that goes over its nose, as the short, tall LuAZ does under this anti-lock on a dry road. @source suspension/brake-turn */
export function brakingDistance(chassis: Chassis, fromMs: number, options: BrakingDistanceOptions = {}): number | null {
  const dt = options.dt ?? 0.001;
  const car = new FreeCar(chassis, options.car);
  const surface = options.surface ?? 'dry';
  car.sim.surfaceMu.fill(SURFACE_MU[surface]);
  car.plough.fill(SURFACE_PLOUGH[surface]);
  const abs = new AntiLock(car);
  car.place(0, 0, 0, fromMs, 0);
  // The brake pedal goes down in BRAKE_RAMP_S, as on the turn; the distance counts from the pedal's first touch, as road
  // tests count it from the speed.
  while (car.u > 0.05 && car.t < 30) {
    car.steer = 0;
    car.setDrive(-(options.locked ? LOCKING_G : 1.5) * G * Math.min(1, car.t / BRAKE_RAMP_S));
    if (!options.locked) abs.apply(car, dt);
    car.step(dt);
    if (car.sim.rolledOver) return null;
  }
  return car.x;
}

/** How much longer the way is with an anti-lock than with locked wheels, from 80 km/h: a share of the latter's. Below
 *  nothing on a hard road; on gravel the locked wheels win. Null for a car that goes over its nose either way. @source suspension/brake-turn */
export const antiLockLonger = (chassis: Chassis, surface: SurfaceId, car?: FreeCarOptions): number | null => {
  const way = (locked: boolean): number | null => brakingDistance(chassis, 80 / 3.6, { surface, locked, car });
  const [held, slid] = [way(false), way(true)];
  return held === null || slid === null ? null : held / slid - 1;
};
