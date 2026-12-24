// Steady cornering of a chassis: where ChassisSim settles at a lateral acceleration. The closed forms the roll scene and
// the tests set beside it are in roll-model.ts. Conventions are at the top of kinematics.ts; corners FL, FR, RL, RR;
// a_y > 0 is a left turn, so the right wheels are the outer ones.
//
// settle() solves the simulation's own equations for zero accelerations at zero speed of the body's coordinates
// (Newton on the seven positions, from the car at rest, the accelerations raised in steps), so a steady state here is
// exactly where the simulation ends up; settleAt() does the same braking or accelerating as well, at a road speed.
// understeer() turns the steady wheel loads into slip angles with the Magic Formula tyre of the car (src/vehicle/tyre.ts):
// each axle needs the slip angle at which its two tyres, at their loads (and cambers to the road), make its share of
// m·a_y. A tyre's grip grows slower than its load, so the axle that takes more of the transfer needs a larger angle:
// that is how a stiffer front bar adds understeer (the load sensitivity of PDY2 and PKY1–2), and the gradient is
// d(α_f − α_r)/d(a_y/g), positive for understeer.

import { G, MetresPerS2, Newtons, type Metres, type MetresPerS, type Radians, type SlipRatio } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { type ChassisSim, CHASSIS_DOF } from './chassis-sim.ts';
import { PrescribedSim } from './prescribed-sim.ts';
import { solveLinear } from './vec.ts';
import { chassisTyres } from './chassis-tyres.ts';
import { onBothAxles, type AxleTyres } from '../vehicle/car-tyre.ts';
import { inclinationOf, mfForces, newMfForces, type Tyre } from '../vehicle/tyre.ts';

/** Where the chassis settles at one lateral acceleration. Per corner FL, FR, RL, RR; forces in N, angles in rad. */
export interface SteadyState {
  ay: MetresPerS2;
  ax: MetresPerS2;
  v: MetresPerS;
  z: Metres;
  roll: Radians;
  pitch: Radians;
  travel: Metres[];
  /** Wheel centres above the road, m. */
  wheelZ: Metres[];
  fz: Newtons[];
  fy: Newtons[];
  fx: Newtons[];
  camber: Radians[];
  camberRoad: Radians[];
  /** The links' share of each corner's support, split as in ChassisOut, and the elastic support's change from rest. */
  geometricN: Newtons[];
  unsprungN: Newtons[];
  antiN: Newtons[];
  elasticN: Newtons[];
  /** Roll of the body over each axle's wheel centres, (q_R − q_L)/t_W, rad, front and rear. */
  suspensionRoll: [Radians, Radians];
  /** Lateral load transfer of each axle, (F_z,R − F_z,L)/2, N, and the front's share of the total. */
  transfer: [Newtons, Newtons];
  frontTransferShare: number;
  /** Longitudinal load transfer: the front axle's load over its static load, N (positive in braking). */
  longitudinalTransfer: Newtons;
  /** The tyres could not make these forces (wheel-forces.ts): they stand at their limits. */
  impossible: boolean;
  /** Newton iterations it took over all steps, and the largest acceleration left, m/s² or rad/s². */
  iterations: number;
  residual: number;
}

/** Steps the side force is raised in from rest. @source suspension/numerics */
const SETTLE_STEPS = 6;
/** Largest acceleration left at a steady state. @source suspension/numerics */
const SETTLE_TOLERANCE = 1e-9;

/** Solves the simulation for zero accelerations at `ay` from rest; throws if Newton does not get there. */
export function settle(chassis: Chassis, ay: MetresPerS2, sim: ChassisSim = new PrescribedSim(chassis)): SteadyState {
  return settleAt(chassis, { ay }, sim);
}

/** What the car does when it settles: lateral and longitudinal acceleration, m/s², and road speed, m/s. */
export interface SettleAt {
  ay?: MetresPerS2;
  ax?: MetresPerS2;
  v?: MetresPerS;
}

/**
 * Solves the simulation for zero accelerations of its coordinates at `ay`, `ax` and speed `v` from rest, on the
 * surfaces and with the grip limit `sim` has; throws if Newton does not get there.
 * @source suspension/chassis-dynamics
 */
export function settleAt(chassis: Chassis, at: SettleAt, sim: ChassisSim = new PrescribedSim(chassis)): SteadyState {
  const ay = at.ay ?? MetresPerS2(0);
  const ax = at.ax ?? MetresPerS2(0);
  sim.reset();
  sim.v = at.v ?? 0;
  const n = CHASSIS_DOF;
  const p = new Float64Array(sim.pos);
  const v = new Float64Array(n);
  const r = new Float64Array(n);
  const r1 = new Float64Array(n);
  const J = new Float64Array(n * n);
  const dx = new Float64Array(n);
  const trial = new Float64Array(n);
  const norm = (a: Float64Array): number => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  let iterations = 0;
  let residual = 0;
  for (let step = 1; step <= SETTLE_STEPS; step++) {
    sim.ay = (ay * step) / SETTLE_STEPS;
    sim.ax = (ax * step) / SETTLE_STEPS;
    sim.accelerations(p, v, r, false);
    for (let it = 0; it < 60 && norm(r) > SETTLE_TOLERANCE; it++) {
      iterations++;
      // Jacobian by central differences (positions in m and rad alike).
      const h = 1e-7;
      for (let j = 0; j < n; j++) {
        const x0 = p[j]!;
        p[j] = x0 + h;
        sim.accelerations(p, v, r1, false);
        for (let i = 0; i < n; i++) J[i * n + j] = r1[i]!;
        p[j] = x0 - h;
        sim.accelerations(p, v, r1, false);
        for (let i = 0; i < n; i++) J[i * n + j] = (J[i * n + j]! - r1[i]!) / (2 * h);
        p[j] = x0;
      }
      for (let i = 0; i < n; i++) dx[i] = -r[i]!;
      if (solveLinear(J, dx, n) === 0) throw new Error('The chassis has no steady state here: singular');
      // Damped: halve the step until the residual drops.
      const before = norm(r);
      let t = 1;
      for (let k = 0; k < 30; k++) {
        for (let i = 0; i < n; i++) trial[i] = p[i]! + t * dx[i]!;
        sim.accelerations(trial, v, r1, false);
        if (norm(r1) < before || k === 29) break;
        t /= 2;
      }
      p.set(trial);
      r.set(r1);
    }
    residual = norm(r);
    if (!(residual <= 1e-6)) {
      throw new Error(`The chassis does not settle at ${(sim.ay / G).toFixed(2)} g across, ${(sim.ax / G).toFixed(2)} g along`);
    }
  }
  sim.pos.set(p);
  sim.vel.fill(0);
  const o = sim.observe();
  const c = chassis;
  // The typed arrays of the run are plain; each field of the state names what its own holds.
  const arr = <U extends number>(a: ArrayLike<number>): U[] => Array.from(a) as U[];
  const transfer: [Newtons, Newtons] = [Newtons((o.fz[1]! - o.fz[0]!) / 2), Newtons((o.fz[3]! - o.fz[2]!) / 2)];
  const restSupport = c.restSupportN;
  const rollOf = (k: 0 | 1): number => (o.travel[2 * k + 1]! - o.travel[2 * k]!) / (c.corners[2 * k]!.y - c.corners[2 * k + 1]!.y);
  return {
    ay,
    ax,
    v: sim.v as MetresPerS,
    z: o.z as Metres,
    roll: o.roll as Radians,
    pitch: o.pitch as Radians,
    travel: arr(o.travel),
    wheelZ: arr(o.wheelZ),
    fz: arr(o.fz),
    fy: arr(o.fy),
    fx: arr(o.fx),
    camber: arr(o.camber),
    camberRoad: arr(o.camberRoad),
    geometricN: arr(o.geometricN),
    unsprungN: arr(o.unsprungN),
    antiN: arr(o.antiN),
    elasticN: arr(o.elasticN).map((s, i) => Newtons(s - restSupport[i]!)),
    suspensionRoll: [rollOf(0) as Radians, rollOf(1) as Radians],
    transfer,
    frontTransferShare: transfer[0] / (transfer[0] + transfer[1]),
    longitudinalTransfer: (o.fz[0]! + o.fz[1]! - c.corners[0].staticN - c.corners[1].staticN) as Newtons,
    impossible: o.impossible,
    iterations,
    residual,
  };
}

export interface Understeer {
  ay: MetresPerS2;
  /** Slip angle each axle needs, rad (negative in a left turn: the tyres point inside their path). NaN when the axle
   *  cannot make its force at any angle. */
  alphaFront: Radians;
  alphaRear: Radians;
  /** α_f − α_r for a left turn, rad, positive when the front needs more: understeer. */
  angle: Radians;
}

/**
 * Slip angle at which the two tyres of an axle at loads (and inclinations) make side force `f`, rad: bisection on the
 * pure side force of the Magic Formula below the peak. NaN past the axle's peak.
 * @source suspension/understeer
 */
export function axleSlipAngle(tyre: Tyre, fzL: Newtons, fzR: Newtons, gammaL: Radians, gammaR: Radians, f: Newtons): Radians {
  const o = newMfForces();
  const force = (alpha: number): number => {
    let s = 0;
    if (fzL > 0) {
      mfForces(tyre.set, 'left', 0 as SlipRatio, alpha as Radians, gammaL, fzL, 1, o);
      s += o.fy;
    }
    if (fzR > 0) {
      mfForces(tyre.set, 'right', 0 as SlipRatio, alpha as Radians, gammaR, fzR, 1, o);
      s += o.fy;
    }
    return s;
  };
  // Positive α makes negative force, so g(x) = sign(f)·F(−sign(f)·x) grows with x up to the axle's peak.
  const sgn = f >= 0 ? 1 : -1;
  const target = Math.abs(f);
  const g = (x: number): number => sgn * force(-sgn * x);
  let x = 0.002;
  let best = -Infinity;
  let bestAt = 0;
  while (x < 0.6) {
    const v = g(x);
    if (v <= best) break;
    best = v;
    bestAt = x;
    if (v >= target) break;
    x *= 1.2;
  }
  if (best < target) return NaN as Radians;
  // The zero-slip shifts of the two tyres need not cancel at unequal loads, so the root may lie just below zero.
  let lo = -bestAt;
  let hi = bestAt;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) < target) lo = mid;
    else hi = mid;
  }
  return ((-sgn * (lo + hi)) / 2) as Radians;
}

/**
 * The axles' slip angles at the steady state of `ay`, from the Magic Formula at the steady wheel loads; with `camber`
 * the tyres also see their camber to the road.
 * @source suspension/understeer
 */
export function understeer(chassis: Chassis, ay: MetresPerS2, options: { camber?: boolean; tyre?: Tyre | AxleTyres; steady?: SteadyState } = {}): Understeer {
  const tyres = onBothAxles(options.tyre ?? chassisTyres(chassis));
  const s = options.steady ?? settle(chassis, ay);
  const gamma = (i: number): number => (options.camber ? inclinationOf(i % 2 === 0 ? 'left' : 'right', s.camberRoad[i]!) : 0);
  const alpha = ([0, 1] as const).map((k) =>
    axleSlipAngle(tyres[k], s.fz[2 * k]!, s.fz[2 * k + 1]!, gamma(2 * k) as Radians, gamma(2 * k + 1) as Radians, (chassis.massKg * ay * chassis.lateralShare[k]) as Newtons),
  );
  return { ay, alphaFront: alpha[0]!, alphaRear: alpha[1]!, angle: (Math.sign(ay) * (alpha[1]! - alpha[0]!)) as Radians };
}

/** Understeer gradient at `ay`, rad per g of lateral acceleration: d(α_f − α_r)/d(a_y/g) by a central difference.
 *  @source suspension/understeer */
export function understeerGradient(chassis: Chassis, ay: MetresPerS2, options: { camber?: boolean; tyre?: Tyre | AxleTyres } = {}): number {
  const d = 0.05 * G;
  const up = understeer(chassis, (ay + d) as MetresPerS2, options);
  const down = understeer(chassis, (ay - d) as MetresPerS2, options);
  return ((up.angle - down.angle) / (2 * d)) * G;
}

/**
 * The smallest lateral acceleration toward `maxAy` (a left turn when positive, a right one when negative) at which an
 * inner wheel leaves the road (its steady load reaches zero), m/s², and which wheel; null if none does before `maxAy`.
 * Bisection on settle().
 * @source suspension/chassis-dynamics
 */
export function liftOff(chassis: Chassis, maxAy = 1.5 * G): { ay: MetresPerS2; corner: number } | null {
  const sim = new PrescribedSim(chassis);
  // The inner wheels: the left ones in a left turn, the right ones in a right turn.
  const [front, rear] = maxAy >= 0 ? [0, 2] : [1, 3];
  const inner = (ay: number): { load: number; corner: number } => {
    const s = settle(chassis, ay as MetresPerS2, sim);
    const corner = s.fz[front]! < s.fz[rear]! ? front : rear;
    return { load: Math.min(s.fz[front]!, s.fz[rear]!), corner };
  };
  let top: { load: number; corner: number };
  try {
    top = inner(maxAy);
  } catch {
    top = { load: 0, corner: -1 };
  }
  if (top.load > 1e-6) return null;
  let lo = 0;
  let hi = maxAy;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    let load = 0;
    try {
      load = inner(mid).load;
    } catch {
      load = 0;
    }
    if (load > 1e-6) lo = mid;
    else hi = mid;
  }
  const at = (lo + hi) / 2;
  return { ay: at as MetresPerS2, corner: inner(lo).corner };
}
