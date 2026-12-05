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
// No DOM: the worklet may run it.

import { memberIndex, elementIndex } from '../core.ts';
import type { DrivetrainSolver } from '../solver.ts';

/** Slip between the front-driven shaft and the rear propshaft at which a slip-driven coupling reaches full capacity, rad/s [estimate]. */
export const COUPLING_FULL_SLIP = 5;

export interface CouplingDef {
  maxNm: number;
  lagS: number;
  control: 'slip' | 'predictive';
}

export class CouplingControl {
  readonly def: CouplingDef;
  /** The capacity the plates hold now, N·m. */
  capacity = 0;
  private readonly element: number;
  private readonly front: number;
  private readonly rear: number;

  /** On a solver whose core has the coupling of awd.ts between `front` and `rear` (member ids). */
  constructor(solver: DrivetrainSolver, def: CouplingDef, ids: { element: string; front: string; rear: string }) {
    if (!(def.maxNm > 0 && def.lagS > 0)) throw new Error('coupling: needs a positive capacity and lag');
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

  /** Moves the capacity toward the target over a step of h seconds and writes it as the coupling's command. */
  step(solver: DrivetrainSolver, h: number, throttle = 0): void {
    const slip = solver.memberSpeed(this.front) - solver.memberSpeed(this.rear);
    const target = this.target(slip, throttle);
    this.capacity = target + (this.capacity - target) * Math.exp(-h / this.def.lagS);
    solver.command[this.element] = this.capacity;
  }
}
