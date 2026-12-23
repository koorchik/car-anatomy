// Friction of a type of tyre on a surface at a temperature (docs/tyre-model.md). surfaceShare is what a car's
// wheel bus wants in surfaceMu: friction over the type's own dry friction, so a car on a dry road with its tread at the
// reference temperature has exactly 1 and every model that asks no temperature stays as it was.
//
// surfaceGrip and surfaceShare may run every step: they allocate nothing.

import { Celsius, KelvinDifference, type FrictionCoefficient } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { REFERENCE, TYRE_TYPES, type SurfaceFriction } from './types.ts';

/** No temperature takes more than a quarter of the friction [estimate]: past what was measured a parabola would fall without end. */
export const GRIP_FLOOR = 0.75;

/** What the tread stands above a dry road during one stop or one bend [estimate]; a heat model takes its place. */
const DRY_TREAD_RISE = KelvinDifference(20);

/** The temperature friction goes by when nobody runs a heat model: the road's own where water, snow or ice cools the tread. */
export const treadTemperature = (surface: SurfaceId, road: Celsius): Celsius => (surface === 'dry' || surface === 'gravel' ? ((road + DRY_TREAD_RISE) as Celsius) : road);

/** Friction over that at the reference temperature: exactly 1 there. */
function relativeGrip(s: SurfaceFriction, tread: Celsius): number {
  const w = s.window.value;
  if (w === null) return 1;
  const at = (tread - w.optimum) / w.halfWidth;
  const atReference = (s.reference - w.optimum) / w.halfWidth;
  return Math.max(GRIP_FLOOR, 1 - at * at) / Math.max(GRIP_FLOOR, 1 - atReference * atReference);
}

// Smooth ice at the slip that holds best, the ends of the VTI's measurements [measured]; nobody measured the straight
// line between them. Colder than -14 °C the friction stays as it is there.
const ICE_AT_MELTING = 0.1;
const ICE_WHEN_COLD = 0.25;
/** What studs add at 0 °C: 0.14–0.21 with them against 0.09–0.11 without. */
const STUDS_AT_MELTING = 0.075;
const COLD_ICE = Celsius(-14);

function iceGrip(id: TyreId, iceTemperature: Celsius): number {
  const { ofNordic, studs } = TYRE_TYPES[id].ice;
  const cold = Math.min(1, Math.max(0, iceTemperature / COLD_ICE));
  const rubber = ofNordic.value * (ICE_AT_MELTING + (ICE_WHEN_COLD - ICE_AT_MELTING) * cold);
  return studs ? rubber + STUDS_AT_MELTING * (1 - cold) : rubber;
}

/** Cornering stiffness a kelvin takes: 20–25 % from the Flat-Trac's cold tyre to its hot one, with 50 and 90 °C put to those words by us [estimate]. */
const SOFTER_PER_K = 0.0064;

/**
 * Cornering stiffness with a warm tread over that at the type's reference, where it is exactly 1: warm rubber gives more.
 * For the picture of one patch alone. No running car takes it: its set is that of a warm tyre, and nobody measured the
 * stiffness of a cold semi-slick.
 */
export const warmStiffness = (id: TyreId, tread: Celsius): number => Math.exp(-SOFTER_PER_K * (tread - TYRE_TYPES[id].dry.reference));

/** Friction of a type on a surface; `temperature` is the tread's (treadTemperature where there is no heat model). */
export function surfaceGrip(id: TyreId, surface: SurfaceId, temperature: Celsius): FrictionCoefficient {
  if (surface === 'ice') return iceGrip(id, temperature) as FrictionCoefficient;
  const s = TYRE_TYPES[id][surface];
  return (s.mu.value * relativeGrip(s, temperature)) as FrictionCoefficient;
}

/** Friction at `tread` over the type's own at the surface's reference temperature, where it is exactly 1. */
export function relativeToReference(id: TyreId, surface: SurfaceId, tread: Celsius): number {
  return surface === 'ice' ? iceGrip(id, tread) / iceGrip(id, REFERENCE.ice) : relativeGrip(TYRE_TYPES[id][surface], tread);
}

/** The same friction as a share of the type's own dry friction at its reference: what bus.surfaceMu takes. */
export function surfaceShare(id: TyreId, surface: SurfaceId, temperature: Celsius): number {
  const { dry } = TYRE_TYPES[id];
  // Dividing the product again would miss 1 by the last bit.
  return surface === 'dry' ? relativeGrip(dry, temperature) : surfaceGrip(id, surface, temperature) / dry.mu.value;
}
