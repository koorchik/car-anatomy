// The straight's standing start and stop (stage C6a; the whole-car plan, «the drive»: launch, shifts, braking, 0–100
// and 100–0): a driver in the load who takes the pedals and the lever while it runs, so the audio thread and the
// main-thread copy drive the same car and a mute mid-launch goes on from the same speed. It follows the protocol the
// quasi-static model takes for its 0–100 km/h (runs.ts, RUN) with the real engine on the crank:
//   - rev: first gear in with the clutch open, then the engine brought up to the launch speed, as a driver revs it before
//     letting the clutch out; the quasi-static start begins there, with the engine already at that speed;
//   - launch: the throttle floored and the engine's torque held to what the driven tyres take
//     (EngineRequest.maxNm), ramped in over RUN's launch ramp; the clutch slips to hold the engine at the launch speed
//     (the quasi-static launch speed: LAUNCH_SHARE of the limit, or the torque peak if lower) until the gearbox's input
//     comes up to it and the clutch locks;
//   - drive: full load, no more torque than the tyres take at GRIP of their peak; at the rev limit an upshift: the
//     torque goes over TORQUE_RAMP_S, the clutch opens, the lever moves, the throttle brings the engine to the new
//     gear's speed, and after SHIFT_S with the gear in the clutch closes and the torque comes back;
//   - a dual-clutch box (LaunchSpec.powerShift) shifts without lifting: at the shift speed, less what the engine gains
//     over the swap's fill and torque phases (DCT_TUNING), the lever asks for the next gear and the foot stays down
//     while the box swaps its clutches (control/dct-car.ts), as its quasi-static model shifts with no pause;
//   - with both axles driven the grip is that of all four wheels, as awd-runs.ts has it, and so is the slip while the centre
//     is tied; behind an open one he goes by the wheel that slips the most (slipShare); its box may turn
//     its output against the crank (ManualSpec), so the ratios count by their size. Behind centre gears with nothing
//     across them the foot gives what the weaker axle takes at their split, as awd-runs.ts does;
//   - brake: past STOP_KMH (or at the top speed of a build short of it) the foot comes off, the lever goes to neutral, and the brakes hold each wheel at BRAKE_GRIP
//     of what its tyre can take: the ideal limit of an ABS, which the model has instead of one (the plan's honest
//     limits);
//   - the car stands: the brake comes off (the straight is flat), and the visitor has the car again, in neutral.
// A car with drive modes (stage W10) starts as its mode has it (LaunchDriver.how): the foot goes
// down from idle and the clutch holds the engine at the box's own pull-away speed ('pedal'), or the launch control holds the
// engine at the launch speed with the throttle open until the turbo has its boost, and then lets the clutch take it
// ('control'). Without modes the run is the protocol above.
// The brake, the lever or the clutch from the visitor ends it (VehicleLoad's commands), and so does an engine that
// stops. No DOM, nothing allocated per step.

import { DCT_TUNING } from '../drivetrain/control/dct.ts';
import { LAUNCH_RPM, type ManualControl } from '../drivetrain/control/manual.ts';
import { clampPedal } from '../drivetrain/elements.ts';
import type { DrivetrainSolver } from '../drivetrain/solver.ts';
import { LOCKED } from '../drivetrain/solver.ts';
import { readRequest, REQUEST_SIZE, writeRequest, type CrankInput, type EngineRequest } from '../engine/load.ts';
import type { Newtons } from '../shared/units.ts';
import type { LongitudinalTyre } from './tyre.ts';
import { FL, FR, WHEELS, type WheelBus } from './wheel-bus.ts';

/** What the launch needs of the car beyond the control's own data, as plain data. */
export interface LaunchSpec {
  /**
   * Wheel slots of the driven wheels, both of an axle together; with both axles driven (stage V2c1) the pair whose ratio
   * `axleRatio` is comes first.
   */
  driven: number[];
  /**
   * Centre gears with nothing across them: the front share of the thrust they hold, and the dog that locks them and the
   * clutch the driver sets, elements of the load's core (−1 for none). While both are out the weaker axle sets what the
   * tyres take. Absent: one driven axle, or a device that moves the torque by itself.
   */
  freeCentre?: { front: number; lock: number; clutch: number };
  /** The final drive outside the box (1 in a transaxle, whose gears are overall already), with a transfer case's high range. */
  axleRatio: number;
  /**
   * The forward gears, first first: the gear's index among the control's, its efficiency from the crank to the wheels,
   * the engine speed it is left at, rad/s, how long the clutch stays open for the shift out of it, s (the quasi-static
   * model's upshift and pause: the gearbox designer's ShiftFigures), and the mass its turning parts add at the driven
   * tyres with the clutch locked and, for the launch, with it slipping (runMasses: locked, and down, less the body): the
   * engine gives the tyres' grip and what spins those parts up, as the dynamic run's driver does.
   */
  gears: Array<{ index: number; efficiency: number; shiftOmega: number; pauseS: number; rotatingKg: number; downKg: number }>;
  /** The driven tyre's peak slip at its static load: past it the driver eases off (runs.ts). */
  peakSlip: number;
  /** The launch speed, rad/s. */
  launchOmega: number;
  /** The gearbox's idle drag at its input, a·sign(ω) + b·ω, N·m: torque the tyres never see (runs.ts, inputForForce). */
  spinLoss: { a: number; b: number };
  /** A dual-clutch box: upshifts are the box's clutch swaps under full load, with no lift and no pause. */
  powerShift?: boolean;
  /** Speed the launch brakes from, km/h; STOP_KMH by default. A recorded run past it (stage V2c1) sets its own. */
  stopKmh?: number;
}

/** The protocol's times and shares: RUN's (runs.ts), so the drive's 0–100 is the quasi-static one's [estimates].
 * @source vehicle/launch-protocol */
const LAUNCH_RAMP_S = 0.3;
/** @source vehicle/launch-protocol */
const TORQUE_RAMP_S = 0.15;
/** @source vehicle/launch-protocol */
const GRIP = 0.98;
/** The clutch closes after a shift in this time, s: about the quasi-static pause's own, which closes at once.
 * @source vehicle/launch-protocol */
const CLOSE_S = 0.05;
/** The brakes take each tyre to this share of its peak: short of the peak, where a wheel would lock [estimate].
 * @source vehicle/launch-protocol */
export const BRAKE_GRIP = 0.95;
/** The launch brakes from this speed, km/h, so 100–0 starts from a car already past 100. @source vehicle/launch-protocol */
export const STOP_KMH = 105;
/** The engine counts as held by the tyres from this share of what they allow: the torque it reports is a step old.
 * @source vehicle/launch-protocol */
const LIMIT_SHARE = 0.99;
/** How fast the clutch holds the engine at the launch speed, 1/s (control/manual.ts's pull-away gain) [estimate].
 * @source vehicle/launch-protocol */
const HOLD_GAIN = 8;
/** During a shift the throttle brings the engine to the new gear's speed with this gain, per rad/s [estimate].
 * @source vehicle/launch-protocol */
const MATCH_GAIN = 0.02;
/** The clutch comes out once the engine is this close to the launch speed [estimate]. @source vehicle/launch-protocol */
const REV_SHARE = 0.97;
/** Below this the car stands, m/s. @source vehicle/launch-protocol */
const STILL = 0.1;
/** The car has reached its top speed once it gains less than this, m/s², TOP_S or more into a gear [estimate].
 * @source vehicle/launch-protocol */
const TOP_ACCEL = 0.1;
const TOP_S = 1;
/** The driver feels the car's acceleration over this time, s (RUN.feelS). @source vehicle/launch-protocol */
const FEEL_S = 0.05;
/** How hard the foot eases as the slip passes the peak's, per share of that slip. A steeper law, or one that takes the whole
 *  torque away, swings a light wheel between spinning and rolling through the lag of the feel, some ten times a second. @source vehicle/launch-protocol */
const EASE = 0.4;
/** Below this road speed the driver allows the slip of this speed, m/s: the tyre's low-speed range (runs.ts). @source vehicle/launch-protocol */
const SLIP_SPEED = 3;
/** The box's own pull-away speed at a floored throttle, rad/s: where a start without the launch control holds the engine. */
const PULL_AWAY_OMEGA = (LAUNCH_RPM[1] * Math.PI) / 30;
/** The launch control holds the engine for so long before the clutch closes, s [estimate: a small turbo is up by then]. @source vehicle/launch-protocol */
const CONTROL_HOLD_S = 1.5;
/** How fast it brings the engine to the launch speed, 1/s [estimate]. @source vehicle/launch-protocol */
const CONTROL_GAIN = 20;

export const LAUNCH_PHASES = ['off', 'rev', 'launch', 'drive', 'lift', 'shift', 'close', 'brake', 'swap'] as const;
export type LaunchPhase = (typeof LAUNCH_PHASES)[number];

/** Peak friction of a wheel's tyre under the brake at a load, on a dry road (RoadChassis.brakingMu). */
export type BrakingMu = (wheel: number, fz: number) => number;

/** @source vehicle/launch-protocol */
export class LaunchDriver {
  readonly spec: LaunchSpec;
  /** The start of the drive mode (DriveModeDef.launch) and the pace of its swaps (ShiftMode.time), set by VehicleLoad. */
  how: 'pedal' | 'control' | null = null;
  swapTime = 1;
  phase: LaunchPhase = 'off';
  /** Seconds in this phase. */
  private time = 0;
  /** The gear being driven, an index into spec.gears. */
  private gear = 0;
  private clamp = 0;
  /** Share of the grip-limited torque the foot gives, for the ramps. */
  private ramp = 0;
  /** The car's acceleration as the driver feels it, m/s², and each wheel's slip, m/s. */
  private felt = 0;
  private readonly slipFelt = new Float64Array(WHEELS);
  /** The driven wheels' mean slip right now, m/s: with it the gearbox's input runs ahead of the road. */
  private slip = 0;
  /**
   * What the tyres allow, read off the wheels' bus right after a step (afterStep), when it holds this step's loads:
   * the engine torque the grip takes, N·m, and each wheel's brake torque at its limit, N·m. They travel in the
   * snapshot, so a copy on the other thread goes on with the same numbers.
   */
  private grip = 0;
  private readonly brakeCap = new Float64Array(WHEELS);
  /** The centre gears share the thrust now, their lock out: set anew before every step. */
  private centreFree = false;
  private readonly request: EngineRequest = {};
  /** The tyres hold the thrust now: the engine, past the ramps, gives all the torque they allow and has more. Read by records; no part of the run. */
  onLimit = false;

  constructor(spec: LaunchSpec) {
    this.spec = spec;
  }

  get on(): boolean {
    return this.phase !== 'off';
  }

  /** Starts a run from where the car stands: it must stand. */
  start(control: ManualControl): void {
    this.to('rev');
    this.gear = 0;
    this.clamp = 0;
    this.ramp = 0;
    this.felt = 0;
    this.slipFelt.fill(0);
    this.slip = 0;
    this.grip = 0;
    control.autoClutch = false;
    control.brake = 0;
    control.target = this.spec.gears[0]!.index;
  }

  /** Gives the car back to the visitor: the auto clutch on, the lever and the brake where they are. */
  stop(control: ManualControl): void {
    if (this.phase === 'off') return;
    this.phase = 'off';
    control.autoClutch = true;
    control.pedal = 0;
  }

  /** The control's name of the run's gear `k`. */
  private gearName(control: ManualControl, k: number): string {
    return control.spec.gears[this.spec.gears[k]!.index]!.name;
  }

  /** Overall ratio of the run's gear `k`, crank to wheels, positive whichever way the box's output turns. */
  private overall(control: ManualControl, k: number): number {
    return Math.abs(control.spec.gears[this.spec.gears[k]!.index]!.ratio) * this.spec.axleRatio;
  }

  private to(phase: LaunchPhase): void {
    this.phase = phase;
    this.time = 0;
  }

  /**
   * The slip the foot answers, as a share of the peak's: of the wheel furthest past the peak of its own road (which comes
   * at a slip as much smaller as the friction, tyre.ts), for behind open gears one wheel past its peak takes the thrust of
   * all of them, while a mean over four hides it. Tied axles turn alike, and there the mean is the car's.
   */
  private slipShare(bus: WheelBus, v: number): number {
    const { driven } = this.spec;
    const tied = driven.length > 2 && !this.centreFree;
    let slips = 0;
    let roads = 0;
    let most = 0;
    for (let k = 0; k < driven.length; k++) {
      const i = driven[k]!;
      const slip = this.slipFelt[i]!;
      const mu = Math.max(bus.surfaceMu[i]!, 0.01);
      slips += slip;
      roads += mu;
      most = Math.max(most, slip / mu);
    }
    return (tied ? slips / roads : most) / this.peakSlipMs(v);
  }

  /** The slip of the tyre's peak on a dry road at a speed, m/s. */
  private peakSlipMs(v: number): number {
    return this.spec.peakSlip * Math.max(v, SLIP_SPEED);
  }

  /**
   * The most engine torque the driven tyres take in the gear now at GRIP of their peak, with what spins the turning
   * parts up, N·m at the crank; eased while the wheels slip past their peak slip, as the dynamic run's driver does.
   */
  private gripNm(control: ManualControl, bus: WheelBus, tyre: LongitudinalTyre, v: number): number {
    const driven = this.spec.driven;
    let front = 0;
    let rear = 0;
    for (let k = 0; k < driven.length; k++) {
      const i = driven[k]!;
      const peak = tyre.peakMu(bus.fz[i]! as Newtons) * bus.fz[i]! * bus.surfaceMu[i]!;
      if (i === FL || i === FR) front += peak;
      else rear += peak;
    }
    let peak = front + rear;
    if (this.centreFree) {
      const share = this.spec.freeCentre!.front;
      peak = Math.min(peak, front / share, rear / (1 - share));
    }
    let force = GRIP * peak;
    const gear = this.spec.gears[this.gear]!;
    force += (this.phase === 'launch' ? gear.downKg : gear.rotatingKg) * Math.max(0, this.felt);
    // By the share of the peak's slip: the force it eases is smaller on a slippery road by the same friction as that slip
    // is, so the loop is as quick on any road.
    force /= 1 + EASE * Math.max(0, this.slipShare(bus, v) - 1);
    const l = driven[0]!;
    const r = driven[1]!;
    const radius = (bus.rEff[l]! + bus.rEff[r]!) / 2;
    const overall = this.overall(control, this.gear);
    const { a, b } = this.spec.spinLoss;
    const input = ((bus.omega[l]! + bus.omega[r]!) / 2) * overall;
    return ((force * radius) / overall + a * Math.sign(input) + b * input) / gear.efficiency;
  }

  /**
   * Sets the control for the coming step (before control.step): the lever, the clutch through the driver's pedal, the
   * brake; and the engine request engineRequest() hands on.
   */
  beforeControl(control: ManualControl, s: DrivetrainSolver, bus: WheelBus, input: CrankInput, v: number, dt: number): void {
    if (this.phase === 'off') return;
    // An engine switched off or stalled ends the run short of the brakes: the car is the visitor's again, so the pedal
    // is theirs and not held by a run that can no longer pull (the brakes go on without the engine).
    if ((input.state === 'off' || input.state === 'stopping') && this.phase !== 'brake') {
      this.stop(control);
      return;
    }
    this.time += dt;
    const sp = this.spec;
    const req = this.request;
    this.onLimit = req.maxNm !== undefined && this.ramp >= 1 && (this.phase === 'launch' || this.phase === 'drive') && input.engineNm >= LIMIT_SHARE * req.maxNm;
    req.throttle = undefined;
    req.maxNm = undefined;
    req.cutFuel = undefined;
    const gears = sp.gears;
    const clutch = control.activeClutch;
    const grip = this.grip;
    const centre = sp.freeCentre;
    this.centreFree = !!centre && !(centre.lock >= 0 && s.state[centre.lock] === LOCKED) && !(centre.clutch >= 0 && s.command[centre.clutch]! > 0);
    switch (this.phase) {
      case 'rev': {
        // First goes in before the engine is revved: an engine with a low launch speed would pass it while the
        // synchroniser still slows the clutch's disc, and the clutch would then bite on the overshoot.
        const inGear = control.gearIn(s) === this.gearName(control, 0);
        this.clamp = 0;
        if (this.how === 'pedal') {
          req.throttle = 0;
          if (inGear) this.to('launch');
          break;
        }
        req.throttle = inGear && input.omega < sp.launchOmega ? 1 : 0;
        if (this.how === 'control' && inGear) {
          req.throttle = 1;
          req.maxNm = Math.max(0, CONTROL_GAIN * input.engineInertia * (sp.launchOmega - input.omega));
          if (this.time < CONTROL_HOLD_S) break;
        }
        if (inGear && input.omega >= REV_SHARE * sp.launchOmega) this.to('launch');
        break;
      }
      case 'launch': {
        this.ramp = Math.min(1, this.time / LAUNCH_RAMP_S);
        req.throttle = 1;
        req.maxNm = this.ramp * grip;
        // The clutch passes the engine's own torque and turns its speed toward the launch speed (as the auto clutch's
        // pull-away does, at the protocol's speed); it waits for the gear to be in.
        const inGear = control.gearIn(s) === this.gearName(control, this.gear);
        if (inGear) {
          let want = input.engineNm + HOLD_GAIN * input.engineInertia * (input.omega - (this.how === 'pedal' ? Math.min(PULL_AWAY_OMEGA, sp.launchOmega) : sp.launchOmega));
          // Never more than the tyres take: on snow what brings a revved engine down to the launch speed would spin the
          // wheels. The engine gives that much less instead.
          if (want > grip) {
            req.maxNm = Math.max(0, req.maxNm - (want - grip));
            want = grip;
          }
          const E = s.core.elements;
          this.clamp = Math.min(1, Math.max(0, want / (E.muKinetic[clutch]! * E.scale[clutch]!)));
          // A dual-clutch box's input is the basket ahead of its clutches: it turns with the engine from the start.
          // With the wheels spinning the input catches the engine up long before the car does: the clutch slips on until
          // they hold again, or it would drop the engine to a crawl with them.
          const met = s.state[clutch] === LOCKED || (!sp.powerShift && Math.abs(s.memberSpeed(control.spec.input)) >= input.omega);
          if (met && this.slip <= this.peakSlipMs(v)) {
            this.clamp = 1;
            this.to('drive');
          }
        }
        break;
      }
      case 'drive':
        this.ramp = Math.min(1, this.ramp + dt / TORQUE_RAMP_S);
        req.throttle = 1;
        req.maxNm = this.ramp * grip;
        this.clamp = 1;
        // Past STOP_KMH, or with nothing more to gain short of a shift: a build that never reaches it (a small engine
        // on a long final drive, held in the gear of its top speed) brakes from that speed instead of running on. A car
        // that gains nothing because its wheels spin is not there yet.
        if (v * 3.6 >= (sp.stopKmh ?? STOP_KMH) || (this.time > TOP_S && this.felt < TOP_ACCEL && this.slipShare(bus, v) <= 1)) {
          this.to('brake');
          control.target = -1;
          control.autoClutch = true;
        } else if (sp.powerShift && this.gear < gears.length - 1) {
          // The engine's gain over the swap's first phases, from the car's acceleration through the gear.
          const l = sp.driven[0]!;
          const radius = (bus.rEff[l]! + bus.rEff[sp.driven[1]!]!) / 2 || 0.3;
          const rising = (Math.max(0, this.felt) / radius) * this.overall(control, this.gear);
          if (input.omega + rising * (DCT_TUNING.fillS + DCT_TUNING.torqueS * this.swapTime) >= gears[this.gear]!.shiftOmega) {
            control.target = gears[this.gear + 1]!.index;
            this.to('swap');
          }
        } else if (this.gear < gears.length - 1 && input.omega >= gears[this.gear]!.shiftOmega) this.to('lift');
        break;
      case 'swap':
        req.throttle = 1;
        req.maxNm = this.ramp * grip;
        this.clamp = 1;
        if (control.gearIn(s) === this.gearName(control, this.gear + 1) && control.sleeve === control.target) {
          this.gear++;
          this.to('drive');
        }
        break;
      case 'lift':
        this.ramp = Math.max(0, 1 - this.time / TORQUE_RAMP_S);
        req.throttle = 1;
        req.maxNm = this.ramp * grip;
        if (this.time >= TORQUE_RAMP_S) {
          this.gear++;
          control.target = gears[this.gear]!.index;
          this.clamp = 0;
          this.to('shift');
        }
        break;
      case 'shift': {
        // The engine to the speed the new gear will turn it at: the driven wheels' through the gear.
        const l = sp.driven[0]!;
        const r = sp.driven[1]!;
        const wheel = (bus.omega[l]! + bus.omega[r]!) / 2;
        const target = wheel * this.overall(control, this.gear);
        // The throttle stays open, so a turbo keeps its boost, and the torque held to what brings the engine there.
        req.throttle = 1;
        req.maxNm = Math.max(0, MATCH_GAIN * (target - input.omega)) * grip;
        if (input.omega > target) req.cutFuel = true;
        this.clamp = 0;
        if (this.time >= gears[this.gear - 1]!.pauseS && control.gearIn(s) === this.gearName(control, this.gear)) this.to('close');
        break;
      }
      case 'close':
        req.throttle = 1;
        req.maxNm = 0;
        req.cutFuel = true;
        this.clamp = Math.min(1, this.time / CLOSE_S);
        if (this.clamp >= 1) {
          this.ramp = 0;
          this.to('drive');
        }
        break;
      case 'brake':
        req.throttle = 0;
        control.brake = 1;
        if (Math.abs(v) < STILL) {
          control.brake = 0;
          this.stop(control);
        }
        return;
    }
    control.pedal = clampPedal(this.clamp);
  }

  /** After control.step: in the stop the brakes hold each wheel at BRAKE_GRIP of its tyre (the ideal ABS limit). */
  afterControl(bus: WheelBus): void {
    if (this.phase !== 'brake') return;
    for (let i = 0; i < WHEELS; i++) if (bus.brakeNm[i]! > this.brakeCap[i]!) bus.brakeNm[i] = this.brakeCap[i]!;
  }

  /** After the car's step, from the bus it left: what the driver feels, and what the tyres allow on the next step. */
  afterStep(control: ManualControl, bus: WheelBus, tyre: LongitudinalTyre, brakingMu: BrakingMu, v: number, ax: number, dt: number): void {
    if (this.phase === 'off') return;
    this.felt += (dt / (FEEL_S + dt)) * (ax - this.felt);
    const driven = this.spec.driven;
    let rim = 0;
    for (let k = 0; k < driven.length; k++) {
      const i = driven[k]!;
      const speed = bus.omega[i]! * bus.rEff[i]!;
      rim += speed;
      this.slipFelt[i]! += (dt / (FEEL_S + dt)) * (speed - v - this.slipFelt[i]!);
    }
    this.slip = rim / driven.length - v;
    this.grip = this.gripNm(control, bus, tyre, v);
    for (let i = 0; i < WHEELS; i++) this.brakeCap[i] = BRAKE_GRIP * brakingMu(i, bus.fz[i]!) * bus.fz[i]! * bus.surfaceMu[i]! * bus.rEff[i]!;
  }

  /** The engine request of the coming step, or null when the run leaves the engine to the driver's pedal. */
  engineRequest(): EngineRequest | null {
    if (this.phase === 'off') return null;
    return this.request;
  }

  static readonly SNAPSHOT = 8 + 2 * WHEELS + REQUEST_SIZE;

  snapshot(out: Float64Array, o: number): void {
    out[o] = LAUNCH_PHASES.indexOf(this.phase);
    out[o + 1] = this.time;
    out[o + 2] = this.gear;
    out[o + 3] = this.clamp;
    out[o + 4] = this.ramp;
    out[o + 5] = this.felt;
    out[o + 6] = this.slip;
    out[o + 7] = this.grip;
    out.set(this.brakeCap, o + 8);
    out.set(this.slipFelt, o + 8 + WHEELS);
    writeRequest(this.request, out, o + 8 + 2 * WHEELS);
  }

  restore(from: Float64Array, o: number): void {
    this.phase = LAUNCH_PHASES[from[o]!] ?? 'off';
    this.time = from[o + 1]!;
    this.gear = from[o + 2]!;
    this.clamp = from[o + 3]!;
    this.ramp = from[o + 4]!;
    this.felt = from[o + 5]!;
    this.slip = from[o + 6]!;
    this.grip = from[o + 7]!;
    this.brakeCap.set(from.subarray(o + 8, o + 8 + WHEELS));
    this.slipFelt.set(from.subarray(o + 8 + WHEELS, o + 8 + 2 * WHEELS));
    readRequest(this.request, from, o + 8 + 2 * WHEELS);
  }
}
