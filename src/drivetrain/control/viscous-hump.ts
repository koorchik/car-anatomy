// The hump of a viscous coupling (stage V1b; drivetrains research §6.3): plates in silicone fluid pass T = c·Δω, a
// damper (awd.ts, CENTRE_VISCOUS). Slip that lasts heats the sealed housing, the fluid swells and presses the plates
// together, and their friction adds to the shear until the coupling is near locked: the self-induced torque
// amplification of SAE 920611 and the patent US 5398793 (both known here from their abstracts alone). Locked, it makes
// no more heat, cools and lets go.
//
// One thermal state, the rise ϑ above the surroundings, heated by everything the coupling turns into heat:
//   C·ϑ' = T·Δω − C·ϑ/τ.
// When ϑ reaches `onK` the plates touch and hold up to `maxNm` (the friction element CENTRE_HUMP, whose command is its
// capacity); as ϑ falls their hold falls with it in proportion, to nothing at `offK`. Between the two the state depends
// on where it came from, so the touch is remembered. The falling damping of the hot fluid itself is left out.
// The figures (ViscousHumpDef) are estimates for every car: no maker publishes them. No DOM: the worklet may run it.

import type { DrivetrainSolver } from '../solver.ts';
import { elementIndex, memberIndex } from '../core.ts';
import type { ViscousHumpDef } from '../spec.ts';

/** @source drivetrains/viscous-coupling */
export class ViscousHumpControl {
  readonly nmPerRadS: number;
  readonly hump: ViscousHumpDef;
  /** Rise of the coupling above its surroundings, K. */
  riseK = 0;
  /** The plates touch: from onK until they have cooled to offK. */
  touching = false;
  private readonly element: number;
  private readonly front: number;
  private readonly rear: number;
  /** The element's heat counter at the last step, J: what it gained since is the plates' friction heat. */
  private lastJ: number;

  /** On a solver whose core has the damper and the hump element between `front` and `rear` (member ids). */
  constructor(solver: DrivetrainSolver, def: { nmPerRadS: number; hump: ViscousHumpDef }, ids: { element: string; front: string; rear: string }) {
    const { maxNm, onK, offK, heatJPerK, coolingS } = def.hump;
    if (!(def.nmPerRadS > 0 && maxNm > 0 && onK > offK && offK >= 0 && heatJPerK > 0 && coolingS > 0)) {
      throw new Error('viscous hump: needs a positive coefficient, capacity, heat capacity and cooling time, and to let go cooler than it touches');
    }
    this.nmPerRadS = def.nmPerRadS;
    this.hump = def.hump;
    this.element = elementIndex(solver.core, ids.element);
    this.front = memberIndex(solver.core, ids.front);
    this.rear = memberIndex(solver.core, ids.rear);
    this.lastJ = solver.energy[this.element]!;
  }

  /** What the touching plates hold now, N·m. */
  get capacity(): number {
    const { maxNm, onK, offK } = this.hump;
    return this.touching ? maxNm * Math.min(1, (this.riseK - offK) / (onK - offK)) : 0;
  }

  /** Heats and cools the coupling over a step of h seconds, before the solver's, and writes the plates' capacity as their command. */
  step(solver: DrivetrainSolver, h: number): void {
    const { onK, offK, heatJPerK, coolingS } = this.hump;
    const slip = solver.memberSpeed(this.front) - solver.memberSpeed(this.rear);
    const plates = solver.energy[this.element]!;
    const heat = this.nmPerRadS * slip * slip * h + plates - this.lastJ;
    this.lastJ = plates;
    this.riseK = this.riseK * Math.exp(-h / coolingS) + heat / heatJPerK;
    if (this.riseK >= onK) this.touching = true;
    else if (this.riseK <= offK) this.touching = false;
    solver.command[this.element] = this.capacity;
  }

  /** Numbers in a snapshot; the solver's own carries the element's command and heat counter. */
  snapshotSize(): number {
    return 3;
  }

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.riseK;
    out[o + 1] = this.touching ? 1 : 0;
    out[o + 2] = this.lastJ;
  }

  restore(from: Float64Array, o: number): void {
    this.riseK = from[o]!;
    this.touching = from[o + 1] === 1;
    this.lastJ = from[o + 2]!;
  }
}
