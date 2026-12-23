// A wheel of the lap's car at the size printed on its tyre: the tyre in a material of its own, which takes its
// temperature's colour, and the wheel with the brake disc behind its spokes as one mesh. Hub frame: +X outboard, the
// origin at the wheel's centre (src/scene/suspension/wheel-geometry.ts).

import * as THREE from 'three';
import { outerDiameterM, type TyreSize } from '../../vehicle/tyre-size.ts';
import { merge } from '../geometry.ts';
import { DRAWING } from '../suspension/drawing.ts';
import { lathe, tyreProfile } from '../suspension/geometry.ts';
import { discGeometry, wheelGeometry } from '../suspension/wheel-geometry.ts';

/** Rim width as a share of the section's [estimate, for the drawing: 8.5 in on a 245 tyre is 0.88]. */
const RIM_SHARE = 0.86;
/** Smallest rim whose wheel still has room for the drawn disc, inches. */
const DISC_FROM_IN = 15;

/** Unloaded radius, rim radius and width, scene units. */
const sizesOf = (size: TyreSize) => ({ free: outerDiameterM(size) * 5, rim: (size.rimIn * 25.4) / 200, width: size.widthMm / 100 });

export function tyreGeometry(size: TyreSize, radial = 96): THREE.BufferGeometry {
  const { free, rim, width } = sizesOf(size);
  return lathe(tyreProfile(free, rim, width, width * RIM_SHARE), radial).rotateZ(-Math.PI / 2);
}

export function wheelWithDisc(size: TyreSize): THREE.BufferGeometry {
  const { rim, width } = sizesOf(size);
  const rimWidth = width * RIM_SHARE;
  // Low-profile tyres hide a wide wheel's spokes in the drawing's usual offset: the face stands near the outer lip.
  const face = Math.min(DRAWING.wheelOffsetM * 10, rimWidth / 2 - 0.25);
  const wheel = wheelGeometry(rim, rimWidth, face);
  if (size.rimIn < DISC_FROM_IN) return wheel;
  const ringOut = face - DRAWING.hatDepthM * 10;
  return merge([wheel, discGeometry(face, ringOut - DRAWING.discThickM * 10, ringOut)]);
}

/** A plain wheel in its tyre for a ghost, a few hundred triangles: a drum with the tyre's outline. */
export function ghostWheel(size: TyreSize): THREE.BufferGeometry {
  const { free, rim, width } = sizesOf(size);
  const half = width / 2;
  return lathe(
    [
      [0, -half * 0.6],
      [rim * 0.9, -half * 0.6],
      [rim, -half * 0.9],
      [free * 0.97, -half],
      [free, -half * 0.8],
      [free, half * 0.8],
      [free * 0.97, half],
      [rim, half * 0.9],
      [rim * 0.9, half * 0.6],
      [0, half * 0.6],
    ],
    32,
  ).rotateZ(-Math.PI / 2);
}
