// The most lateral acceleration a car holds on a circle, solved as a steady state instead of driven: what the free car
// (free-car.ts) comes to on its skidpad (skidpad.ts) at a hundredth of the cost, so the designer can ask for it at every
// change of a control. The physics is the free car's own with every rate at zero: the plane's three equations
//
//   Σ F_X − drag = m·(a_x + a_r),   Σ F_Y = m·a_y,   Σ (x·F_Y − y·F_X + M_z) = 0
//
// and the body's seven (ChassisSim), with stops, lifted wheels and the jacking of the links in them. The car moves at V
// round the radius R at its side slip β, so a_c = V²/R points to the centre and a_y = a_c·cos β, a_x = −a_c·sin β in its
// own frame; a_r is what the speed still gains (LimitOptions.speedingGPerS). Each tyre works by its Magic Formula at its
// own slip angle, load, camber, toe and compliance steer. That is what parts a car from the sum of its tyres' peaks:
//   - the two tyres of an axle run at one slip angle and do not peak together, and only one axle of the car is at its
//     peak: the other gives no more than the yaw balance takes;
//   - the aligning moments turn the car out of the turn;
//   - the front tyres' forces lean back by their steer, and the driven wheels pull against that and against the road
//     load on friction circles that the side force already fills. The free car's drive gives both wheels of an axle one
//     torque, so the inner wheel, the light one, is where the pull ends first;
//   - that pull loads the rear axle and unloads the front one, and the side forces lift the body through the links.
//
// How it is solved. The slip angles of the axles, each at the middle of its axle, are s/2 + d in front and s/2 − d at the
// rear. For a given sum s the unknowns are d, the pull, a_c and the body's seven positions: Newton on all ten equations.
// a_c(s) has its maximum inside for a car that runs wide and for one that spins, where a search over a_y would only stop
// converging. Where the inner driven wheel cannot give its share of the pull it spins up, and the outer one, on the same
// torque, pulls on: the curve goes on with that wheel sliding at SPINNING. Its side force is gone, so for a car that
// still carried load on it the limit is where it let go; one whose inner wheel had left the road anyway climbs on.
//
// No DOM, no text.

import type { Chassis } from './chassis.ts';
import { ChassisSim, CHASSIS_DOF } from './chassis-sim.ts';
import type { Compliance } from './free-car.ts';
import { solveLinear } from './vec.ts';
import { G, RAD_PER_DEG, type Metres, type MetresPerS, type MetresPerS2, type NewtonMetres, type Newtons, type Radians, type SlipRatio } from '../shared/units.ts';
import { aeroDragN, roadLoadN } from '../vehicle/road-load.ts';
import type { AxleTyres } from '../vehicle/car-tyre.ts';
import { inclinationOf, mfForces, newMfForces, type Tyre } from '../vehicle/tyre.ts';

/** What the limit counts, each to be turned off to see its share (as understeer-breakdown.ts does); all on by default. */
export interface LimitTerms {
  /** The tyres' aligning moments in the yaw equation. */
  aligning: boolean;
  /** Each force turned by its wheel's steer, and the pull that holds the speed: against the front tyres' forces that
   *  lean back, the drag and the rolling resistance. */
  pull: boolean;
  /** The toe at each wheel's travel and the compliance steer. */
  steers: boolean;
  /** The forces along the road in the body's equations: the load they move to the rear axle and what the links make. */
  along: boolean;
}

export const ALL_LIMIT_TERMS: LimitTerms = Object.freeze({ aligning: true, pull: true, steers: true, along: true });

export interface LimitOptions {
  radiusM: Metres;
  tyres: AxleTyres;
  compliance: Compliance | null;
  /** How fast a_y still rises at the limit, g/s: the pull that takes comes on top. 0 is a circle at constant speed. */
  speedingGPerS: number;
  /** Active dampers hold the body level: its wheels lean and toe as at rest, but for the roll on the tyres. */
  levelled: boolean;
  terms?: Partial<LimitTerms>;
}

export interface SteadyLimit {
  /** Lateral acceleration, m/s². */
  ay: MetresPerS2;
  /** The axle whose side force has less left to grow: 0 front, the car runs wide; 1 rear, it spins. */
  axle: 0 | 1;
  /** Slip angles of the two axles, rad, positive for a force into the turn; loads FL, FR, RL, RR, N. */
  slip: readonly [Radians, Radians];
  fz: readonly Newtons[];
  /** What ended the turn: the side force at its maximum, the inner driven wheel that cannot give its share of the pull,
   *  or a body that no longer comes to rest because its inner wheels have left the road. */
  ends: 'grip' | 'drive' | 'tips';
}

/** Where the search over the sum of the axles' slip angles starts, how far it steps and where it gives up, rad.
 *  @source suspension/numerics */
const SLIP = { from: 8 * RAD_PER_DEG, step: 4 * RAD_PER_DEG, to: 60 * RAD_PER_DEG };
/** A turn is solved when no equation is off by more than this, m/s², and given up after so many steps.
 *  @source suspension/numerics */
const TOLERANCE = 1e-3;
/** @source suspension/numerics */
const ITERATIONS = 24;
/** A Jacobian serves while a step leaves less than this part of the residual. @source suspension/numerics */
const SERVES = 0.5;
/** Solves spent on the slip where the pull ends. @source suspension/numerics */
const CLOSING = 8;
/** The bracket about it that is close enough, rad. @source suspension/numerics */
const CLOSE_ENOUGH = 0.02 * RAD_PER_DEG;
/** Turns after which a curve that only fell is not walked on. @source suspension/numerics */
const FALLING = 3;
/** a_c the first turn is started from, m/s², and the ones tried after it. @source suspension/numerics */
const START_ACC: readonly number[] = [0.4 * G, 0.6 * G, 0.25 * G, 0.8 * G];
/** The pull has ended when what the inner wheel can give is this near what it is asked for. @source suspension/numerics */
const PULL_LEFT = 2e-3;
/** The top of the curve is found when the parabola foresaw it within this, m/s². @source suspension/numerics */
const TOP_FLAT = 0.01;
/** Longitudinal slip of a wheel that spins: twice the road's speed, where the Magic Formula has long gone flat.
 *  @source suspension/steady-limit */
const SPINNING = 1;
/** Grid on which the slip of a tyre's hardest pull is looked for. @source suspension/numerics */
const SLIP_GRID = 0.01;

/** The unknowns: d, the pull and a_c, and the body's positions. */
const N = 3 + CHASSIS_DOF;

const o = newMfForces();

function size(r: Float64Array): number {
  let most = 0;
  for (let i = 0; i < r.length; i++) most = Math.max(most, Math.abs(r[i]!));
  return most;
}

/** Longitudinal slip where a tyre pulls hardest at load `fz`: the top of the parabola through the grid's best three.
 *  @source suspension/numerics */
function pullPeakSlip(tyre: Tyre, fz: Newtons): SlipRatio {
  let before = 0;
  let best = 0;
  let k = SLIP_GRID;
  for (; k <= 0.4; k += SLIP_GRID) {
    mfForces(tyre.set, 'left', k as SlipRatio, 0 as Radians, 0 as Radians, fz, 1, o);
    if (o.fx <= best) break;
    before = best;
    best = o.fx;
  }
  return (k - SLIP_GRID * (1 + (o.fx - before) / (2 * (o.fx - 2 * best + before)))) as SlipRatio;
}

/** A car on its circle: the state the search walks along the slip angles. @source suspension/steady-limit */
class Circle {
  /** d, the pull over the mass and a_c, m/s². */
  readonly x = Float64Array.of(0, 0, START_ACC[0]!);
  /** What the weakest driven wheel can pull over what is asked of it: under 1 the turn cannot be held. */
  gives = 9;
  ay = 0 as MetresPerS2;
  /** The driven wheel `gives` is about, and the ones that spin: the pull and side force of a wheel that slides. */
  private weakest = 0;
  private readonly spins = [false, false, false, false];
  readonly sim: ChassisSim;
  private readonly chassis: Chassis;
  private readonly options: LimitOptions;
  private readonly terms: LimitTerms;
  private readonly pullPeak: readonly [SlipRatio, SlipRatio];
  private readonly driveShare: readonly [number, number];
  /** Propshaft torque per newton of drive, m, of a differential on a live axle. */
  private readonly propArm: readonly [number, number];
  private readonly kappa = new Float64Array(4);
  private readonly comp = new Float64Array(4);
  /** Each wheel's slip angle in the last evaluation, for limitingAxle. */
  private readonly alpha = new Float64Array(4);
  private readonly restCamber: Float64Array;
  private readonly restToe: Float64Array;
  private readonly still = new Float64Array(CHASSIS_DOF);
  private readonly acc = new Float64Array(CHASSIS_DOF);
  /** What makes the body's accelerations forces over the car's mass, m/s². */
  private readonly weight = new Float64Array(CHASSIS_DOF);
  private readonly J = new Float64Array(N * N);
  private readonly work = new Float64Array(N * N);
  private readonly r3 = new Float64Array(3);
  private readonly r = new Float64Array(N);
  private readonly r1 = new Float64Array(N);
  private readonly dx = new Float64Array(N);
  /** The Jacobian no longer foretells what a step does. */
  private stale = true;

  constructor(chassis: Chassis, options: LimitOptions) {
    this.chassis = chassis;
    this.options = options;
    this.terms = { ...ALL_LIMIT_TERMS, ...options.terms };
    this.sim = new ChassisSim(chassis, null);
    const { front, rear, longitudinal: lon } = chassis.spec;
    const share = front.axle.driven && rear.axle.driven ? lon.driveFront : front.axle.driven ? 1 : 0;
    this.driveShare = [share, front.axle.driven || rear.axle.driven ? 1 - share : 0];
    const c = chassis.corners;
    const arm = (k: 0 | 1): number => ((k === 0 ? front : rear).axle.diff === 'axle' ? c[2 * k]!.restWheelZM / lon.finalDrive : 0);
    this.propArm = [arm(0), arm(1)];
    this.pullPeak = [pullPeakSlip(options.tyres[0], c[0].staticN), pullPeakSlip(options.tyres[1], c[2].staticN)];
    const { sprung, massKg: m, cgHeightM: h, wheelbaseM: L } = chassis;
    this.weight.set([sprung.massKg / m, sprung.ixx / (m * h), sprung.iyy / (m * L), ...c.map((w) => w.unsprungKg / m)]);
    this.restCamber = this.sim.out.camberRoad.slice();
    this.restToe = this.sim.out.toe.slice();
  }

  /** The plane's equations at the sum of slip angles `s`, over the mass, into `r`; the patch forces into the body's.
   *  `weigh`: work out `gives` too. */
  private plane(s: number, r: Float64Array, weigh: boolean): void {
    const { x, chassis, sim, terms, options, kappa, comp } = this;
    const c = chassis.corners;
    const m = chassis.massKg;
    const out = sim.out;
    const V = Math.sqrt(x[2]! * options.radiusM);
    const yaw = V / options.radiusM;
    // The rear axle's slip angle sets the side slip, the front one's the steer on top of it.
    const side = -yaw * c[2].x - Math.tan(s / 2 - x[0]!) * V;
    const u = (V * V) / Math.hypot(V, side);
    const v = (side * u) / V;
    const steer = s / 2 + x[0]! + Math.atan((v + yaw * c[0].x) / u);
    const ay = u * yaw;
    const ax = -v * yaw;
    const rl = chassis.spec.longitudinal.roadLoad;
    const drag = terms.pull ? aeroDragN(rl, u as MetresPerS) : 0;
    const rolling = terms.pull ? (roadLoadN(rl, u as MetresPerS, 0 as Radians) - drag) / (m * G) : 0;
    // The ramp of a_y asks the more of the engine the slower the car goes; a turn far below any limit is only a way there.
    const speeding = terms.pull ? (options.speedingGPerS * G * options.radiusM) / (2 * Math.max(V, Math.sqrt(START_ACC[0]! * options.radiusM))) : 0;
    const cm = terms.steers ? options.compliance : null;
    let sumX = 0;
    let sumY = 0;
    let moment = 0;
    let gives = 9;
    for (let i = 0; i < 4; i++) {
      const k = i < 2 ? 0 : 1;
      const w = c[i]!;
      const fz = Math.max(0, out.fz[i]!) as Newtons;
      const asked = terms.pull ? (x[1]! * m * this.driveShare[k]) / 2 : 0;
      const toe = terms.steers ? (options.levelled ? this.restToe[i]! : out.toe[i]!) : 0;
      const base = (k === 0 ? steer : 0) + (w.side === 'left' ? -toe : toe);
      const travel = Math.atan2(v + yaw * w.x, u - yaw * w.y);
      let fx = 0;
      let fy = 0;
      let mz = 0;
      let turn = base;
      if (fz > 0) {
        const gamma = inclinationOf(w.side, this.camber(i));
        const steerPerN = cm ? (k === 0 ? -1 : 1) * cm.steerPerN[k] : 0;
        const cap = cm ? cm.limitG * w.staticN : 0;
        const peak = this.pullPeak[k];
        // The wheel's own slip and compliance steer, both warm from the last evaluation.
        let lo = 0;
        let hi: number = peak;
        let k0 = 0;
        let fx0 = 0;
        const spins = this.spins[i];
        const want = spins ? 0 : asked;
        for (let n = 0; n < 20; n++) {
          turn = base + comp[i]!;
          this.alpha[i] = travel - turn;
          mfForces(options.tyres[k].set, w.side, (spins ? SPINNING : want > 0 ? kappa[i]! : 0) as SlipRatio, (travel - turn) as Radians, gamma, fz, 1, o);
          fy = o.fy;
          mz = o.mz;
          let moved = 0;
          if (steerPerN !== 0) {
            const next = steerPerN * Math.max(-cap, Math.min(cap, fy));
            moved = Math.abs(next - comp[i]!);
            comp[i] = next;
          }
          if (want > 0) {
            // Secant inside a bracket: the slope the formula gives leaves out how the pull wins grip back from the side.
            const at = kappa[i]!;
            if (moved < 1e-6) {
              if (o.fx < want) lo = at;
              else hi = at;
            }
            const slope = n > 0 && at !== k0 && (o.fx - fx0) / (at - k0) > 0 ? (o.fx - fx0) / (at - k0) : Math.max(0.05 * o.kx, o.dFxdKappa);
            let next = Math.min(peak, at + (want - o.fx) / slope);
            if (next < lo || next > hi) next = (lo + hi) / 2;
            k0 = at;
            fx0 = o.fx;
            moved = Math.max(moved, Math.abs(next - at));
            kappa[i] = next;
          }
          if (moved < 1e-7) break;
        }
        if (want > 0 && weigh) {
          if (kappa[i]! < peak) mfForces(options.tyres[k].set, w.side, peak, this.alpha[i]! as Radians, gamma, fz, 1, o);
          if (o.fx / want < gives) {
            gives = o.fx / want;
            this.weakest = i;
          }
        }
        // A wheel asked for more than it can pull is taken to give it all the same: the equations stay smooth across
        // the end of the pull, which `gives` marks and the search closes in on.
        fx = spins ? o.fx : want;
      } else if (asked > 0 && !this.spins[i]) {
        gives = 0;
        this.weakest = i;
      }
      const cs = terms.pull ? Math.cos(turn) : 1;
      const sn = terms.pull ? Math.sin(turn) : 0;
      const X = (fx - rolling * fz) * cs - fy * sn;
      const Y = (fx - rolling * fz) * sn + fy * cs;
      out.fx[i] = terms.along ? X : 0;
      out.fy[i] = Y;
      out.driveN[i] = terms.along ? fx * cs : 0;
      out.rollingN[i] = terms.along ? X - fx * cs : 0;
      sumX += X;
      sumY += Y;
      moment += w.x * Y - w.y * X + (terms.aligning ? mz : 0);
    }
    out.dragN = (terms.along ? -drag : 0) as Newtons;
    out.axlePropNm[0] = this.propArm[0] * (out.driveN[0]! + out.driveN[1]!);
    out.axlePropNm[1] = this.propArm[1] * (out.driveN[2]! + out.driveN[3]!);
    out.propNm = (out.axlePropNm[0] + out.axlePropNm[1]) as NewtonMetres;
    sim.ay = this.ay = ay as MetresPerS2;
    sim.ax = terms.along ? ax + speeding : 0;
    sim.v = V;
    if (weigh) this.gives = gives;
    r[0] = terms.pull ? (sumX - drag) / m - ax - speeding : x[1]!;
    r[1] = sumY / m - ay;
    r[2] = moment / (m * chassis.wheelbaseM);
  }

  /** Camber of wheel i to the road; under a level body its own at rest and the tyres' roll. */
  private camber(i: number): Radians {
    if (!this.options.levelled) return this.sim.out.camberRoad[i]! as Radians;
    const k = i < 2 ? 0 : 2;
    const c = this.chassis.corners;
    const roll = (this.sim.pos[3 + k]! - this.sim.pos[4 + k]!) / (c[k].y - c[k + 1]!.y);
    return (this.restCamber[i]! + (i === k ? -roll : roll)) as Radians;
  }

  /** The ten equations where the car stands, into `r`: the plane's, and the body's under the patch forces that gives.
   *  The loads and cambers the tyres see are those of the body as it stands; `moved` when it did since the last time. */
  private evaluate(s: number, r: Float64Array, moved: boolean): void {
    const { sim, still, acc, weight, r3 } = this;
    if (moved) sim.accelerations(sim.pos, still, acc, true);
    this.plane(s, r3, false);
    sim.accelerations(sim.pos, still, acc, false);
    r.set(r3);
    for (let i = 0; i < CHASSIS_DOF; i++) r[3 + i] = acc[i]! * weight[i]!;
  }

  /** Unknown j: d, the pull, a_c, then the body's positions. */
  private shift(j: number, by: number): void {
    if (j < 3) this.x[j]! += by;
    else this.sim.pos[j - 3]! += by;
  }

  private jacobian(s: number): void {
    const { r, r1, J } = this;
    for (let j = 0; j < N; j++) {
      const h = j === 1 || j === 2 ? 1e-3 : 1e-6;
      this.shift(j, h);
      this.evaluate(s, r1, j >= 3);
      this.shift(j, -h);
      for (let i = 0; i < N; i++) J[i * N + j] = (r1[i]! - r[i]!) / h;
    }
  }

  /** Broyden's correction: the nearest Jacobian that foresees the residual `r` the last whole step left. */
  private learn(): void {
    const { r, r1, dx, J } = this;
    let length = 0;
    for (let j = 0; j < N; j++) length += dx[j]! * dx[j]!;
    if (length === 0) return;
    for (let i = 0; i < N; i++) {
      let foreseen = r1[i]!;
      for (let j = 0; j < N; j++) foreseen += J[i * N + j]! * dx[j]!;
      const by = (r[i]! - foreseen) / length;
      for (let j = 0; j < N; j++) J[i * N + j]! += by * dx[j]!;
    }
  }

  /** Solves the turn at `s` from where the car stands; false when it does not come to rest. Newton with the last
   *  turn's Jacobian, corrected at every step, while that serves; a fresh one with its steps halved until they help when
   *  it does not: stops and wheels that leave the road make kinks. */
  solve(s: number, patience = 2, rounds = ITERATIONS): boolean {
    const { r, r1, J, work, dx } = this;
    this.evaluate(s, r, true);
    let now = size(r);
    let stuck = 0;
    for (let n = 0; n < rounds && now >= TOLERANCE; n++) {
      const fresh = this.stale;
      if (fresh) this.jacobian(s);
      for (let i = 0; i < N; i++) dx[i] = -r[i]!;
      work.set(J);
      if (solveLinear(work, dx, N) === 0) return false;
      // Not too far at once, and a_c may at most halve: there is no turn without one.
      let cut = Math.min(1, 0.05 / Math.abs(dx[0]!), 1.5 / Math.abs(dx[1]!), 3 / Math.abs(dx[2]!), dx[2]! < 0 ? this.x[2]! / (-2 * dx[2]!) : 1);
      const before = now;
      for (let j = 0; j < N; j++) this.shift(j, (dx[j]! *= cut));
      r1.set(r);
      this.evaluate(s, r, true);
      now = size(r);
      for (cut = 1; fresh && !(now < before) && cut > 0.02; cut /= 2) {
        for (let j = 0; j < N; j++) this.shift(j, -(dx[j]! /= 2));
        this.evaluate(s, r, true);
        now = size(r);
      }
      // No step along a fresh Jacobian helps any more: there is no turn here.
      if (fresh && !(now < before) && ++stuck === patience) return false;
      this.stale = !(now < SERVES * before);
      if (!this.stale) this.learn();
      else if (!fresh && !(now < before)) {
        // An old Jacobian led astray: back, and again with a fresh one.
        for (let j = 0; j < N; j++) this.shift(j, -dx[j]!);
        this.evaluate(s, r, true);
        now = size(r);
      }
    }
    this.stale ||= !(now < TOLERANCE);
    if (now < TOLERANCE) this.plane(s, this.r3, true);
    return now < TOLERANCE;
  }

  /** The axle whose side force would grow by the smaller part of itself with half a degree more. */
  limitingAxle(): 0 | 1 {
    const left = [0, 1].map((k) => {
      const at = (more: number): number =>
        [2 * k, 2 * k + 1].reduce((sum, i) => {
          const w = this.chassis.corners[i]!;
          const fz = this.sim.out.fz[i]! as Newtons;
          if (!(fz > 0)) return sum;
          mfForces(this.options.tyres[k as 0 | 1].set, w.side, this.kappa[i]! as SlipRatio, (this.alpha[i]! - more) as Radians, inclinationOf(w.side, this.camber(i)), fz, 1, o);
          return sum + o.fy;
        }, 0);
      return at(0.5 * RAD_PER_DEG) / at(0);
    });
    return left[0]! <= left[1]! ? 0 : 1;
  }

  save(): Float64Array {
    return Float64Array.of(...this.x, ...this.sim.pos, ...this.kappa, ...this.comp);
  }

  /** Lets the wheel that gave out at `end` spin freely; false when the other one of its axle spins already. */
  spinUp(end: Point): boolean {
    this.restore(end.at);
    this.solve(end.s);
    const i = this.weakest;
    if (this.spins[i] || this.spins[i ^ 1]) return false;
    this.stale = this.spins[i] = true;
    return true;
  }

  /** Moves the car from where `b` left it along the line through `a` and `b` to `s`. */
  foresee(s: number, a: Point, b: Point): void {
    const by = (s - b.s) / (b.s - a.s);
    for (let j = 0; j < N; j++) this.shift(j, by * (b.at[j]! - a.at[j]!));
  }

  /** Stands the car where `from` was saved. */
  restore(from: Float64Array): void {
    this.x.set(from.subarray(0, 3));
    this.sim.pos.set(from.subarray(3, N));
    this.kappa.set(from.subarray(N, N + 4));
    this.comp.set(from.subarray(N + 4));
  }
}

/** One solved turn. */
interface Point {
  s: number;
  ay: MetresPerS2;
  gives: number;
  at: Float64Array;
}

/** The most lateral acceleration `chassis` holds on a circle (see the header). @source suspension/steady-limit */
export function steadyLimit(chassis: Chassis, options: LimitOptions): SteadyLimit {
  const car = new Circle(chassis, options);
  let { best, ends } = climb(car, { s: 0, ay: 0 as MetresPerS2, gives: 9, at: car.save() });
  // The inner driven wheel cannot give its share: it spins up, and the other one carries the car on if it can.
  for (let end = best, why = ends; why === 'drive' && car.spinUp(end); ) {
    const on = climb(car, end);
    if (on.best.ay > best.ay) ({ best, ends } = on);
    end = on.best;
    why = on.ends;
  }
  car.restore(best.at);
  car.solve(best.s);
  const d = car.x[0]!;
  return { ay: best.ay, axle: car.limitingAxle(), slip: [(best.s / 2 + d) as Radians, (best.s / 2 - d) as Radians], fz: Array.from(car.sim.out.fz, (f) => Math.max(0, f) as Newtons), ends };
}

/** The slip angles of the first turn, rad, and the rounds given to each: a hard one that takes more is mostly none, and a
 *  gentler one is there sooner. @source suspension/numerics */
const FIRST: ReadonlyArray<readonly [s: number, rounds: number]> = [[SLIP.from, 10], [SLIP.from / 2, ITERATIONS], [SLIP.from / 4, ITERATIONS], [SLIP.from, ITERATIONS]];

/** A gentle turn to climb from, solved from rest: null when there is none to be found. A first guess may lie across a stop
 *  or a wheel's lift from the turn, so other guesses follow. @source suspension/numerics */
function firstTurn(car: Circle, rest: Float64Array): Point | null {
  for (const guess of START_ACC) {
    for (const [s, rounds] of FIRST) {
      car.restore(rest);
      car.x[2] = guess * (s / SLIP.from);
      if (car.solve(s, rounds, rounds)) return { s, ay: car.ay, gives: car.gives, at: car.save() };
    }
  }
  return null;
}

/** Walks the turns up from `from` to where the side force ends or a driven wheel gives out. @source suspension/numerics */
function climb(car: Circle, from: Point): { best: Point; ends: SteadyLimit['ends'] } {
  const held: Point[] = from.s > 0 ? [from] : [];
  const last = (): Point => held[held.length - 1] ?? from;
  /** The turn at `s`, started from the last held one; null when it does not come to rest. */
  const turn = (s: number): Point | null => {
    car.restore(last().at);
    if (held.length > 1) car.foresee(s, held[held.length - 2]!, last());
    return car.solve(s) ? { s, ay: car.ay, gives: car.gives, at: car.save() } : null;
  };
  let step = SLIP.step / 2;
  while (last().s < SLIP.to) {
    const next = last().s > 0 ? turn(last().s + step) : firstTurn(car, from.at);
    if (next === null) {
      if (last().s === 0) return { best: from, ends: 'tips' };
      // A turn too far from the last one, or none at all past here.
      step /= 2;
      if (step < CLOSE_ENOUGH) return { best: last(), ends: 'tips' };
      continue;
    }
    if (next.gives < 1) return { best: pullEnd(turn, held, last(), next), ends: 'drive' };
    held.push(next);
    const n = held.length;
    if (n >= 3 && next.ay < held[n - 2]!.ay && held[n - 2]!.ay > held[n - 3]!.ay) {
      return { best: summit(turn, held[n - 3]!, held[n - 2]!, next), ends: 'grip' };
    }
    if (n >= FALLING && next.ay < held[n - 2]!.ay) return { best: held[0]!, ends: 'grip' };
    step = Math.min(SLIP.step, 2 * step);
  }
  return { best: last(), ends: 'grip' };
}

/** Where between a turn the inner wheel can still pull and one it cannot it gives just its share. @source suspension/numerics */
function pullEnd(turn: (s: number) => Point | null, held: Point[], from: Point, to: Point): Point {
  let lo = from;
  let hi = to;
  for (let n = 0; n < CLOSING && hi.s - lo.s > CLOSE_ENOUGH; n++) {
    const at = lo.s + Math.max(0.1, Math.min(0.9, (lo.gives - 1) / (lo.gives - hi.gives))) * (hi.s - lo.s);
    const mid = turn(at) ?? { ...lo, s: at, gives: 0 };
    if (Math.abs(mid.gives - 1) < PULL_LEFT) return mid;
    if (mid.gives > 1) held.push((lo = mid));
    else hi = mid;
  }
  return lo;
}

/** The highest turn between `a` and `c` with `b` above both: the top of the parabola through the three, again while the
 *  curve is not one (a wheel that leaves the road makes a corner in it). @source suspension/numerics */
function summit(turn: (s: number) => Point | null, a: Point, b: Point, c: Point): Point {
  for (let n = 0; n < CLOSING; n++) {
    const u = (b.s - a.s) * (b.ay - c.ay);
    const v = (b.s - c.s) * (b.ay - a.ay);
    let at = b.s - ((b.s - a.s) * u - (b.s - c.s) * v) / (2 * (u - v));
    // Not the same turn again: a tenth into the wider side.
    if (Math.abs(at - b.s) < 0.05 * (c.s - a.s)) at = b.s + (c.s - b.s > b.s - a.s ? 0.1 * (c.s - b.s) : 0.1 * (a.s - b.s));
    const foreseen =
      (a.ay * (at - b.s) * (at - c.s)) / ((a.s - b.s) * (a.s - c.s)) +
      (b.ay * (at - a.s) * (at - c.s)) / ((b.s - a.s) * (b.s - c.s)) +
      (c.ay * (at - a.s) * (at - b.s)) / ((c.s - a.s) * (c.s - b.s));
    const p = turn(at);
    if (p === null) return b;
    if (p.ay > b.ay) {
      if (at < b.s) c = b;
      else a = b;
      b = p;
    } else if (at < b.s) a = p;
    else c = p;
    if (Math.abs(p.ay - foreseen) < TOP_FLAT) break;
  }
  return b;
}
