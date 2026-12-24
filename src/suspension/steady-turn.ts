// A car in a steady turn by the quick estimate (stage P1 of the audit of 2026-12-23): the understeer gradient with the
// free car's own terms, without running anything in time. The designer's figures (evaluate-chassis.ts) and the handling
// scene's free car (free-car.ts, skidpad.ts) must tell one story about a car, so each term here is the free car's term
// at a steady state: the same tyre, the same compliance (COMPLIANCE_ILLUSTRATIVE), the same aligning moments, the same
// linear range the gradient is the slope over.
//
// A left turn (a_y > 0): each axle's two tyres share one kinematic slip x (the angle of their path to the wheel's
// geometric heading, positive for a force to the left), and
//   - compliance: a wheel's own side force F turns it out of the turn (front) or into it (rear) by c·F, held at the
//     force of the compliance's limit, so the tyre works at s with x = s + c·min(F(s), F_cap);
//   - aligning moments: Σ M_z turns the car out of the turn, so the front axle makes more side force than its share of
//     the weight and the rear less: F_f = m·a_y·share_f − ΣM_z/L, F_r = m·a_y·share_r + ΣM_z/L (M_z < 0 here);
//   - the understeer angle δ − L/R = x_f − x_r, plus the steer the two axles take on roll (the caller's).
//
// The gradient is the slope of that angle over LINEAR_RANGE_G by least squares, as the skidpad reads it. The free car's
// own reading stands up to 0.4°/g higher: its skidpad speeds up all the way, which unloads the front axle and gives
// the driven wheels work (a ramp five times slower takes most of the difference away). No DOM, no text.

import { G, type Kilograms, type Metres, type MetresPerS2, type Newtons, type Radians, type SlipRatio } from '../shared/units.ts';
import type { Compliance } from './free-car.ts';
import { LINEAR_RANGE_G } from './skidpad.ts';
import { mfForces, newMfForces, type Tyre, type TyreSide } from '../vehicle/tyre.ts';

/** What a steady turn needs of the car. Pairs are [front, rear] or [left (inner), right (outer)]. */
export interface TurnCar {
  massKg: Kilograms;
  wheelbaseM: Metres;
  /** Each axle's share of the side force: its static share of the weight. */
  share: readonly [number, number];
  /** Front and rear. */
  tyres: readonly [Tyre, Tyre];
  /** Wheel loads of axle k at lateral acceleration a, N; without the lateral transfer when asked. */
  loads(k: 0 | 1, a: MetresPerS2, withTransfer: boolean): readonly [Newtons, Newtons];
  /** The tyres' inclinations of axle k at a, rad; those at rest when not `rolled`. */
  inclinations(k: 0 | 1, a: MetresPerS2, rolled: boolean): readonly [Radians, Radians];
  /** Static load of one wheel of each axle, N. */
  staticN: readonly [Newtons, Newtons];
  compliance: Compliance | null;
}

/** Which terms a steady turn has beside the tyres at their static loads. */
export interface TurnTerms {
  transfer: boolean;
  aligning: boolean;
  compliance: boolean;
  camber: boolean;
}

export const ALL_TURN_TERMS: TurnTerms = Object.freeze({ transfer: true, aligning: true, compliance: true, camber: true });

const SIDES: readonly [TyreSide, TyreSide] = ['left', 'right'];
const o = newMfForces();

/** Newton steps before a solve is given up; the step that ends it, rad (the next would be its square); and the slip no
 *  road tyre still grows its force past. */
const NEWTON_STEPS = 60;
/** @source suspension/numerics */
const TOLERANCE = 1e-6;
/** @source suspension/understeer */
const SLIP_MAX = 0.6;
/** Step of the tyre's slope, rad. @source suspension/numerics */
const DS = 1e-5;

/** The sum of each axle's aligning moments, N·m, its wheels' slips, and the last axle's side forces and their slopes. */
const moment = [0, 0];
const slips = [[0, 0], [0, 0]];
const force = [0, 0];
const slope = [0, 0];

/**
 * Kinematic slip of axle k, rad, at which its two tyres make side force f, N; NaN past the axle's peak. The sum of their
 * aligning moments goes to `moment[k]`.
 *
 * Newton on both wheels and the axle at once. At wheel slips s_i, forces F_i with slopes C_i and compliance steer
 * c·F_i, a shift of the axle's slip x moves wheel i by (x − s_i − c·F_i)/(1 + c·C_i); x is what makes the linearised
 * forces add up to f. The forces are concave in the slip up to their peak, so from s = 0 the steps come up to the root
 * from below (`fresh`; a second solve of the same turn starts from the first one's slips); an axle whose tyres have no
 * more to give loses its slope, and that is its peak.
 */
function axleSlip(car: TurnCar, k: 0 | 1, a: number, f: number, terms: TurnTerms, fresh: boolean): number {
  const fz = car.loads(k, a as MetresPerS2, terms.transfer);
  const gamma = car.inclinations(k, a as MetresPerS2, terms.camber);
  const cm = terms.compliance ? car.compliance : null;
  // Positive compliance is toward understeer: out of the turn in front, into it at the rear.
  const c = cm ? (k === 0 ? 1 : -1) * cm.steerPerN[k] : 0;
  const cap = cm ? cm.limitG * car.staticN[k] : 0;
  const slip = slips[k]!;
  const set = car.tyres[k].set;
  if (fresh) slip[0] = slip[1] = 0;
  for (let n = 0; n < NEWTON_STEPS; n++) {
    let sum = 0;
    let stiffness = 0;
    let bias = 0;
    let mz = 0;
    for (const i of [0, 1] as const) {
      if (!(fz[i] > 0)) {
        force[i] = slope[i] = 0;
        continue;
      }
      mfForces(set, SIDES[i], 0 as SlipRatio, -(slip[i]! + DS) as Radians, gamma[i], fz[i], 1, o);
      const ahead = o.fy;
      mfForces(set, SIDES[i], 0 as SlipRatio, -slip[i]! as Radians, gamma[i], fz[i], 1, o);
      force[i] = o.fy;
      slope[i] = (ahead - o.fy) / DS;
      mz += o.mz;
      const free = Math.abs(o.fy) < cap;
      const give = 1 + (free ? c * slope[i] : 0);
      const steer = c * Math.max(-cap, Math.min(cap, o.fy));
      sum += o.fy;
      stiffness += slope[i] / give;
      bias += (slope[i] / give) * (slip[i]! + steer);
    }
    moment[k] = mz;
    // A wheel's share of the axle's stiffness may be negative past its own peak; the axle's may not.
    if (!(stiffness > 0)) return NaN;
    const x = (f - sum + bias) / stiffness;
    if (!(Math.abs(x) < SLIP_MAX)) return NaN;
    let step = 0;
    for (const i of [0, 1] as const) {
      if (!(fz[i] > 0)) continue;
      const give = 1 + (Math.abs(force[i]!) < cap ? c * slope[i]! : 0);
      const ds = (x - slip[i]! - c * Math.max(-cap, Math.min(cap, force[i]!))) / give;
      slip[i]! += ds;
      step = Math.max(step, Math.abs(ds));
    }
    if (step < TOLERANCE) return x;
  }
  return NaN;
}

/** Fixed-point steps of the aligning moments on the axles' forces: each brings the error down some fiftyfold.
 *  @source suspension/numerics */
const ALIGNING_STEPS = 3;

/** The understeer angle x_f − x_r of a steady left turn at a, rad (positive: understeer), without the steer on roll.
 *  @source suspension/understeer */
export function understeerAngle(car: TurnCar, a: MetresPerS2, terms: TurnTerms = ALL_TURN_TERMS): Radians {
  let out = 0;
  let shift = 0;
  const solve = (k: 0 | 1, f: number, n: number): number => {
    const x = axleSlip(car, k, a, f, terms, n === 0);
    // Close to the peak the first solve's slips may lie past the new root: from rest there is none to miss.
    return n > 0 && Number.isNaN(x) ? axleSlip(car, k, a, f, terms, true) : x;
  };
  for (let n = 0; n < (terms.aligning ? ALIGNING_STEPS : 1); n++) {
    out = solve(0, car.massKg * a * car.share[0] - shift, n) - solve(1, car.massKg * a * car.share[1] + shift, n);
    shift = (moment[0]! + moment[1]!) / car.wheelbaseM;
  }
  return out as Radians;
}

/** Where the straight line of least squares over an interval is read from two points: at √(3/5) of its half either side
 *  of the middle a chord has the slope of that line exactly, for a curve of up to the fourth power.
 *  @source suspension/understeer */
const CHORD_AT = Math.sqrt(3 / 5);

/** Slope over LINEAR_RANGE_G, per g, of a function of the lateral acceleration (m/s²): the least-squares line the skidpad
 *  fits through its even rise. */
export function linearSlope(f: (a: number) => number): number {
  const [lo, hi] = LINEAR_RANGE_G;
  const mid = (lo + hi) / 2;
  const half = (CHORD_AT * (hi - lo)) / 2;
  return (f((mid + half) * G) - f((mid - half) * G)) / (2 * half);
}
