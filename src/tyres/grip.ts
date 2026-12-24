// Friction of a type of tyre on a surface at a temperature (docs/tyre-model.md). surfaceShare is what a car's
// wheel bus wants in surfaceMu: friction over the type's own dry friction, so a car on a dry road with its tread at the
// reference temperature has exactly 1 and every model that asks no temperature stays as it was.
//
// surfaceGrip and surfaceShare may run every step: they allocate nothing.

import { Celsius, KelvinDifference, type FrictionCoefficient } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { iceFriction, relativeGrip } from './friction.ts';
import { TYRE_TYPES } from './types.ts';

/**
 * What the tread stands above a dry road during one stop or one bend [estimate]; a heat model takes its place.
 * @source tyres/tread-rise
 */
const DRY_TREAD_RISE = KelvinDifference(20);

/** The temperature friction goes by when nobody runs a heat model: the road's own where water, snow or ice cools the tread. */
export const treadTemperature = (surface: SurfaceId, road: Celsius): Celsius => (surface === 'dry' || surface === 'gravel' ? ((road + DRY_TREAD_RISE) as Celsius) : road);

/**
 * Cornering stiffness a kelvin takes: 20–25 % from the Flat-Trac's cold tyre to its hot one, with 50 and 90 °C put to those words by us [estimate].
 * @source tyres/warm-stiffness
 */
const SOFTER_PER_K = 0.0064;

/**
 * Cornering stiffness with a warm tread over that at the type's reference, where it is exactly 1: warm rubber gives more.
 * For the picture of one patch alone. No running car takes it: its set is that of a warm tyre, and nobody measured the
 * stiffness of a cold semi-slick.
 */
export const warmStiffness = (id: TyreId, tread: Celsius): number => Math.exp(-SOFTER_PER_K * (tread - TYRE_TYPES[id].dry.reference));

/** Friction of a type on a surface; `temperature` is the tread's (treadTemperature where there is no heat model). */
export function surfaceGrip(id: TyreId, surface: SurfaceId, temperature: Celsius): FrictionCoefficient {
  if (surface === 'ice') return iceFriction(TYRE_TYPES[id].ice, temperature) as FrictionCoefficient;
  const s = TYRE_TYPES[id][surface];
  return (s.mu.value * relativeGrip(s, temperature)) as FrictionCoefficient;
}

/** The same friction as a share of the type's own dry friction at its reference: what bus.surfaceMu takes. */
export function surfaceShare(id: TyreId, surface: SurfaceId, temperature: Celsius): number {
  const { dry } = TYRE_TYPES[id];
  // Dividing the product again would miss 1 by the last bit.
  return surface === 'dry' ? relativeGrip(dry, temperature) : surfaceGrip(id, surface, temperature) / dry.mu.value;
}
