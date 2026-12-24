// The tyres and the road of the brakes' scenes, from the shared model alone: the μ of the tyre's choice (TYRE_MU), which
// is what a whole car holds on a skidpad, times what such a car holds more along the road (BRAKING_OVER_CORNERING), times
// the share the road leaves this type of tyre (roadShare), and what a locked wheel slides with, read off the same tyre's
// Magic Formula at a slip of one, with what it ploughs up on gravel (SURFACE_PLOUGH). The section has no friction of its own, and one
// friction for all its models: the stops on the free car brake on tyres raised by the same factor (src/vehicle/car-tyre.ts),
// and the heat runs take it from alongBrakes.
//
// On gravel the force goes on growing with the slip up to the locked wheel, so there is no peak to fall from: a wheel
// locks when its brake outdoes what the locked one holds, and mu and slideMu are one number.

import type { CarBody } from '../vehicle/car.ts';
import { SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import { longitudinalPeakN, mfForces, newMfForces, tyreFor, type Tyre } from '../vehicle/tyre.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../vehicle/tyre-data.ts';
import type { GripChassis } from '../suspension/lap.ts';
import { surfaceShare } from '../tyres/grip.ts';
import { REFERENCE } from '../tyres/types.ts';
import type { TyreGrip } from './balance.ts';

/**
 * What a road leaves a type of tyre of its own dry friction, as the wheel bus takes it: the type's figure on that road at
 * the temperature it was tested in (src/tyres/types.ts), so a winter tyre holds more on snow than a slick. A dry road
 * leaves all of it: every stop of the section starts on a warm tread.
 */
export const roadShare = (tyreId: TyreId, surface: SurfaceId): number => (surface === 'dry' ? 1 : surfaceShare(tyreId, surface, REFERENCE[surface]));

/** The same as a share of the dry friction of another tyre, `mounted`, which the car is modelled on (shodShare, src/tyres/shoes.ts). */
export const shareOnto = (mounted: TyreId, tyreId: TyreId, surface: SurfaceId): number => (roadShare(tyreId, surface) * TYRE_MU[tyreId]) / TYRE_MU[mounted];

export function tyreGrip(car: CarBody, tyreId: TyreId, surface: SurfaceId): TyreGrip {
  const { set, mu: skidpad, wheelLoadN } = tyreFor(car, tyreId);
  const mu = skidpad * BRAKING_OVER_CORNERING[tyreId];
  const share = roadShare(tyreId, surface);
  const locked = newMfForces();
  mfForces(set, 'left', -1, 0, 0, wheelLoadN, share, locked, 0);
  const slideMu = (mu * share * Math.abs(locked.fx)) / longitudinalPeakN(set, wheelLoadN, 0, share) + SURFACE_PLOUGH[surface];
  return { mu: Math.max(mu * share, slideMu), slideMu };
}

/** The lap's car on the tyres it brakes with: the lap holds one μ both ways, a stop more of it along the road. */
export const alongBrakes = (grip: GripChassis): GripChassis => {
  const more = (tyre: Tyre): Tyre => ({ ...tyre, set: { ...tyre.set, LMUX: tyre.set.LMUX * BRAKING_OVER_CORNERING[tyre.id] } });
  return { ...grip, tyres: [more(grip.tyres[0]), more(grip.tyres[1])] };
};
