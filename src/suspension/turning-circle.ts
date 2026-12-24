// The circle a car turns in with both front wheels at a given steer (suspensions plan, stage 13). Rigid geometry fixes it
// only when the two wheels agree: with full Ackermann their axes meet the rear axle's line at one point, the turn
// centre. Any other arms leave them pointing at two centres, and the car finds its own between them: at walking pace
// nothing pushes it outward, so the side forces of the two scrubbing front tyres have to cancel each other's moment
// about the rear axle. Each wheel's slip is the angle between its heading and its path round the common centre; the
// tyres are taken alike and in their linear range, so the force is in proportion to the slip, and the force of a wheel
// steered by δ at y from the centre line turns the car on the lever L·cos δ + y·sin δ. The turn centre stays on the rear
// axle's line (the rear tyres' own slip, which would widen the circle of parallel wheels by 1–3 %, is left out).
//
// The wheel that points in too far therefore cannot shrink the circle on its own: 2L/sin δ of the outer wheel, which this
// module replaced, gave a car on anti-Ackermann arms a circle a quarter too small.
//
// A maker's circle is either the radius the outer front tyre's middle runs on (最小回転半径 of the Japanese sheets) or the
// diameter between kerbs, to the outer edge of that tyre. The model gives the first. No text, no DOM.

import { Metres, Radians } from '../shared/units.ts';
import type { CornerSteering, SteerSample } from './steering.ts';

/** A published turning circle, as ChassisCar.turning has it. */
export interface PublishedTurning {
  kind: 'radius' | 'kerb-diameter';
  m: Metres;
}

/**
 * The turn centre's distance to the left of the car's centre line, m, for wheels steered `left` and `right` (rad,
 * positive left, a left turn) at `halfTrackM` either side of it, `wheelbaseM` ahead of the rear axle.
 * @source suspension/turning-circle
 */
export function turnCentreY(left: Radians, right: Radians, wheelbaseM: Metres, halfTrackM: Metres): Metres {
  if (!(Math.max(left, right) > 1e-6 && Math.min(left, right) > -1e-6)) return Metres(Infinity);
  const L = wheelbaseM;
  const h = halfTrackM;
  const leverL = L * Math.cos(left) + h * Math.sin(left);
  const leverR = L * Math.cos(right) - h * Math.sin(right);
  // Positive when the wheels point further in than their paths: the car then tightens its turn.
  const moment = (y: number): number => (left - Math.atan2(L, y - h)) * leverL + (right - Math.atan2(L, y + h)) * leverR;
  // Each wheel's own centre; the common one is between them.
  const own = [L / Math.tan(left) + h, L / Math.tan(right) - h];
  let lo = Math.min(own[0]!, own[1]!);
  let hi = Math.max(own[0]!, own[1]!);
  if (!Number.isFinite(hi) || hi > 1e6) hi = 1e6;
  for (let i = 0; i < 80 && hi - lo > 1e-9 * hi; i++) {
    const mid = (lo + hi) / 2;
    if (moment(mid) > 0) hi = mid;
    else lo = mid;
  }
  return Metres((lo + hi) / 2);
}

/** Diameter of the circle the middle of the outer front tyre runs on, m. @source suspension/turning-circle */
export function turningCircleM(left: Radians, right: Radians, wheelbaseM: Metres, halfTrackM: Metres): Metres {
  return Metres(2 * Math.hypot(wheelbaseM, turnCentreY(left, right, wheelbaseM, halfTrackM) + halfTrackM));
}

/** The common turn centre of a car with its front wheels at `left` and `right` (rad, positive left) and the radii the two
 *  front contact patches run on round it, m: y to the left of the centre line. Null while the car runs straight or the
 *  wheels point opposite ways. */
export function carTurn(left: Radians, right: Radians, wheelbaseM: Metres, halfTrackM: Metres): { y: Metres; leftR: Metres; rightR: Metres } | null {
  // A right turn is a left one in the mirror.
  const toLeft = left + right > 0;
  const y = toLeft ? turnCentreY(left, right, wheelbaseM, halfTrackM) : -turnCentreY(Radians(-right), Radians(-left), wheelbaseM, halfTrackM);
  if (!Number.isFinite(y)) return null;
  return { y: Metres(y), leftR: Metres(Math.hypot(wheelbaseM, y - halfTrackM)), rightR: Metres(Math.hypot(wheelbaseM, y + halfTrackM)) };
}

/** A published turning circle as the diameter the middle of the outer front tyre runs on, m: a kerb-to-kerb circle
 *  reaches half a tyre width further out on each side. @source suspension/turning-circle */
export const middleDiameterM = (turning: PublishedTurning, tyreWidthM: Metres): Metres =>
  Metres(turning.kind === 'radius' ? 2 * turning.m : turning.m - tyreWidthM);

/** Largest rack travel looked at, m. @source suspension/numerics */
const MAX_TRAVEL_M = 0.12;

/**
 * Both wheels of an independent front axle at the rack travel (toward a left turn) that turns the car in `diameterM`:
 * the lock a published circle asks of this linkage. Throws when the linkage cannot turn it so tight.
 * @source suspension/turning-circle
 */
export function lockForCircle(steering: CornerSteering, diameterM: Metres, wheelbaseM: Metres, halfTrackM: Metres): SteerSample {
  const circle = (s: SteerSample): number => turningCircleM(s.left, s.right, wheelbaseM, halfTrackM);
  let lo = 0;
  let hi = 0;
  let at: SteerSample;
  do {
    lo = hi;
    hi += 0.01;
    if (hi > MAX_TRAVEL_M) throw new Error(`The steering does not turn the car in ${diameterM.toFixed(1)} m`);
    at = steering.at(hi);
  } while (circle(at) > diameterM);
  for (let i = 0; i < 40 && hi - lo > 1e-10; i++) {
    const mid = (lo + hi) / 2;
    const s = steering.at(mid);
    if (circle(s) > diameterM) lo = mid;
    else {
      hi = mid;
      at = s;
    }
  }
  return at;
}
