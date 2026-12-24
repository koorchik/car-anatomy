// Where a vectoring axle can push the outer wheel ahead, by the kinematics of the turn alone (stage V1c; research §11,
// items 1 and 2). R is the radius of the turn at the middle of the rear axle, m; no tyre slips.
//
// Twin clutch: its housing is driven from the front axle, whose middle goes round √(R² + L²), and turns (1 + o) times as
// fast as that. The outer rear wheel goes round R + t/2. The clutch drives the wheel while the housing is the faster:
//   f(R) = (1 + o)·√(R² + L²) − R − t/2 > 0.
// f has two roots. Above the upper one the wheels' speeds are close and the overspeed is enough; below the lower one the
// front axle's path is so much longer than the rear's that it is enough again. Between them the outer wheel outruns the
// housing, and a closed clutch brakes it.
//
// Superposition: the stage turns q faster than the differential's case, and the case goes with the middle of its own
// axle, so the outer wheel is faster than it only by t/(2R): the stage drives it at every R > t/(2q).
//
// Tyres change the picture: front tyres that pull turn faster than their road, which is so much more overspeed, and the
// interval shrinks from both ends (withFrontSlip).

import { Metres } from '../shared/units.ts';

export interface TwinClutchGeometry {
  /** How much faster than the front axle the clutches' housing turns, as a share (0.018 is 1.8 %). */
  overspeed: number;
  /** Track of the axle with the clutches, m. */
  trackM: Metres;
  wheelbaseM: Metres;
}

/** Radii between which the outer clutch brakes its wheel, m; `to` is infinite when the housing has no overspeed. */
export interface NoDriveInterval {
  from: Metres;
  to: Metres;
}

/** f(R), m: positive where the outer clutch drives its wheel, negative where it brakes it. */
export const twinClutchMargin = (g: TwinClutchGeometry, radiusM: Metres): Metres => Metres((1 + g.overspeed) * Math.hypot(radiusM, g.wheelbaseM) - radiusM - g.trackM / 2);

/**
 * Both roots of f(R), as the interval of radii at which the outer clutch cannot drive its wheel; null when it always can
 * (enough overspeed). Squared, f = 0 is (k² − 1)·R² − t·R + k²·L² − t²/4 = 0 with k = 1 + o, both of whose roots are
 * f's own, since R + t/2 > 0 at each.
 * @source drivetrains/twin-clutch
 */
export function twinClutchNoDrive(g: TwinClutchGeometry): NoDriveInterval | null {
  const { overspeed: o, trackM: t, wheelbaseM: L } = g;
  if (!(o >= 0 && t > 0 && L > t / 2)) throw new Error('vectoring limits: need an overspeed of 0 or more and a wheelbase over half the track');
  const a = o * (2 + o);
  const c = ((1 + o) * L) ** 2 - (t / 2) ** 2;
  const disc = t * t - 4 * a * c;
  if (disc <= 0) return null;
  // The lower root in the form that keeps its digits as a → 0, where the upper one goes to infinity.
  const q = (t + Math.sqrt(disc)) / 2;
  return { from: Metres(c / q), to: Metres(a > 0 ? q / a : Number.POSITIVE_INFINITY) };
}

/** The same axle with the front tyres pulling at a longitudinal slip κ (0.01 is 1 %): their slip is overspeed too. */
export const withFrontSlip = (g: TwinClutchGeometry, slip: number): TwinClutchGeometry => ({ ...g, overspeed: (1 + g.overspeed) * (1 + slip) - 1 });

/** The tightest radius at which a superposition stage `ratio` faster than the case still drives the outer wheel, m: t/(2q). @source drivetrains/superposition */
export function superpositionMinRadius(ratio: number, trackM: Metres): Metres {
  if (!(ratio > 0 && trackM > 0)) throw new Error('vectoring limits: need a faster stage and a track');
  return Metres(trackM / (2 * ratio));
}
