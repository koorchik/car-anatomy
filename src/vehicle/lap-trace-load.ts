// The engine on a replayed lap (whole-car plan, the lap replay, stage C3a): the lap's revs and throttle drive the
// engine through its ordinary loaded path, so a turbo engine makes its boost and its whistle as it would in the car.
// Holding the speed through EngineSim.lockedRpm instead takes the boost away (the oil plan's decision 17).
//
// A thin wrapper over the dyno's hold controller (src/engine/hold-regulator.ts): the setpoint is the lap's engine
// speed and moves on between the page's updates at the rate it gave, and the throttle the lap's pedal goes to the
// engine through EngineRequest. In place of an absorber the car turns the crank through the clutch: it brakes the engine
// up a gear and drives it up on a downshift, at most with the clutch's torque either way and with no lag of its own.
// What the car does between the updates (the gear, the road speed) is not modelled: the lap trace already has it.
// Runs on the audio thread and in the main-thread copy alike: no DOM, no text.

import { HoldRegulator, type RegulatorState } from '../engine/hold-regulator.ts';
import type { CrankInput, CrankLoad, EngineRequest, Engagement, LoadSnapshot, LoadTorque } from '../engine/load.ts';
import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import {
  type CrankNm, type CrankRadPerS, type CrankRpm, type KilogramSquareMetres, type NewtonMetreSecondsPerRad, RAD_S_PER_RPM, RadPerS, type RadPerS2,
  type RpmPerS, type Seconds,
} from '../shared/units.ts';

export interface LapTraceSpec {
  kind: 'lap-trace';
  /** Engine's own inertia, kg·m², for the controller's gains. */
  engineInertia: number;
  idleRpm: CrankRpm;
  limitRpm: CrankRpm;
  /** Most torque the car puts on the crank through the clutch, either way, N·m. */
  clutchNm: CrankNm;
}

export type LapTraceCommand =
  /** The lap's engine speed and throttle now, and how fast the speed changes, rpm/s. Sent every few tens of ms. */
  | { kind: 'lap-trace'; action: 'follow'; rpm: CrankRpm; rate: RpmPerS; throttle: number }
  /** Lets go: the engine runs free on the pedal (the lap paused, the car standing). */
  | { kind: 'lap-trace'; action: 'off' };

export interface LapTraceReadings {
  kind: 'lap-trace';
  samples: number;
  seconds: Seconds;
  rpm: CrankRpm;
  /** Mean setpoint while following, null otherwise. */
  setpointRpm: CrankRpm | null;
  /** Mean torque the car took from the crank, N·m: positive brakes it. */
  loadNm: CrankNm;
  throttle: number;
}

/** Where the replay is, for the hand-over between the audio thread and the main-thread copy. */
export interface LapTraceSnapshot {
  kind: 'lap-trace';
  following: boolean;
  setpoint: CrankRadPerS;
  rate: RadPerS2;
  since: Seconds;
  throttle: number;
  torque: CrankNm;
  regulator: RegulatorState;
  holding: boolean;
}

/**
 * Clutch torque capacity over the engine's peak torque. Clutches are sized with a margin over the engine, typically
 * 1.2–1.5 (estimate, not a figure of any one car); the upper end lets the car hold the engine on the lap's revs
 * through a shift at full throttle within about 0.2 s, as a clutch that slips briefly does.
 * @source vehicle/lap-trace
 */
export const CLUTCH_MARGIN = 1.5;
/**
 * Closed-loop bandwidth of the hold, rad/s, and its damping. Stiffer than the dyno's 6 rad/s: the car is coupled to
 * the crank with no absorber lag to wait for, and the revs must follow the lap within 0.3 s (tests/lap-trace-load).
 * @source vehicle/lap-trace
 */
const CONTROL_W = 14;
/** @source vehicle/lap-trace */
const CONTROL_ZETA = 0.9;
/** Fastest change of the setpoint between updates, rpm/s: a shift is a jump, not a rate. @source vehicle/lap-trace */
const MAX_RATE_RPM_S = 6000;
/**
 * The setpoint moves on at the commanded rate for at most this long after a command, s: about two of the page's updates.
 * A page whose frames stall (a background tab, software rendering) then holds the revs rather than running past them.
 * @source vehicle/lap-trace
 */
const MAX_EXTRAPOLATION_S = 0.1;
/** The setpoint stays this far under the rev limit, so a lap that shifts at the limit does not bounce off it. */
const LIMIT_MARGIN_RPM = 100;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The lap-trace load for an engine of this torque map. */
export function lapTraceSpec(map: EngineTorqueMap): LapTraceSpec {
  return { kind: 'lap-trace', engineInertia: map.inertia, idleRpm: map.idleRpm, limitRpm: map.limitRpm, clutchNm: (CLUTCH_MARGIN * peakTorque(map).nm) as CrankNm };
}

export class LapTraceLoad implements CrankLoad<LapTraceReadings> {
  readonly spec: LapTraceSpec;
  private following = false;
  /** rad/s and rad/s². */
  private setpoint = 0;
  private rate = 0;
  /** Seconds since the last command. */
  private since = 0;
  private throttle = 0;
  private torque = 0;
  private readonly regulator = new HoldRegulator(RadPerS(CONTROL_W), CONTROL_ZETA);
  /** The regulator worked on the last step: a fresh start (after 'off' or with the engine not running) resets it. */
  private holding = false;
  private sum = { samples: 0, seconds: 0, rpm: 0, setpoint: 0, load: 0 };

  constructor(spec: LapTraceSpec) {
    this.spec = spec;
  }

  active(): boolean {
    return this.following;
  }

  /** The car's inertia is in the controller, not on the crank: let go, the engine revs as it does on its own. */
  inertia(): KilogramSquareMetres {
    return 0 as KilogramSquareMetres;
  }

  engineRequest(): EngineRequest | null {
    return this.following ? { throttle: this.throttle } : null;
  }

  engage(_state: Engagement): void {
    this.regulator.reset();
    this.holding = false;
    this.torque = 0;
  }

  command(cmd: LapTraceCommand): void {
    if (cmd.action === 'off') {
      this.following = false;
      return;
    }
    const s = this.spec;
    this.following = true;
    this.setpoint = clamp(cmd.rpm, s.idleRpm, s.limitRpm - LIMIT_MARGIN_RPM) * RAD_S_PER_RPM;
    this.rate = clamp(Number.isFinite(cmd.rate) ? cmd.rate : 0, -MAX_RATE_RPM_S, MAX_RATE_RPM_S) * RAD_S_PER_RPM;
    this.throttle = clamp(cmd.throttle, 0, 1);
    this.since = 0;
  }

  step(input: CrankInput, dt: Seconds): LoadTorque {
    const s = this.spec;
    this.accumulate(dt, input.omega / RAD_S_PER_RPM);
    if (this.following) {
      this.since += dt;
      const rate = this.since <= MAX_EXTRAPOLATION_S ? this.rate : 0;
      this.setpoint = clamp(this.setpoint + rate * dt, s.idleRpm * RAD_S_PER_RPM, (s.limitRpm - LIMIT_MARGIN_RPM) * RAD_S_PER_RPM);
    }
    // The car holds a running engine on the lap's revs. It does not push-start one that is off, being cranked or
    // stopping (the page sends the lap before its audio has started the engine), and it lets go when the lap pauses.
    if (!this.following || input.state !== 'running') {
      this.holding = false;
      this.torque = 0;
      return { torqueNm: 0 as CrankNm, dTorque: 0 as NewtonMetreSecondsPerRad };
    }
    // A hold that starts again starts from where things are, not from the integral of the last one.
    if (!this.holding) this.regulator.reset();
    this.holding = true;
    const rate = this.since <= MAX_EXTRAPOLATION_S ? this.rate : 0;
    this.torque = this.regulator.step(input.omega, this.setpoint as CrankRadPerS, rate as RadPerS2, input.engineNm, s.engineInertia as KilogramSquareMetres, (-s.clutchNm) as CrankNm, s.clutchNm, 0, 0, dt);
    return { torqueNm: this.torque as CrankNm, dTorque: 0 as NewtonMetreSecondsPerRad };
  }

  snapshot(): LapTraceSnapshot {
    return {
      kind: 'lap-trace',
      following: this.following,
      setpoint: this.setpoint as CrankRadPerS,
      rate: this.rate as RadPerS2,
      since: this.since as Seconds,
      throttle: this.throttle,
      torque: this.torque as CrankNm,
      regulator: this.regulator.snapshot(),
      holding: this.holding,
    };
  }

  restore(s: LoadSnapshot): void {
    if (s.kind !== 'lap-trace') return;
    this.following = s.following;
    this.setpoint = s.setpoint;
    this.rate = s.rate;
    this.since = s.since;
    this.throttle = s.throttle;
    this.torque = s.torque;
    this.regulator.restore(s.regulator);
    this.holding = s.holding;
  }

  private accumulate(dt: number, rpm: number): void {
    const m = this.sum;
    m.samples += 1;
    m.seconds += dt;
    m.rpm += rpm;
    m.setpoint += this.setpoint / RAD_S_PER_RPM;
    m.load += this.torque;
  }

  readings(): LapTraceReadings {
    const m = this.sum;
    const n = Math.max(1, m.samples);
    const reading: LapTraceReadings = {
      kind: 'lap-trace',
      samples: m.samples,
      seconds: m.seconds as Seconds,
      rpm: (m.rpm / n) as CrankRpm,
      setpointRpm: (this.following ? m.setpoint / n : null) as CrankRpm | null,
      loadNm: (m.load / n) as CrankNm,
      throttle: this.following ? this.throttle : 0,
    };
    this.sum = { samples: 0, seconds: 0, rpm: 0, setpoint: 0, load: 0 };
    return reading;
  }
}
