// The colour of the gas by its temperature: one ramp (palette.ts, GAS_HEAT) for the 3D, the charts' legend and the words.

import * as THREE from 'three';
import { GAS_HEAT } from '../palette.ts';

const STOPS = GAS_HEAT.map(([kelvin, color]) => ({ kelvin, color: new THREE.Color(color) }));

export function gasColor(kelvin: number, out: THREE.Color): THREE.Color {
  let i = 1;
  while (i < STOPS.length - 1 && kelvin > STOPS[i]!.kelvin) i++;
  const from = STOPS[i - 1]!;
  const to = STOPS[i]!;
  const f = Math.min(1, Math.max(0, (kelvin - from.kelvin) / (to.kelvin - from.kelvin)));
  return out.copy(from.color).lerp(to.color, f);
}
