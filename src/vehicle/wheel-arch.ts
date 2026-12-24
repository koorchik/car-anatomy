// On its own, so the drawn body does not bring the solvers of the suspension with it.

import { Metres } from '../shared/units.ts';

/** Room left between the wheel's sweep and the arch or the well's inner wall, m: typical. @source vehicle/wheel-arch */
export const ARCH_CLEARANCE_M = Metres(0.03);
