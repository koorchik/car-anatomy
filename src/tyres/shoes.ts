// The tyres a visitor puts on a car of the drivetrain and gearbox scenes (stage T5b of the tyres plan). 'weather' is what
// these scenes always had, SURFACE_MU: a share of dry friction that asks for no type. A type brings its own friction on
// the surface (grip.ts), and the wheel bus takes it as a share of the dry friction of the tyre the car is modelled on.
// So the whole curve of that tyre goes lower or higher and its slip stiffness goes with it [estimate]: no tyre is
// swapped, no car is built again, and a car under way changes its tyres as it changes the road.
//
// No DOM, no text.

import { Celsius } from '../shared/units.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import { TYRE_MU } from '../vehicle/tyre-data.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { surfaceShare, treadTemperature } from './grip.ts';
import { REFERENCE } from './types.ts';

/** The types a road car is shod with, from the warm road to the ice. */
export const SHOD_TYPES = ['touring', 'allseason', 'offroad', 'winter', 'nordic', 'studded'] as const satisfies readonly TyreId[];
export type ShodType = (typeof SHOD_TYPES)[number];
export type Shoe = 'weather' | ShodType;
export const SHOES: readonly Shoe[] = ['weather', ...SHOD_TYPES];

/** The shoe an address or a control names; anything else is the default. */
export const shoeOf = (asked: string | undefined): Shoe => SHOES.find((s) => s === asked) ?? 'weather';

/** The road's temperature where a scene does not say: the one each type was measured at, and a warm day on a dry road. */
export const SHOD_ROAD: Readonly<Record<SurfaceId, Celsius>> = { dry: Celsius(30), ...REFERENCE };

/**
 * What the wheel bus takes in surfaceMu, and the launch model as the road's share, on a car modelled on `mounted`:
 * SURFACE_MU to the bit for 'weather'.
 */
export function shodShare(shoe: Shoe, surface: SurfaceId, mounted: TyreId, road: Celsius = SHOD_ROAD[surface]): number {
  if (shoe === 'weather') return SURFACE_MU[surface];
  return (surfaceShare(shoe, surface, treadTemperature(surface, road)) * TYRE_MU[shoe]) / TYRE_MU[mounted];
}

/**
 * What the surfaces of a scene with ice on it hold, as shares of the dry friction of the tyre `mounted`: a road as cold
 * as its ice (SHOD_ROAD.ice), the dry patches too.
 */
export const icyRoadShare =
  (shoe: Shoe, mounted: TyreId) =>
  (surface: SurfaceId): number =>
    shodShare(shoe, surface, mounted, SHOD_ROAD.ice);
