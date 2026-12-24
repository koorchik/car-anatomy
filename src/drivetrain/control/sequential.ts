// The rider's sequential gearbox (gearbox plan, shift control, sequential; research §5): a tap of the lever turns the
// drum one detent up or down, never more, and its tracks move the dog rings. Clutch and the engine's help are the
// control's [estimates, gearbox plan]:
// - up from a gear to a gear on the move, without the clutch: the ignition is cut for CUT_S (EngineRequest.cutFuel),
//   the torque through the dogs falls away and the old dog slips out at DOG_OUT_S, the drum finishes its turn in
//   DRUM_S, and the new dog drops in with whatever speed difference is left: the impact (solver.ts) takes it out;
// - down from a gear to a gear on the move: the old dog comes out, the control blips the throttle toward the speed the
//   lower gear needs, and the new dog drops in once the revs are within MATCH of it, or after BLIP_MAX_S;
// - from or into neutral, and at a standstill: the clutch opens first, as a rider pulls the lever, then the drum turns;
// - a tap into a lower gear (or out of neutral) that would drive the engine past its limiter at this road speed is
//   refused: the drum would let it through, and the dogs would force the crank to that speed, which breaks an engine
//   (a "money shift"). The control keeps the rpm it would have taken in `refusedRpm` for the page to explain;
// - pulling away, the clutch slips so as to hold the engine at LAUNCH_RPM (more with more throttle) until it locks,
//   and near idle in a gear it lets go so the bike can stop without stalling.
//
// It steps on the audio thread's terms inside BikeLoad: plain numbers, no allocation, no text.

import type { CrankInput } from '../../engine/load.ts';
import { stribeckMu } from '../elements.ts';
import { drumNeutral, drumNext } from '../layouts/sequential.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';

export interface SequentialDetent {
  /** As in the drum: '1', 'N', '2' … */
  name: string;
  /** The dog element that holds this gear, an index into the core's elements; −1 for neutral. */
  dog: number;
  /** Mainshaft over countershaft speed, unsigned; 0 for neutral. */
  ratio: number;
}

/** Plain data, built on the main thread from the derived gearbox and the bike (sequentialSpec in bike-runs.ts). */
export interface SequentialSpec {
  kind: 'sequential';
  /** The clutch, an element index. */
  clutch: number;
  /** Mainshaft and countershaft, member indices. */
  input: number;
  output: number;
  /** Crank over clutch-basket speed. */
  primary: number;
  /** In drum order. */
  detents: SequentialDetent[];
  /** Detent the drum rests at when the bike is put on the crank. */
  start: number;
  idleRpm: number;
  /** The engine's limiter, rpm: no tap may put a gear in that would turn the crank faster. */
  limitRpm: number;
}

export const SEQ_PHASES = ['ready', 'opening', 'turning', 'cut', 'blip', 'launch', 'closing'] as const;
/**
 * ready: in a gear (or neutral) with the clutch held; opening: the clutch coming out before the drum turns; turning: the
 * drum on its way with the clutch open; cut: an upshift on the ignition cut; blip: a downshift on the blip; launch: the
 * clutch slipping to hold the engine's speed; closing: the clutch coming up on the move.
 */
export type SeqPhase = (typeof SEQ_PHASES)[number];

/** The drum's turn by one detent, s [estimate, gearbox plan: 30 ms]. @source gearboxes/sequential-shift */
export const DRUM_S = 0.03;
/** The ignition cut of an upshift, s [estimate, gearbox plan: 40–60 ms]. @source gearboxes/sequential-shift */
export const CUT_S = 0.05;
/** The old dog slips out this long into the cut, once the torque has fallen away, s [estimate]. @source gearboxes/sequential-shift */
export const DOG_OUT_S = 0.012;
/** A downshift's dog waits for the revs to be within this share of the speed the gear needs [estimate]. @source gearboxes/sequential-shift */
const MATCH = 0.06;
/** And drops in after this long whatever the revs, s [estimate]. @source gearboxes/sequential-shift */
export const BLIP_MAX_S = 0.15;
/** The clutch opens in this time, s, and closes in CLOSE_S on the move [estimates]. @source gearboxes/sequential-shift */
const OPEN_S = 0.08;
/** @source gearboxes/sequential-shift */
const CLOSE_S = 0.2;
/**
 * Engine speed a pull-away holds, rpm, from a shut to a floored throttle [estimate: a small single pulls away revving].
 * @source gearboxes/sequential-shift
 */
export const LAUNCH_RPM: readonly [number, number] = [3000, 6000];
/** @source gearboxes/sequential-shift */
const LAUNCH_GAIN = 8;
/** In a gear the clutch lets go below this share of idle and takes hold again above the second [estimates]. @source gearboxes/sequential-shift */
const LET_GO_SHARE = 1.15;
/** @source gearboxes/sequential-shift */
const HOLD_SHARE = 1.3;

const RAD = Math.PI / 30;
/** @source gearboxes/numerics */
const SIZE = 13;

/** @source gearboxes/sequential-shift */
export class SequentialControl {
  readonly spec: SequentialSpec;
  /** The detent the drum rests at, or turns from. */
  detent: number;
  /** The detent the drum turns to; equal to `detent` at rest. */
  target: number;
  /** Seconds since the shift began. */
  t = 0;
  phase: SeqPhase = 'ready';
  /** Share of the full clamp the clutch has. */
  clamp = 1;
  /** Brake pedal 0…1 (the load applies it at the wheel). */
  brake = 0;
  /** The ignition is cut on the coming step, and the throttle a blip asks for (0 none). */
  cut = false;
  blip = 0;
  /** Seconds of ignition cut left: it outlasts the drum's turn, so the new dog goes in before the engine pulls again. */
  private cutLeft = 0;
  /** The dog of the old gear is out. */
  private out = false;
  /** Drum turn done this shift (the clutch path waits for the clutch first). */
  private turned = 0;
  /** Shifts begun since the bike was put on the crank: a counter for the page and the runs. */
  shifts = 0;
  /** The engine speed, rpm, the last refused tap would have forced on the crank; 0 when the last tap went through. */
  refusedRpm = 0;

  constructor(spec: SequentialSpec) {
    this.spec = spec;
    this.detent = spec.start;
    this.target = spec.start;
  }

  /** The gear the drum stands at (or turns from), by name. */
  get name(): string {
    return this.spec.detents[this.detent]!.name;
  }

  /** The drum's position in detents, fractional while it turns: what the 3D turns the drum by. */
  get drum(): number {
    if (this.target === this.detent) return this.detent;
    return this.detent + (this.target - this.detent) * Math.min(1, this.turned / DRUM_S);
  }

  /** True while a shift is under way: a tap then does nothing, the drum turns one detent at a time. */
  get busy(): boolean {
    return this.target !== this.detent;
  }

  /**
   * A tap of the lever: +1 up, −1 down. The drum turns to the next gear, never further (drumNext), and not while it is
   * still turning. False when nothing happens (busy, or the end of the drum).
   */
  shift(dir: number, s: DrivetrainSolver): boolean {
    if (this.busy) return false;
    return this.begin(drumNext(this.names, this.detent, dir), s);
  }

  /** A half tap into neutral from the gear next to it. False when neutral is not next door or a shift is under way. */
  neutral(s: DrivetrainSolver): boolean {
    if (this.busy) return false;
    return this.begin(drumNeutral(this.names, this.detent), s);
  }

  private get names(): string[] {
    return this.spec.detents.map((d) => d.name);
  }

  /** Engine speed, rpm, that a gear forces on the crank at the countershaft's present speed. */
  rpmIn(detent: number, s: DrivetrainSolver): number {
    return (Math.abs(s.memberSpeed(this.spec.output)) * this.spec.detents[detent]!.ratio * this.spec.primary) / RAD;
  }

  private begin(next: number, s: DrivetrainSolver): boolean {
    if (next === this.detent) return false;
    const from = this.spec.detents[this.detent]!;
    const to = this.spec.detents[next]!;
    // Into a lower gear, or a gear out of neutral: refused when the road speed would take the crank past its limiter.
    if (to.dog >= 0 && to.ratio > from.ratio) {
      const rpm = this.rpmIn(next, s);
      if (rpm > this.spec.limitRpm) {
        this.refusedRpm = rpm;
        return false;
      }
    }
    this.refusedRpm = 0;
    this.target = next;
    this.t = 0;
    this.turned = 0;
    this.out = from.dog < 0;
    this.shifts += 1;
    const moving = this.clamp >= 1 && s.state[this.spec.clutch] === LOCKED && this.phase !== 'launch';
    if (from.dog >= 0 && to.dog >= 0 && moving) this.phase = to.ratio < from.ratio ? 'cut' : 'blip';
    else this.phase = 'opening';
    if (this.phase === 'cut') this.cutLeft = CUT_S;
    return true;
  }

  /** The gear that holds: its dog in. 'N' otherwise. */
  gearIn(s: DrivetrainSolver): string {
    const d = this.spec.detents[this.detent]!;
    return !this.busy && d.dog >= 0 && s.state[d.dog] === LOCKED ? d.name : 'N';
  }

  /** Engine speed the pull-away holds at this throttle, rad/s. */
  launchOmega(throttle: number): number {
    const t = Math.min(1, Math.max(0, throttle));
    return (LAUNCH_RPM[0] + (LAUNCH_RPM[1] - LAUNCH_RPM[0]) * t) * RAD;
  }

  /** Sets the solver's clutch and dog commands for the coming step, and the engine's cut or blip. */
  step(s: DrivetrainSolver, input: CrankInput, dt: number): void {
    const sp = this.spec;
    this.cut = this.cutLeft > 0;
    this.cutLeft = Math.max(0, this.cutLeft - dt);
    this.blip = 0;
    if (this.busy) this.shiftStep(s, input, dt);
    else this.clutchStep(s, input, dt);
    s.command[sp.clutch] = this.clamp;
  }

  private shiftStep(s: DrivetrainSolver, input: CrankInput, dt: number): void {
    const sp = this.spec;
    const from = sp.detents[this.detent]!;
    const to = sp.detents[this.target]!;
    this.t += dt;
    const dropOld = () => {
      if (!this.out && from.dog >= 0) s.command[from.dog] = 0;
      this.out = true;
    };
    switch (this.phase) {
      case 'cut': {
        this.turned += dt;
        if (this.t >= DOG_OUT_S) dropOld();
        if (this.turned >= DRUM_S) this.arrive(s);
        break;
      }
      case 'blip': {
        dropOld();
        this.turned = Math.min(DRUM_S, this.turned + dt);
        const want = Math.abs(s.memberSpeed(sp.output)) * to.ratio * sp.primary;
        const matched = input.omega >= want * (1 - MATCH);
        if (!matched && input.state === 'running') this.blip = 1;
        if (this.turned >= DRUM_S && (matched || this.t >= BLIP_MAX_S)) this.arrive(s);
        break;
      }
      default: {
        // The clutch path: open first, then the drum turns with the old dog out; the clutch steps take over after.
        this.clamp = Math.max(0, this.clamp - dt / OPEN_S);
        this.phase = this.clamp > 0 ? 'opening' : 'turning';
        if (this.clamp <= 0) {
          dropOld();
          this.turned += dt;
          if (this.turned >= DRUM_S) this.arrive(s);
        }
      }
    }
  }

  /** The drum at its new detent: the new dog drops in (the solver locks it with an impact). */
  private arrive(s: DrivetrainSolver): void {
    const to = this.spec.detents[this.target]!;
    if (to.dog >= 0) s.command[to.dog] = 1;
    this.detent = this.target;
    this.turned = 0;
    this.phase = this.clamp >= 1 ? 'ready' : to.dog >= 0 ? 'launch' : 'closing';
  }

  private clutchStep(s: DrivetrainSolver, input: CrankInput, dt: number): void {
    const sp = this.spec;
    const d = sp.detents[this.detent]!;
    if (d.dog < 0) {
      this.close(dt);
      return;
    }
    const c = sp.clutch;
    const locked = s.state[c] === LOCKED;
    const engine = input.omega;
    const shaft = Math.abs(s.memberSpeed(sp.input)) * sp.primary;
    const hold = this.launchOmega(input.pedal);
    const idle = sp.idleRpm * RAD;
    if (this.phase === 'launch') {
      if ((locked && engine > HOLD_SHARE * idle) || (!locked && shaft >= Math.min(hold, engine))) this.phase = 'closing';
    } else if (locked && engine < LET_GO_SHARE * idle) {
      // Slowing to a stop in a gear: the clutch lets go. A clutch slipping on the move (a dog's impact) is not a
      // pull-away: at full clamp it takes hold again by itself.
      this.phase = 'launch';
    }
    if (this.phase === 'launch') {
      const E = s.core.elements;
      const want = input.engineNm + LAUNCH_GAIN * input.engineInertia * (engine - hold);
      const mu = stribeckMu(E.muStatic[c]!, E.muKinetic[c]!, E.stribeck[c]!, s.slip[c]!);
      // The clutch's torque at the crank is its own over the primary ratio.
      const share = Math.min(1, Math.max(0, (want * sp.primary) / (mu * E.scale[c]!)));
      const rate = dt / OPEN_S;
      this.clamp += Math.min(rate, Math.max(-rate, share - this.clamp));
    } else {
      this.close(dt);
    }
  }

  private close(dt: number): void {
    this.clamp = Math.min(1, this.clamp + dt / CLOSE_S);
    this.phase = this.clamp < 1 ? 'closing' : 'ready';
  }

  snapshotSize(): number {
    return SIZE;
  }

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.detent;
    out[o + 1] = this.target;
    out[o + 2] = this.t;
    out[o + 3] = SEQ_PHASES.indexOf(this.phase);
    out[o + 4] = this.clamp;
    out[o + 5] = this.brake;
    out[o + 6] = this.cut ? 1 : 0;
    out[o + 7] = this.blip;
    out[o + 8] = this.out ? 1 : 0;
    out[o + 9] = this.turned;
    out[o + 10] = this.shifts;
    out[o + 11] = this.cutLeft;
    out[o + 12] = this.refusedRpm;
  }

  restore(from: Float64Array, o: number): void {
    this.detent = from[o]!;
    this.target = from[o + 1]!;
    this.t = from[o + 2]!;
    this.phase = SEQ_PHASES[from[o + 3]!] ?? 'ready';
    this.clamp = from[o + 4]!;
    this.brake = from[o + 5]!;
    this.cut = from[o + 6]! !== 0;
    this.blip = from[o + 7]!;
    this.out = from[o + 8]! !== 0;
    this.turned = from[o + 9]!;
    this.shifts = from[o + 10]!;
    this.cutLeft = from[o + 11]!;
    this.refusedRpm = from[o + 12]!;
  }
}
