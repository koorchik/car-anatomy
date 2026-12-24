// The standing start as one sequence: which phase follows which, how much of the torque the driver asks for in it, and
// which gear he has in hand. It was written once in each of the models that drive a launch, and only the 3 % between their
// times (drivetrain-vehicle 7) told when one had changed without the others. The models keep their own physics: what the
// tyres take, what the engine gives, how the clutch passes it. They ask here what the driver does now and say here what
// has come about.
//
//   rev     (the live driver) first gear in, the engine brought to the launch speed with the clutch open;
//   launch  the engine held at the launch speed, the clutch bringing the torque in over RUN.launchRampS;
//   drive   the clutch shut, as much torque as the engine and the tyres have;
//   lift    at the shift speed the torque goes over RUN.torqueRampS;
//   shift   the clutch open for the gear's pause, the engine matched to the next gear, until its sleeve is in;
//   close   the clutch comes back, and the torque after it over RUN.torqueRampS;
//   swap    a dual-clutch box changes gear under load instead of the last three;
//   brake   (the live driver) the stop.
//
// Where the models differ the difference is a rule with a name (LaunchRules) and a reason; docs/gearbox-model.md lists them
// all in its section on this file, with those that stay in the models. An event has a method (revs, footUp, sleeveIn, …),
// which does nothing outside the phase it ends: a model calls it before it works out its torque or after, as its step has it.
//
// Worklet, tests and scripts: no DOM, nothing allocated per step, and the state is plain numbers (carry).

import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import type { State } from '../shared/state.ts';
import { CrankRadPerS, type MetresPerS, type RadPerS, RPM_PER_RAD_S, Seconds, type SlipRatio } from '../shared/units.ts';
import { DCT_TUNING } from './control/dct.ts';

/** The protocol of every run [estimates of a quick, clean driver]. @source gearboxes/standing-start */
export const RUN = {
  /** Launch speed as a share of the rev limit, unless the engine's torque peaks lower. */
  launchShare: 0.65,
  /** The clutch torque of the launch rises over this time, s, so the first shunt does not spin the wheels. */
  launchRampS: 0.3,
  shiftMarginRpm: 0,
  /** Clutch open during an upshift, s. */
  shiftS: 0.25,
  /** Before and after an upshift the torque goes and comes back over this time, s, as the driver's foot does. */
  torqueRampS: 0.15,
  /** Share of the driven tyres' peak force the driver asks for. */
  gripTarget: 0.98,
  /** Sleeve force of a firm shift, N (gearbox plan: 600 N "normal"). */
  sleeveN: 600,
  /** Time constant of the acceleration and the slip the driver feels, s. */
  feelS: 0.05,
};

/** Engine speed of the launch, rad/s. */
export const launchOmega = ({ map }: { map: EngineTorqueMap }): CrankRadPerS => CrankRadPerS(Math.min(peakTorque(map).rpm, RUN.launchShare * map.limitRpm) / RPM_PER_RAD_S);
/** Engine speed of an upshift at the rev limit, rad/s. @source gearboxes/best-upshift */
export const shiftOmega = ({ map }: { map: EngineTorqueMap }): CrankRadPerS => CrankRadPerS((map.limitRpm - RUN.shiftMarginRpm) / RPM_PER_RAD_S);

/** Below this road speed the driver allows the slip of this speed, m/s: the tyre's low-speed range. @source gearboxes/standing-start */
export const SLIP_SPEED = 3;
/** The live driver's clutch closes after a shift in this time, s: about the quasi-static pause's own, which closes at once.
 * @source vehicle/launch-protocol */
const CLOSE_S = 0.05;
/** The clutch comes out once the engine is this close to the launch speed [estimate]. @source vehicle/launch-protocol */
const REV_SHARE = 0.97;
/** The launch control holds the engine for so long before the clutch closes, s [estimate: a small turbo is up by then]. @source vehicle/launch-protocol */
const CONTROL_HOLD_S = 1.5;
/** How hard the live driver's foot eases as the slip passes the peak's, per share of that slip. @source vehicle/launch-protocol */
const EASE = 0.4;

export const LAUNCH_PHASES = ['off', 'rev', 'launch', 'drive', 'lift', 'shift', 'close', 'brake', 'swap'] as const;
export type LaunchPhase = (typeof LAUNCH_PHASES)[number];

/** How the live driver starts: at the pull-away speed of the box, off a launch control, or by the protocol (null). */
export type LaunchStart = 'pedal' | 'control' | null;

/** What of the car the sequence goes by. */
export interface LaunchFigures {
  launchOmega: CrankRadPerS;
  /** The forward gears, first first: the engine speed each is left at and how long the clutch stays open for it. */
  gears: ReadonlyArray<{ shiftOmega: CrankRadPerS; pauseS: Seconds }>;
}

/** Where the models differ, each with its reason. */
export interface LaunchRules {
  /**
   * The next gear: `lift`, by the pedal; `swap`, a dual-clutch box hands the drive over and says when it has (swapped);
   * `at-once`, the same box in a model without clutches, whose drive is never broken.
   */
  upshift: 'lift' | 'swap' | 'at-once';
  /**
   * The clutch after a shift: `at-once` in a model that has none; `locks`, commanded shut and waited for, since the whole
   * core's clutch slips first; `timed`, let up over CLOSE_S, since a live car would jerk.
   */
  closing: 'at-once' | 'locks' | 'timed';
  /**
   * The torque once the clutch is shut: `anew`, whole after the launch and rising after a shift; `goes-on`, added up step
   * by step from what the launch had come to, so a clutch that locks before the ramp is over does not jump to the full
   * torque. On every car of the site the ramp is over first, and the two give the same time.
   */
  foot: 'anew' | 'goes-on';
  /**
   * Seconds of a phase: `run`, by the clock of the run; `phase`, added up from the phase's own zero, for a driver who sits
   * in a car that has been driving for an hour. The two differ in the last digits, and so would the runs.
   */
  clock: 'run' | 'phase';
  /** The torque goes and comes back over this time, s: 0 for a box that shifts without the foot. */
  footS: Seconds;
  /** A model whose steps land on the events takes them for reached this little before, as a share and in seconds. */
  slack: { omega: number; s: number };
}

/** A lift of the foot, a clutch that is not modelled: runs.ts's quasi-static run; the designers' set their own on it. */
export const QUASI_RULES: LaunchRules = { upshift: 'lift', closing: 'at-once', foot: 'anew', clock: 'run', footS: Seconds(RUN.torqueRampS), slack: { omega: 0, s: 0 } };
/** The whole core, in runs.ts and awd-runs.ts. */
export const CORE_RULES: LaunchRules = { ...QUASI_RULES, closing: 'locks' };
/** The driver in the load, launch-driver.ts. */
export const LIVE_RULES: LaunchRules = { ...QUASI_RULES, closing: 'timed', foot: 'goes-on', clock: 'phase' };

/** @source gearboxes/standing-start */
export class LaunchProtocol {
  readonly spec: LaunchFigures;
  readonly rules: LaunchRules;
  phase: LaunchPhase = 'launch';
  /** The gear the run is in: during a shift still the one it leaves (next has the other). */
  gear = 0;
  /** When the phase began on the run's clock, and when the clutch shut after the last shift, s. */
  since = 0;
  back = Number.NEGATIVE_INFINITY;
  private clock = 0;
  /** Share of the torque of a foot that goes on. */
  private given = 0;

  constructor(spec: LaunchFigures, rules: LaunchRules) {
    this.spec = spec;
    this.rules = rules;
  }

  /** From the start again, in the live driver's first phase. */
  restart(): void {
    this.phase = 'rev';
    this.gear = 0;
    this.clock = 0;
    this.since = 0;
    this.back = Number.NEGATIVE_INFINITY;
    this.given = 0;
  }

  /** The run's clock now, for a model that has one. */
  at(clock: number): void {
    this.clock = clock;
  }

  /** One step on, for a model that has none. */
  tick(dt: Seconds): void {
    this.clock += dt;
    if (this.phase === 'drive') this.given = Math.min(1, this.given + dt / this.rules.footS);
  }

  /** Seconds in this phase. */
  get time(): Seconds {
    return (this.clock - this.since) as Seconds;
  }

  /** The gear in hand: from the moment the clutch opens for a shift, the next one. */
  get next(): number {
    return this.phase === 'shift' || this.phase === 'close' ? this.gear + 1 : this.gear;
  }

  /** The clutch is out of the engine's way: no torque, and the engine is matched to the next gear. */
  get broken(): boolean {
    return this.phase === 'shift' || this.phase === 'close';
  }

  /** Share of the torque the driver asks for at a time on the clock: the ramps of the launch and of a shift. */
  share(clock = this.clock): number {
    const { footS, foot } = this.rules;
    switch (this.phase) {
      case 'launch':
        return Math.min(1, (clock - this.since) / RUN.launchRampS);
      case 'drive':
        if (foot === 'goes-on') return this.given;
        return footS > 0 ? Math.min(1, (clock - this.back) / footS) : 1;
      case 'swap':
        return foot === 'goes-on' ? this.given : 1;
      case 'lift':
        return footS > 0 ? Math.max(0, 1 - (clock - this.since) / footS) : 0;
      case 'off':
      case 'rev':
      case 'shift':
      case 'close':
      case 'brake':
        return 0;
    }
  }

  /** The engine is up for the start, with first gear in or not. */
  revved(omega: CrankRadPerS, geared: boolean, start: LaunchStart): boolean {
    if (this.phase !== 'rev' || !geared) return false;
    if (start === 'control' && this.time < CONTROL_HOLD_S) return false;
    return (start === 'pedal' || omega >= REV_SHARE * this.spec.launchOmega) && this.to('launch');
  }

  /** The gearbox's input turns as fast as the engine is held: a launch without a clutch to watch is over. */
  met(omegaIn: number): boolean {
    return this.takenUp(omegaIn >= this.spec.launchOmega * (1 - this.rules.slack.omega));
  }

  /** The clutch of the launch has taken the car up. */
  takenUp(shut: boolean): boolean {
    return this.phase === 'launch' && shut && this.to('drive');
  }

  /** The engine's speed the driver shifts by. */
  revs(omega: number): boolean {
    const { gears } = this.spec;
    if (this.phase !== 'drive' || this.gear >= gears.length - 1) return false;
    if (!(omega >= gears[this.gear]!.shiftOmega * (1 - this.rules.slack.omega))) return false;
    if (this.rules.upshift !== 'at-once') return this.to(this.rules.upshift);
    this.gear++;
    return true;
  }

  /** The box has handed the drive to the next gear. */
  swapped(done: boolean): boolean {
    if (this.phase !== 'swap' || !done) return false;
    this.gear++;
    return this.to('drive');
  }

  /** The foot has come all the way up, if its time is over: the clutch opens. */
  footUp(): boolean {
    return this.phase === 'lift' && this.time >= this.rules.footS - this.rules.slack.s && this.to('shift');
  }

  /** The pause is over and the next gear is in, or not yet. */
  sleeveIn(geared: boolean): boolean {
    if (this.phase !== 'shift' || !geared || !(this.time >= this.spec.gears[this.gear]!.pauseS - this.rules.slack.s)) return false;
    return this.rules.closing === 'at-once' ? this.shifted() : this.to('close');
  }

  /** The clutch holds again after the shift. */
  clutchShut(shut: boolean): boolean {
    return this.phase === 'close' && shut && this.shifted();
  }

  /** Clamp of a clutch let up over CLOSE_S, 0–1. */
  get letUp(): number {
    return Math.min(1, this.time / CLOSE_S);
  }

  /** The live driver goes to the brakes, or gives the car back. */
  end(phase: 'brake' | 'off'): void {
    this.to(phase);
  }

  carry(state: State): void {
    this.phase = state.pick(LAUNCH_PHASES, this.phase);
    this.gear = state.num(this.gear);
    this.clock = state.num(this.clock);
    this.since = state.num(this.since);
    this.back = state.num(this.back);
    this.given = state.num(this.given);
  }

  private shifted(): boolean {
    this.gear++;
    this.given = 0;
    this.to('drive');
    // After the phase has begun: a clock of phases has just gone back to zero.
    this.back = this.clock;
    return true;
  }

  private to(phase: LaunchPhase): true {
    if (this.phase === 'launch') this.given = this.share();
    this.phase = phase;
    if (this.rules.clock === 'phase') this.clock = 0;
    else this.since = this.clock;
    return true;
  }
}

/** What the driver feels of a quantity, one step on: it reaches him through RUN.feelS. @source gearboxes/standing-start */
export const feel = (felt: number, now: number, dt: number): number => felt + (dt / (RUN.feelS + dt)) * (now - felt);

/** The slip the driver allows at a road speed, m/s: the peak's, and near standstill that of SLIP_SPEED. */
export const allowedSlip = (peak: SlipRatio, v: number): MetresPerS => (peak * Math.max(v, SLIP_SPEED)) as MetresPerS;

/**
 * Share of the torque left as the slip, a share of what he allows, goes past the peak: the scripted driver of the whole
 * core, whose foot is off at twice the peak's slip. On a surface with `mu` of a dry road's friction the peak comes at a
 * slip as much smaller.
 */
export const easedSteeply = (slipShare: number, mu = 1): number => Math.min(1, Math.max(0, 1 + mu - slipShare));

/**
 * What the live driver divides the tyres' force by. He meets one light wheel behind open gears on a body that sways, and a
 * steeper law, or one that takes the whole torque away, swings that wheel between spinning and rolling through the lag of
 * the feel, some ten times a second.
 */
export const easedGently = (slipShare: number): number => 1 + EASE * Math.max(0, slipShare - 1);

/**
 * The engine speed at which the torque phase of a dual-clutch box's swap would end if it were asked for now, with the
 * engine gaining `rising` rad/s²: the box asks for the next gear so early that this is the shift speed, as its unit plans
 * it. `pace` stretches the swap (ShiftMode.time).
 */
export const swapEndOmega = (omega: RadPerS, rising: number, pace = 1): number => omega + rising * (DCT_TUNING.fillS + DCT_TUNING.torqueS * pace);
