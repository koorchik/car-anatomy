// The control of a car with a motor on each axle and nothing between them (stage V1d; research drivetrains.md §6.8). There
// is no centre device to share the torque: the split is this program's, bounded by what each motor gives at its speed
// and by what its tyres hold. Every step it writes the motors' torques as member torques of the solver, the way
// control/ths.ts writes MG1's and MG2's. No DOM and no text.
//
// 1. The ask. The pedal asks for a share of the force the motors can give at the tyres in the present mode; with the
//    pedal up, `regen` asks for a share of REGEN_G, fading to nothing towards standstill.
// 2. The split, as the front axle's share of the force at the tyres (not of the motors' torques, whose reductions and
//    tyres may differ). 'load' gives each axle its share of the load the axles carry now,
//      s = F_zf/(F_zf + F_zr),  F_zf = (m/L)·(g·(b·cos θ − h·sin θ) − h·a_x),  b = L·frontShare,
//    so both axles use their friction alike and reach its peak together. The acceleration and the speed over the road
//    are the model's own; a car has to estimate both. The other modes hold a fixed share: '50:50', 'rear' (0) and 'front' (1).
// 3. The limits. Each motor by its map (motorLimitNm); each axle by its slip: when either wheel runs more than
//    SLIP_TARGET ahead of the road (behind it on recovery) a PI loop takes the motor's torque down to what keeps it
//    there. So the control learns the friction from the slip and is never told it. It watches each side and not the
//    motor: past the tyre's peak an open differential lets one wheel run away and the other grip again, and the
//    motor's speed, their mean, would hide it. The wheel's own speed at the hub says when the loop takes hold, since a
//    halfshaft winding up under a stamped pedal turns its inner end past the limit while the wheel still grips. Once it
//    holds, the loop runs on that inner end, the motor's side of the shaft: through the shaft's spring it would swing.
//    In 'load' what one axle cannot take goes to the other; a fixed share keeps to its share and loses it.
// 4. The lag. The torque of each motor follows its target as a first-order lag of MOTOR_LAG_S, stepped exactly like the
//    coupling's capacity (coupling.ts): T ← target + (T − target)·e^(−h/τ).
//
// The strategy is ours [estimates, docs/drivetrain-layout-model.md]. The battery's limits are left out.

import type { State } from '../../shared/state.ts';
import {
  type Kilograms, type KilogramSquareMetres, type Metres, MetresPerS, type MetresPerS2, type NewtonMetres, type Newtons, type Radians, type RadPerS,
  Seconds, type Watts,
} from '../../shared/units.ts';
import { G } from '../../vehicle/constants.ts';
import { FL, FR, RL, RR, type WheelBus } from '../../vehicle/wheel-bus.ts';
import { electricPower } from '../battery.ts';
import type { DrivetrainSolver } from '../solver.ts';
import { limitMotor, type MotorLimits } from './ths.ts';

/** Lag of a motor's torque behind its command, s: Porsche says its ePTM answers slip «within 10 milliseconds» (research §6.8). @source drivetrains/motor-lag */
export const MOTOR_LAG_S = Seconds(0.01);
/** Deceleration by the motors at full recovery, in g [estimate: a firm lift-off, well short of the friction brakes]. @source drivetrains/motor-recovery */
export const REGEN_G = 0.2;
/** Below this road speed recovery fades to nothing, m/s [estimate, as the hybrid's in ths.ts]: it never pushes a stopping car back. @source drivetrains/motor-recovery */
export const REGEN_FADE_SPEED = MetresPerS(2);
/**
 * Slip the control lets an axle run at [ours]. The model's street tyre peaks at 0.13 on a dry road and at 0.04 on snow; at
 * 0.08 it still gives over nine tenths of either peak, and the control does not know which road it is on.
 * @source drivetrains/motor-slip
 */
export const SLIP_TARGET = 0.08;
/**
 * The same as a speed near standstill, m/s, where a ratio to the road speed says nothing [ours: less than this starves
 * the first metre on a dry road, where the tyre still needs over 0.25 m/s to pull fully].
 * @source drivetrains/motor-slip
 */
export const SLIP_FLOOR_MS = MetresPerS(0.4);
/** Over this last share of its speed range a motor's drive torque fades to nothing, so the limit is no switch. @source drivetrains/motor-limits */
const SPEED_FADE = 0.02;
/**
 * The slip loop is tuned by the symmetrical optimum on the axle's inertia and the torque's lag τ: it crosses at 1/(a·τ)
 * and its integral acts over a²·τ, which leaves a phase margin of atan((a² − 1)/(2a)), 53° at a = 3.
 * @source drivetrains/motor-slip
 */
const LOOP_A = 3;

export type SplitMode = 'load' | '50:50' | 'rear' | 'front';
export const SPLIT_MODES: readonly SplitMode[] = ['load', '50:50', 'rear', 'front'];

/** One axle's motor as the control sees it. */
export interface MotorAxleSpec {
  /** Core member index of the motor's rotor. */
  motor: number;
  /** Core member indices of the left and right side gears, whose speeds are the wheels' but for the halfshafts' twist. */
  sides: [number, number];
  limits: MotorLimits;
  /** Motor over wheels. */
  ratio: number;
  /** Rolling radius of its tyres, m. */
  radius: Metres;
  /** Everything that turns with the axle, referred to its wheels, kg·m²: what the slip loop is tuned on. */
  inertia: KilogramSquareMetres;
}

/** Where the weight sits: what the load law needs. */
export interface LoadLayout {
  massKg: Kilograms;
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
}

export interface MotorControlSpec {
  kind: 'motors';
  /** Null on an axle without a motor. */
  front: MotorAxleSpec | null;
  rear: MotorAxleSpec | null;
  layout: LoadLayout;
  /** Lag of the torque, s (MOTOR_LAG_S). */
  lagS: Seconds;
}

/** What the control reads of the wheels: their spin, FL, FR, RL, RR, rad/s, as the coming step will find it. */
export type WheelSpin = Pick<WheelBus, 'omega'>;

/** What the control reads of the car's motion: the chassis's, for the coming step. */
export interface MotorInput {
  /** Speed over the road, m/s, and the rate it changes at, m/s². */
  v: MetresPerS;
  ax: MetresPerS2;
  /** Grade, rad, uphill positive. */
  gradeRad?: Radians;
  /**
   * The road's speed under each wheel, FL, FR, RL, RR, m/s (WheelBus.vx): on a turning car the outer wheels run ahead
   * of `v` without slipping. Absent: `v` under all four.
   */
  wheelV?: ArrayLike<number>;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Torque a motor can give at this speed in the direction `dir` (±1), N·m, positive: its peak up to the speed where that
 * is its peak power, constant power from there on, and no torque that would take it past its highest speed.
 * @source drivetrains/motor-limits
 */
export function motorLimitNm(limits: MotorLimits, omega: RadPerS, dir: number): NewtonMetres {
  const nm = limitMotor(limits.maxNm, omega, limits);
  if (dir * omega <= 0) return nm;
  return (nm * clamp((limits.maxOmega - Math.abs(omega)) / (SPEED_FADE * limits.maxOmega), 0, 1)) as NewtonMetres;
}

/** The front axle's share of the load on the axles at this acceleration and grade: the law of the 'load' mode. @source drivetrains/motor-split */
export function dynamicFrontShare(l: LoadLayout, ax: MetresPerS2, gradeRad = 0): number {
  const cos = Math.cos(gradeRad);
  return clamp(l.frontShare - ((l.cgHeightM / l.wheelbaseM) * (ax + G * Math.sin(gradeRad))) / (G * cos), 0, 1);
}

/** The modes a car offers: all four with two motors, its one axle with one. */
export const splitModes = (spec: Pick<MotorControlSpec, 'front' | 'rear'>): readonly SplitMode[] =>
  spec.front && spec.rear ? SPLIT_MODES : [spec.front ? 'front' : 'rear'];

/** One motor's state and what its last step did. @source drivetrains/motor-slip */
export class MotorAxle {
  readonly spec: MotorAxleSpec;
  /** Torque at the rotor, N·m, and the speed it was set at, rad/s. */
  nm = 0 as NewtonMetres;
  omega = 0 as RadPerS;
  /** Speeds of the left and the right halfshaft at the differential, rad/s. */
  readonly sides: [RadPerS, RadPerS] = [0 as RadPerS, 0 as RadPerS];
  /** Speeds of the left and the right wheel at the hub, rad/s. */
  readonly wheels: [RadPerS, RadPerS] = [0 as RadPerS, 0 as RadPerS];
  /** The slip loop holds the axle; its integral, N·m at the wheels. */
  limiting = false;
  integral = 0;
  /** The loop's own slip was inside the limit at its last step. */
  private inside = false;
  /** Force at the tyres per N·m at the rotor, before the reduction's losses. */
  readonly gain: number;
  private readonly kp: number;
  private readonly ki: number;

  constructor(spec: MotorAxleSpec, lagS: Seconds) {
    this.spec = spec;
    this.gain = spec.ratio / spec.radius;
    this.kp = spec.inertia / (LOOP_A * lagS);
    this.ki = this.kp / (LOOP_A * LOOP_A * lagS);
  }

  read(s: DrivetrainSolver, wheels: WheelSpin, left: number): void {
    const { motor, sides } = this.spec;
    this.omega = s.memberSpeed(motor);
    this.sides[0] = s.memberSpeed(sides[0]);
    this.sides[1] = s.memberSpeed(sides[1]);
    this.wheels[0] = wheels.omega[left]! as RadPerS;
    this.wheels[1] = wheels.omega[left + 1]! as RadPerS;
  }

  /** The most force the motor gives at the tyres in this direction, N. */
  mapForce(dir: number): Newtons {
    return (motorLimitNm(this.spec.limits, this.omega, dir) * this.gain) as Newtons;
  }

  /**
   * Speed still free before the slip reaches its limit, rad/s, the lesser of the two sides; negative past it. `at`: the
   * wheels, or their shafts at the differential.
   */
  private margin(at: readonly [number, number], dir: number, left: number, right: number): number {
    return Math.min(this.allowed(dir, left) - dir * at[0], this.allowed(dir, right) - dir * at[1]);
  }

  /** The fastest a wheel may turn in the direction `dir` with the road under it at `v`, rad/s. */
  private allowed(dir: number, v: number): number {
    return (Math.max(SLIP_TARGET * Math.abs(v), SLIP_FLOOR_MS) + dir * v) / this.spec.radius;
  }

  /** The force the slip loop allows, N, with the road at these speeds under the wheels; no bound while it is not holding. Moves the loop over dt. */
  slipForce(dir: number, left: number, right: number, dt: Seconds): Newtons {
    const { ratio, radius, limits } = this.spec;
    const margin = this.margin(this.sides, dir, left, right);
    this.inside = margin > 0;
    if (!this.limiting) {
      if (this.margin(this.wheels, dir, left, right) >= 0) return Number.POSITIVE_INFINITY as Newtons;
      // It takes hold at the torque the axle has now, so the hand-over is smooth.
      this.limiting = true;
      this.integral = Math.max(0, dir * this.nm) * ratio - this.kp * margin;
    }
    this.integral = clamp(this.integral + this.ki * margin * dt, 0, limits.maxNm * ratio);
    return (Math.max(0, this.integral + this.kp * margin) / radius) as Newtons;
  }

  /** An axle asked for less than its loop allows, with the slip back inside the limit, is free again. */
  settle(asked: number, allowed: number): void {
    if (this.limiting && this.inside && asked < allowed) this.release();
  }

  release(): void {
    this.limiting = false;
    this.integral = 0;
  }

  /** The torque follows its target over dt with the lag, inside what the map gives at this speed. */
  follow(force: Newtons, keep: number): void {
    const target = force / this.gain;
    const nm = target + (this.nm - target) * keep;
    const dir = nm < 0 ? -1 : 1;
    this.nm = (dir * Math.min(Math.abs(nm), motorLimitNm(this.spec.limits, this.omega, dir))) as NewtonMetres;
  }
}

/** @source drivetrains/motor-split */
export class MotorControl {
  readonly spec: MotorControlSpec;
  /** The driver's accelerator, 0…1, and how much of the recovery is asked with it up, 0…1. */
  pedal = 0;
  regen = 0;
  /** The speed below which recovery fades: REGEN_FADE_SPEED unless the car brakes to a stand by its motors (brakes/blend.ts, 'hold'). */
  regenFadeMs = REGEN_FADE_SPEED;
  /** Off, nothing holds the wheels' slip and the pedal gets what the map gives: for a page that shows what the loop is worth. */
  holdsSlip = true;
  /** The front axle's share the mode asks for, before the limits and the lag. */
  shareTarget: number;
  readonly front: MotorAxle | null;
  readonly rear: MotorAxle | null;
  private modeValue: SplitMode;
  private readonly keepOf: { dt: number; keep: number } = { dt: Number.NaN, keep: 0 };

  constructor(spec: MotorControlSpec) {
    if (!(spec.lagS > 0)) throw new Error('motors: the control needs a positive lag');
    if (!spec.front && !spec.rear) throw new Error('motors: no axle has a motor');
    this.spec = spec;
    this.front = spec.front && new MotorAxle(spec.front, spec.lagS);
    this.rear = spec.rear && new MotorAxle(spec.rear, spec.lagS);
    this.modeValue = splitModes(spec)[0]!;
    this.shareTarget = this.shareOf(0, 0);
  }

  get mode(): SplitMode {
    return this.modeValue;
  }

  setMode(mode: SplitMode): void {
    if (!splitModes(this.spec).includes(mode)) throw new Error(`motors: the ${mode} split needs a motor this car does not have`);
    this.modeValue = mode;
  }

  /** The front axle's share of the force the motors give now; the asked share while they give none. */
  get share(): number {
    const f = this.force(this.front);
    const r = this.force(this.rear);
    return Math.abs(f + r) > 1e-6 ? f / (f + r) : this.shareTarget;
  }

  /** Mechanical power at the rotors, W, positive when they drive. */
  get powerW(): Watts {
    return ((this.front ? this.front.nm * this.front.omega : 0) + (this.rear ? this.rear.nm * this.rear.omega : 0)) as Watts;
  }

  /** Electric power the motors draw (positive) or return, W (battery.ts). */
  get electricW(): Watts {
    const { front, rear } = this;
    return ((front ? electricPower((front.nm * front.omega) as Watts) : 0) + (rear ? electricPower((rear.nm * rear.omega) as Watts) : 0)) as Watts;
  }

  /** Reads the motors' speeds, moves the control over dt and writes the motors' torques for the coming step. */
  step(s: DrivetrainSolver, wheels: WheelSpin, input: MotorInput, dt: Seconds): void {
    const { front, rear } = this;
    front?.read(s, wheels, FL);
    rear?.read(s, wheels, RL);
    this.advance(input, dt);
    if (front) s.memberTorque[front.spec.motor] = front.nm;
    if (rear) s.memberTorque[rear.spec.motor] = rear.nm;
  }

  /** The control's own step at the speeds already read (`omega`, `sides` and `wheels` of each axle). */
  advance(input: MotorInput, dt: Seconds): void {
    const { front, rear } = this;
    const { v, wheelV } = input;
    const share = this.shareOf(input.ax, input.gradeRad ?? 0);
    this.shareTarget = share;
    const dir = this.pedal > 0 ? 1 : -1;

    // The ask, N at the tyres. A fixed share asks for no more than both motors give at that share.
    const mapF = front ? front.mapForce(dir) : 0;
    const mapR = rear ? rear.mapForce(dir) : 0;
    const spare = this.modeValue === 'load';
    const atShareF = share > 0 ? mapF / share : Number.POSITIVE_INFINITY;
    const atShareR = share < 1 ? mapR / (1 - share) : Number.POSITIVE_INFINITY;
    const most = spare ? mapF + mapR : Math.min(atShareF, atShareR);
    const ask = dir > 0 ? this.pedal * most : Math.min(most, this.regen * REGEN_G * this.spec.layout.massKg * G * clamp(v / this.regenFadeMs, 0, 1));

    // The limits: the map and the slip of each axle; in 'load' the rest goes to the axle that has room for it.
    const slipF = this.slipBound(front, dir, wheelV ? wheelV[FL]! : v, wheelV ? wheelV[FR]! : v, ask, dt);
    const slipR = this.slipBound(rear, dir, wheelV ? wheelV[RL]! : v, wheelV ? wheelV[RR]! : v, ask, dt);
    const capF = Math.min(mapF, slipF);
    const capR = Math.min(mapR, slipR);
    let f = Math.min(share * ask, capF);
    let r = Math.min((1 - share) * ask, capR);
    if (spare) {
      f += Math.min(ask - f - r, capF - f);
      r += Math.min(ask - f - r, capR - r);
    }
    front?.settle(f, slipF);
    rear?.settle(r, slipR);

    const k = this.keepOf;
    if (dt !== k.dt) {
      k.dt = dt;
      k.keep = Math.exp(-dt / this.spec.lagS);
    }
    front?.follow((dir * f) as Newtons, k.keep);
    rear?.follow((dir * r) as Newtons, k.keep);
  }

  private shareOf(ax: number, gradeRad: number): number {
    switch (this.modeValue) {
      case 'load':
        return dynamicFrontShare(this.spec.layout, ax as MetresPerS2, gradeRad);
      case '50:50':
        return 0.5;
      case 'rear':
        return 0;
      case 'front':
        return 1;
    }
  }

  /** An axle's slip bound, N; an axle nobody asks anything of has none, whatever its wheels do. */
  private slipBound(axle: MotorAxle | null, dir: number, left: number, right: number, ask: number, dt: number): number {
    if (!axle) return 0;
    if (!this.holdsSlip) return Number.POSITIVE_INFINITY;
    // A loop that held the axle the other way (drive before recovery) has nothing to say this way.
    if (!(ask > 0) || dir * axle.nm < 0) axle.release();
    return ask > 0 ? axle.slipForce(dir, left, right, dt as Seconds) : Number.POSITIVE_INFINITY;
  }

  private force(axle: MotorAxle | null): number {
    return axle ? axle.nm * axle.gain : 0;
  }

  /** The driver's asks, the mode and both motors' torques and slip loops; the speeds are read again on every step. */
  carry(state: State): void {
    this.pedal = state.num(this.pedal);
    this.regen = state.num(this.regen);
    this.modeValue = state.pick(SPLIT_MODES, this.modeValue);
    carryAxle(state, this.front);
    carryAxle(state, this.rear);
  }
}

function carryAxle(state: State, axle: MotorAxle | null): void {
  if (!axle) return;
  axle.nm = state.num(axle.nm);
  axle.limiting = state.flag(axle.limiting);
  axle.integral = state.num(axle.integral);
}
