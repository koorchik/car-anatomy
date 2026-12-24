// The pockets a petrol engine's piston has under its valves. Round the top of the stroke both stand open a few millimetres,
// more with the phasers turned, and a crown squeezed close under the roof makes room for them. The core counts a flat
// crown: the pockets hold a hundredth or two of the chamber, and the space drawn is larger by so much.
//
// Frame of the deck at TDC, scene units: y up from the deck, the bore's axis at x = z = 0.

import * as THREE from 'three';
import { UNITS } from './scale.ts';
import type { ValvePlace } from './valve-places.ts';

/** A valve this far open at TDC clears the crown, m [estimate; the site's engines come to 5.8 mm less what the piston has gone]. */
const OPEN_AT_TOP = 0.0062;
/** Room round the head, m [estimate]. */
const ROUND = 0.001;
/** The lathe of the piston has so many sides; the crown's edge has whole thirds of them. */
const SIDES = 40;
const AROUND = SIDES * 3;
const RINGS = 44;

/** How deep the crown is cut at a place, `gap` under the deck at TDC: 0 where it is flat. */
export function pocketDepth(places: readonly ValvePlace[], gap: number, x: number, z: number): number {
  let depth = 0;
  for (const v of places) {
    const sin = Math.sin(v.lean);
    const cos = Math.cos(v.lean);
    const across = x - (v.x + sin * OPEN_AT_TOP * UNITS);
    if (Math.hypot(across / cos, z - v.z) > v.radius + ROUND * UNITS) continue;
    // The plane of the head's face, square to the stem.
    const y = v.y - cos * OPEN_AT_TOP * UNITS + (across * sin) / cos;
    depth = Math.max(depth, -gap - y);
  }
  return depth;
}

/** The crown out to `edge`, `top` over the piston's own zero, with its pockets; null for a crown that needs none. */
export function pocketedCrown(places: readonly ValvePlace[], gap: number, edge: number, top: number): THREE.BufferGeometry | null {
  const at: number[] = [0, top - pocketDepth(places, gap, 0, 0), 0];
  let deepest = 0;
  for (let i = 1; i <= RINGS; i++) {
    for (let j = 0; j < AROUND; j++) {
      const angle = (2 * Math.PI * j) / AROUND;
      // The rim lies on the sides of the lathe it joins.
      const side = Math.PI / SIDES;
      const r = (i / RINGS) * edge * (i < RINGS ? 1 : Math.cos(side) / Math.cos((angle % (2 * side)) - side));
      const x = r * Math.sin(angle);
      const z = r * Math.cos(angle);
      const depth = i < RINGS ? pocketDepth(places, gap, x, z) : 0;
      deepest = Math.max(deepest, depth);
      at.push(x, top - depth, z);
    }
  }
  if (deepest === 0) return null;
  const faces: number[] = [];
  const point = (i: number, j: number): number => (i === 0 ? 0 : 1 + (i - 1) * AROUND + (j % AROUND));
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < AROUND; j++) {
      faces.push(point(i, j), point(i + 1, j), point(i + 1, j + 1));
      if (i > 0) faces.push(point(i, j), point(i + 1, j + 1), point(i, j + 1));
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  crown.setIndex(faces);
  crown.computeVertexNormals();
  return crown;
}
