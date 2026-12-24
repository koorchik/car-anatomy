// Where a tyre brakes best, how fast a foot gets there and how much of it an anti-lock holds. Apart from the run of
// braking in a turn (brake-turn.ts), which brings the whole car on its suspension: the anti-lock of a car being driven
// asks only for this, and so does the quick estimate of a stop (evaluate-chassis.ts).

import { Gravities, Newtons, Seconds, SlipRatio, type Radians } from '../shared/units.ts';
import { mfEval, newMfForces, type Tyre } from '../vehicle/tyre.ts';

/** How long the brakes take to come on. @source suspension/brake-turn */
export const BRAKE_RAMP_S = Seconds(0.2);
/** What a foot that means to stop asks of the brakes in the end: more than road tyres hold. @source suspension/brake-turn */
export const BRAKE_ASKED_G = Gravities(1.5);
/** The part of what the four tyres have at their loads that an anti-lock takes from them on a dry road: the front wheels
 *  work at 0.93–1.00 of their peak, and the rear ones, which the unit keeps behind them, at 0.73–0.98. An estimate, the
 *  mean of the stops of the brakes section (src/brakes/abs.ts) of six cars on three types of tyres, which one of them
 *  gives 0.91–0.99 (scripts/limit-table.ts prints it: a change of the anti-lock moves it).
 *  @source suspension/anti-lock-holds */
export const ANTI_LOCK_HOLDS = 0.97;

/** A tyre's peak braking force at load `fz` on a surface with this share of dry friction, and its slip there, by a scan
 *  of its Magic Formula. The slip stiffness does not depend on the road, so the peak moves in with the friction, and the
 *  scan with it. @source suspension/brake-turn */
export function brakingPeak(tyre: Tyre, fz: Newtons, surfaceMu = 1): { slip: SlipRatio; forceN: Newtons } {
  const o = newMfForces();
  let best = 0;
  let at = 0.1 * surfaceMu;
  for (let k = 0.01; k <= 0.4; k += 0.005) {
    mfEval(tyre.set, (-k * surfaceMu) as SlipRatio, 0 as Radians, 0 as Radians, fz, surfaceMu, o);
    if (-o.fx > best) {
      best = -o.fx;
      at = k * surfaceMu;
    }
  }
  return { slip: SlipRatio(at), forceN: Newtons(best) };
}

/** The slip of a tyre's peak force along the road at load `fz`, on a surface with this share of dry friction. */
export const peakSlip = (tyre: Tyre, fz: Newtons, surfaceMu = 1): SlipRatio => brakingPeak(tyre, fz, surfaceMu).slip;
