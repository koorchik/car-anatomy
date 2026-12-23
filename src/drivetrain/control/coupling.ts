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
// Two rules a car's data may add (stage V2a). `openOnBrake`: the coupling lets go while the brakes are on, so the axles
// turn freely of each other and the brakes' own control has each wheel to itself (VW's self-study programme 206 on the
// first Haldex generation gives "braking: open" among the clutch's states). `taper`: the clamp fades with road speed.
// No DOM: the worklet may run it.

import { memberIndex, elementIndex } from '../core.ts';
import type { DrivetrainSolver } from '../solver.ts';
import type { SpeedTaper } from '../spec.ts';

/** Slip between the front-driven shaft and the rear propshaft at which a slip-driven coupling reaches full capacity, rad/s [estimate]. */
export const COUPLING_FULL_SLIP = 5;
/** The brakes count as on above this share of the pedal, as the brake light's switch reads them [estimate]. */
export const BRAKE_ON = 0.02;
/** Opened by the brakes, a coupling with less than this share of its capacity left holds nothing: the piston is back [estimate]. */
const OPEN_SHARE = 1e-3;

export interface CouplingDef {
  maxNm: number;
  lagS: number;
  control: 'slip' | 'predictive';
  /** It lets go while the brake pedal is down. Absent: it does not. */
  openOnBrake?: boolean;
  /** Its clamp fades with road speed. Absent: it does not. */
  taper?: SpeedTaper;
}

/** The share of the clamp a taper leaves at road speed v, m/s. */
export function taperShare(t: SpeedTaper, v: number): number {
  const x = (Math.abs(v) - t.fromMs) / (t.toMs - t.fromMs);
  return 1 + (t.share - 1) * Math.min(1, Math.max(0, x));
}

export class CouplingControl {
  readonly def: CouplingDef;
  /** The capacity the plates hold now, N·m. */
  capacity = 0;
  /** What the control asked for at the last step, N·m: the capacity is on its way there. */
  aim = 0;
  private readonly element: number;
  private readonly front: number;
  private readonly rear: number;

  /** On a solver whose core has the coupling of awd.ts between `front` and `rear` (member ids). */
  constructor(solver: DrivetrainSolver, def: CouplingDef, ids: { element: string; front: string; rear: string }) {
    if (!(def.maxNm > 0 && def.lagS > 0)) throw new Error('coupling: needs a positive capacity and lag');
    const t = def.taper;
    if (t && !(t.fromMs >= 0 && t.toMs > t.fromMs && t.share >= 0 && t.share <= 1)) throw new Error('coupling: a taper needs 0 ≤ fromMs < toMs and a share between 0 and 1');
    this.def = def;
    this.element = elementIndex(solver.core, ids.element);
    this.front = memberIndex(solver.core, ids.front);
    this.rear = memberIndex(solver.core, ids.rear);
  }

  /** What the control asks for at this slip (rad/s) and throttle (0–1), N·m. */
  target(slip: number, throttle: number): number {
    const fromSlip = this.def.maxNm * Math.min(1, Math.abs(slip) / COUPLING_FULL_SLIP);
    const ahead = this.def.control === 'predictive' ? this.def.maxNm * Math.min(1, Math.max(0, throttle)) : 0;
    return Math.max(fromSlip, ahead);
  }

  /**
   * Moves the capacity toward the target over a step of h seconds and writes it as the coupling's command. `brake` is
   * the brake pedal, 0–1, and `speed` the road speed, m/s: only a coupling with openOnBrake or a taper reads them.
   */
  step(solver: DrivetrainSolver, h: number, throttle = 0, brake = 0, speed = 0): void {
    const slip = solver.memberSpeed(this.front) - solver.memberSpeed(this.rear);
    const { taper, openOnBrake, maxNm, lagS } = this.def;
    const open = openOnBrake === true && brake > BRAKE_ON;
    let target = open ? 0 : this.target(slip, throttle);
    if (taper) target *= taperShare(taper, speed);
    this.aim = target;
    this.capacity = target + (this.capacity - target) * Math.exp(-h / lagS);
    // The lag alone would leave a trace of clamp for ever, and any command above zero can hold the plates.
    if (open && this.capacity < OPEN_SHARE * maxNm) this.capacity = 0;
    solver.command[this.element] = this.capacity;
  }
}
