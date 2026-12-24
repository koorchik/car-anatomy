// How temperature changes friction (docs/tyre-model.md): the laws alone, of the figures they are given. grip.ts asks
// them of a type of the table; a car that runs asks them of the rubber it was given (rubber.ts), so the audio worklet
// carries no table. Nothing here allocates.

import { Celsius } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { Rubber } from './rubber.ts';
import type { IceFriction, SurfaceFriction } from './types.ts';

/**
 * No temperature takes more than a quarter of the friction [estimate]: past what was measured a parabola would fall without end.
 * @source tyres/grip-window
 */
export const GRIP_FLOOR = 0.75;

/** Friction over that at the reference temperature: exactly 1 there. @source tyres/grip-window */
export function relativeGrip(s: SurfaceFriction, tread: Celsius): number {
  const w = s.window.value;
  if (w === null) return 1;
  const at = (tread - w.optimum) / w.halfWidth;
  const atReference = (s.reference - w.optimum) / w.halfWidth;
  return Math.max(GRIP_FLOOR, 1 - at * at) / Math.max(GRIP_FLOOR, 1 - atReference * atReference);
}

// Smooth ice at the slip that holds best, the ends of the VTI's measurements [measured]; nobody measured the straight
// line between them. Colder than -14 °C the friction stays as it is there. @source tyres/ice
const ICE_AT_MELTING = 0.1;
/** @source tyres/ice */
const ICE_WHEN_COLD = 0.25;
/** What studs add at 0 °C: 0.14–0.21 with them against 0.09–0.11 without. @source tyres/ice */
const STUDS_AT_MELTING = 0.075;
/** Ice is dry from here down. @source tyres/ice */
export const COLD_ICE = Celsius(-14);

export function iceFriction({ ofNordic, studs }: IceFriction, iceTemperature: Celsius): number {
  const cold = Math.min(1, Math.max(0, iceTemperature / COLD_ICE));
  const rubber = ofNordic.value * (ICE_AT_MELTING + (ICE_WHEN_COLD - ICE_AT_MELTING) * cold);
  return studs ? rubber + STUDS_AT_MELTING * (1 - cold) : rubber;
}

/** Friction at `tread` over the type's own at the surface's reference temperature, where it is exactly 1. */
export const relativeToReference = (rubber: Rubber, surface: SurfaceId, tread: Celsius): number =>
  surface === 'ice' ? iceFriction(rubber.ice, tread) / rubber.iceAtReference : relativeGrip(rubber[surface], tread);
