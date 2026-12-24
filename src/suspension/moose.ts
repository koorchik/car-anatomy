// The moose test (suspensions plan, the handling scene, step 6; stage P12b): the severe lane change of ISO 3888-2
// driven by the free car and its driver, at rising entry speeds until the car leaves the lanes.
//
// The track is the standard's (ISO 3888-2:2011, Table 1 and Figure 1, iTeh preview; docs/suspension-research/
// metrics_scenarios.md): 61 m in five sections, the entry lane 12 m long and 1.1·W + 0.25 m wide, 13.5 m to the swerve
// lane, 11 m long and W + 1 m wide, its near edge 1 m beyond the entry lane's far edge (to the left), 12.5 m back and
// the exit lane, 12 m long and 1.3·W + 0.25 m wide (at least 3 m), its right edge on the entry lane's. W is the car's
// width; here its track plus a tyre's width [estimate: the body is a little wider]. Where the standard puts each cone
// (its Figure 3) was not read, so the cones stand along the lanes' edges at both ends and the middle of each lane, their
// bases tangent to the edges, as the standard says.
//
// How the test is driven is not in the standard's text we read [unverified]. As Teknikens Värld drives it, the car
// comes in at the entry speed and the throttle is released at the entry of the first lane; the speed is raised
// MOOSE_STEP_KMH a run until the car leaves the lanes (any corner of its outline past a lane's edge inside that lane's
// length: a cone hit), spins or rolls. The driver follows a line through the middle of the lanes, swerving on smooth
// curves in sections 2 and 4 (our line), with the parameters of the scenario (MOOSE_DRIVER), the same for every car.
// In a simulation the result belongs to the driver as much as to the car (docs/suspension-research/metrics_scenarios.md:
// "closed-loop and driver-dependent"), so a page shows it only as one setup against another with the same driver.
//
// In portions (advance), as the scene asks. No DOM.

import type { Metres, MetresPerS2 } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { DEFAULT_DRIVER, PathFollower, SpeedController, type DriverParams, type Path, type PathPoint } from './driver.ts';
import type { FreeCar, FreeCarOptions } from './free-car.ts';
import { freeCarOf } from './own-tyres.ts';
import { newSkidpadTrace, recordFreeCar, SAMPLE_EVERY_S, type SkidpadTrace } from './skidpad.ts';

/** ISO 3888-2's sections: their lengths, m (Table 1). @source suspension/moose-track */
export const MOOSE_SECTIONS_M: readonly number[] = [12, 13.5, 11, 12.5, 12];
/** The lane offset, m (Table 1). */
export const MOOSE_OFFSET_M = 1;
/** A cone's base radius, m [estimate: the standard asks 500 mm of height and shows the base in its Figure 2].
 *  @source suspension/moose-track */
export const CONE_BASE_M = 0.15;

/** The run-up before the entry, m, and how far past the end the run goes on, m. @source suspension/moose-track */
const RUN_UP_M = 30;
/** @source suspension/moose-track */
const RUN_OUT_M = 15;
/** Sideways past this, rad, the car has spun. @source suspension/moose-track */
const SPIN_RAD = 0.35;
/** The speeds tried, km/h: from MOOSE_START_KMH up by MOOSE_STEP_KMH to MOOSE_MAX_KMH. @source suspension/moose-track */
export const MOOSE_START_KMH = 40;
/** @source suspension/moose-track */
export const MOOSE_STEP_KMH = 2;
/** @source suspension/moose-track */
export const MOOSE_MAX_KMH = 110;

/** The moose test's driver [our choice]: a short look-ahead and quick hands, as a test driver swerving. Its steer rate
 *  is of the road wheels (some 15 times more at the steering wheel). @source suspension/driver */
export const MOOSE_DRIVER: DriverParams = Object.freeze({
  ...DEFAULT_DRIVER,
  previewS: 0.35,
  previewMinM: 5,
  steerRateRad: (40 * Math.PI) / 180,
  yawIntegral: 0.3,
  pathIntegral: 0,
});

/** One lane of the track: from x0 to x1 along it, between yLo (right edge) and yHi (left edge), m. */
export interface MooseLane {
  x0: number;
  x1: number;
  yLo: number;
  yHi: number;
}

export interface MooseTrack {
  /** The car's width the lanes are sized for, m. */
  widthM: number;
  lanes: readonly [MooseLane, MooseLane, MooseLane];
  /** The cones' centres on the plane, m; x along the track from the entry, y to the left. */
  cones: ReadonlyArray<{ x: number; y: number }>;
  /** Where the track ends, m. */
  lengthM: number;
}

/** The track for a car `widthM` wide. @source suspension/moose-track */
export function mooseTrack(widthM: number): MooseTrack {
  const [s1, s2, s3, s4, s5] = MOOSE_SECTIONS_M as [number, number, number, number, number];
  const b1 = 1.1 * widthM + 0.25;
  const b3 = widthM + 1;
  const b5 = Math.max(3, 1.3 * widthM + 0.25);
  const x3 = s1 + s2;
  const x5 = x3 + s3 + s4;
  const lanes: [MooseLane, MooseLane, MooseLane] = [
    { x0: 0, x1: s1, yLo: 0, yHi: b1 },
    { x0: x3, x1: x3 + s3, yLo: b1 + MOOSE_OFFSET_M, yHi: b1 + MOOSE_OFFSET_M + b3 },
    { x0: x5, x1: x5 + s5, yLo: 0, yHi: b5 },
  ];
  const cones: Array<{ x: number; y: number }> = [];
  for (const l of lanes) {
    for (const x of [l.x0, (l.x0 + l.x1) / 2, l.x1]) cones.push({ x, y: l.yLo - CONE_BASE_M }, { x, y: l.yHi + CONE_BASE_M });
  }
  return { widthM, lanes, cones, lengthM: x5 + s5 };
}

/** Quintic smoothstep: 0 to 1 with no slope and no curvature at either end. @source suspension/numerics */
const smooth = (u: number): number => {
  const v = Math.min(1, Math.max(0, u));
  return v * v * v * (10 - v * (15 - 6 * v));
};

/** How far the line's swerves reach past the lanes' ends, as a share of the car's length [our choice: with the
 *  driver's look-ahead it lets grip, and not only the driver's lag, set where a car fails]. @source suspension/driver */
export const MOOSE_SWERVE_SHARE = 1.5;

/** How close to a lane's edge the driver's line keeps the car's side, m [our choice]. @source suspension/driver */
export const LINE_MARGIN_M = 0.15;

/**
 * The driver's line through a track, for the rear axle the driver steers along (pure pursuit, driver.ts): in each lane
 * the car's side LINE_MARGIN_M from the edge nearer the next lane, joined by smooth swerves that spread over the gap
 * between the lanes and the car's length past each end, since the car turns while its ends are still in the lanes.
 * The distance along it is x.
 * @source suspension/driver
 */
export class MoosePath implements Path {
  readonly track: MooseTrack;
  /** The line's offset in each lane, m, and where each swerve starts and ends, m along the track. */
  private readonly y: readonly [number, number, number];
  private readonly swerves: readonly [readonly [number, number], readonly [number, number]];

  constructor(track: MooseTrack, carLengthM = 4.2, swerveShare = MOOSE_SWERVE_SHARE) {
    this.track = track;
    const [a, b, c] = track.lanes;
    const side = track.widthM / 2 + LINE_MARGIN_M;
    this.y = [a.yHi - side, b.yLo + side, c.yHi - side];
    const reach = carLengthM * swerveShare;
    this.swerves = [
      [a.x1 - reach / 2, b.x0 + reach / 2],
      [b.x1 - reach / 2, c.x0 + reach / 2],
    ];
  }

  /** The line's offset at x, m. */
  yAt(x: number): number {
    const [y1, y3, y5] = this.y;
    const [[p0, p1], [q0, q1]] = this.swerves;
    if (x <= (p1 + q0) / 2) return y1 + (y3 - y1) * smooth((x - p0) / (p1 - p0));
    return y3 + (y5 - y3) * smooth((x - q0) / (q1 - q0));
  }

  locate(x: number, y: number, out: PathPoint): PathPoint {
    out.s = x;
    // Right of a line driven along +x is −y.
    out.offset = this.yAt(x) - y;
    return out;
  }

  point(s: number, out: Float64Array): Float64Array {
    out[0] = s;
    out[1] = this.yAt(s);
    return out;
  }
}

export type MooseEnd = 'running' | 'pass' | 'cone' | 'spin' | 'rollover';

export interface MooseOptions {
  dt?: number;
  driver?: DriverParams;
  car?: FreeCarOptions;
  /** The tyres' section width, m (the design's); TYRE_WIDTH_M when not given. */
  tyreWidthM?: number;
  /** How far past the lanes' ends the swerves reach, as a share of the car's length (MoosePath). */
  swerveShare?: number;
  /** How long a run that has failed is driven on, s, for a page that shows what became of the car; 0 by default. */
  onwardS?: number;
}

/** The body past each wheel's tyre, front and rear, m [estimate: a compact car's overhangs are 0.6–0.9 m from the axle
 *  line, the tyre's radius of it inside]. @source suspension/moose-track */
const OVERHANG_M = 0.45;
/** A tyre's width when the design does not say, m [estimate]. @source suspension/moose-track */
const TYRE_WIDTH_M = 0.2;

/** The car's width on the track: its widest track plus a tyre's width, m (see the header). */
export function carWidthM(chassis: Chassis, tyreWidthM = TYRE_WIDTH_M): number {
  const c = chassis.corners;
  let track = 0;
  for (let i = 0; i < 4; i += 2) track = Math.max(track, Math.abs(c[i]!.y - c[i + 1]!.y));
  return track + tyreWidthM;
}

/** One run through the track at one entry speed. @source suspension/moose-track */
export class MooseRun {
  readonly chassis: Chassis;
  readonly track: MooseTrack;
  readonly path: MoosePath;
  readonly entryKmh: number;
  readonly dt: number;
  readonly car: FreeCar;
  readonly trace: SkidpadTrace;
  end: MooseEnd = 'running';
  /** Where the run failed, m along the track (NaN while it has not), and the most lateral acceleration, m/s². */
  failX = Number.NaN;
  peakAy = 0;
  private readonly follower: PathFollower;
  private readonly speed: SpeedController;
  /** Points of the outline in the car's frame: from the rear bumper to the front one, the width wide. */
  private readonly outline: ReadonlyArray<readonly [number, number]>;
  private sinceSample = Infinity;
  /** What is left of MooseOptions.onwardS. */
  private onward: number;

  constructor(chassis: Chassis, entryKmh: number, options: MooseOptions = {}) {
    this.chassis = chassis;
    this.entryKmh = entryKmh;
    this.dt = options.dt ?? 0.001;
    this.onward = options.onwardS ?? 0;
    this.track = mooseTrack(carWidthM(chassis, options.tyreWidthM));
    const r = chassis.corners[0].restWheelZM;
    this.path = new MoosePath(this.track, chassis.wheelbaseM + 2 * r + 2 * OVERHANG_M, options.swerveShare);
    const driver = options.driver ?? MOOSE_DRIVER;
    this.car = freeCarOf(chassis, options.car);
    this.follower = new PathFollower(chassis.wheelbaseM, chassis.b, driver);
    this.speed = new SpeedController(driver);
    const front = chassis.a + r + OVERHANG_M;
    const rear = -(chassis.b + r + OVERHANG_M);
    const half = this.track.widthM / 2;
    this.outline = [[front, half], [front, 0], [front, -half], [0, half], [0, -half], [rear, half], [rear, 0], [rear, -half]];
    const u = entryKmh / 3.6;
    const y0 = this.path.yAt(-RUN_UP_M);
    this.follower.reset(0);
    this.car.place(-RUN_UP_M, y0, 0, u, 0);
    const samples = Math.ceil((RUN_UP_M + this.track.lengthM + RUN_OUT_M) / Math.max(u * 0.6, 1) / SAMPLE_EVERY_S) + 2;
    this.trace = newSkidpadTrace(samples);
    this.record();
  }

  get done(): boolean {
    return this.end !== 'running' && this.onward <= 0;
  }

  get passed(): boolean {
    return this.end === 'pass';
  }

  get seconds(): number {
    return Math.max(0, this.trace.n - 1) * SAMPLE_EVERY_S;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    const chunk = Math.max(1, Math.round(SAMPLE_EVERY_S / this.dt));
    while (!this.done) {
      for (let k = 0; k < chunk && !this.done; k++) this.step();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): MooseEnd {
    while (!this.advance(1000));
    return this.end;
  }

  private step(): void {
    const car = this.car;
    const dt = this.dt;
    // Held at the entry speed up to the entry, then the throttle released.
    car.setDrive(car.x < 0 ? this.speed.accel(this.entryKmh / 3.6, 0, car.u, dt) : 0);
    car.steer = this.follower.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
    car.step(dt);
    if (Math.abs(car.ay) > this.peakAy) this.peakAy = Math.abs(car.ay);
    if (this.end !== 'running') this.onward = car.sim.rolledOver || car.u <= 0 ? 0 : this.onward - dt;
    else if (car.sim.rolledOver) this.fail('rollover');
    else if (Math.abs(car.sideSlip) > SPIN_RAD || car.u <= 0) this.fail('spin');
    else if (this.hitsCone()) this.fail('cone');
    else if (car.x - this.chassis.b > this.track.lengthM + RUN_OUT_M) {
      this.end = 'pass';
      this.onward = 0;
    }
    this.sinceSample += dt;
    if (this.sinceSample >= SAMPLE_EVERY_S - 1e-9 || this.done) this.record();
  }

  private fail(end: MooseEnd): void {
    this.end = end;
    this.failX = this.car.x;
  }

  /** Whether any point of the outline is past the edge of the lane it is in. */
  private hitsCone(): boolean {
    const car = this.car;
    const cy = Math.cos(car.yaw);
    const sy = Math.sin(car.yaw);
    for (const [px, py] of this.outline) {
      const x = car.x + px * cy - py * sy;
      const y = car.y + px * sy + py * cy;
      for (const l of this.track.lanes) if (x >= l.x0 && x <= l.x1 && (y < l.yLo || y > l.yHi)) return true;
    }
    return false;
  }

  private record(): void {
    this.sinceSample = 0;
    recordFreeCar(this.trace, this.car, this.car.ay as MetresPerS2, this.follower.offset as Metres);
  }
}

export interface MooseResult {
  /** The fastest entry speed passed below the first failure, km/h (NaN: none passed), and the first failed, km/h. */
  passKmh: number;
  failKmh: number;
  failEnd: MooseEnd;
}

/** Entry speeds raised run by run until the car fails (as Teknikens Värld does); keeps the last pass and the first
 *  failure for playback. */
export class MooseSearch {
  readonly chassis: Chassis;
  readonly options: MooseOptions;
  /** The run being driven, the last that passed and the first that failed. */
  current: MooseRun;
  lastPass: MooseRun | null = null;
  firstFail: MooseRun | null = null;

  constructor(chassis: Chassis, options: MooseOptions = {}) {
    this.chassis = chassis;
    this.options = options;
    this.current = new MooseRun(chassis, MOOSE_START_KMH, options);
  }

  get done(): boolean {
    return this.firstFail !== null || (this.lastPass !== null && this.lastPass.entryKmh >= MOOSE_MAX_KMH);
  }

  /** The run a page plays: the first failure once the search is done (or the last pass, if none failed), the run being
   *  driven before. */
  get played(): MooseRun {
    return this.done ? (this.firstFail ?? this.lastPass ?? this.current) : this.current;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      const run = this.current;
      run.advance(Math.max(0.5, until - performance.now()));
      if (run.done) {
        if (run.passed) {
          this.lastPass = run;
          if (run.entryKmh + MOOSE_STEP_KMH <= MOOSE_MAX_KMH) this.current = new MooseRun(this.chassis, run.entryKmh + MOOSE_STEP_KMH, this.options);
        } else {
          this.firstFail = run;
        }
      }
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): MooseResult {
    while (!this.advance(1000));
    return this.result()!;
  }

  result(): MooseResult | null {
    if (!this.done) return null;
    return {
      passKmh: this.lastPass ? this.lastPass.entryKmh : Number.NaN,
      failKmh: this.firstFail ? this.firstFail.entryKmh : Number.NaN,
      failEnd: this.firstFail ? this.firstFail.end : 'pass',
    };
  }
}
