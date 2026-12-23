// The tyres and the road of the brakes' scenes, from the shared model alone: the μ of the tyre's choice (TYRE_MU) times
// the surface's share of it (SURFACE_MU), and what a locked wheel slides with, read off the same tyre's Magic Formula at
// a slip of one, with what it ploughs up on gravel (SURFACE_PLOUGH). The section has no friction of its own.
//
// On gravel the force goes on growing with the slip up to the locked wheel, so there is no peak to fall from: a wheel
// locks when its brake outdoes what the locked one holds, and mu and slideMu are one number.

import type { CarBody } from '../vehicle/car.ts';
import { SURFACE_MU, SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import { longitudinalPeakN, mfForces, newMfForces, tyreFor } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { TyreGrip } from './balance.ts';

export function tyreGrip(car: CarBody, tyreId: TyreId, surface: SurfaceId): TyreGrip {
  const { set, mu, wheelLoadN } = tyreFor(car, tyreId);
  const share = SURFACE_MU[surface];
  const locked = newMfForces();
  mfForces(set, 'left', -1, 0, 0, wheelLoadN, share, locked, 0);
  const slideMu = (mu * share * Math.abs(locked.fx)) / longitudinalPeakN(set, wheelLoadN, 0, share) + SURFACE_PLOUGH[surface];
  return { mu: Math.max(mu * share, slideMu), slideMu };
}
