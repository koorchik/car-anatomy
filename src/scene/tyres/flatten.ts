// Flattens a tyre onto the road over exactly the print the model works out (src/tyres/patch.ts), in the vertex shader,
// so that the width, the load, the pressure and the camber show in the rubber itself. The corner's press (tyre-press.ts)
// flattens whatever dips under a road; here the drawn wheel, sunk by its sag, would leave a longer flat than the print,
// so past the print's edges the tread lifts off again, along the wheel's own curve ahead and behind it and round the
// shoulders at its sides.
//
// A vertex keeps how far it lies under the tread's outer surface (the attribute aBelow), and stands that high over the
// flattened tread: a groove stays a groove in the print, and a belt stays above its tread. The frame is the wheel's
// heading: x across (the wheel's left), y up from the road, z ahead. flattened() is the shader's twin for the tests:
// change both together.

import * as THREE from 'three';
import type { Print, PrintEdges } from '../../tyres/patch.ts';

export interface FlattenUniforms {
  /** The hub frame (the wheel's own, spin axis +X) to the heading's, and the road's «up» in the hub frame. */
  uHeadingFromHub: { value: THREE.Matrix4 };
  uUpInHub: { value: THREE.Vector3 };
  /** Half the print's width and half its length at the edge towards the car and at the other, and the wheel's radius, scene units. */
  uPrint: { value: THREE.Vector4 };
  /** Water under the tread (the scene «Water»): how high it carries the print's front edge, where along the print it begins to and over what length it rises, scene units; nothing on a dry road. */
  uLift: { value: THREE.Vector3 };
}

export const flattenUniforms = (): FlattenUniforms => ({
  uHeadingFromHub: { value: new THREE.Matrix4() },
  uUpInHub: { value: new THREE.Vector3(0, 1, 0) },
  uPrint: { value: new THREE.Vector4(1, 0.5, 0.5, 3) },
  uLift: { value: new THREE.Vector3(0, 0, 1) },
});

/** The shoulders round off over this radius past the print's sides, scene units [estimate, for the drawing]. */
export const SHOULDER = 0.6;

const COMMON = `
uniform mat4 uHeadingFromHub;
uniform vec3 uUpInHub;
uniform vec4 uPrint;
uniform vec3 uLift;
attribute float aBelow;
float treadOver(vec3 at) {
  float across = clamp(at.x / (2.0 * uPrint.x) + 0.5, 0.0, 1.0);
  float ahead = max(0.0, abs(at.z) - mix(uPrint.y, uPrint.z, across));
  float aside = max(0.0, abs(at.x) - uPrint.x);
  float lift = uLift.x * clamp((at.z - uLift.y) / uLift.z, 0.0, 1.0);
  return ahead * ahead / (2.0 * uPrint.w) + aside * aside / ${(2 * SHOULDER).toFixed(1)} + lift;
}
`;

const FLATTEN = `#include <begin_vertex>
{
  vec3 hubAt = transformed;
  #ifdef USE_INSTANCING
    hubAt = (instanceMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  vec3 at = (uHeadingFromHub * vec4(hubAt, 1.0)).xyz;
  float up = treadOver(at) + aBelow - at.y;
  if (up > 0.0) {
    #ifdef USE_INSTANCING
      transformed += transpose(mat3(instanceMatrix)) * uUpInHub * up;
    #else
      transformed += uUpInHub * up;
    #endif
  }
}`;

/** Adds the flattening to a material. */
export function flattenOnRoad<M extends THREE.Material>(material: M, uniforms: FlattenUniforms): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}`).replace('#include <begin_vertex>', FLATTEN);
  };
  material.customProgramCacheKey = () => 'tyre-flatten';
  return material;
}

const place = new THREE.Matrix4();
const lean = new THREE.Quaternion();
const AXIS = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const centre = new THREE.Vector3();

/** Sets the uniforms for a wheel whose centre stands `loadedR` over the road along its own lean; lengths of the print in mm, the rest in scene units. */
export function setFlatten(u: FlattenUniforms, camber: number, loadedR: number, radius: number, { width }: Pick<Print, 'width'>, { inner, outer }: PrintEdges): void {
  lean.setFromAxisAngle(AXIS, -camber);
  centre.set(0, loadedR, 0).applyQuaternion(lean);
  u.uHeadingFromHub.value.copy(place.compose(centre, lean, ONE));
  u.uUpInHub.value.set(0, 1, 0).applyQuaternion(lean.invert());
  u.uPrint.value.set(width / 200, inner / 200, outer / 200, radius);
}

/** The shader's twin: where a vertex of the hub frame, `below` under the tread's surface, ends up in the heading's frame. */
export function flattened(u: FlattenUniforms, hub: THREE.Vector3, below: number, out: THREE.Vector3): THREE.Vector3 {
  out.copy(hub).applyMatrix4(u.uHeadingFromHub.value);
  const { x: half, y: inner, z: outer, w: radius } = u.uPrint.value;
  const { x: lift, y: from, z: over } = u.uLift.value;
  const across = Math.min(1, Math.max(0, out.x / (2 * half) + 0.5));
  const ahead = Math.max(0, Math.abs(out.z) - (inner + (outer - inner) * across));
  const aside = Math.max(0, Math.abs(out.x) - half);
  const raised = lift * Math.min(1, Math.max(0, (out.z - from) / over));
  out.y = Math.max(out.y, (ahead * ahead) / (2 * radius) + (aside * aside) / (2 * SHOULDER) + raised + below);
  return out;
}
