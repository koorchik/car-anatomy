// What the car's brakes do for its driveline (stage V2b; drivetrains plan, decision 10): two controls over the brake of
// single wheels, which work through any differential and need no part of the core.
//
// BOTH LAWS ARE ILLUSTRATIVE. Makers describe what these systems do, not their algorithms, and every figure below is an
// estimate named as one. There is no ABS and no stability control in the model: the brakes here act only on a wheel
// that spins under drive or on the inner wheel of a turn, and both let go as soon as the driver brakes.
//
// EDL, the electronic differential lock (VW SSP 333: "the wheels that are slipping are braked and the tractive force is
// transmitted to the wheels via the differential"). An open differential gives both wheels the same torque, so a wheel
// on ice leaves the dry one with no more than the ice holds. Braking the spinning wheel with T_b makes the halfshaft
// carry T_ice + T_b, and the other one carries the same: the dry wheel gains exactly T_b. The law, per wheel:
//   e = min(ω − ω_mean, ω − v_wheel/r) − threshold           in the direction the axle turns,
//   T_b = T_max·(e + ∫e dt/EDL_RESET_S)/EDL_BAND             held between 0 and T_max.
// The first difference is the one the wheel sensors give, the wheel against the mean of its axle. The second asks that
// the wheel itself spins: in a turn the outer wheel runs ahead of the mean and still rolls. T_max is what the other
// wheel of the axle could put on a dry road, near enough (BRAKE_GRIP): more would only spin that one. A self-locking
// device passes on its bias ratio times T_b, so for one BrakeControlDef.bias divides T_max, after what its preload gives
// that wheel anyway is taken off (edlNm; the vectoring brakes a wheel that grips, and keeps the whole of maxNm). When the other wheel spins as well there is nothing to pass on, and the brake fades
// away with that wheel's slip.
//
// Brake vectoring: a yaw moment into the turn in proportion to the turn a neutral car would make at this steer and
// speed, a_steer = v²·δ/L within the grip,
//   M_z = m·L·BRAKE_YAW_PER_TURN·a_steer,   T_b = 2·|M_z|·r/t   on the inner wheel of one driven axle.
// The open differential keeps the halfshafts' torques equal, so the tyres' forces differ by T_b/r and M_z follows. With
// a device that locks part of T_b goes back to the inner wheel through it, and the moment is smaller. The brake fades
// as the wheel nears lock (YAW_SLIP).
//
// Either way the brake turns T_b·ω into heat, where a vectoring clutch loses only T·Δω: heatJ counts it wheel by wheel,
// ∫T·ω of the whole brake torque, the driver's pedal with it. Nothing here cools the brakes or protects them; real
// systems let go of an overheated one.
//
// Signs of ISO 8855: δ is positive to the left, and in a left turn the left wheel is the inner one. No DOM: the worklet
// runs it inside DrivelineControl (driveline.ts), and the rigs step it on their own.

import type { CarRecord } from '../../vehicle/car.ts';
import { G } from '../../vehicle/constants.ts';
import { LOW_SPEED_MS } from '../../vehicle/tyre.ts';
import { FL, FR, RL, RR, WHEELS, type WheelBus } from '../../vehicle/wheel-bus.ts';
import type { BrakeControlDef } from '../driveline-record.ts';
import { BRAKE_ON } from './coupling.ts';
import { STEER_GRIP, vectoringBodyOf } from './vectoring.ts';

/**
 * How far a wheel runs ahead of its axle's mean before the EDL brakes it, rad/s [estimate: about 100 rpm between the two wheels].
 * @source gearboxes/brakes-as-lock
 */
export const EDL_THRESHOLD = 5;
/**
 * Past the threshold, the speed at which the proportional part alone brakes with everything it has, rad/s [estimate].
 * @source gearboxes/brakes-as-lock
 */
export const EDL_BAND = 20;
/** The integral part's reset time, s [estimate]. @source gearboxes/brakes-as-lock */
export const EDL_RESET_S = 0.3;
/**
 * Friction the largest brake torque stands for, on a wheel's load at rest [estimate: below a road tyre's dry grip, so that the wheel which gets the torque holds it].
 * @source gearboxes/brakes-as-lock
 */
export const BRAKE_GRIP = 0.7;
/** Lag of the pressure in a wheel's brake, s [estimate: a hydraulic pump and its valves]. @source gearboxes/brakes-as-lock */
export const BRAKE_LAG_S = 0.05;
/**
 * Yaw moment into the turn per m·L·a_steer [estimate: half of what the vectoring clutches are asked for, since a brake pays for it with T·ω].
 * @source gearboxes/brakes-as-lock
 */
export const BRAKE_YAW_PER_TURN = 0.03;
/**
 * Slip of the axle's other wheel up to which it counts as gripping; at twice this the EDL has let go [estimate: a little past a dry tyre's peak].
 * @source gearboxes/brakes-as-lock
 */
export const GRIP_SLIP = 0.15;
/**
 * Slip of the braked inner wheel up to which the vectoring holds its torque; at twice this it has let go [estimate: a dry tyre's peak].
 * @source gearboxes/brakes-as-lock
 */
export const YAW_SLIP = 0.1;

/** One driven axle as the control needs it. */
export interface BrakeAxle {
  /** Slots of its left and right wheel (wheel-bus.ts). */
  wheels: [number, number];
  radiusM: number;
  trackM: number;
  /** What one of its wheels could put on a dry road, near enough, N·m: the most the vectoring brakes it with. */
  maxNm: number;
  /** The most the EDL brakes it with, N·m: `maxNm` as far as the device between the wheels leaves it (brakeLimitNm). */
  edlNm: number;
}

/** Plain data for either thread. */
export interface BrakeControlSpec {
  def: BrakeControlDef;
  axles: BrakeAxle[];
  /** Which of `axles` the vectoring brakes. */
  yawAxle: number;
  massKg: number;
  wheelbaseM: number;
}

/** The most the EDL brakes a wheel with, N·m, so that the axle's device does not give the other one more than `gripNm`. */
function brakeLimitNm(gripNm: number, { bias = 1, preloadNm = 0 }: BrakeControlDef): number {
  // A locked axle leaves the brake nothing to pass on.
  return bias === Number.POSITIVE_INFINITY ? 0 : Math.max(0, gripNm - (preloadNm * (bias + 1)) / 2) / bias;
}

/**
 * The control's data for a car, from its record: the axles `car.drive` names (a driveline's own car, carOn in
 * driveline.ts, names the ones it drives). With both driven the vectoring takes the rear one.
 */
export function brakeControlSpec(car: CarRecord, def: BrakeControlDef): BrakeControlSpec {
  const axle = (name: 'front' | 'rear'): BrakeAxle => {
    const body = vectoringBodyOf(car, name);
    const maxNm = (BRAKE_GRIP * body.massKg * G * body.weightShare * body.radiusM) / 2;
    return {
      wheels: name === 'front' ? [FL, FR] : [RL, RR],
      radiusM: body.radiusM,
      trackM: body.trackM,
      maxNm,
      edlNm: brakeLimitNm(maxNm, def),
    };
  };
  const axles = car.drive === 'awd' ? [axle('front'), axle('rear')] : [axle(car.drive === 'fwd' ? 'front' : 'rear')];
  const { massKg, wheelbaseM } = vectoringBodyOf(car);
  return { def: { ...def }, axles, yawAxle: axles.length - 1, massKg, wheelbaseM };
}

/** The yaw moment the vectoring asks for at this speed and steer, N·m, positive to the left; none in reverse. */
export function brakeYawNm(spec: Pick<BrakeControlSpec, 'massKg' | 'wheelbaseM'>, v: number, steerRad: number): number {
  if (v <= 0) return 0;
  const asked = Math.min(STEER_GRIP, Math.max(-STEER_GRIP, (v * v * steerRad) / spec.wheelbaseM));
  return spec.massKg * spec.wheelbaseM * BRAKE_YAW_PER_TURN * asked;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
/** 1 up to `slip`, 0 from twice of it. */
const fade = (value: number, slip: number): number => clamp(2 - value / slip, 0, 1);

/**
 * The EDL's law of the header on one axle over a step of h: what each of its wheels is to be held with, N·m, into `asked`,
 * from the wheels' speeds, rad/s, and the road's under them along their headings, m/s, all in the order of wheel-bus.ts.
 * `integral` is the law's own state, N·m. The one place that has it: the traction control of the brakes' unit
 * (src/brakes/traction.ts) steps it too.
 */
export function edlOnAxle(axle: BrakeAxle, omega: ArrayLike<number>, wheelV: ArrayLike<number>, h: number, integral: Float64Array, asked: Float64Array, threshold = EDL_THRESHOLD): void {
  const { wheels, radiusM, edlNm: maxNm } = axle;
  const mean = (omega[wheels[0]]! + omega[wheels[1]]!) / 2;
  const way = mean < 0 ? -1 : 1;
  for (let side = 0; side < 2; side++) {
    const i = wheels[side]!;
    const other = wheels[1 - side]!;
    const own = way * (omega[i]! - wheelV[i]! / radiusM);
    const e = Math.min(way * (omega[i]! - mean), own) - threshold;
    const slip = (way * (omega[other]! * radiusM - wheelV[other]!)) / Math.max(LOW_SPEED_MS, Math.abs(wheelV[other]!));
    const grips = fade(slip, GRIP_SLIP);
    const part = (maxNm * e) / EDL_BAND;
    // The integral waits while it could do nothing: with the torque at its limit, or the other wheel spinning too.
    if (e < 0 || (grips === 1 && part + integral[i]! < maxNm)) integral[i] = clamp(integral[i]! + (part * h) / EDL_RESET_S, 0, maxNm);
    asked[i] = grips * clamp(part + integral[i]!, 0, maxNm);
  }
}

/** What a page shows of the brakes' work; wheels in the order FL, FR, RL, RR. */
export interface BrakeControlFrame {
  edl: boolean;
  vectoring: boolean;
  /** Torque the control holds each wheel with, N·m, without the driver's pedal. */
  torqueNm: Float64Array;
  /** Friction power in each brake over the last step, W, and its heat since the control was built, J: the pedal's too. */
  powerW: Float64Array;
  heatJ: Float64Array;
}

/** @source gearboxes/brakes-as-lock */
export class BrakeControl {
  readonly spec: BrakeControlSpec;
  /** What is switched on now; it starts as the car's own (BrakeControlDef). */
  edl: boolean;
  vectoring: boolean;
  /** Torque the control holds each wheel with now, N·m, behind the lag. */
  readonly torque = new Float64Array(WHEELS);
  /** Friction power in each brake over the last step, W. */
  readonly powerW = new Float64Array(WHEELS);
  /** Heat each brake has taken, J: ∫T·ω. */
  readonly heatJ = new Float64Array(WHEELS);
  /** The yaw moment the vectoring asked for in the last step, N·m, positive to the left. */
  yawNm = 0;
  /** The integral part of each wheel's EDL, N·m. */
  private readonly integral = new Float64Array(WHEELS);
  /** Speed of each wheel's centre along its heading over the last step, m/s: a restored copy's bus has none yet. */
  private readonly wheelV = new Float64Array(WHEELS);
  /** What each wheel is asked to hold in this step, and its spin before it. */
  private readonly asked = new Float64Array(WHEELS);
  private readonly spin = new Float64Array(WHEELS);

  constructor(spec: BrakeControlSpec) {
    this.spec = spec;
    this.edl = spec.def.edl;
    this.vectoring = spec.def.vectoring;
  }

  /** The car's mass has moved: the limits follow it, and what the control holds and has heated stays. */
  setLimits(from: BrakeControlSpec): void {
    this.spec.axles.forEach((axle, i) => {
      axle.maxNm = from.axles[i]!.maxNm;
      axle.edlNm = from.axles[i]!.edlNm;
    });
  }

  /**
   * Holds each wheel with at least the control's torque over the coming step of h. Call it before the car's step, after
   * the pedal's torque is on bus.brakeNm and after a driver in the load has cut it to what the tyres hold (lap-driver.ts,
   * launch-driver.ts): a spinning wheel needs far more, since the drive's torque is on it as well. `v` is the road speed, m/s, `steerRad` the front wheels' angle, `brake` the
   * driver's pedal, 0–1.
   */
  step(bus: WheelBus, h: number, v: number, steerRad: number, brake: number): void {
    const { spec, asked } = this;
    asked.fill(0);
    this.yawNm = 0;
    if (brake > BRAKE_ON) this.integral.fill(0);
    else {
      for (const axle of spec.axles) this.lock(axle, bus, h);
      if (this.vectoring) this.vector(spec.axles[spec.yawAxle]!, bus, v, steerRad);
    }
    const keep = Math.exp(-h / BRAKE_LAG_S);
    for (let i = 0; i < WHEELS; i++) {
      const now = asked[i]! + (this.torque[i]! - asked[i]!) * keep;
      // A brake let go comes off its disc: the lag's tail would drag for ever.
      this.torque[i] = asked[i] === 0 && now < 1 ? 0 : now;
      if (this.torque[i]! > bus.brakeNm[i]!) bus.brakeNm[i] = this.torque[i]!;
      this.spin[i] = bus.omega[i]!;
    }
  }

  /** The EDL on one axle, where it is switched on. */
  private lock(axle: BrakeAxle, bus: WheelBus, h: number): void {
    if (this.edl) edlOnAxle(axle, bus.omega, this.wheelV, h, this.integral, this.asked, this.spec.def.edlThreshold);
    else for (const i of axle.wheels) this.integral[i] = 0;
  }

  /** The vectoring on its axle: the inner wheel held for the yaw moment asked for, if the EDL does not hold it harder. */
  private vector(axle: BrakeAxle, bus: WheelBus, v: number, steerRad: number): void {
    const { wheels, radiusM, trackM, maxNm } = axle;
    this.yawNm = brakeYawNm(this.spec, v, steerRad);
    if (this.yawNm === 0) return;
    const inner = wheels[this.yawNm > 0 ? 0 : 1]!;
    const slip = (this.wheelV[inner]! - bus.omega[inner]! * radiusM) / Math.max(LOW_SPEED_MS, Math.abs(this.wheelV[inner]!));
    const torque = fade(slip, YAW_SLIP) * Math.min(maxNm, (2 * Math.abs(this.yawNm) * radiusM) / trackM);
    if (torque > this.asked[inner]!) this.asked[inner] = torque;
  }

  /**
   * After the car's step of h: the heat of the brake torque the wheels turned against, with the wheel's mean spin over
   * the step, which is the work wheel.ts took out of it. A wheel stopped within the step needed less than its brake
   * holds, so that one step counts a trace too much; one that stands counts nothing.
   */
  afterStep(bus: WheelBus, h: number): void {
    for (let i = 0; i < WHEELS; i++) {
      const power = Math.max(0, bus.brakeNm[i]!) * Math.abs(this.spin[i]! + bus.omega[i]!) / 2;
      this.powerW[i] = power;
      this.heatJ[i]! += power * h;
      this.wheelV[i] = bus.vx[i]!;
    }
  }

  frame(into?: BrakeControlFrame): BrakeControlFrame {
    const w = () => new Float64Array(WHEELS);
    const f: BrakeControlFrame = into ?? { edl: false, vectoring: false, torqueNm: w(), powerW: w(), heatJ: w() };
    f.edl = this.edl;
    f.vectoring = this.vectoring;
    f.torqueNm.set(this.torque);
    f.powerW.set(this.powerW);
    f.heatJ.set(this.heatJ);
    return f;
  }

  /** Numbers in a snapshot. */
  static readonly SNAPSHOT = 2 + 4 * WHEELS;

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.edl ? 1 : 0;
    out[o + 1] = this.vectoring ? 1 : 0;
    out.set(this.torque, o + 2);
    out.set(this.integral, o + 2 + WHEELS);
    out.set(this.wheelV, o + 2 + 2 * WHEELS);
    out.set(this.heatJ, o + 2 + 3 * WHEELS);
  }

  restore(from: Float64Array, o: number): void {
    this.edl = from[o] !== 0;
    this.vectoring = from[o + 1] !== 0;
    for (let i = 0; i < WHEELS; i++) {
      this.torque[i] = from[o + 2 + i]!;
      this.integral[i] = from[o + 2 + WHEELS + i]!;
      this.wheelV[i] = from[o + 2 + 2 * WHEELS + i]!;
      this.heatJ[i] = from[o + 2 + 3 * WHEELS + i]!;
    }
  }
}
