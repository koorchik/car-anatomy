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

export function treadColour(id: TyreId, tread: Celsius, out: THREE.Color): THREE.Color {
  const warmth = treadWarmth(id, tread);
  return warmth < 0 ? out.lerpColors(WORKING, COLD, -warmth) : out.lerpColors(WORKING, OVERHEATED, warmth);
}
