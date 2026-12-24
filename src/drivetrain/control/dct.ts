// The dual-clutch box's shift control (stage K13; research §8, KAIST). It runs offline in the shift lab
// (lab/dct-shift.ts) on the same solver as the car: plain numbers, no allocation per step, no text.
//
// A gear is its side's clutch and its sleeve. The other side's clutch is open, so its shaft is free, and the control
// keeps the gear it expects next engaged there (pre-selection: under power the next one up; a run's place() may put
// another there, as a box does after slowing down): it takes the old sleeve out (SLEEVE_OUT_S), pushes the new one
// in, and the synchroniser brings the free shaft to the gear's speed. A shift to the gear that waits is a swap of the
// clutches alone:
// - power-on upshift: the torque phase (the oncoming clutch takes the torque while the speeds are still the old
//   gear's; the offgoing one lets go when its torque crosses zero), then the inertia phase (the oncoming clutch slips
//   the engine down to the new gear's speed in `inertiaS`, the engine's torque cut by what its inertia gives back);
// - power-on downshift: the offgoing clutch slips first so the engine rises to the new gear's speed (the box's own
//   blip), then the torque phase hands the torque over.
// A shift to a gear that does not wait first does the sleeve's work on the free side, so it takes that much longer.
// A target on the same side as the gear in goes through the gear between, as a real box must.
//
// Every clamp only rises or only falls within a phase, as in control/automatic.ts. The lab and the page shift under
// power; in a car (control/dct-car.ts) a shift with the engine dragging lets the offgoing clutch go at once (release
// 'early') and the car's control blips the throttle for a downshift, as the box's own unit does.
//
// The car's control also hands the box back and forth: snapshot() and restore() carry every number of a shift between
// the worklet and the main-thread copy, adopt() takes the gear another control put in, clearFree() empties the free side.

import { stribeckMu } from '../elements.ts';
import { LOCKED, type DrivetrainSolver } from '../solver.ts';

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export interface DctGear {
  name: string;
  /**
   * Input over output (the differential case), negative for reverse; the other way round where the output is a shaft that
   * turns against the crank (dctControlSpecOf in car-model.ts).
   */
  ratio: number;
  /** 0 odd (K1), 1 even (K2). */
  side: 0 | 1;
  /** Core element indices: its side's clutch and its sleeve's synchroniser. */
  clutch: number;
  synchro: number;
}

/** Plain data, built on the main thread from the derived gearbox (lab/dct-shift.ts). */
export interface DctControlSpec {
  kind: 'dct';
  /** Forward gears, first first. */
  gears: DctGear[];
  reverse: DctGear;
  /** Core member indices: the clutch basket (the engine's side) and the output. */
  basket: number;
  output: number;
  /** What turns with the basket while a clutch slips: crank, damper, basket, kg·m². */
  engineInertia: number;
  /** Sleeve force of the hydraulic shift actuator, N [estimate]. */
  sleeveN: number;
}

/** How a shift is carried out [estimates; KAIST's protocol, research §8]. */
export interface DctTuning {
  /** The oncoming clutch's fill to its touch point, s. */
  fillS: number;
  torqueS: number;
  inertiaS: number;
  downInertiaS: number;
  /** Cut the engine's torque by what its inertia gives back in the inertia phase. */
  reduce: boolean;
  release: 'zero' | 'early' | 'late';
  lateS: number;
}

/** The shift actuator's push on a sleeve, N [estimate: a hydraulic piston at 20 bar on about 3 cm²]. @source gearboxes/shift-force */
export const DCT_SLEEVE_N = 600;

/** @source gearboxes/shift-timing */
export const DCT_TUNING: DctTuning = { fillS: 0.05, torqueS: 0.1, inertiaS: 0.2, downInertiaS: 0.2, reduce: true, release: 'zero', lateS: 0.08 };

/** The sleeve's way out of its dog teeth, s [estimate, as control/manual.ts's half of 0.2 s]. @source gearboxes/shift-timing */
export const SLEEVE_OUT_S = 0.1;
/** The oncoming clamp rises to full after the lock over this time, s [estimate]. @source gearboxes/shift-timing */
const FINISH_S = 0.08;
/** The torque phase of a downshift, after the engine has reached the new speed, s [estimate]. @source gearboxes/shift-timing */
const DOWN_TORQUE_S = 0.06;
/** The oncoming clamp aims this much past the torque it takes over [estimate]. @source gearboxes/shift-timing */
const TORQUE_MARGIN = 0.15;
/** @source gearboxes/shift-timing */
const SCHEDULE_GAIN = 4;
/** The most of the engine's torque the box cuts in a swap [estimate]. @source gearboxes/shift-timing */
export const MAX_CUT_SHARE = 0.7;
/** A shift that has not ended after this long is finished at once [a guard]. @source gearboxes/shift-timing */
const SHIFT_TIMEOUT_S = 2;

export const DCT_PHASES = ['engaged', 'select', 'fill', 'torque', 'inertia', 'down-inertia', 'down-torque', 'finish'] as const;
export type DctPhase = (typeof DCT_PHASES)[number];

const RELEASES: ReadonlyArray<DctTuning['release']> = ['zero', 'early', 'late'];
/** Numbers in a snapshot of the control. @source gearboxes/numerics */
export const DCT_CONTROL_SIZE = 25;

export class DctControl {
  readonly spec: DctControlSpec;
  tuning: DctTuning = { ...DCT_TUNING };
  /** The gear in: an index into spec.gears, G for reverse, −1 none. */
  gear = -1;
  /** The gear whose sleeve is in on the free side, −1 none; the one the control wants there. */
  waiting = -1;
  want = -1;
  /** The shift's target and the gear it came from. */
  target = -1;
  from = -1;
  phase: DctPhase = 'engaged';
  /** Torque the engine may give on the coming step, N·m. */
  maxNm = Number.POSITIVE_INFINITY;
  /** Elements of the swap running, −1 none. */
  off = -1;
  on = -1;
  /** The sleeve change on the free side: seconds left of the old sleeve's way out, the gear going in. */
  private outLeft = 0;
  private entering = -1;
  private timer = 0;
  private sign0 = 0;
  private released = false;
  private late = 0;
  private te0 = 0;
  /** The oncoming clutch's torque when the inertia phase began, N·m. */
  private tc0 = 0;
  private gap0 = 0;
  private cOn = 0;
  private cOff = 0;
  private cut = 0;
  /** The offgoing clamp when the downshift's torque phase began. */
  private offStart = 0;
  /** What the offgoing clutch carried when the upshift's torque phase began, N·m. */
  private offNm = 0;
  /** The final target of a shift that goes through a gear between. */
  private goal = -1;
  private readonly G: number;

  constructor(spec: DctControlSpec) {
    this.spec = spec;
    this.G = spec.gears.length;
  }

  /**
   * Takes the gear another control put in (the car's pull-away, a stop, a gear chosen at a standstill), between shifts
   * only: the gear in, and the last shift's target with it, so the free side's sleeve work does not read as a shift.
   */
  adopt(gear: number): void {
    if (this.phase !== 'engaged') return;
    this.gear = gear;
    this.target = gear;
    this.goal = -1;
    if (this.waiting === gear) this.waiting = -1;
    if (this.entering === gear) this.entering = -1;
  }

  /** Takes the free side's sleeve out now: the one waiting and the one on its way in. */
  clearFree(s: DrivetrainSolver): void {
    for (const i of [this.waiting, this.entering]) {
      const g = this.gearOf(i);
      if (g) s.command[g.synchro] = 0;
    }
    this.waiting = -1;
    this.entering = -1;
    this.outLeft = 0;
  }

  /** The gear whose sleeve is on its way in on the free side, −1 none. */
  get enteringGear(): number {
    return this.entering;
  }

  gearOf(i: number): DctGear | null {
    return i < 0 ? null : i === this.G ? this.spec.reverse : (this.spec.gears[i] ?? null);
  }

  gearName(i: number): string {
    return this.gearOf(i)?.name ?? 'N';
  }

  /** Puts the box in a gear with another waiting, all clamps whole: the start of a run. The caller sets the speeds. */
  place(s: DrivetrainSolver, gear: number, waiting: number): void {
    const g = this.gearOf(gear)!;
    const w = this.gearOf(waiting);
    if (w && w.side === g.side) throw new Error(`dct control: ${w.name} cannot wait on the side of ${g.name}`);
    for (const x of [...this.spec.gears, this.spec.reverse]) {
      s.command[x.clutch] = 0;
      s.command[x.synchro] = 0;
    }
    s.command[g.clutch] = 1;
    s.command[g.synchro] = this.spec.sleeveN;
    if (w) s.command[w.synchro] = this.spec.sleeveN;
    this.gear = gear;
    this.waiting = w ? waiting : -1;
    this.want = this.waiting;
    this.phase = 'engaged';
    this.target = gear;
    this.goal = -1;
  }

  /** Asks for a shift to gear `to` (an index into spec.gears). */
  request(s: DrivetrainSolver, to: number, engineNm: number): void {
    if (this.phase !== 'engaged' || to === this.gear || to < 0 || to >= this.G) return;
    const now = this.gearOf(this.gear)!;
    const target = this.gearOf(to)!;
    // On the same input shaft: through the gear between, which sits on the other one.
    let step = to;
    if (target.side === now.side) step = this.gear + Math.sign(to - this.gear);
    this.goal = step === to ? -1 : to;
    this.startShift(s, step, engineNm);
  }

  private startShift(s: DrivetrainSolver, to: number, engineNm: number): void {
    this.from = this.gear;
    this.target = to;
    this.timer = 0;
    this.te0 = engineNm;
    const g = this.gearOf(to)!;
    if (this.waiting === to && s.state[g.synchro] === LOCKED) this.beginSwap(s);
    else this.beginSelect(s, to);
  }

  /** Takes the free side's sleeve out (if any) and pushes the target's in. */
  private beginSelect(s: DrivetrainSolver, to: number): void {
    const w = this.gearOf(this.waiting);
    this.entering = to;
    if (w && this.waiting !== to) {
      s.command[w.synchro] = 0;
      this.outLeft = SLEEVE_OUT_S;
    } else {
      this.outLeft = 0;
    }
    this.waiting = -1;
    this.phase = this.target === to && this.target !== this.gear ? 'select' : 'engaged';
  }

  private beginSwap(s: DrivetrainSolver): void {
    const from = this.gearOf(this.from)!;
    const to = this.gearOf(this.target)!;
    this.off = from.clutch;
    this.on = to.clutch;
    this.released = false;
    this.late = 0;
    this.cOn = 0;
    this.cOff = this.fullTorque(s, this.off);
    this.cut = 0;
    this.timer = 0;
    s.command[this.on] = 0;
    this.phase = 'fill';
  }

  private fullTorque(s: DrivetrainSolver, e: number): number {
    const E = s.core.elements;
    return Math.max(1e-6, stribeckMu(E.muStatic[e]!, E.muKinetic[e]!, E.stribeck[e]!, s.slip[e]!) * E.scale[e]!);
  }

  /** The engine's gap to the speed gear `to` gives it, rad/s: positive while the engine turns faster. */
  private gap(s: DrivetrainSolver, to: number): number {
    return s.memberSpeed(this.spec.basket) - s.memberSpeed(this.spec.output) * this.gearOf(to)!.ratio;
  }

  /** Sets the clutches and sleeves for the coming step; `engineNm` is the engine's torque on the last step. */
  step(s: DrivetrainSolver, engineNm: number, dt: number): void {
    this.timer += dt;
    let cut = 0;
    this.stepSleeves(s, dt);
    switch (this.phase) {
      case 'engaged':
        // Keep the expected gear waiting on the free side.
        if (this.gear >= 0 && this.want >= 0 && this.want !== this.waiting && this.entering < 0 && this.gearOf(this.want)!.side !== this.gearOf(this.gear)!.side) this.beginSelect(s, this.want);
        break;
      case 'select':
        if (this.waiting === this.target) this.beginSwap(s);
        else if (this.timer > SHIFT_TIMEOUT_S) this.phase = 'engaged';
        break;
      default:
        cut = this.stepSwap(s, engineNm, dt);
    }
    this.maxNm = cut > 0 ? Math.max((1 - MAX_CUT_SHARE) * this.te0, this.te0 - cut) : Number.POSITIVE_INFINITY;
  }

  /** The free side's sleeve change: out, then in, then held until its synchroniser locks. */
  private stepSleeves(s: DrivetrainSolver, dt: number): void {
    if (this.entering < 0) return;
    if (this.outLeft > 0) {
      this.outLeft -= dt;
      return;
    }
    const g = this.gearOf(this.entering)!;
    s.command[g.synchro] = this.spec.sleeveN;
    if (s.state[g.synchro] === LOCKED) {
      this.waiting = this.entering;
      this.entering = -1;
    }
  }

  /** @source gearboxes/shift-phases */
  private stepSwap(s: DrivetrainSolver, engineNm: number, dt: number): number {
    const t = this.tuning;
    const up = this.target > this.from;
    const on = this.on;
    const off = this.off;
    const mu = (e: number) => this.fullTorque(s, e);
    const J = this.spec.engineInertia;
    if (this.timer > SHIFT_TIMEOUT_S && this.phase !== 'finish') {
      s.command[off] = 0;
      s.command[on] = 1;
      this.enterFinish();
    }
    switch (this.phase) {
      case 'fill':
        if (this.timer < t.fillS) return 0;
        this.timer = 0;
        this.te0 = engineNm;
        this.gap0 = this.gap(s, this.target);
        if (up) {
          this.sign0 = Math.sign(s.torque[off]!) || 1;
          this.offNm = Math.abs(s.torque[off]!);
          if (t.release === 'early') this.letGo(s);
          this.phase = 'torque';
        } else {
          this.cOff = -1;
          this.phase = 'down-inertia';
        }
        return 0;
      case 'torque': {
        // The torque to take over: the engine's, or what the offgoing clutch carries if that is more (an engine on its
        // limiter gives next to nothing on the step the shift begins, while the clutch still carries the drive).
        const goal = (1 + TORQUE_MARGIN) * Math.max(this.te0, this.offNm, 0);
        const ramp = this.timer / t.torqueS;
        this.cOn = Math.max(this.cOn, goal * Math.min(ramp, 1 + 0.5 * Math.max(0, ramp - 1)));
        s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
        if (!this.released) {
          const crossed = s.torque[off]! * this.sign0 <= 0 || s.state[off] !== LOCKED;
          if (crossed && t.release === 'late' && this.late === 0) this.late = t.lateS;
          else if (crossed && t.release !== 'late') this.letGo(s);
          if (this.late > 0 && (this.late -= dt) <= 0) this.letGo(s);
        }
        if (this.released && (t.release !== 'early' || this.timer >= t.torqueS)) {
          this.timer = 0;
          this.te0 = engineNm;
          this.gap0 = this.gap(s, this.target);
          // With the cut the oncoming clutch keeps the torque it carries now (the output keeps the torque phase's
          // level) and the engine gives up what its slowing gives back; without it the clutch takes that on top.
          this.tc0 = Math.abs(s.torque[on]!);
          this.cOn = Math.max(this.cOn, t.reduce ? this.tc0 : Math.max(this.te0, 0) + (J * this.gap0) / t.inertiaS);
          s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
          this.phase = 'inertia';
        }
        return 0;
      }
      case 'inertia': {
        const gap = this.gap(s, this.target);
        const want = this.gap0 * Math.max(0, 1 - this.timer / t.inertiaS);
        if (gap > want) this.cOn += (dt * SCHEDULE_GAIN * J * (gap - want)) / (t.inertiaS * t.inertiaS);
        s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
        if (s.state[on] === LOCKED || gap <= 0) {
          // At the lock the engine's slowing ends, and with it the torque it gave back: the cut ends there too.
          this.cut = 0;
          this.enterFinish();
          return 0;
        }
        this.cut = t.reduce ? Math.max(0, this.te0 - this.tc0 + (J * this.gap0) / t.inertiaS) : 0;
        return this.cut;
      }
      case 'down-inertia': {
        // The offgoing clutch slips so the engine rises to the new gear's speed in downInertiaS.
        const gap = this.gap(s, this.target);
        const rise = -this.gap0;
        if (this.cOff < 0) this.cOff = Math.max(0, Math.max(this.te0, 0) - (J * rise) / t.downInertiaS);
        const want = -rise * Math.max(0, 1 - this.timer / t.downInertiaS);
        if (gap < want) this.cOff = Math.max(0, this.cOff - (dt * SCHEDULE_GAIN * J * (want - gap)) / (t.downInertiaS * t.downInertiaS));
        s.command[off] = Math.min(s.command[off]!, this.cOff / mu(off));
        if (gap >= -0.01 * Math.abs(rise) - 1) {
          // The engine has reached the new gear's speed: the oncoming clutch catches it at once with the torque it
          // has to take over, so the engine does not run on past it.
          this.timer = 0;
          this.cOn = (1 + TORQUE_MARGIN) * Math.max(engineNm, 0);
          s.command[on] = clamp(this.cOn / mu(on), s.command[on]!, 1);
          this.offStart = s.command[off]!;
          this.phase = 'down-torque';
        }
        return 0;
      }
      case 'down-torque': {
        // The oncoming clutch locks at once (the engine is at its speed), but the offgoing one still slips and drags
        // the old gear against it: it is let go over DOWN_TORQUE_S from where it was, not dropped, or the output
        // steps.
        const share = Math.min(1, this.timer / DOWN_TORQUE_S);
        s.command[on] = Math.max(s.command[on]!, share);
        s.command[off] = Math.min(s.command[off]!, this.offStart * (1 - share));
        if (share >= 1) {
          s.command[off] = 0;
          this.enterFinish();
        }
        return 0;
      }
      case 'finish':
        s.command[on] = Math.min(1, s.command[on]! + dt / FINISH_S);
        s.command[off] = 0;
        if (s.command[on]! >= 1 && this.timer >= FINISH_S) {
          // The old gear's sleeve stays in: its side is now the free one, and the old gear waits there.
          this.waiting = this.from;
          this.gear = this.target;
          this.phase = 'engaged';
          this.off = -1;
          this.on = -1;
          // Under power the car speeds up, so the next gear up is the one to wait, after a kickdown too (there the old
          // gear already waits and nothing moves); after an upshift the free side's sleeve changes over to it.
          const next = this.gear + 1;
          this.want = next < this.G ? next : this.waiting;
          if (this.goal >= 0) {
            const goal = this.goal;
            this.goal = -1;
            this.request(s, goal, this.te0);
          }
        }
        return 0;
    }
    return 0;
  }

  private letGo(s: DrivetrainSolver): void {
    s.command[this.off] = 0;
    this.released = true;
  }

  private enterFinish(): void {
    this.timer = 0;
    this.phase = 'finish';
  }

  /** Every number of the control, the shift running included, from `o` on: DCT_CONTROL_SIZE of them. */
  snapshot(out: Float64Array, o: number): void {
    const v = [
      this.gear, this.waiting, this.want, this.target, this.from, DCT_PHASES.indexOf(this.phase), this.maxNm, this.off, this.on,
      this.outLeft, this.entering, this.timer, this.sign0, this.released ? 1 : 0, this.late, this.te0, this.tc0, this.gap0,
      this.cOn, this.cOff, this.cut, this.offStart, this.goal, RELEASES.indexOf(this.tuning.release), this.offNm,
    ];
    for (let i = 0; i < DCT_CONTROL_SIZE; i++) out[o + i] = v[i]!;
  }

  restore(from: Float64Array, o: number): void {
    const v = (i: number): number => from[o + i]!;
    this.gear = v(0);
    this.waiting = v(1);
    this.want = v(2);
    this.target = v(3);
    this.from = v(4);
    this.phase = DCT_PHASES[v(5)] ?? 'engaged';
    this.maxNm = v(6);
    this.off = v(7);
    this.on = v(8);
    this.outLeft = v(9);
    this.entering = v(10);
    this.timer = v(11);
    this.sign0 = v(12);
    this.released = v(13) !== 0;
    this.late = v(14);
    this.te0 = v(15);
    this.tc0 = v(16);
    this.gap0 = v(17);
    this.cOn = v(18);
    this.cOff = v(19);
    this.cut = v(20);
    this.offStart = v(21);
    this.goal = v(22);
    this.tuning.release = RELEASES[v(23)] ?? 'zero';
    this.offNm = v(24);
  }
}
