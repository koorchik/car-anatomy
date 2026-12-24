// The colour of a tread by its temperature against its type's window (src/tyres/warmth.ts): one scale for the 3D's
// tyres and for the gauges beside them. It only gets lighter as the tread gets hotter, so it reads in greys as well.

import * as THREE from 'three';
import type { Celsius } from '../../shared/units.ts';
import { treadWarmth } from '../../tyres/warmth.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { TYRE_HEAT } from '../palette.ts';

// Parsed once: Color.set of a string parses it, which a frame should not.
const COLD = new THREE.Color(TYRE_HEAT.cold);
const WORKING = new THREE.Color(TYRE_HEAT.working);
const OVERHEATED = new THREE.Color(TYRE_HEAT.overheated);
/** How far a tyre's own colour goes from rubber to the scale's, and how much of the scale it gives off as light. */
const GLOW = { tint: 0.55, light: 0.5 } as const;

export function treadColour(id: TyreId, tread: Celsius, out: THREE.Color): THREE.Color {
  const warmth = treadWarmth(id, tread);
  return warmth < 0 ? out.lerpColors(WORKING, COLD, -warmth) : out.lerpColors(WORKING, OVERHEATED, warmth);
}

/** A tyre of `rubber` on the scale; `light` is the share of the scale it gives off. Allocates nothing. */
export function warmRubber({ color, emissive }: Pick<THREE.MeshStandardMaterial, 'color' | 'emissive'>, rubber: THREE.Color, id: TyreId, tread: Celsius, light: number = GLOW.light): void {
  treadColour(id, tread, emissive);
  color.lerpColors(rubber, emissive, GLOW.tint);
  emissive.multiplyScalar(light);
}
