// Regeneration beside the pads (docs/research/brakes.md, 7): how much of an asked braking the motors take, and who gives
// the rest. Forces are the brake force at the road, of the whole car, N; over the car's weight they are the
// deceleration z in g that the brakes make. Air and rolling come on top and nobody is asked for them.
//
// The motors' part is the least of
//   what is asked and the level the scheme lets them brake with;
//   their map: torque at low speed, the inverter's power above the corner;
//   what the battery takes, less near full and in the cold (acceptedW);
//   the hand-over to the pads near standstill, at the speeds of the way the car stops (STOPPING);
//   the friction of the driven axles, which nobody knows beforehand: the motors' own slip loop (MotorControl) finds it.
// The motors are the site's one control of them (drivetrain/control/motors.ts), with its lag, its slip loop and its split
// between the axles; this file only says how much it is to recover. While the anti-lock works, the motors let the
// wheels go until the braking is over: two controllers would pull at one wheel [ours; makers do not publish theirs].
//
// Two schemes give the rest:
//   accelerator   the motors answer the lifted accelerator, the brake pedal is hydraulic and knows nothing of them
//                 (Tesla). The driver knows what the motors usually hold and presses for what is over it at once; what
//                 they fail to give, for a full battery or near the end of the stop, he feels, and presses DRIVER_LAG_S later;
//   by-wire       the pedal presses a simulator. The unit asks the motors, hears what they really gave ANSWER_LAG_S
//                 later, and has the pump press for the difference (Toyota Prius).
//
// And two ways to stop, which Tesla lets the driver choose (its owner's manual, "Stopping Mode"):
//   roll   the motors let go between HANDOVER_FROM and HANDOVER_TO, and the driver's foot takes over;
//   hold   the motors brake nearly to a stand, and what they let go there the car presses the pads for by itself, so the
//          brake pedal is not needed (HOLD_FROM, HOLD_TO).
// With the setting that presses the pads for a battery that takes little the Tesla would do the same for what the motors
// fail to give at any speed; that is off here, and by-wire is the nearest to it.
//
// No DOM, no t(); a step allocates nothing.

import { batteryEnergyJ, mechanicalPower, type BatteryDef } from '../drivetrain/battery.ts';
import { MotorControl, REGEN_FADE_SPEED, REGEN_G, type MotorAxle, type MotorControlSpec } from '../drivetrain/control/motors.ts';
import { G } from '../vehicle/constants.ts';
import { RL, WHEELS } from '../vehicle/wheel-bus.ts';
import type { Celsius, J, Kg, Ms, Ms2, N, S, W } from './units.ts';

export const BLEND_SCHEMES = ['accelerator', 'by-wire'] as const;
export type BlendScheme = (typeof BLEND_SCHEMES)[number];

/** Who may brake: the motors alone, both, or the pads alone. */
export const BLEND_MODES = ['motor', 'blend', 'friction'] as const;
export type BlendMode = (typeof BLEND_MODES)[number];

/**
 * The hardest the motors brake, g. On the accelerator the site's own lift-off level [estimate, control/motors.ts]; under a
 * by-wire pedal what Bosch gives for its unit, up to 0.3 g (docs/research/brakes.md, 1).
 * @source brakes/regen-level
 */
export const REGEN_LEVEL_G: Readonly<Record<BlendScheme, number>> = { accelerator: REGEN_G, 'by-wire': 0.3 };

/** The motors start to let go here, and are done at REGEN_FADE_SPEED [estimate]. @source brakes/blend-lags */
export const HANDOVER_FROM = (2 * REGEN_FADE_SPEED) as Ms;
/** @source brakes/blend-lags */
export const HANDOVER_TO = REGEN_FADE_SPEED as Ms;

export const STOPPINGS = ['roll', 'hold'] as const;
export type Stopping = (typeof STOPPINGS)[number];

/** The same of a car that brakes to a stand by its motors: they give their full level down to a slow walk [estimate]. @source brakes/blend-lags */
export const HOLD_FROM = 1.5 as Ms;
/** @source brakes/blend-lags */
export const HOLD_TO = 0.3 as Ms;

/** How late the by-wire unit hears what the motors gave, s, as a first-order lag [estimate]. @source brakes/blend-lags */
export const ANSWER_LAG_S = 0.05 as S;
/** How late a driver's foot follows a deceleration that is missing, s, as a first-order lag [estimate]. @source brakes/blend-lags */
export const DRIVER_LAG_S = 0.3 as S;

/**
 * What a battery takes. All of it an estimate: makers do not publish the limits of their batteries' control.
 * At most ACCEPT_PER_H of its energy an hour, for the seconds of a braking; less from ACCEPT_FULL_TO on, in proportion, to
 * nothing when full; all of it from ACCEPT_WARM up, and nothing from ACCEPT_COLD down.
 * @source brakes/battery-accept
 */
export const ACCEPT_PER_H = 2.5;
/** @source brakes/battery-accept */
export const ACCEPT_FULL_TO = 0.9;
/** @source brakes/battery-accept */
export const ACCEPT_WARM = 20 as Celsius;
/** @source brakes/battery-accept */
export const ACCEPT_COLD = -10 as Celsius;

/** Where a run starts when nobody says. @source brakes/blend-defaults */
export const DEFAULT_SOC = 0.6;
/** @source brakes/blend-defaults */
export const DEFAULT_BATTERY_C = 25 as Celsius;

export type TractionBattery = Pick<BatteryDef, 'nominalV' | 'capacityAh'>;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The electric power a battery takes at this charge, 0…1, and temperature, W. @source brakes/battery-accept */
export function acceptedW(b: TractionBattery, soc: number, temp: Celsius): W {
  const room = clamp((1 - soc) / (1 - ACCEPT_FULL_TO), 0, 1);
  const warmth = clamp((temp - ACCEPT_COLD) / (ACCEPT_WARM - ACCEPT_COLD), 0, 1);
  return ((batteryEnergyJ(b) / 3600) * ACCEPT_PER_H * room * warmth) as W;
}

/** The motors' share left at this speed by the hand-over to the pads. @source brakes/regen-share */
export const handover = (v: Ms, stopping: Stopping = 'roll'): number => {
  const [from, to] = stopping === 'hold' ? [HOLD_FROM, HOLD_TO] : [HANDOVER_FROM, HANDOVER_TO];
  return clamp((v - to) / (from - to), 0, 1);
};

/** What holds the motors' part where it is. */
export const REGEN_LIMITS = [
  /** Nothing: they give all that is asked; the level of the scheme. */
  'asked', 'level',
  /** Their torque, and their inverter's power. */
  'torque', 'power',
  'battery',
  /** The hand-over near standstill; the friction of their tyres. */
  'speed', 'grip',
  /** The anti-lock has the wheels, or the motors are switched off. */
  'anti-lock', 'off',
] as const;
export type RegenLimit = (typeof REGEN_LIMITS)[number];

export interface BlendCar {
  massKg: Kg;
  motors: MotorControlSpec;
  /** Efficiency of the reduction between each motor and its wheels. */
  efficiency: { front: number; rear: number };
  battery: TractionBattery;
}

export interface BlendOptions {
  scheme: BlendScheme;
  mode?: BlendMode;
  /** How the car comes to a stand; 'roll' by default. */
  stopping?: Stopping;
  /** REGEN_LEVEL_G of the scheme by default. */
  levelG?: number;
  /** Charge at the start, 0…1, and the battery's temperature, which a stop does not change. */
  soc: number;
  batteryC: Celsius;
}

/** What a step reads of the car, arrays FL, FR, RL, RR: the wheels' spin, rad/s, and the road's speed under each, m/s. */
export interface BlendInput {
  v: Ms;
  ax: Ms2;
  omega: ArrayLike<number>;
  wheelV: ArrayLike<number>;
  /** The anti-lock holds a wheel back. */
  antiLock: boolean;
}

/** @source brakes/regen-share */
export class RegenBlend {
  readonly car: BlendCar;
  readonly scheme: BlendScheme;
  readonly mode: BlendMode;
  readonly stopping: Stopping;
  readonly levelG: number;
  readonly batteryC: Celsius;
  readonly control: MotorControl;
  /** State of charge, 0…1. */
  soc: number;

  // Of the last step.
  /** The brake force of the motors at the road, and the one the pads are to give. */
  motorN = 0 as N;
  frictionN = 0 as N;
  /** Of the pads' part, what the car presses for by itself, without the foot: 'hold' on the accelerator. */
  heldN = 0 as N;
  /** Electric power into the battery, and the most it would take. */
  batteryW = 0 as W;
  acceptW = 0 as W;
  /** Index into REGEN_LIMITS. */
  limit = 0;
  /** The motors' torque on each wheel, N·m, negative as it brakes: what WheelBus.driveNm takes. */
  readonly wheelNm = new Float64Array(WHEELS);

  private readonly energy: J;
  private readonly most: N;
  /** Behind its lag: what the by-wire unit has heard of the motors, or what the driver has noticed to be missing, N. */
  private heard = 0;
  /** The anti-lock has worked during this braking. */
  private letGo = false;

  constructor(car: BlendCar, options: BlendOptions) {
    this.car = car;
    this.scheme = options.scheme;
    this.mode = options.mode ?? 'blend';
    this.stopping = options.stopping ?? 'roll';
    this.levelG = options.levelG ?? REGEN_LEVEL_G[options.scheme];
    this.soc = options.soc;
    this.batteryC = options.batteryC;
    this.control = new MotorControl(car.motors);
    if (this.stopping === 'hold') this.control.regenFadeMs = HOLD_TO;
    this.energy = batteryEnergyJ(car.battery) as J;
    this.most = (this.levelG * car.massKg * G) as N;
  }

  /** The braking asked for this step, N at the road: moves the motors, leaves their torques in wheelNm and the pads' part in frictionN. */
  step(asked: N, input: Readonly<BlendInput>, dt: S): void {
    const { control, car } = this;
    if (!(asked > 0)) this.letGo = false;
    else if (input.antiLock) this.letGo = true;
    this.read(control.front, input.omega, 0);
    this.read(control.rear, input.omega, RL);
    this.acceptW = acceptedW(car.battery, this.soc, this.batteryC);

    const wanted = this.wanted(asked, input.v);
    // The losses of the reductions brake too, so the rotors have less to do; both ends lose alike but for their gears.
    const efficiency = this.efficiency();
    control.regen = (wanted * efficiency) / (REGEN_G * car.motors.layout.massKg * G);
    control.advance(input, dt);
    this.motorN = (this.take(control.front, car.efficiency.front, 0) + this.take(control.rear, car.efficiency.rear, RL)) as N;
    if ((control.front?.limiting || control.rear?.limiting) && this.motorN < 0.98 * wanted) this.limit = REGEN_LIMITS.indexOf('grip');
    this.batteryW = Math.max(0, -control.electricW) as W;
    this.soc = Math.min(1, this.soc + (this.batteryW * dt) / this.energy);
    this.frictionN = this.rest(asked, dt);
  }

  /** The motors' part before their tyres have a say, and what sets it. */
  private wanted(asked: N, v: Ms): N {
    this.heldN = 0 as N;
    if (this.mode === 'friction') return this.bound(0, 'off');
    if (this.letGo) return this.bound(0, 'anti-lock');
    let force = this.bound(asked, 'asked');
    if (this.most < force) force = this.bound(this.most, 'level');
    const { front, rear } = this.control;
    const efficiency = this.efficiency();
    const map = ((front?.mapForce(-1) ?? 0) + (rear?.mapForce(-1) ?? 0)) / efficiency;
    if (map < force) force = this.bound(map, this.pastCorner(front) || this.pastCorner(rear) ? 'power' : 'torque');
    const battery = -mechanicalPower(-this.acceptW) / (Math.max(v, HANDOVER_TO) * efficiency);
    if (battery < force) force = this.bound(battery, 'battery');
    const left = handover(v, this.stopping) * force;
    if (this.stopping === 'hold' && this.scheme === 'accelerator' && this.mode === 'blend') this.heldN = (force - left) as N;
    return left < force ? this.bound(left, 'speed') : force;
  }

  private bound(force: number, by: RegenLimit): N {
    this.limit = REGEN_LIMITS.indexOf(by);
    return force as N;
  }

  /** What the pads are to give. */
  private rest(asked: N, dt: S): N {
    if (this.mode === 'motor' || !(asked > 0)) {
      this.heard = 0;
      return 0 as N;
    }
    if (this.mode === 'friction') return asked;
    if (this.scheme === 'by-wire') {
      this.heard += (1 - Math.exp(-dt / ANSWER_LAG_S)) * (this.motorN - this.heard);
      return Math.max(0, asked - this.heard) as N;
    }
    const usual = Math.min(asked, this.most);
    this.heard += (1 - Math.exp(-dt / DRIVER_LAG_S)) * (usual - this.motorN - this.heldN - this.heard);
    return (Math.max(0, asked - usual + this.heard) + this.heldN) as N;
  }

  /** The efficiency of the reductions as one, by what each motor can hold. */
  private efficiency(): number {
    const { front, rear } = this.control;
    const e = this.car.efficiency;
    if (!front || !rear) return front ? e.front : e.rear;
    const f = front.mapForce(-1);
    const r = rear.mapForce(-1);
    return f + r > 0 ? (f * e.front + r * e.rear) / (f + r) : e.rear;
  }

  private pastCorner(axle: MotorAxle | null): boolean {
    return !!axle && Math.abs(axle.omega) * axle.spec.limits.maxNm > axle.spec.limits.maxW;
  }

  /** The speeds of an axle on stiff shafts: the motor turns with the mean of its wheels. */
  private read(axle: MotorAxle | null, omega: ArrayLike<number>, left: number): void {
    if (!axle) return;
    axle.sides[0] = axle.wheels[0] = omega[left]!;
    axle.sides[1] = axle.wheels[1] = omega[left + 1]!;
    axle.omega = (axle.spec.ratio * (omega[left]! + omega[left + 1]!)) / 2;
  }

  /** An axle's torque to its wheels, half to each, and the brake force of it, N. */
  private take(axle: MotorAxle | null, efficiency: number, left: number): number {
    const nm = axle ? (axle.nm * axle.spec.ratio) / efficiency : 0;
    this.wheelNm[left] = this.wheelNm[left + 1] = nm / 2;
    return axle ? -nm / axle.spec.radius : 0;
  }

  snapshotSize(): number {
    return 3 + this.control.snapshotSize();
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.soc;
    out[offset + 1] = this.heard;
    out[offset + 2] = this.letGo ? 1 : 0;
    this.control.snapshot(out, offset + 3);
  }

  restore(from: Float64Array, offset: number): void {
    this.soc = from[offset]!;
    this.heard = from[offset + 1]!;
    this.letGo = from[offset + 2] === 1;
    this.control.restore(from, offset + 3);
  }
}
