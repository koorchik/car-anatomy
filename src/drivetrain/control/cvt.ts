// The CVT's control (stage K14): every step it sets the forward clutch, the lock-up clutch, the belt's clamp (its
// capacity) and the variator's ratio and rate, from the driver's pedal, the brake and the mode. No DOM and no text: it
// runs on the audio thread, in the main-thread copy, in the tests and in the page's computed run.
//
// The ratio follows a target engine speed [our strategy; makers publish what the control does, not how]:
// - 'eco' asks for the power the pedal stands for (pedal × peak power) at the lowest speed where it is 85 % of the
//   full-load torque, the operating line of control/ths.ts: low revs, the engine near full load. The throttle is then
//   the control's own (ecoThrottle), the one that gives that power at the engine's present speed, as an electronic
//   pedal lets it: the pedal passed straight to the engine would leave it at a fraction of the load the revs are for;
// - 'sport' asks for at least the share of the way from idle to the speed of peak power that the pedal stands for, so
//   a floored pedal holds the engine at its peak power while the car gathers speed;
// - 'steps' imitates a stepped gearbox: CVT_STEPS fixed overall ratios, up at a speed that rises with the pedal, down
//   when the engine falls well below it. The ratio still moves at the variator's own rate.
// With the lock-up holding, the engine turns with the primary, so the ratio regulates the engine's speed directly: in
// ln i it moves at the rate that keeps ω_e = i·ω_s still while the car gathers speed (−ω̇_s/ω_s), plus ENGINE_GAIN
// times the engine's relative error, never faster than maxRate. The secondary's speed and its rate come through a
// low-pass of SECONDARY_FILTER_S: taken as they are, the ratio would hold the engine still against the driveline's own
// swing (the halfshafts on the tyres, about 5 Hz) and feed it. Below the target (the engine still climbing in the
// lowest gear) the feed is out, so the ratio waits on its stop. With the converter open, the primary is the turbine: the pulley ratio aims at the
// engine's target less the converter's slip over the secondary's speed, followed in ln i with time constant RATIO_TAU.
// The steps mode aims at its fixed ratios the same way.
//
// The lock-up clutch: asked for above lockupSpeed, it fills for LOCKUP_FILL_S and then its clamp rises to full over
// LOCKUP_RAMP_S, so it closes without a jolt and then holds [estimates]. It does not hold a slip, as the 8HP's does
// (control/lockup.ts): with the ratio setting the engine speed, a slip held by the clutch and a speed held by the
// variator fight each other, and the engine hunts by hundreds of rpm.
//
// The clamp: the capacity is the safety factor times the torque the belt may have to carry, never less than
// CLAMP_FLOOR_NM: F_s = S_f·T·cos λ/(2μ·r_p), so the capacity 2μ·F_s·r_p/cos λ = S_f·T at any ratio. T is what the
// engine gives at its present speed for its throttle (the full-load torque times the throttle plus a fifth, as an engine
// computer reports its torque), times the converter's ratio while it is not locked; never less than the torque the
// belt carried in the last step. Taken from the measured torque alone, the clamp would follow the damper's swing: a
// dip lets the belt slip, the slip drops the torque, and the clamp falls further.

import type { CrankInput } from '../../engine/load.ts';
import { brakeTorque, type EngineTorqueMap } from '../../engine/torque-map.ts';
import type { State } from '../../shared/state.ts';
import {
  type CrankNm, type CrankRadPerS, type CrankRpm, type Degrees, type FrictionCoefficient, type Metres, type MetresPerS, NewtonMetres, type RadPerS,
  Seconds, type Watts, type WheelNm,
} from '../../shared/units.ts';
import type { WheelBus } from '../../vehicle/wheel-bus.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';

import { ratioRate } from '../variator.ts';
import { LINE_SHARE } from './ths.ts';

const RPM = 30 / Math.PI;

/** Fixed ratios of the steps mode. @source gearboxes/cvt-control */
export const CVT_STEPS = 7;
/**
 * Time constant of the ratio's follow, in ln i, s [estimate: it keeps the revs within tens of rpm while the car pulls].
 * @source gearboxes/cvt-control
 */
export const RATIO_TAU = Seconds(0.1);
/**
 * Ratio rate in ln i per second for each unit of the engine's relative speed error, 1/s [estimate, slower than the
 * driveline's modes]. At 4 the ratio fed the halfshafts' mode at part throttle: at 30 % pedal the revs hunted by
 * ±600 rpm and never settled (drivetrain-dynamics 10, part throttle).
 */
export const ENGINE_GAIN = 1;
/**
 * The feed-forward comes in, over FEED_IN_S, once the engine is within FEED_BAND of its target, and goes when it falls
 * FEED_LOST short [estimates]. A weight that followed the error itself would be a gain of ten and more on it, and fed
 * the halfshafts' 5 Hz mode whenever the engine arrived at its target with much torque on.
 * @source gearboxes/cvt-control
 */
const FEED_BAND = 0.05;
/** @source gearboxes/cvt-control */
const FEED_LOST = 0.15;
/** @source gearboxes/cvt-control */
const FEED_IN_S = 0.4;
/** Low-pass of the secondary pulley's speed for the ratio's target, s [estimate, well below the driveline's modes]. @source gearboxes/cvt-control */
export const SECONDARY_FILTER_S = Seconds(0.5);
/** Smallest capacity the clamp keeps, N·m [estimate: the belt never runs slack]. @source gearboxes/cvt-clamp */
export const CLAMP_FLOOR_NM = NewtonMetres(40);
/** The lock-up clutch's fill time and the ramp of its clamp to full, s [estimates]. @source gearboxes/cvt-control */
export const LOCKUP_FILL_S = Seconds(0.1);
/** @source gearboxes/cvt-control */
export const LOCKUP_RAMP_S = Seconds(0.6);
/**
 * Over this first part of the pedal's travel eco goes from the shut throttle to the power the pedal stands for [estimate].
 * @source gearboxes/cvt-control
 */
const ECO_TAKE_UP = 0.1;
/** Past the operating line's share of the peak power, eco's most load goes up from LINE_SHARE to the full one. */
const ECO_FULL_FROM = LINE_SHARE;
/**
 * Steps mode: the engine shifts up at this share of the way from idle to the limiter, from a light to a floored pedal [ours].
 * @source gearboxes/cvt-control
 */
const STEP_UP_LIGHT = 0.3;
/** @source gearboxes/cvt-control */
const STEP_UP_FULL = 0.94;

export type CvtMode = 'eco' | 'sport' | 'steps';
export const CVT_MODES: readonly CvtMode[] = ['eco', 'sport', 'steps'];

export interface CvtSpec {
  kind: 'cvt';
  /** Element indices: the variator, the forward clutch, the lock-up clutch. */
  variator: number;
  forward: number;
  lockup: number;
  /** Member indices: the converter's pump and turbine, the two pulleys. */
  pump: number;
  turbine: number;
  primary: number;
  secondary: number;
  /** The spring from the crank to the pump. */
  damper: number;
  /** Speed ratio of the reduction pair behind the secondary. */
  reduction: number;
  /** Pulley ratio range: the lowest gear (largest ratio) and the overdrive. */
  ratioLow: number;
  ratioHigh: number;
  /** Fastest change in ln i per second. */
  maxRate: number;
  capacity: { mu: FrictionCoefficient; safety: number; sheaveHalfAngle: Degrees };
  /** The steps mode's overall ratios (pulley ratio times reduction), first the lowest gear. */
  stepRatios: number[];
  /** Engine speeds, rad/s. */
  idleOmega: CrankRadPerS;
  powerOmega: CrankRadPerS;
  limitOmega: CrankRadPerS;
  /** The engine's torque map: the throttle that gives a torque. */
  map: EngineTorqueMap;
  /** Full-load torque of the engine, N·m, at evenly spaced speeds from idleOmega to limitOmega. */
  fullLoadNm: number[];
  /** The eco line: power, W, and engine speed, rad/s, rising together. */
  lineW: Watts[];
  lineOmega: number[];
  powerW: Watts;
  /** Road speed from which the converter is locked, m/s. */
  lockupSpeed: MetresPerS;
  /** Rolling radius of the driven wheels, m, and the final drive. */
  radius: Metres;
  finalDrive: number;
  brakeNm: WheelNm[];
}

/** @source gearboxes/cvt-control */
export class CvtControl {
  readonly spec: CvtSpec;
  /** The driver's pedal and brake, 0…1, and the mode. */
  pedal = 0;
  brake = 0;
  mode: CvtMode = 'eco';
  /** The forward clutch is closed (D); false is N. */
  drive = true;
  /** Engine speed the control aims at in the last step, rad/s. */
  targetOmega = 0 as CrankRadPerS;
  /** The steps mode's step, 0 the lowest. */
  step = 0;
  /** The throttle asked of the engine for the coming step, 0…1; null: the driver's pedal as it is. */
  throttle: number | null = null;
  /** Capacity of the belt in the last step, N·m. */
  capacityNm = 0 as NewtonMetres;
  /** The secondary's speed through the low-pass, rad/s. */
  secondaryFiltered = 0 as RadPerS;
  /** How much of the ratio's feed-forward is in, 0…1. */
  feedIn = 0;
  /** Time the lock-up clutch has been asked for, s. */
  lockupFor = 0 as Seconds;

  constructor(spec: CvtSpec) {
    this.spec = spec;
  }

  /** The pulley ratio the variator holds now. */
  ratio(s: DrivetrainSolver): number {
    return s.ratio[this.spec.variator]!;
  }

  /** Overall ratio of the box, engine side over the output shaft. */
  overall(s: DrivetrainSolver): number {
    return this.ratio(s) * this.spec.reduction;
  }

  /** Eco: the line's speed for the power the pedal stands for, rad/s. */
  ecoOmega(pedal: number): CrankRadPerS {
    const { lineW, lineOmega } = this.spec;
    const p = pedal * this.spec.powerW;
    if (p <= lineW[0]!) return lineOmega[0]! as CrankRadPerS;
    for (let k = 1; k < lineW.length; k++) {
      if (p <= lineW[k]!) return (lineOmega[k - 1]! + ((lineOmega[k]! - lineOmega[k - 1]!) * (p - lineW[k - 1]!)) / (lineW[k]! - lineW[k - 1]!)) as CrankRadPerS;
    }
    return lineOmega[lineOmega.length - 1]! as CrankRadPerS;
  }

  /**
   * The throttle eco asks for at this engine speed, rad/s (sport and steps leave the pedal to the driver): it gives the
   * power the pedal stands for at any speed, up to LINE_SHARE of the full load (more only for the last of the peak
   * power); over the first tenth of the pedal it fades in from the shut throttle, so a lifted foot still slows the car.
   */
  ecoThrottle(pedal: number, omega: CrankRadPerS): number {
    const { map, powerW, idleOmega } = this.spec;
    const rpm = omega * RPM;
    const shut = brakeTorque(map, rpm as CrankRpm, 0);
    const full = brakeTorque(map, rpm as CrankRpm, 1);
    const most = LINE_SHARE + (1 - LINE_SHARE) * Math.min(1, Math.max(0, (pedal - ECO_FULL_FROM) / (1 - ECO_FULL_FROM)));
    const nm = Math.min(most * full, (pedal * powerW) / Math.max(omega, idleOmega));
    const take = Math.min(1, pedal / ECO_TAKE_UP);
    return Math.min(1, Math.max(0, (take * (nm - shut)) / Math.max(full - shut, 1e-6)));
  }

  /** The engine speed the mode aims at for this pedal, rad/s; the steps mode works from its ratios instead. */
  target(pedal: number): CrankRadPerS {
    const s = this.spec;
    const eco = this.ecoOmega(pedal);
    if (this.mode === 'eco') return eco;
    return Math.max(eco, s.idleOmega + (s.powerOmega - s.idleOmega) * Math.min(1, pedal)) as CrankRadPerS;
  }

  /** Sets the clutches, the clamp, the ratio and its rate and the brakes for the coming step. */
  run(s: DrivetrainSolver, bus: WheelBus, input: CrankInput, h: Seconds): void {
    const sp = this.spec;
    const ws = s.memberSpeed(sp.secondary);
    const wt = s.memberSpeed(sp.turbine);
    const wsDot = (Math.abs(ws) - this.secondaryFiltered) / SECONDARY_FILTER_S;
    this.secondaryFiltered = (this.secondaryFiltered + h * wsDot) as RadPerS;
    const wf = this.secondaryFiltered;
    const v = Math.abs((ws / sp.reduction / sp.finalDrive) * sp.radius);
    s.command[sp.forward] = this.drive ? 1 : 0;
    const lockup = this.drive && v > sp.lockupSpeed;
    this.lockupFor = (lockup ? this.lockupFor + h : 0) as Seconds;
    s.command[sp.lockup] = Math.min(1, Math.max(0, (this.lockupFor - LOCKUP_FILL_S) / LOCKUP_RAMP_S));

    // The ratio's rate: toward a target ratio, or, with the engine tied to the primary, on the engine's own speed.
    const i = s.ratio[sp.variator]!;
    let rate: number;
    if (this.mode === 'steps') {
      const target = this.stepTarget(input.omega, v, i * sp.reduction) / sp.reduction;
      this.targetOmega = (target * Math.abs(ws)) as CrankRadPerS;
      rate = ratioRate(i, target, sp.maxRate, RATIO_TAU, h);
    } else {
      this.targetOmega = this.target(this.pedal);
      if (s.state[sp.lockup] === LOCKED) {
        // ω_e = i·ω_s holds the target while d(ln i)/dt = −ω̇_s/ω_s; the engine's error pulls it back.
        const feed = wf > 1 ? -wsDot / wf : 0;
        const error = (input.omega - this.targetOmega) / this.targetOmega;
        // Below the target (the engine still climbing in the lowest gear) the ratio waits: the feed comes in over
        // FEED_IN_S once the engine is within FEED_BAND of it, and goes again only when it falls FEED_LOST short.
        if (error > -FEED_BAND) this.feedIn = Math.min(1, this.feedIn + h / FEED_IN_S);
        else if (error < -FEED_LOST) this.feedIn = Math.max(0, this.feedIn - h / FEED_IN_S);
        const ln = Math.min(sp.maxRate, Math.max(-sp.maxRate, feed * this.feedIn - ENGINE_GAIN * error));
        rate = i * ln;
      } else {
        this.feedIn = 0;
        // The open converter: the primary (the turbine) aims at the engine's target less the converter's slip.
        const wantPrimary = Math.max(sp.idleOmega * 0.5, this.targetOmega - Math.max(0, input.omega - wt));
        const target = Math.min(sp.ratioLow, Math.max(sp.ratioHigh, wf > 1e-3 ? wantPrimary / wf : sp.ratioLow));
        rate = ratioRate(i, target, sp.maxRate, RATIO_TAU, h);
      }
    }
    // The pulleys stop at their stops: the ratio never leaves the range.
    if (rate > 0) rate = Math.min(rate, Math.max(0, (sp.ratioLow - i) / h));
    else rate = Math.max(rate, Math.min(0, (sp.ratioHigh - i) / h));
    s.ratioRate[sp.variator] = rate;

    this.throttle = this.mode === 'eco' ? this.ecoThrottle(this.pedal, input.omega) : null;

    // The clamp for the torque the belt may carry (see the head of the file).
    const locked = s.state[sp.lockup] === LOCKED;
    const engineNm = this.fullLoad(input.omega) * Math.min(1, (this.throttle ?? this.pedal) + 0.2) * (locked ? 1 : Math.max(1, s.converter.tr));
    const carried = Math.max(engineNm, Math.abs(s.torque[sp.variator]!));
    this.capacityNm = (sp.capacity.safety * Math.max(CLAMP_FLOOR_NM, carried)) as NewtonMetres;
    s.command[sp.variator] = this.capacityNm;

    for (let k = 0; k < sp.brakeNm.length; k++) bus.brakeNm[k] = this.brake * sp.brakeNm[k]!;
  }

  /** Full-load torque at engine speed `omega`, N·m (linear in the table). */
  fullLoad(omega: CrankRadPerS): CrankNm {
    const { fullLoadNm: t, idleOmega, limitOmega } = this.spec;
    const x = Math.min(1, Math.max(0, (omega - idleOmega) / (limitOmega - idleOmega))) * (t.length - 1);
    const k = Math.min(t.length - 2, Math.floor(x));
    return (t[k]! + (t[k + 1]! - t[k]!) * (x - k)) as CrankNm;
  }

  /** The steps mode: which fixed ratio, from the engine speed and the pedal. */
  private stepTarget(omega: number, v: number, overall: number): number {
    const sp = this.spec;
    const p = Math.min(1, this.pedal);
    const share = STEP_UP_LIGHT + (STEP_UP_FULL - STEP_UP_LIGHT) * p;
    const up = sp.idleOmega + (sp.limitOmega - sp.idleOmega) * share;
    const n = sp.stepRatios.length;
    // The engine speed each step would give at this road speed.
    const wheel = v / sp.radius;
    const at = (k: number) => sp.stepRatios[k]! * sp.finalDrive * wheel;
    // One step at a time: the next shift waits until the ratio has reached this step's.
    const settled = Math.abs(Math.log(overall / sp.stepRatios[this.step]!)) < 0.02;
    if (!settled && v >= 1) return sp.stepRatios[this.step]!;
    if (this.step < n - 1 && omega > up && at(this.step + 1) > sp.idleOmega * 1.2) this.step++;
    else if (this.step > 0 && at(this.step - 1) < up * 0.8 && omega < up * 0.55) this.step--;
    if (v < 1) this.step = 0;
    return sp.stepRatios[this.step]!;
  }

  carry(state: State): void {
    this.pedal = state.num(this.pedal);
    this.brake = state.num(this.brake);
    this.mode = state.pick(CVT_MODES, this.mode);
    this.step = state.num(this.step);
    this.drive = state.flag(this.drive);
    this.lockupFor = state.num(this.lockupFor);
    this.secondaryFiltered = state.num(this.secondaryFiltered);
    this.throttle = state.maybe(this.throttle, null);
    this.feedIn = state.num(this.feedIn);
  }
}
