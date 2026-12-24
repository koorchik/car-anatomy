// The control of a Haldex-type coupling (stage K16a; gearbox plan, the differentials: "the capacity follows the command
// with lagS, the command from the slip or ahead from the throttle"; research §14). The coupling is a wet plate pack
// between the front-driven shaft and the rear propshaft (awd.ts, COUPLING): its command is its capacity in N·m, which
// this control writes every step. The capacity is a first-order lag behind the target, the pump or the valve filling
// the piston:
//   C' = (target − C)/lagS,  stepped exactly: C ← target + (C − target)·e^(−h/lagS),
// so after a step of the target the capacity has come 63 % of the way in lagS whatever the step size.
//
// 'slip': the early reactive couplings, clamped by a pump driven by the difference between the axles' speeds: the
// target grows with the slip up to the full capacity at COUPLING_FULL_SLIP. 'predictive': the later ones pre-clamp
// from the throttle as well, and the larger of the two targets wins. The figures of a real coupling (its curve of
// clamp over slip, its lag) are not published for any car of the site; they are the car's data, estimates there.
//
// In a turn the front axle has further to go than the rear one, 1/cos δ times as far at the steering angle δ, and its
// shaft runs ahead without a wheel slipping. The control knows the angle, as the car's own units do off the steering
// column, and takes that lead out of the slip it reads (couplingSlip). While the car is parked, turned wheels at a walking
// pace under a light pedal (parkingShare), the pedal asks for no more than PARKING_CLAMP either: with the plates shut the
// axles would wind up against the tyres. VW's self-study programmes 206 and 333 on the Haldex couplings give parking a low
// contact pressure and "no strain on clutch when parking and manoeuvring vehicle"; how the units tell it is published
// nowhere, so the thresholds are estimates.
//
// Two rules a car's data may add (stage V2a). `openOnBrake`: the coupling lets go while the brakes are on, so the axles
// turn freely of each other and the brakes' own control has each wheel to itself (VW's self-study programme 206 on the
// first Haldex generation gives "braking: open" among the clutch's states). `taper`: the clamp fades with road speed.
// `decouple` (stage W1): the axle behind the coupling is cut off while nobody needs it, Audi's quattro ultra. A dog in one
// halfshaft of that axle (AwdAxle.decoupler) lets its differential turn idly, so with the coupling open too the propshaft
// and the crown wheel stand while both wheels roll. The two go out and in one after the other:
//   joined ─ neither throttle nor slip for holdS ─→ opening: the coupling lets go; once it holds nothing, the dog comes out
//   apart ─ throttle or slip ─→ syncing: the coupling holds syncNm and brings the shaft up; the dog goes in as its halves
//   turn alike (DECOUPLER_IN_SLIP, or they pass each other within a step), and only then does the coupling clamp for the drive.
// While the dog is out the coupling's own slip is the whole speed of the driven shaft, so the control reads the slip there
// would be with the dog in, off the wheels: through the open differential the two wheels' mean is the crown wheel's speed
// less half the dog's slip.
// `letGo` (stage W3): the same thresholds on an axle with whole halfshafts. The coupling holds nothing while nobody needs the
// axle, and clamps as its control has it the moment somebody does; the shafts behind it turn with the wheels all along.
// Both rules remember a slippery road. Slip alone cannot say when to let go: with the axle in, nothing slips on ice either, so
// a control that asks only for the slip opens a second after it has cured it, lets the driven axle spin and grabs again, for
// ever. This one keeps what the driven axle could pass when it slipped, `grip`, and compares it with all the drive asks of
// both axles, which the engine's torque tells a real unit and which holds the hill and the rolling already:
//   slipping:            grip ← the driven shaft's torque
//   held, not slipping:  grip ← the most that shaft has carried since; on a dry stretch it rises by itself
//   let go:              only when |both shafts| < LET_GO_SHARE·grip through holdS, so the driven axle can pull alone; then
//                        the plates open over RELEASE_LAG_S, a slip on the way brings them back, and the road is forgotten.
// Until then the plates hold at least CLAMP_MARGIN·(both shafts − grip), what the driven axle has to leave to the other one.
// Audi describes its own the same way (technology portal, state of February 2016): activated once a wheel is within a
// threshold of its limit of grip, reactively only on a sudden change of the road, and with "generally sufficient time" for
// letting go; snow on a straight road at a steady speed may be driven on the front axle. VW keeps the Haldex plates closed on
// a slippery surface (SSP 206) and clamps them so that they do not slip going straight (SSP 333). No maker gives the figures.
// A drive mode (stage W10, drive-mode.ts) may keep the plates pre-clamped, close them harder for the throttle and call the
// axle needed sooner; `mode` is null on a car without modes. No DOM: the worklet may run it.

import { memberIndex, elementIndex } from '../core.ts';
import { DECOUPLED_DRAG_NM } from '../final-drive.ts';
import type { CouplingMode } from './drive-mode.ts';
import type { DrivetrainSolver } from '../solver.ts';
import type { DecoupleRule, LetGoRule, SpeedTaper } from '../spec.ts';

/** Slip between the front-driven shaft and the rear propshaft at which a slip-driven coupling reaches full capacity, rad/s [estimate]. @source drivetrains/coupling-thresholds */
export const COUPLING_FULL_SLIP = 5;
/** What of its capacity a coupling clamped from the throttle holds while the car is parked [estimate: "low contact pressure" in SSP 206]. @source drivetrains/coupling-thresholds */
export const PARKING_CLAMP = 0.05;
/** The car is being parked up to the first figure of each pair and not at all from the second [estimates]: road speed, m/s, and
 *  pedal, whose first one is the pedal below which a decoupled axle is let go (DECOUPLE_ESTIMATE). */
const PARKING_SPEED = [3, 6] as const;
/** @source drivetrains/coupling-thresholds */
const PARKING_PEDAL = [0.25, 0.4] as const;
/** Lead of the front axle at which the wheels count as turned, all the way: 14° at the road wheels [estimate]. @source drivetrains/coupling-thresholds */
const PARKING_LEAD = 0.03;
/** The brakes count as on above this share of the pedal, as the brake light's switch reads them [estimate]. @source drivetrains/coupling-thresholds */
export const BRAKE_ON = 0.02;
/** Opened by the brakes, a coupling with less than this share of its capacity left holds nothing: the piston is back [estimate]. @source drivetrains/coupling-thresholds */
const OPEN_SHARE = 1e-3;
/** The halfshaft's dog goes in with less slip than this between its halves, rad/s of the wheel [estimate: a small dog's teeth]. @source drivetrains/decouple-thresholds */
export const DECOUPLER_IN_SLIP = 2;
/** A slippery road is let go of once the whole drive is less than this share of what the driven axle has shown to hold [estimate]. @source drivetrains/coupling-memory */
export const LET_GO_SHARE = 0.8;
/** The driven shaft counts as spinning its tyres only while it carries more than this share of the whole drive [estimate: below the grip of ice on any hill a car climbs]. @source drivetrains/coupling-memory */
const SWING_SHARE = 0.1;
/** On such a road the plates hold this many times what has to cross them, so that they do not slip [estimate]. @source drivetrains/coupling-memory */
const CLAMP_MARGIN = 1.2;
/** The control reads the shafts' torques as means over this long, s: past the driveline's own swinging, some 3 Hz [estimate]. @source drivetrains/coupling-memory */
const TORQUE_MEAN_S = 0.3;
/** Lag of the plates as nobody needs the axle any more, s: letting go has time, unlike closing [estimate]. @source drivetrains/coupling-memory */
export const RELEASE_LAG_S = 0.2;
export { DECOUPLE_ESTIMATE, LET_GO_ESTIMATE } from '../decouple-estimates.ts';

export interface CouplingDef {
  maxNm: number;
  lagS: number;
  control: 'slip' | 'predictive';
  /** It lets go while the brake pedal is down. Absent: it does not. */
  openOnBrake?: boolean;
  /** Its clamp fades with road speed. Absent: it does not. */
  taper?: SpeedTaper;
  /** It cuts its axle off while nobody needs it, with the dog of CouplingIds.decoupler. Absent: the dog stays in. */
  decouple?: DecoupleRule;
  /** It holds nothing while nobody needs its axle, without a dog: never beside `decouple`. Absent: its control always has a say. */
  letGo?: LetGoRule;
}

/** What the control works on, as ids of the core (couplingIds in awd.ts). */
export interface CouplingIds {
  element: string;
  front: string;
  rear: string;
  /** The springs of the shaft to the axle driven directly and to the one behind the coupling; a rule to let that go reads them. */
  shafts?: { driven: string; hung: string; primary: 'front' | 'rear' };
  /** The cut halfshaft of the axle behind the coupling: its dog, the drag that stops the shaft, the pinion and the final drive's ratio. */
  decoupler?: { dog: string; drag: string; hung: 'front' | 'rear'; ratio: number };
}

/** Where the cut-off axle is on its way out and in. */
export const DECOUPLE_PHASES = ['joined', 'opening', 'apart', 'syncing'] as const;
export type DecouplePhase = (typeof DECOUPLE_PHASES)[number];

/** What somebody keeps the cut axle at, whatever the rule would do; null leaves it to the rule. */
export type AxleHold = 'apart' | 'joined' | null;

/** The share of the clamp a taper leaves at road speed v, m/s. */
export function taperShare(t: SpeedTaper, v: number): number {
  const x = (Math.abs(v) - t.fromMs) / (t.toMs - t.fromMs);
  return 1 + (t.share - 1) * Math.min(1, Math.max(0, x));
}

/** How much further than the rear axle the front one has to go with its wheels at this angle, rad, as a share. */
export const steerLead = (steerRad: number): number => 1 / Math.cos(steerRad) - 1;

const falling = (x: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (to - x) / (to - from)));

/** How far the car is being parked, 0–1: walking pace (m/s), light pedal, wheels turned (steerLead). @source drivetrains/haldex */
export const parkingShare = (speed: number, throttle: number, lead: number): number =>
  falling(Math.abs(speed), PARKING_SPEED) * falling(throttle, PARKING_PEDAL) * Math.min(1, lead / PARKING_LEAD);

/** The slip between the shafts, front less rear, rad/s, without the part the turn itself makes at the rear shaft's speed. */
export function couplingSlip(slip: number, rear: number, lead: number): number {
  const turn = lead * rear;
  return slip * turn <= 0 ? slip : Math.sign(slip) * Math.max(0, Math.abs(slip) - Math.abs(turn));
}

/**
 * What a coupling's control asks for, N·m: at this slip (couplingSlip, rad/s), throttle (0–1), share of parking
 * (parkingShare) and drive mode. A car being parked goes easy on its plates in every mode: the mode's pre-clamp yields as
 * the pedal's does.
 * @source drivetrains/haldex
 */
export function couplingTarget({ maxNm, control }: Pick<CouplingDef, 'maxNm' | 'control'>, slip: number, throttle: number, parking = 0, mode: CouplingMode | null = null): number {
  const fromSlip = maxNm * Math.min(1, Math.abs(slip) / COUPLING_FULL_SLIP);
  const eased = (share: number): number => maxNm * (share - parking * Math.max(0, share - PARKING_CLAMP));
  const kept = mode && mode.preloadNm > 0 ? eased(Math.min(1, mode.preloadNm / maxNm)) : 0;
  const ahead = control === 'predictive' ? eased(Math.min(1, Math.max(0, mode ? mode.gain * throttle : throttle))) : 0;
  return Math.max(fromSlip, ahead, kept);
}

/** @source drivetrains/haldex, drivetrains/decoupled-axle */
export class CouplingControl {
  readonly def: CouplingDef;
  /** The capacity the plates hold now, N·m. */
  capacity = 0;
  /** The drive mode's changes, set by whoever steps the control; they travel as the mode does (VehicleLoad). */
  mode: CouplingMode | null = null;
  /** What the control asked for at the last step, N·m: the capacity is on its way there. */
  aim = 0;
  private readonly element: number;
  private readonly front: number;
  private readonly rear: number;
  /** The cut halfshaft, on an axle that has one: element indices, the dog's two halves, the side the axle is on. */
  private readonly cut: { dog: number; drag: number; inner: number; outer: number; hung: 1 | -1; ratio: number } | null = null;
  phase: DecouplePhase = 'joined';
  /** A visitor's hand on the dog (AwdRig.setAxleHold). A command of a rig that is never handed over, so no snapshot has it. */
  hold: AxleHold = null;
  /** How long nobody has needed the axle, s. */
  private quietS = 0;
  /** The two shafts as spring indices, their mean torques, N·m, and the most the driven one held on a slippery road, −1 on any other. */
  private readonly shafts: { driven: number; hung: number; ahead: 1 | -1 } | null = null;
  private drivenNm = 0;
  private hungNm = 0;
  private grip = -1;
  /** How far the shaft lagged its wheels on the last step, rad/s: a change of its sign is the dog's halves passing each other. */
  private lastBehind = 0;

  /** On a solver whose core has the coupling of awd.ts between `front` and `rear` (member ids). */
  constructor(solver: DrivetrainSolver, def: CouplingDef, ids: CouplingIds) {
    if (!(def.maxNm > 0 && def.lagS > 0)) throw new Error('coupling: needs a positive capacity and lag');
    const t = def.taper;
    if (t && !(t.fromMs >= 0 && t.toMs > t.fromMs && t.share >= 0 && t.share <= 1)) throw new Error('coupling: a taper needs 0 ≤ fromMs < toMs and a share between 0 and 1');
    this.def = def;
    this.element = elementIndex(solver.core, ids.element);
    this.front = memberIndex(solver.core, ids.front);
    this.rear = memberIndex(solver.core, ids.rear);
    const rule = def.decouple;
    if (rule && !ids.decoupler) throw new Error('coupling: a decoupling rule needs a dog on a halfshaft of the axle behind it');
    if (rule && !(rule.throttle >= 0 && rule.throttle < 1 && rule.slip > 0 && rule.holdS > 0 && rule.syncNm > 0 && rule.syncNm <= def.maxNm)) {
      throw new Error('coupling: a decoupling rule needs a throttle from 0 to 1, a positive slip and hold, and a synchronising torque within the capacity');
    }
    const idle = def.letGo;
    if (idle && (rule || ids.decoupler)) throw new Error('coupling: letting go is for an axle on whole halfshafts, decoupling for a cut one');
    if (idle && !(idle.throttle >= 0 && idle.throttle < 1 && idle.slip > 0 && idle.holdS > 0)) throw new Error('coupling: a rule to let go needs a throttle from 0 to 1, a positive slip and hold');
    if (rule || idle) {
      const at = (id: string | undefined): number => solver.core.springs.ids.indexOf(id ?? '');
      this.shafts = { driven: at(ids.shafts?.driven), hung: at(ids.shafts?.hung), ahead: ids.shafts?.primary === 'rear' ? -1 : 1 };
      if (this.shafts.driven < 0 || this.shafts.hung < 0) throw new Error('coupling: a rule to let the axle go needs the shafts to both axles');
    }
    if (ids.decoupler) {
      const { dog, drag, hung, ratio } = ids.decoupler;
      const E = solver.core.elements;
      const e = elementIndex(solver.core, dog);
      this.cut = { dog: e, drag: elementIndex(solver.core, drag), inner: E.a[e]!, outer: E.b[e]!, hung: hung === 'rear' ? 1 : -1, ratio };
    }
  }

  /** Whether the axle behind the coupling has a cut halfshaft, whatever the control does with it. */
  get cuts(): boolean {
    return this.cut !== null;
  }

  /** Whether the dog is out: the axle behind the coupling is cut off. */
  get apart(): boolean {
    return this.phase === 'apart' || this.phase === 'syncing';
  }

  /**
   * Moves the capacity toward the target over a step of h seconds and writes it as the coupling's command. `brake` is
   * the brake pedal, 0–1, which only a coupling with openOnBrake reads, `speed` the road speed, m/s, and `steerRad` the
   * front wheels' angle, 0 for a car that only goes straight.
   */
  step(solver: DrivetrainSolver, h: number, throttle = 0, brake = 0, speed = 0, steerRad = 0): void {
    let rear = solver.memberSpeed(this.rear);
    let slip = solver.memberSpeed(this.front) - rear;
    const { taper, openOnBrake, maxNm, lagS } = this.def;
    const open = openOnBrake === true && brake > BRAKE_ON;
    const { cut } = this;
    let behind = 0;
    if (cut) {
      // How far the shaft behind the coupling lags its own wheels, at the shaft: with the dog in, nothing.
      behind = (-cut.ratio * (solver.memberSpeed(cut.inner) - solver.memberSpeed(cut.outer))) / 2;
      slip -= cut.hung * behind;
      if (cut.hung === 1) rear += behind;
    }
    const lead = steerLead(steerRad);
    slip = couplingSlip(slip, rear, lead);
    let target = open ? 0 : couplingTarget(this.def, slip, throttle, parkingShare(speed, throttle, lead), this.mode);
    const rule = this.def.decouple ?? this.def.letGo;
    if (rule) {
      const { driven, ahead } = this.shafts!;
      // A shaft that runs ahead with next to no torque swings on its springs; a tyre that spins passes what the road gives.
      const spins = this.slips(rule, slip, solver.memberSpeed(this.front)) && Math.sign(slip) * ahead * solver.springTorque(driven) > SWING_SHARE * this.pullNm;
      this.feelRoad(solver, h, spins, brake > BRAKE_ON);
      if (this.grip >= 0 && !open) target = Math.max(target, Math.min(maxNm, CLAMP_MARGIN * (this.pullNm - this.grip)));
    }
    if (taper) target *= taperShare(taper, speed);
    if (cut) {
      target = this.decouple(solver, h, slip, behind, throttle, open, target);
      this.lastBehind = behind;
    } else if (this.def.letGo) {
      const wanted = !open && (this.wanted(this.def.letGo, slip, solver.memberSpeed(this.front), throttle) || (!this.lettingGo && this.leansOn));
      this.quietS = wanted ? 0 : this.quietS + h;
      if (this.lettingGo) target = 0;
    }
    this.aim = target;
    const releasing = !open && (this.phase === 'opening' || this.lettingGo);
    this.capacity = target + (this.capacity - target) * Math.exp(-h / (releasing ? RELEASE_LAG_S : lagS));
    // The lag alone would leave a trace of clamp for ever, and any command above zero can hold the plates.
    if ((open || this.phase === 'opening' || this.phase === 'apart' || this.lettingGo) && this.capacity < OPEN_SHARE * maxNm) this.capacity = 0;
    if (this.capacity === 0 && !open) this.grip = -1;
    solver.command[this.element] = this.capacity;
    if (cut) {
      solver.command[cut.dog] = this.apart ? 0 : 1;
      solver.command[cut.drag] = this.apart ? DECOUPLED_DRAG_NM : 0;
    }
  }

  /** Whether the coupling holds its plates open because nobody needs the axle (`letGo`). */
  get lettingGo(): boolean {
    return !!this.def.letGo && this.quietS >= this.def.letGo.holdS;
  }

  /** All the drive passes to both axles, N·m at the speed the coupling's halves share. */
  private get pullNm(): number {
    return Math.abs(this.drivenNm + this.hungNm);
  }

  /** Whether the driven axle, on the road it slipped on, could not pull alone with something to spare. */
  private get leansOn(): boolean {
    return this.grip >= 0 && this.pullNm > LET_GO_SHARE * this.grip;
  }

  /**
   * What the step tells of the road: the shafts' mean torques, and what the driven axle holds where it spins under its own
   * torque or has done so. Against the brakes a shaft carries more than the road gives, which proves nothing.
   */
  private feelRoad(solver: DrivetrainSolver, h: number, spins: boolean, braked: boolean): void {
    const { driven, hung } = this.shafts!;
    const share = 1 - Math.exp(-h / TORQUE_MEAN_S);
    const now = solver.springTorque(driven);
    // The first slip on a road starts the mean afresh: what the shaft carried before it, against a hill hold for one, was not the road's.
    this.drivenNm = spins && this.grip < 0 ? now : this.drivenNm + share * (now - this.drivenNm);
    this.hungNm += share * (solver.springTorque(hung) - this.hungNm);
    const held = Math.abs(this.drivenNm);
    if (spins) this.grip = held;
    else if (this.grip >= 0 && !braked) this.grip = Math.max(this.grip, held);
  }

  /**
   * The road under the car is another one, so what the driven axle held on the last one says nothing. A real unit reads that
   * off the ESP's estimate of the road, which this model has not: whoever changes the ground tells it (AwdRig.setGround, a load's 'road' command).
   */
  forgetRoad(): void {
    this.grip = -1;
  }

  /** Whether the slip is past the rule's threshold, against the driven shaft's speed. */
  private slips(rule: LetGoRule, slip: number, driven: number): boolean {
    return Math.abs(slip) > (this.mode ? this.mode.wake : 1) * Math.max(COUPLING_FULL_SLIP, rule.slip * Math.abs(driven));
  }

  /** Whether the pedal or the slip, against the driven shaft's speed, asks for the axle behind the coupling. */
  private wanted(rule: LetGoRule, slip: number, driven: number, throttle: number): boolean {
    const { mode } = this;
    if (mode && mode.preloadNm > 0) return true;
    const wake = mode ? mode.wake : 1;
    return throttle > wake * rule.throttle || this.slips(rule, slip, driven);
  }

  /**
   * The way out and in (DecouplePhase) over a step: takes the capacity the coupling's own rule asks for and returns the one
   * the phase allows. `slip` is the coupling's with the dog in, front less rear, and `behind` the shaft's lag on its wheels.
   */
  private decouple(solver: DrivetrainSolver, h: number, slip: number, behind: number, throttle: number, open: boolean, target: number): number {
    const rule = this.def.decouple;
    if (!rule) return target;
    const { cut, front, rear } = this;
    const { hung } = cut!;
    const driven = solver.memberSpeed(hung === 1 ? front : rear);
    const { hold } = this;
    const wanted = hold ? hold === 'joined' : !open && this.wanted(rule, slip, driven, throttle);
    if (this.phase === 'joined') {
      this.quietS = wanted || (!open && this.leansOn) ? 0 : this.quietS + h;
      if (this.quietS < rule.holdS && hold !== 'apart') return target;
      this.phase = 'opening';
      return 0;
    }
    if (this.phase === 'opening') {
      if (wanted) return this.join(target);
      if (this.capacity === 0) this.phase = 'apart';
      return 0;
    }
    if (!wanted) {
      this.phase = 'apart';
      return 0;
    }
    // A strong pull takes the shaft through the dog's window within a step. Missed there, the plates' lag would carry it on
    // toward a spinning driven axle, and only the drag would bring it back.
    const passed = this.phase === 'syncing' && behind * this.lastBehind < 0;
    this.phase = 'syncing';
    if (passed || Math.abs((2 * behind) / cut!.ratio) < DECOUPLER_IN_SLIP) return this.join(target);
    // The coupling only pulls the shaft toward the driven one: past its wheels' speed it lets go, and the drag brings it back.
    const own = solver.memberSpeed(hung === 1 ? rear : front);
    return (driven - own) * behind > 0 ? rule.syncNm : 0;
  }

  private join(target: number): number {
    this.phase = 'joined';
    this.quietS = 0;
    return target;
  }

  /** Numbers a snapshot takes besides `capacity`, which its reader keeps (DrivelineControl): none without a rule to let go or a cut halfshaft. */
  snapshotSize(): number {
    return (this.cut ? 3 : this.def.letGo ? 1 : 0) + (this.shafts ? 3 : 0);
  }

  snapshot(out: Float64Array, o: number): void {
    if (this.shafts) {
      out[o++] = this.drivenNm;
      out[o++] = this.hungNm;
      out[o++] = this.grip;
    }
    if (this.def.letGo) out[o] = this.quietS;
    if (!this.cut) return;
    out[o] = DECOUPLE_PHASES.indexOf(this.phase);
    out[o + 1] = this.quietS;
    out[o + 2] = this.lastBehind;
  }

  restore(from: Float64Array, o: number): void {
    if (this.shafts) {
      this.drivenNm = from[o++]!;
      this.hungNm = from[o++]!;
      this.grip = from[o++]!;
    }
    if (this.def.letGo) this.quietS = from[o]!;
    if (!this.cut) return;
    this.phase = DECOUPLE_PHASES[from[o]!] ?? 'joined';
    this.quietS = from[o + 1]!;
    this.lastBehind = from[o + 2]!;
  }
}
