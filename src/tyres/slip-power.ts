// The power a tyre slides away where only its forces are known, as on a quasi-static lap (docs/tyre-model.md).
// The brush form's friction (tyre.ts, brushForce) turned round: a tyre that uses the share u of its friction μ slides by
//
//   s = 3·μ/c·(1 − ∛(1 − u)),
//
// c its slip stiffness over the load (BRUSH_SLIP_STIFFNESS), the same along the road and across it. The patch slides
// against the force, so the power is F·v·s. A car whose slip is integrated has tyreSlip (tyre-slip.ts) instead.

import type { MetresPerS, Newtons, Watts } from '../shared/units.ts';
import { BRUSH_SLIP_STIFFNESS } from '../vehicle/tyre-data.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

/** Share of the patch that slides under a force that is `usage` of the most the tyre holds: 0 of a free wheel, 1 at the limit and past it. */
export const slidingShare = (usage: number): number => 1 - Math.cbrt(1 - Math.min(1, Math.max(0, usage)));

/** Slip, as a share of the speed, of a tyre whose force is `usage` of the most it holds, `mu` over its load; past 1 as at 1. */
export const slipAtUsage = (type: TyreId, mu: number, usage: number): number => ((3 * mu) / BRUSH_SLIP_STIFFNESS[type]) * slidingShare(usage);

/** What a wheel under `load` slides away at `v` while it gives `force`, `usage` of the most it can. */
export const slipPower = (type: TyreId, force: Newtons, usage: number, load: Newtons, v: MetresPerS): Watts =>
  (usage > 0 && load > 0 ? force * v * slipAtUsage(type, force / (usage * load), usage) : 0) as Watts;
