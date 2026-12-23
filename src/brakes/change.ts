// Changes to a car's brakes that need no design of their own: another working of the discs' faces, discs without
// channels, other pads, another fluid. The scenes that try them out and the workers build the changed spec here, from
// the car's record and plain data. The designer (stage B8a) has parameters with limits instead. No DOM, no t().

import type { BrakeFluid, BrakeSpec, DiscBrake, DiscFace, PadCompound, WheelBrake } from './spec.ts';
import { VANE_IRON } from './thermal.ts';
import type { M } from './units.ts';

export interface BrakeChange {
  /**
   * Every vented disc cast in one piece: the iron of its cheeks and vanes without the channels between them, so that
   * nothing differs but the air.
   */
  solid?: boolean;
  /** Of every disc, as `pad`; a drum has neither. */
  face?: DiscFace;
  pad?: PadCompound;
  fluid?: BrakeFluid;
}

/** The disc of the same mass, diameters and faces without channels. */
export function solidDisc(disc: DiscBrake): DiscBrake {
  if (disc.vanes === 0) return disc;
  const thickness = 2 * disc.cheekM + VANE_IRON * (disc.thicknessM - 2 * disc.cheekM);
  return { ...disc, vanes: 0, thicknessM: thickness as M, cheekM: (thickness / 2) as M };
}

function changed(brake: WheelBrake, { solid = false, face, pad }: BrakeChange): WheelBrake {
  if (brake.kind !== 'disc') return brake;
  const disc = solid ? solidDisc(brake) : brake;
  return { ...disc, face: face ?? disc.face, pad: pad ?? disc.pad };
}

/** The brakes with the change on them; the same object without one. */
export function changedBrakes(spec: BrakeSpec, change?: BrakeChange): BrakeSpec {
  if (!change) return spec;
  return { ...spec, front: changed(spec.front, change), rear: changed(spec.rear, change), fluid: change.fluid ?? spec.fluid };
}
