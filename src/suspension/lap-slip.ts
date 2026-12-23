// What a quasi-static lap slides away at each wheel, W: the forces the lap asks of the four wheels (lap-wheels.ts, both
// wheels of an axle at the same share of their peak) through the brush law of the slip (src/tyres/slip-power.ts). It is
// what warms and wears the tyres of a lap that integrates no slip. No DOM, no text.

import { MetresPerS, Newtons } from '../shared/units.ts';
import { slipPower } from '../tyres/slip-power.ts';
import type { LapTrace } from '../vehicle/lap.ts';
import { newWheelGrip, wheelGripAt, type WheelGrip } from './lap-wheels.ts';
import type { GripChassis } from './lap.ts';

const scratch = newWheelGrip();

/** The slip power of FL, FR, RL, RR at sample `i` of the trace, W, into `out`; `grip` gets the wheels' loads and forces. */
export function lapSlipPower(gc: GripChassis, trace: LapTrace, i: number, out: Float64Array, grip: WheelGrip = scratch): Float64Array {
  wheelGripAt(gc, trace, i, 'grip', grip);
  const v = trace.v[i]! as MetresPerS;
  for (let w = 0; w < 4; w++) {
    const force = Math.sqrt(grip.fx[w]! ** 2 + grip.fy[w]! ** 2) as Newtons;
    out[w] = slipPower(gc.tyres[w < 2 ? 0 : 1].id, force, grip.usage[w]!, grip.fz[w]! as Newtons, v);
  }
  return out;
}
