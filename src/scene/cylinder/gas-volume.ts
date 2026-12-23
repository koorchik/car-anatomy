// The gas between the piston and the roof, as a body one sees into: each pixel's opacity comes from how far the line of
// sight runs through it. The space is convex (a bore, a flat crown and the roof's two planes), so that length has a closed
// form and one draw call is enough. The frame's axes: y up from the deck, z along the crank, the bore's axis at x = z = 0.
//
// Drawn, not computed: the swirls in it, which turn with the crank, and the light the flame throws into it.

import * as THREE from 'three';
import { OVERLAY_WHITE } from '../palette.ts';
import { NOISE_GLSL } from './noise.ts';

const VERTEX = /* glsl */ `
  uniform float scaleY;
  uniform float bottomY;
  varying vec3 vAt;
  void main() {
    vAt = position * vec3(1.0, scaleY, 1.0) + vec3(0.0, bottomY, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 eye;
  uniform vec3 tint;
  uniform vec3 white;
  uniform float density;
  uniform float glow;
  uniform float radius;
  uniform float bottomY;
  uniform float ridgeY;
  uniform float slope;
  uniform vec3 roll;
  uniform vec4 fire;
  uniform vec3 fireTint;
  uniform float fireLight;
  uniform float hollow;
  varying vec3 vAt;
  ${NOISE_GLSL}

  // Keeps of the ray from near to far what lies under the plane n.p <= c.
  void under(vec3 n, float c, vec3 from, vec3 along, inout float near, inout float far) {
    float way = dot(n, along);
    float room = c - dot(n, from);
    if (abs(way) < 1e-6) { if (room < 0.0) far = near; return; }
    float t = room / way;
    if (way > 0.0) far = min(far, t); else near = max(near, t);
  }

  // The swirls: noise in the space as it is squeezed, turned about the crank's direction as the charge tumbles.
  float swirl(vec3 p) {
    vec3 q = vec3(p.x / radius, 2.0 * (p.y - bottomY) / (ridgeY - bottomY) - 1.0, p.z / radius);
    q.xy = vec2(q.x * roll.x - q.y * roll.y, q.x * roll.y + q.y * roll.x);
    return noise(q * 2.1 + vec3(3.7, 1.3, 5.1) + roll.z * vec3(0.0, 0.0, 1.0)).x * 0.65 + noise(q * 4.6 + 11.0).x * 0.35;
  }

  void main() {
    vec3 along = normalize(vAt - eye);
    float a = dot(along.xz, along.xz);
    float b = dot(eye.xz, along.xz);
    float c = dot(eye.xz, eye.xz) - radius * radius;
    float root = b * b - a * c;
    if (root <= 0.0) discard;
    root = sqrt(root);
    float near = max(0.0, (-b - root) / a);
    float far = (-b + root) / a;
    under(vec3(0.0, -1.0, 0.0), -bottomY, eye, along, near, far);
    under(vec3(slope, 1.0, 0.0), ridgeY, eye, along, near, far);
    under(vec3(-slope, 1.0, 0.0), ridgeY, eye, along, near, far);
    float through = far - near;
    if (through <= 0.0) discard;
    // What the flame has burnt is not this gas any more: its ball is taken out of the way through.
    vec3 off = eye - fire.xyz;
    float mid = -dot(off, along);
    float reach = sqrt(max(0.0, fire.w * fire.w - dot(off, off) + mid * mid));
    through -= hollow * max(0.0, min(far, mid + reach) - max(near, mid - reach));
    float n = swirl(eye + along * mix(near, far, 0.2)) * 0.6 + swirl(eye + along * mix(near, far, 0.55)) * 0.4;
    float thick = 1.0 - exp(-density * through * (1.0 + 0.75 * n));
    // Hot gas shines by itself: its knots go towards white, the rest stays its own colour.
    vec3 color = mix(tint, white, glow * (0.12 + 0.55 * smoothstep(-0.1, 0.55, n)) * thick);
    color *= 1.0 + 0.16 * n;
    // The flame's light in the charge round it, by how near the line of sight passes it.
    float beside = max(0.0, length(cross(fire.xyz - eye, along)) - fire.w);
    float lit = fireLight * exp(-beside / (0.10 * radius)) * thick;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    vec3 shine = linearToOutputTexel(vec4(fireTint, 1.0)).rgb * lit;
    gl_FragColor = vec4(gl_FragColor.rgb * thick + shine, min(1.0, thick + 0.5 * lit));
  }
`;

export interface GasSpace {
  radius: number;
  /** Of the roof's ridge over the deck, and how steeply its planes fall from it. */
  ridge: number;
  slope: number;
}

export class GasVolume {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  /** Colour of the gas now, and of the flame's light in it, for the caller to write. */
  readonly tint = new THREE.Color();
  readonly fireTint = new THREE.Color();
  private readonly space: GasSpace;

  constructor(space: GasSpace) {
    this.space = space;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        eye: { value: new THREE.Vector3() },
        tint: { value: this.tint },
        white: { value: new THREE.Color(OVERLAY_WHITE) },
        density: { value: 1 },
        glow: { value: 0 },
        radius: { value: space.radius },
        bottomY: { value: 0 },
        scaleY: { value: 1 },
        ridgeY: { value: space.ridge },
        slope: { value: space.slope },
        roll: { value: new THREE.Vector3(1, 0, 0) },
        fire: { value: new THREE.Vector4() },
        fireTint: { value: this.fireTint },
        fireLight: { value: 0 },
        hollow: { value: 0 },
      },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false,
    });
    const box = new THREE.CylinderGeometry(space.radius, space.radius, 1, 48).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(box, material);
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
    const eye = material.uniforms.eye!.value as THREE.Vector3;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      // The mesh is stretched to the piston: the eye goes into its parent's frame, where the space is described.
      eye.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.parent!.worldToLocal(eye);
    };
  }

  /** The piston's crown stands at `bottom`; `density` is how opaque the gas is, per scene unit; `glow` 0 to 1 how white-hot. */
  set(bottom: number, density: number, glow: number): void {
    const height = Math.max(1e-3, this.space.ridge - bottom);
    this.mesh.position.y = bottom;
    this.mesh.scale.y = height;
    const u = this.mesh.material.uniforms;
    u.bottomY!.value = bottom;
    u.scaleY!.value = height;
    u.density!.value = density;
    u.glow!.value = glow;
  }

  /** The swirls at a crank angle, radians: once round for each turn of the crank, and the same again after a cycle. */
  roll(angle: number): void {
    (this.mesh.material.uniforms.roll!.value as THREE.Vector3).set(Math.cos(angle), Math.sin(angle), 1.4 * Math.sin(angle / 2));
  }

  /** The flame's ball in this gas, how bright its light is and how much of the gas in it is drawn by the flame instead. */
  fire(y: number, z: number, radius: number, light: number, hollow: number): void {
    const u = this.mesh.material.uniforms;
    (u.fire!.value as THREE.Vector4).set(0, y, z, radius);
    u.fireLight!.value = light;
    u.hollow!.value = hollow;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
