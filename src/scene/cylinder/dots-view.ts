// The dots of the charge (charge-dots.ts) in one draw call: each a soft streak from where it stood a moment ago to where
// it stands, so that fast gas reads as fast. Fresh charge has its own colour by its temperature, burnt gas the burnt one's.

import * as THREE from 'three';
import { OVERLAY_WHITE } from '../palette.ts';
import { MOST_DOTS, newDotPlace, type ChargeDots, type DotScene } from './charge-dots.ts';

/** Radius of a dot, scene units, and the least it is on the screen, CSS px. */
const RADIUS = 0.0068;
const LEAST_PX = 0.8;
/** A streak is the way of this many crank degrees. */
export const STREAK_DEG = 1.6;

const VERTEX = /* glsl */ `
  attribute vec3 tail;
  attribute vec3 head;
  attribute vec2 look;
  uniform float pixel;
  varying vec2 vAt;
  varying float vHalf;
  varying vec2 vLook;
  void main() {
    vLook = look;
    vec3 a = (modelViewMatrix * vec4(tail, 1.0)).xyz;
    vec3 b = (modelViewMatrix * vec4(head, 1.0)).xyz;
    vec3 way = b - a;
    // Not all alike: a fixed step through the sizes.
    float r = max(${RADIUS} * (0.7 + 0.75 * fract(float(gl_InstanceID) * 0.6180339)), -b.z * pixel);
    float len = length(way);
    vec3 along = len > 1e-4 ? way / len : vec3(1.0, 0.0, 0.0);
    vec3 side = cross(along, normalize(b));
    float wide = length(side);
    side = wide > 1e-3 ? side / wide : vec3(0.0, 1.0, 0.0);
    vHalf = 0.5 * len / r;
    vAt = vec2(position.x * (vHalf + 1.0), position.y);
    vec3 at = 0.5 * (a + b) + r * (along * vAt.x + side * vAt.y);
    gl_Position = projectionMatrix * vec4(look.y > 0.0 ? at : vec3(0.0, 0.0, 1e4), 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 fresh;
  uniform vec3 burnt;
  varying vec2 vAt;
  varying float vHalf;
  varying vec2 vLook;
  void main() {
    float off = length(vec2(max(0.0, abs(vAt.x) - vHalf), vAt.y));
    // The tail fades: the streak points where the dot is going.
    float along = (vAt.x + vHalf + 1.0) / (2.0 * vHalf + 2.0);
    float alpha = vLook.y * (1.0 - smoothstep(0.55, 1.0, off)) * mix(1.0, along, min(1.0, vHalf));
    if (alpha < 0.01) discard;
    // A dark edge, so that a dot is seen on the pale metal of a port as well as in the gas;
    // the faint ones in the fire go without.
    gl_FragColor = vec4(mix(fresh, burnt, vLook.x) * (1.0 - 0.78 * smoothstep(0.3, 0.7, vLook.y) * smoothstep(0.3, 0.85, off)), alpha);
    #include <colorspace_fragment>
  }
`;

export class DotsView {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Colours of the fresh dots and the burnt ones, for the caller to write; both are lightened to stand off the gas. */
  readonly fresh = new THREE.Color();
  readonly burnt = new THREE.Color();
  private readonly tail = new THREE.InstancedBufferAttribute(new Float32Array(MOST_DOTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly head = new THREE.InstancedBufferAttribute(new Float32Array(MOST_DOTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(MOST_DOTS * 2), 2).setUsage(THREE.DynamicDrawUsage);
  private readonly white = new THREE.Color(OVERLAY_WHITE);
  private readonly at = newDotPlace();

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('tail', this.tail);
    geometry.setAttribute('head', this.head);
    geometry.setAttribute('look', this.look);
    geometry.instanceCount = 0;
    geometry.boundingBox = new THREE.Box3();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { fresh: { value: this.fresh }, burnt: { value: this.burnt }, pixel: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.userData.noFit = true;
    this.mesh.raycast = () => {};
    const size = new THREE.Vector2();
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getSize(size);
      // Half a screen high is 1 / m₅ at a distance of 1.
      material.uniforms.pixel!.value = (LEAST_PX * 2) / (size.y * camera.projectionMatrix.elements[5]!);
    };
  }

  /** The dots now, with streaks from where they were `before`; `solid` is how much they hide, and `inFire` those that burn. */
  update(dots: ChargeDots, now: DotScene, before: DotScene, solid: number, inFire: number): void {
    const { at } = this;
    const tail = this.tail.array as Float32Array;
    const head = this.head.array as Float32Array;
    const look = this.look.array as Float32Array;
    const n = dots.count;
    // Each scene for all the dots at once: ChargeDots keeps the sines of the last angle it was asked for.
    for (let i = 0; i < n; i++) {
      dots.place(i, now, at);
      head[i * 3] = at.x;
      head[i * 3 + 1] = at.y;
      head[i * 3 + 2] = at.z;
      look[i * 2] = at.burnt;
      look[i * 2 + 1] = at.alpha * (solid + (inFire - solid) * at.burnt);
    }
    for (let i = 0; i < n; i++) {
      dots.place(i, before, at);
      // One that was not seen a moment ago has no tail.
      const from = at.alpha === 0 ? head : null;
      tail[i * 3] = from ? from[i * 3]! : at.x;
      tail[i * 3 + 1] = from ? from[i * 3 + 1]! : at.y;
      tail[i * 3 + 2] = from ? from[i * 3 + 2]! : at.z;
    }
    this.mesh.geometry.instanceCount = n;
    this.tail.needsUpdate = true;
    this.head.needsUpdate = true;
    this.look.needsUpdate = true;
    this.fresh.lerp(this.white, 0.62);
    this.burnt.lerp(this.white, 0.4);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
