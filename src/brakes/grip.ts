// The tyres and the road of the brakes' scenes, from the shared model alone: the μ a whole car brakes at on the tyre's
// choice (TYRE_MU · BRAKING_OVER_CORNERING), times the surface's share of it (SURFACE_MU), and what a locked wheel slides
// with, read off the same tyre's Magic Formula at a slip of one. The section has no friction of its own, so the car that
// locks here is the one that stops in the other scenes and in the brake designer.

import type { CarBody } from '../vehicle/car.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../vehicle/tyre-data.ts';
import { longitudinalPeakN, mfForces, newMfForces, tyreFor } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { TyreGrip } from './balance.ts';

export function tyreGrip(car: CarBody, tyreId: TyreId, surface: SurfaceId): TyreGrip {
  const { set, wheelLoadN } = tyreFor(car, tyreId);
  const mu = TYRE_MU[tyreId] * BRAKING_OVER_CORNERING[tyreId];
  const share = SURFACE_MU[surface];
  const locked = newMfForces();
  mfForces(set, 'left', -1, 0, 0, wheelLoadN, share, locked, 0);
  return { mu: mu * share, slideMu: (mu * share * Math.abs(locked.fx)) / longitudinalPeakN(set, wheelLoadN, 0, share) };
}
