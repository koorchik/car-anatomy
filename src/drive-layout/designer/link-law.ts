// What a drive can hand to each axle, in one form for every kind of link (stage V9a): the bounds the drivetrain
// designer's quasi-static launch and its climb on ice share, with the forces already at the tyres.
//
//   lo·T − e ≤ F_front ≤ hi·T + e,   F_front ≤ capFront,   F_rear ≤ capRear,   F_front + F_rear = T
//
// One driven axle has lo = hi = 1 or 0. Open centre gears hold lo = hi = s_f, and a self-locking device on them opens the
// range by k⁺ and k⁻; preload, a viscous coupling and a set clutch move a torque of their own, e. A locked centre and a
// closed dog leave the split to the tyres (0 to 1). A coupling also does, up to its capacity, which caps its axle; two
// clutches in place of a differential cap theirs and leave the other axle no less than its share of the drive.
//
// The most a car can pull follows at once: T ≤ F_f + F_r at the caps, lo·T − e ≤ capFront, (1 − hi)·T − e ≤ capRear.
// No DOM, no text.

import { Newtons } from '../../shared/units.ts';

export interface LinkLaw {
  /** The front axle's share of the drive: the least and the most the link lets it have. */
  lo: number;
  hi: number;
  /** Force the link moves to either axle whatever the drive, N at the tyres. */
  extraN: Newtons;
  /** The most the link's clutch passes to each axle, N at the tyres; infinite for an axle driven through gears. */
  capFrontN: Newtons;
  capRearN: Newtons;
}

export const ONE_AXLE: Readonly<Record<'front' | 'rear', LinkLaw>> = {
  front: { lo: 1, hi: 1, extraN: Newtons(0), capFrontN: Newtons(Number.POSITIVE_INFINITY), capRearN: Newtons(0) },
  rear: { lo: 0, hi: 0, extraN: Newtons(0), capFrontN: Newtons(0), capRearN: Newtons(Number.POSITIVE_INFINITY) },
};

/** The most force the drive can put down when the tyres of the axles hold this much, N. */
export function mostThrustN(law: LinkLaw, holdFrontN: Newtons, holdRearN: Newtons): Newtons {
  const front = Math.min(holdFrontN, law.capFrontN);
  const rear = Math.min(holdRearN, law.capRearN);
  const byFront = law.lo > 0 ? (front + law.extraN) / law.lo : Number.POSITIVE_INFINITY;
  const byRear = law.hi < 1 ? (rear + law.extraN) / (1 - law.hi) : Number.POSITIVE_INFINITY;
  return Newtons(Math.max(0, Math.min(front + rear, byFront, byRear)));
}

/**
 * The front axle's part of a drive of `totalN`, N. The gears and the tyres settle it nearest to `evenShare`, the share at
 * which both axles use their grip alike, that the link allows.
 */
export function frontForceN(law: LinkLaw, totalN: Newtons, holdFrontN: Newtons, holdRearN: Newtons, evenShare: number): Newtons {
  const front = Math.min(holdFrontN, law.capFrontN);
  const rear = Math.min(holdRearN, law.capRearN);
  const least = Math.max(0, law.lo * totalN - law.extraN, totalN - rear);
  const most = Math.min(totalN, law.hi * totalN + law.extraN, front);
  return Newtons(Math.min(most, Math.max(least, evenShare * totalN)));
}
