// The metal where the cylinder is cut open: a machined face with the hatching a drawing marks a section by, so that it
// reads as cut at once and stays quieter than the fire beside it.

import * as THREE from 'three';

/** Between two lines of the hatching, scene units. */
const PITCH = 0.042;

const hatched = (material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHatch;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHatch = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vHatch;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float hatchAt = (vHatch.x + vHatch.y) / ${PITCH};
         float hatchPx = fwidth(hatchAt);
         float hatchLine = 1.0 - smoothstep(0.1, 0.1 + 1.5 * hatchPx, abs(fract(hatchAt) - 0.5));
         // Lines finer than the screen would only shimmer.
         diffuseColor.rgb *= 1.0 - 0.24 * hatchLine * (1.0 - smoothstep(0.25, 0.6, hatchPx));`,
      );
  };
  material.customProgramCacheKey = () => 'cut-metal';
  return material;
};

const COLOR = '#b2563f';
export const cutMetal = (): THREE.MeshStandardMaterial => hatched(new THREE.MeshStandardMaterial({ color: COLOR, metalness: 0.25, roughness: 0.7 }));
/** The same face in the X-ray. */
export const cutGlass = (): THREE.MeshStandardMaterial => hatched(new THREE.MeshStandardMaterial({ color: COLOR, metalness: 0.1, roughness: 0.7, transparent: true, opacity: 0.5, depthWrite: false }));
