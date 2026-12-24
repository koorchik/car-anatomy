// The automated manual (gearbox plan, shift control, the AMT; stage K17b): the driver's manual gearbox with the clutch
// and the lever worked by an actuator. A shift between two gears on the move runs seven steps, one after another, each
// for its own actuator time (AmtTiming):
//   torque-down   the engine's torque is ramped away (EngineRequest.maxNm), so the clutch opens unloaded;
//   clutch-open   the clutch's clamp goes to nothing;
//   neutral       the old gear's sleeve leaves its dog ring;
//   sync          the new gear's sleeve presses its synchroniser cone with the actuator's full force (maxSleeveN)
//                 until the gear runs with the shaft; the step lasts its time or, if the cone needs longer, until then;
//   engage        the sleeve crosses into the dog ring;
//   clutch-close  the clamp comes back to the torque the engine gave before the shift; on an upshift the fuel stays cut
//                 and the slipping clutch pulls the engine down to the new gear's speed; the step lasts until the clutch
//                 has locked, then the clamp is full;
//   torque-up     the engine's torque is ramped back to what the pedal asks for.
// From the end of clutch-open to the start of clutch-close the clutch carries nothing: that is the traction gap,
// tractionGapS(), the actuator's neutral, sync and engage. BMW gives the fastest SMG II shift of the M3 E46 as 80 ms;
// that we read it as this gap and how the steps share it is ours.
//
// A downshift that would take the engine past its rev limit is refused, and the lever's request drops back to the gear
// in (BMW ST041: the SMG II control unit prevents impermissible downshift requests).
//
// Everything else (the pull-away, the stop, a gear from neutral) is the manual control's auto clutch: AmtControl
// drives a ManualControl and only takes over for a shift. Plain numbers, no allocation, no text: it steps on the audio
// thread inside VehicleLoad.

import type { CrankInput, EngineRequest } from '../../engine/load.ts';
import type { WheelBus } from '../../vehicle/wheel-bus.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';
import type { ManualControl } from './manual.ts';

/** Seconds each step of a shift takes (the module header). */
export interface AmtTiming {
  torqueDownS: number;
  clutchOpenS: number;
  neutralS: number;
  syncS: number;
  engageS: number;
  clutchCloseS: number;
  torqueUpS: number;
}

/** An automated manual on a gearbox record: the actuator's name, as the maker writes it, and its times. */
export interface AmtDesc {
  name: string;
  timing: AmtTiming;
  /** The most the actuator pushes a sleeve with, N. */
  maxSleeveN: number;
}

/** What the audio thread gets (car-load.ts): the record's AmtDesc and the engine's peak torque and limit. */
export interface AmtSpec extends AmtDesc {
  /** The engine's peak torque, N·m: the ceiling torque-up ramps back to. */
  peakNm: number;
  /** The engine's rev limit, rpm: the actuator refuses a downshift that would take the engine past it. */
  limitRpm: number;
}

export const AMT_PHASES = ['idle', 'torque-down', 'clutch-open', 'neutral', 'sync', 'engage', 'clutch-close', 'torque-up'] as const;
export type AmtPhase = (typeof AMT_PHASES)[number];

/** The seven steps in order, with the timing field each one lasts. */
export const AMT_STEPS: ReadonlyArray<{ phase: Exclude<AmtPhase, 'idle'>; time: keyof AmtTiming }> = [
  { phase: 'torque-down', time: 'torqueDownS' },
  { phase: 'clutch-open', time: 'clutchOpenS' },
  { phase: 'neutral', time: 'neutralS' },
  { phase: 'sync', time: 'syncS' },
  { phase: 'engage', time: 'engageS' },
  { phase: 'clutch-close', time: 'clutchCloseS' },
  { phase: 'torque-up', time: 'torqueUpS' },
];

/** The whole shift, s: the sum of the seven steps. */
export const shiftTimeS = (t: AmtTiming): number => AMT_STEPS.reduce((s, step) => s + t[step.time], 0);

/** The traction gap, s: the steps with the clutch fully open, from the old gear out to the new one in. */
export const tractionGapS = (t: AmtTiming): number => t.neutralS + t.syncS + t.engageS;

/** The clutch-close step waits at most this long past its time for the clutch to lock, s [estimate]. @source gearboxes/robot-shift */
const LOCK_WAIT_S = 0.6;
/**
 * The clutch closes to at least this share of the engine's peak torque, so a light-throttle shift ends too [estimate].
 * @source gearboxes/robot-shift
 */
const CLOSE_FLOOR = 0.3;
/**
 * A downshift blips the throttle until the engine is within this share of the new gear's speed, looking this far ahead, s.
 * @source gearboxes/robot-shift
 */
const BLIP_BAND = 0.03;
/** @source gearboxes/robot-shift */
const BLIP_LEAD_S = 0.03;

/** @source gearboxes/numerics */
const SIZE = 9;
const RAD = Math.PI / 30;

/** @source gearboxes/robot-shift */
export class AmtControl {
  readonly spec: AmtSpec;
  /** The shifts are the actuator's (on) or the driver's own lever and pedal (off, the manual control alone). */
  on = false;
  /** What the switch last asked for: a shift running finishes as it began, and `on` follows once it is done. */
  wantOn = false;
  phase: AmtPhase = 'idle';
  /** Seconds into the present step. */
  time = 0;
  /** The gears of the shift running, indices into the manual spec's gears. */
  from = -1;
  to = -1;
  /** Engine torque when the shift began, N·m: torque-down ramps from it. */
  private startNm = 0;
  /** The clutch's clamp share the shift has set. */
  private clamp = 1;
  private readonly request: EngineRequest = {};
  /** Engine speed on the last step, rad/s, for a downshift's blip. */
  private lastOmega = 0;

  constructor(spec: AmtSpec) {
    this.spec = spec;
  }

  /** A shift is running: the actuator has the clutch, the sleeves and the engine's torque. */
  get active(): boolean {
    return this.phase !== 'idle';
  }

  /** The switch: on at once when no shift runs, otherwise when the running one is done. */
  setOn(on: boolean): void {
    this.wantOn = on;
    if (!this.active) this.on = on;
  }

  /** Sets the solver's clutch and sleeve commands and the brakes for the coming step, through `m` when no shift runs. */
  step(m: ManualControl, s: DrivetrainSolver, bus: WheelBus, input: CrankInput, dt: number): void {
    if (!this.on) {
      this.phase = 'idle';
      m.step(s, bus, input, dt);
      return;
    }
    const gears = m.spec.gears;
    if (this.phase === 'idle') {
      this.refuseOverRev(m, s);
      const startable =
        m.sleeve >= 0 && m.target >= 0 && m.target !== m.sleeve && m.phase === 'engaged' && m.clamp >= 1 &&
        s.state[gears[m.sleeve]!.element] === LOCKED && s.state[m.spec.clutch] === LOCKED && input.state === 'running' &&
        Math.sign(gears[m.target]!.ratio) === Math.sign(gears[m.sleeve]!.ratio);
      if (!startable) {
        // The actuator works the clutch at a pull-away and a stop too: the manual control's auto clutch, whatever the
        // driver's own setting is.
        const own = m.autoClutch;
        m.autoClutch = true;
        m.step(s, bus, input, dt);
        m.autoClutch = own;
        this.lastOmega = input.omega;
        this.plan(m, s, input.omega, dt);
        return;
      }
      this.from = m.sleeve;
      this.to = m.target;
      this.startNm = Math.max(0, input.engineNm);
      this.clamp = 1;
      this.enter('torque-down');
    }
    this.advance(m, s, dt);
    this.plan(m, s, input.omega, dt);
    for (let i = 0; i < WHEELS; i++) bus.brakeNm[i] = m.brake * m.spec.brakeNm[i]!;
    this.lastOmega = input.omega;
  }

  /** A downshift on the move whose gear would turn the engine past its limit stays a request the actuator refuses. */
  private refuseOverRev(m: ManualControl, s: DrivetrainSolver): void {
    const out = m.spec.output;
    if (out === undefined || m.sleeve < 0 || m.target < 0 || m.target === m.sleeve) return;
    const now = m.spec.gears[m.sleeve]!.ratio;
    const next = m.spec.gears[m.target]!.ratio;
    if (Math.sign(now) !== Math.sign(next) || Math.abs(next) <= Math.abs(now)) return;
    if (Math.abs(s.memberSpeed(out) * next) > this.spec.limitRpm * RAD) m.target = m.sleeve;
  }

  private enter(phase: AmtPhase): void {
    this.phase = phase;
    this.time = 0;
  }

  /** The step after the present one, entered once its time is up (AMT_PHASES lists the steps in order after idle). */
  private next(): void {
    const at = AMT_PHASES.indexOf(this.phase);
    this.enter(at <= 0 || at === AMT_PHASES.length - 1 ? 'idle' : AMT_PHASES[at + 1]!);
  }

  /** Share of a step of `span` s done, 0…1. */
  private share(span: number): number {
    return span > 0 ? Math.min(1, this.time / span) : 1;
  }

  private advance(m: ManualControl, s: DrivetrainSolver, dt: number): void {
    const sp = m.spec;
    const T = this.spec.timing;
    const oldGear = sp.gears[this.from]!;
    const newGear = sp.gears[this.to]!;
    this.time += dt;
    switch (this.phase) {
      case 'torque-down':
        m.phase = 'engaged';
        if (this.time >= T.torqueDownS) this.next();
        break;
      case 'clutch-open':
        this.clamp = 1 - this.share(T.clutchOpenS);
        m.phase = 'opening';
        if (this.time >= T.clutchOpenS) this.next();
        break;
      case 'neutral':
        this.clamp = 0;
        s.command[oldGear.element] = 0;
        m.sleeve = -1;
        m.phase = 'shifting';
        if (this.time >= T.neutralS) this.next();
        break;
      case 'sync': {
        this.clamp = 0;
        m.sleeve = this.to;
        m.phase = 'shifting';
        // The actuator presses the cone at its full force until the gear runs with the shaft.
        s.command[newGear.element] = this.spec.maxSleeveN;
        // The sleeve goes on only once the cone has done its work.
        if (this.time >= T.syncS && s.state[newGear.element] === LOCKED) this.next();
        break;
      }
      case 'engage':
        this.clamp = 0;
        s.command[newGear.element] = sp.sleeveN;
        m.phase = 'shifting';
        if (this.time >= T.engageS) this.next();
        break;
      case 'clutch-close': {
        // The clamp rises to the torque the engine gave before the shift (or a floor of CLOSE_FLOOR of its peak), not
        // to the clutch's whole capacity: the engine's speed is pulled down to the new gear's without a kick that
        // would spin the tyres (BMW: the meeting point of engine and clutch torque as smooth as possible).
        const c = sp.clutch;
        const E = s.core.elements;
        const hold = Math.min(1, Math.max(this.startNm, CLOSE_FLOOR * this.spec.peakNm) / (E.muKinetic[c]! * E.scale[c]!));
        this.clamp = hold * this.share(T.clutchCloseS);
        m.phase = 'closing';
        const locked = s.state[sp.clutch] === LOCKED;
        if ((this.time >= T.clutchCloseS && locked) || this.time >= T.clutchCloseS + LOCK_WAIT_S) {
          this.clamp = 1;
          this.next();
        }
        break;
      }
      case 'torque-up':
        this.clamp = 1;
        m.phase = 'engaged';
        if (this.time >= T.torqueUpS) this.next();
        break;
      case 'idle':
        break;
    }
    if (this.phase !== 'neutral' && this.phase !== 'idle' && m.sleeve >= 0) {
      // The gear in holds with the driver's sleeve force, as the manual control holds it.
      const held = m.sleeve === this.from ? oldGear : m.sleeve === this.to && this.phase !== 'sync' ? newGear : null;
      if (held && this.phase !== 'engage') s.command[held.element] = sp.sleeveN;
    }
    s.command[sp.clutch] = this.clamp;
    m.clamp = this.clamp;
    if (this.phase === 'idle') {
      // Done: the manual control carries on with the new gear in and the clutch closed (a lever moved meanwhile
      // starts its own shift on the next step).
      m.sleeve = this.to;
      m.phase = 'engaged';
      m.clamp = 1;
      this.on = this.wantOn;
    }
  }

  /**
   * The engine request for the coming step while a shift runs (VehicleLoad.engineRequest), or null: torque-down and
   * torque-up ramp the ceiling, an upshift cuts the fuel until the clutch has locked, a downshift blips the throttle
   * while the clutch is open until the engine meets the lower gear's speed.
   */
  engineRequest(): EngineRequest | null {
    return this.on && this.phase !== 'idle' ? this.request : null;
  }

  /**
   * Works out engineRequest() for the step after this one, from the state this step left; VehicleLoad calls it after
   * a restore too, since the request is derived and not in the snapshot.
   */
  plan(m: ManualControl, s: DrivetrainSolver, omega: number, dt: number): void {
    const r = this.request;
    r.throttle = undefined;
    r.cutFuel = undefined;
    r.maxNm = undefined;
    if (this.phase === 'idle') return;
    const T = this.spec.timing;
    const up = Math.abs(m.spec.gears[this.to]!.ratio) < Math.abs(m.spec.gears[this.from]!.ratio);
    switch (this.phase) {
      case 'torque-down':
        r.maxNm = this.startNm * Math.max(0, 1 - (this.time + dt) / Math.max(T.torqueDownS, 1e-9));
        break;
      case 'clutch-open':
        r.maxNm = 0;
        break;
      case 'torque-up':
        r.maxNm = this.spec.peakNm * Math.min(1, (this.time + dt) / Math.max(T.torqueUpS, 1e-9));
        break;
      default: {
        if (up) {
          r.cutFuel = true;
          break;
        }
        const out = m.spec.output;
        if (out === undefined || this.phase === 'clutch-close') {
          r.maxNm = 0;
          break;
        }
        const want = s.memberSpeed(out) * m.spec.gears[this.to]!.ratio;
        const rising = Math.max(0, (omega - this.lastOmega) / dt);
        r.throttle = omega + rising * BLIP_LEAD_S < want * (1 - BLIP_BAND) ? 1 : 0;
      }
    }
  }

  /** Numbers in a snapshot. */
  snapshotSize(): number {
    return SIZE;
  }

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.on ? 1 : 0;
    out[o + 1] = AMT_PHASES.indexOf(this.phase);
    out[o + 2] = this.time;
    out[o + 3] = this.from;
    out[o + 4] = this.to;
    out[o + 5] = this.startNm;
    out[o + 6] = this.clamp;
    out[o + 7] = this.lastOmega;
    out[o + 8] = this.wantOn ? 1 : 0;
  }

  restore(from: Float64Array, o: number): void {
    this.on = from[o]! !== 0;
    this.phase = AMT_PHASES[from[o + 1]!] ?? 'idle';
    this.time = from[o + 2]!;
    this.from = from[o + 3]!;
    this.to = from[o + 4]!;
    this.startNm = from[o + 5]!;
    this.clamp = from[o + 6]!;
    this.lastOmega = from[o + 7]!;
    this.wantOn = from[o + 8]! !== 0;
  }
}
