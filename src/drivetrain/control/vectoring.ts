// The control of a vectoring axle (stage V1c; the drivetrains plan's vectoring regulator): from the turn the car makes and
// the turn the driver asks for, a yaw moment; from that and the drive torque, the capacity of each side's clutch
// (vectoring-axle.ts), which it writes every step behind a first-order lag, like the Haldex control (coupling.ts).
//
// THE LAW IS ILLUSTRATIVE. No maker publishes its map. It is the simplest one that does what the makers describe, and
// every gain in it is an estimate named below:
//   a_steer = v²·δ/L                          the turn a neutral car would make at this steer angle, within the grip,
//   M_z = m·L·[YAW_PER_TURN·a_y + YAW_PER_UNDERSTEER·(a_steer − a_y)],
// so a car that turns as asked gets a moment into the turn in proportion to it, one that runs wide gets more, and one
// whose driver steers against the turn gets less and then the opposite. The torques follow from M_z = (F_right − F_left)·t/2:
//   ΔT = 2·M_z·r/t.
// Superposition: the clutch of the side to push holds |ΔT|, up to the unit's limit; the drive torque does not matter.
// Twin clutch: the axle gets a share of the drive torque, the share of the car's weight it carries now plus SHARE_PER_G
// of a_y, no more than maxShare (70 % in Ford's and Honda's own words, research §6.7); ΔT moves it between the wheels, up to all of it on one.
// Without drive torque there is nothing to share, and both clutches open; so they do on the overrun, except near a standstill,
// where a car that rolls back on a hill still has to be driven off it.
//
// A closed clutch drives its wheel only while its input would turn the tyre faster than the road under it goes; else it
// brakes the wheel it means to push (vectoring-limits.ts: the twin clutch's middle radii). The control compares the
// input's speed with that road speed, v·(1 ± κ·t/2) with κ = a_y/v² the turn it feels, and lets the clutch go where the
// input falls behind. The inner clutch of the twin then holds no more than the outer one gives its wheel: the housing
// outruns the inner wheel at every radius, and that clutch alone would turn the car out of the bend. So the moment fades
// there instead of changing sign, and the axle gives its share back to the other one. The slip across the clutch would not tell: a
// locked one has none, whichever way it pulls. The front tyres' own slip is in the input's speed, so it counts by itself; the slip
// of a superposition stage's own axle does not (lead).
//
// While the wheels of the other axle spin, the share is of little use: the shafts bring only what those wheels' tyres hold,
// and a part of that would leave the car standing on two good wheels. So their spin closes both clutches, up to all they
// have (VectoringInput.spin), and the axle takes what its own tyres carry until the spin is gone. The gas at a standstill
// closes them ahead of the torque, before there is any spin to answer, as the Haldex control's own law does (coupling.ts).
//
// A scene may give the twin clutch a split of its own instead of the law's (VectoringSplit): Ford's example of 55 % to the
// rear and 90 % of it to the outer wheel. Held, it stays closed at any radius, and in the middle ones the moment turns
// against the bend, which is what the letting go is for.
//
// Signs of ISO 8855: a_y, δ and M_z are positive to the left, and in a left turn the right wheel is the outer one.
// No DOM: the worklet may run it.

import type { State } from '../../shared/state.ts';
import { type Kilograms, type Metres, type MetresPerS, type MetresPerS2, type NewtonMetres, type Radians, Seconds } from '../../shared/units.ts';
import { cgHeightM, tyreRadiiM, type CarRecord } from '../../vehicle/car.ts';
import { G } from '../../vehicle/constants.ts';
import type { WheelBus } from '../../vehicle/wheel-bus.ts';
import { roadLoadCoeffs } from '../../vehicle/road-load.ts';
import { elementIndex } from '../core.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';
import { SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT, sideClutchMaxNm, type VectoringUnit } from '../vectoring-axle.ts';

/** Yaw moment into the turn per m·L·a_y [estimate: 1 g on a 1600 kg car of 2.65 m asks for 2.5 kN·m, over half of what Audi's 1800 N·m gives]. @source drivetrains/vectoring-control */
export const YAW_PER_TURN = 0.06;
/** Yaw moment per m·L·(a_steer − a_y), what the car falls short of the steer angle [estimate: twice the first]. @source drivetrains/vectoring-control */
export const YAW_PER_UNDERSTEER = 0.12;
/** The control takes no steer angle for more than this turn, m/s² [estimate: a road tyre's grip on a dry road]. */
export const STEER_GRIP = G;
/** What a turn at 1 g adds to a twin-clutch axle's share of the drive [estimate: with the weight it gives Ford's 55 % example]. @source drivetrains/vectoring-control */
export const SHARE_PER_G = 0.1;
/** The most of the drive a twin-clutch axle gets: Ford's and Honda's published 70 % (research §6.7). @source drivetrains/vectoring-share */
export const TWIN_CLUTCH_MAX_SHARE = 0.7;
/** Lag of a superposition unit that gives none, s [Audi: "within a few hundredths of a second"; the figure is an estimate in that range]. @source drivetrains/superposition-lag */
export const SUPERPOSITION_LAG_S = Seconds(0.03);
/** Lead of a clutch's input over its wheel's road at which the clutch may hold all it is asked to, as a share of the speed [estimate]. @source drivetrains/vectoring-control */
export const LEAD_BAND = 0.005;
/**
 * At a standstill nothing leads and both clutches must hold: there the input may be this much slower, m/s, and less up to
 * PULL_AWAY, below which a car moving against its drive torque counts as rolling back, not as on the overrun [estimates].
 * @source drivetrains/vectoring-control
 */
const LEAD_FLOOR = 0.05;
/** @source drivetrains/vectoring-control */
const PULL_AWAY = 3;

/** What the law needs to know about the car: driving mass, geometry and the axle with the unit. */
export interface VectoringBody {
  massKg: Kilograms;
  wheelbaseM: Metres;
  /** Track and rolling radius of the axle with the unit, m. */
  trackM: Metres;
  radiusM: Metres;
  cgHeightM: Metres;
  /** The axle's static share of the weight. */
  weightShare: number;
  axle: 'front' | 'rear';
}

export function vectoringBodyOf(car: CarRecord, axle: 'front' | 'rear' = 'rear'): VectoringBody {
  const { body } = car;
  const front = axle === 'front';
  return {
    massKg: roadLoadCoeffs(car).massKg,
    wheelbaseM: body.wheelbaseM,
    trackM: front ? body.trackFrontM : body.trackRearM,
    radiusM: tyreRadiiM(car)[axle],
    cgHeightM: cgHeightM(car),
    weightShare: front ? body.frontShare : 1 - body.frontShare,
    axle,
  };
}

/** What the control reads each step. The caller owns the numbers, so that a step allocates nothing. */
export interface VectoringInput {
  /** Speed along the road, m/s; negative in reverse. */
  v: MetresPerS;
  /** Acceleration along and across the car, m/s², the latter positive to the left. */
  ax: MetresPerS2;
  ay: MetresPerS2;
  /** Angle of the front wheels, rad, positive to the left. */
  steerRad: Radians;
  /** Torque the engine brings to all the driven wheels together, N·m, positive forward (so negative on the overrun, and when driving in reverse): a twin clutch shares it. */
  driveNm: NewtonMetres;
  /** How far the wheels of the axle driven directly spin, 0 to 1 (directSpin); absent: they do not. */
  spin?: number;
  /** The gas pedal, 0 to 1: at a standstill it closes a twin clutch ahead of the torque; absent: none. */
  throttle?: number;
}

/** The directly driven wheels spin from this much faster than the road, m/s, and by this much more for good [estimates]. @source drivetrains/vectoring-control */
const SPIN_FROM_MS = 0.5;
const SPIN_BAND_MS = 1;
/** The spin of the axle at `axle` (its left wheel's index), 0 to 1, by the mean of its rims over the road. */
export function directSpin(bus: Pick<WheelBus, 'omega' | 'rEff' | 'vx'>, axle: number): number {
  const over = (bus.omega[axle]! * bus.rEff[axle]! + bus.omega[axle + 1]! * bus.rEff[axle + 1]! - bus.vx[axle]! - bus.vx[axle + 1]!) / 2;
  return clamp((over - SPIN_FROM_MS) / SPIN_BAND_MS, 0, 1);
}

/** A twin clutch's split set from outside: the axle's share of the drive, the outer wheel's share of that. */
export interface VectoringSplit {
  share: number;
  outer: number;
  /** Closed whatever its input does; false: let go where the input falls behind the road, as the control's own law does. */
  hold: boolean;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** The yaw moment the law asks for, N·m, positive to the left; none in reverse. @source drivetrains/vectoring-control */
export function targetYawNm(body: VectoringBody, i: VectoringInput): NewtonMetres {
  if (i.v <= 0) return 0 as NewtonMetres;
  const asked = clamp((i.v * i.v * i.steerRad) / body.wheelbaseM, -STEER_GRIP, STEER_GRIP);
  return (body.massKg * body.wheelbaseM * (YAW_PER_TURN * i.ay + YAW_PER_UNDERSTEER * (asked - i.ay))) as NewtonMetres;
}

/** Share of the drive torque a twin-clutch axle is meant to get: its share of the weight, more of it in a turn. */
export function targetShare(body: VectoringBody, i: VectoringInput, maxShare = TWIN_CLUTCH_MAX_SHARE): number {
  const transfer = (i.ax * body.cgHeightM) / (G * body.wheelbaseM);
  const weight = body.weightShare + (body.axle === 'rear' ? transfer : -transfer);
  return clamp(weight + (SHARE_PER_G * Math.abs(i.ay)) / G, 0, maxShare);
}

export class VectoringControl {
  readonly unit: VectoringUnit;
  readonly body: VectoringBody;
  /** The capacity each clutch holds now, N·m, behind the lag. */
  left = 0 as NewtonMetres;
  right = 0 as NewtonMetres;
  /** What the law asked for in the last step: yaw moment, N·m, and the axle's share of the drive (0 for a superposition unit). */
  yawNm = 0 as NewtonMetres;
  share = 0;
  /** The split a scene asks a twin clutch for, in place of the law's; null: the law. */
  split: VectoringSplit | null = null;
  private readonly max: number;
  private readonly lagS: number;
  private readonly ix: { left: number; right: number; inLeft: number; inRight: number };

  /** On a solver whose core has the unit; `prefix` names its axle (awd.ts), '' for a car's one driven axle. */
  constructor(solver: DrivetrainSolver, unit: VectoringUnit, body: VectoringBody, prefix = '') {
    this.unit = unit;
    this.body = body;
    this.max = sideClutchMaxNm(unit);
    this.lagS = unit.lagS ?? SUPERPOSITION_LAG_S;
    const E = solver.core.elements;
    const left = elementIndex(solver.core, prefix + SIDE_CLUTCH_LEFT);
    const right = elementIndex(solver.core, prefix + SIDE_CLUTCH_RIGHT);
    this.ix = { left, right, inLeft: E.b[left]!, inRight: E.b[right]! };
  }

  /**
   * How much of its torque the clutch on side `side` (1 right, −1 left) may hold, 0–1, by its input's lead over the road
   * there in the direction `way` (1 forward, −1 back) it is meant to push.
   */
  private lead(solver: DrivetrainSolver, input: number, side: number, way: number, i: VectoringInput): number {
    const { body } = this;
    const curvature = i.ay / Math.max(1, i.v * i.v);
    // v is the rear axle's, and the middle of the front one goes round the longer √(R² + L²).
    const middle = body.axle === 'front' ? Math.hypot(1, curvature * body.wheelbaseM) : 1;
    const road = i.v * (middle + (side * curvature * body.trackM) / 2 / middle);
    let ahead = (solver.memberSpeed(input) * body.radiusM - road) * way;
    // The stage counts from a case its own clutch loads: the inner wheel's spin would lift it, and the clutch, closed by
    // that lead, would keep the wheel spinning. So below its limit of t/(2q) no slip of its axle closes it.
    if (this.unit.kind === 'superposition') ahead = Math.min(ahead, ((1 + this.unit.ratio) * i.v - road) * way);
    const speed = Math.abs(i.v);
    const floor = LEAD_FLOOR * Math.max(0, 1 - speed / PULL_AWAY);
    return clamp((ahead + floor) / (LEAD_BAND * speed + floor), 0, 1);
  }

  /** What a clutch meant to hold `capacity` gives its wheel in the direction `way`: a locked one often less, a slipping one all of it. */
  private given(solver: DrivetrainSolver, clutch: number, capacity: number, way: number): number {
    return solver.state[clutch] === LOCKED ? Math.min(capacity, Math.max(0, way * solver.torque[clutch]!)) : capacity;
  }

  /** Moves both capacities toward the law's over a step of h seconds and writes them as the clutches' commands. */
  step(solver: DrivetrainSolver, h: Seconds, i: VectoringInput): void {
    const { unit, body, ix } = this;
    this.yawNm = targetYawNm(body, i);
    let delta = (2 * this.yawNm * body.radiusM) / body.trackM;
    let left: number;
    let right: number;
    let way = 1;
    if (unit.kind === 'superposition') {
      left = Math.max(0, -delta);
      right = Math.max(0, delta);
    } else {
      const { split } = this;
      this.share = split ? split.share : targetShare(body, i, unit.maxShare);
      // The torque drives, forward or in reverse, or it holds the car back: a brake at speed, a hill start's rollback at a crawl.
      way = i.driveNm < 0 ? -1 : 1;
      const drives = i.v * way >= 0 ? 1 : Math.max(0, 1 - Math.abs(i.v) / PULL_AWAY);
      const urge = split ? 0 : Math.max(i.spin ?? 0, (i.throttle ?? 0) * Math.max(0, 1 - Math.abs(i.v) / PULL_AWAY));
      const axle = Math.max(this.share * Math.abs(i.driveNm) * drives, urge * 2 * this.max);
      if (split) delta = Math.sign(i.ay) * (2 * split.outer - 1) * axle;
      const across = clamp(delta, -axle, axle);
      left = (axle - across) / 2;
      right = (axle + across) / 2;
    }
    left = Math.min(this.max, left);
    right = Math.min(this.max, right);
    if (!(unit.kind === 'twin-clutch' && this.split?.hold)) {
      left *= this.lead(solver, ix.inLeft, -1, way, i);
      right *= this.lead(solver, ix.inRight, 1, way, i);
      // A clutch let go must not leave the other one turning the car the wrong way (a superposition unit asks one side only).
      if (delta > 0) left = Math.min(left, this.given(solver, ix.right, right, way));
      else if (delta < 0) right = Math.min(right, this.given(solver, ix.left, left, way));
    }
    const keep = Math.exp(-h / this.lagS);
    this.left = (left + (this.left - left) * keep) as NewtonMetres;
    this.right = (right + (this.right - right) * keep) as NewtonMetres;
    solver.command[ix.left] = this.left;
    solver.command[ix.right] = this.right;
  }

  /** The two capacities, and the split a scene has asked for. */
  carry(state: State): void {
    this.left = state.num(this.left);
    this.right = state.num(this.right);
    const { split } = this;
    const asked = state.flag(split !== null);
    const share = state.num(split?.share ?? 0);
    const outer = state.num(split?.outer ?? 0);
    const hold = state.flag(split?.hold ?? false);
    if (state.reading) this.split = asked ? { share, outer, hold } : null;
  }
}
