// A diesel's gas as a body one sees into: the air, the jets of fuel in it and the fire that grows round them. The space is
// not convex (the bowl), and the jets and the fire are thick in some places and thin in others, so each pixel walks along
// its line of sight in short steps and adds up what it meets. One draw call. Where the fuel and the fire are is
// spray-shape.ts's; its two fields are written here a second time, and tests/cylinder-spray.test.ts holds the pair alike.
//
// Drawn, not computed: the swirls, the ragged edge of the fire and the yellow light of the soot in it.

import * as THREE from 'three';
import { HOLES } from '../../combustion/injector.ts';
import { JET_SPREAD } from '../../combustion/jet.ts';
import { FLUID, OVERLAY_WHITE, SOOT_GLOW } from '../palette.ts';
import { BOWL_GLSL, type Bowl } from './bowl.ts';
import type { GasSpace } from './gas-volume.ts';
import { NOISE_GLSL } from './noise.ts';
import { EDGE, LIFT, LIQUID, ROOT, SOFT, STEEP, THIN, TIP, type SprayShape } from './spray-shape.ts';

/** Along a line of sight: enough for a jet as thin as two millimetres. */
const STEPS = 44;
/** Light a kilogram of fuel over a square scene unit takes away, for the jets to be seen [chosen by eye]. */
const FUEL_OPACITY = 3e4;

const VERTEX = /* glsl */ `
  uniform float scaleY;
  uniform float bottomY;
  varying vec3 vAt;
  void main() {
    vAt = position * vec3(1.0, scaleY, 1.0) + vec3(0.0, bottomY, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const num = (v: number): string => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/**
 * SprayShape.along() for a shader: along the nearest jet, and how far from its middle in half-widths of it. Written in
 * plain numbers, so that the test can run the same text.
 */
export const ALONG_GLSL = /* glsl */ `
  vec2 along(float x, float y, float z) {
    float turn = atan(z, x) + ${num(Math.PI / HOLES)};
    float a = turn - ${num((2 * Math.PI) / HOLES)} * floor(turn / ${num((2 * Math.PI) / HOLES)}) - ${num(Math.PI / HOLES)};
    float r = sqrt(x * x + z * z);
    float w = r * sin(a);
    float u = r * cos(a) - ${num(TIP.r)};
    float v = y - ${num(TIP.y)};
    float s1 = min(wall, max(0.0, u * jet.x - v * jet.y));
    float u1 = u - s1 * jet.x;
    float v1 = v + s1 * jet.y;
    float q1 = sqrt(u1 * u1 + v1 * v1 + w * w) / (${num(ROOT)} + ${num(JET_SPREAD)} * s1);
    u -= wall * jet.x;
    v += wall * jet.y;
    float s2 = max(0.0, u * jet.z + v * jet.w);
    float u2 = u - s2 * jet.z;
    float v2 = v - s2 * jet.w;
    float q2 = sqrt(u2 * u2 + v2 * v2 + w * w) / (${num(ROOT)} + ${num(JET_SPREAD)} * (wall + s2));
    if (q2 < q1) return vec2(wall + s2, q2);
    return vec2(s1, q1);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 eye;
  uniform vec3 air;
  uniform vec3 fire;
  uniform vec3 white;
  uniform vec3 fuel;
  uniform vec3 vapour;
  uniform vec3 soot;
  uniform float airDensity;
  uniform float fireDensity;
  uniform float glow;
  uniform float shine;
  uniform float radius;
  uniform float ridgeY;
  uniform float slope;
  uniform float crownY;
  uniform float bottomY;
  uniform vec2 bowl;
  uniform vec3 roll;
  uniform float reach;
  uniform vec4 jet;
  uniform float wall;
  uniform vec3 jets[2];
  varying vec3 vAt;
  ${NOISE_GLSL}
  ${BOWL_GLSL}

  ${ALONG_GLSL}

  float swirl(vec3 p) {
    vec3 q = vec3(p.x, p.y - 0.5 * crownY, p.z) / radius;
    q.xz = vec2(q.x * roll.x - q.z * roll.y, q.x * roll.y + q.z * roll.x);
    return noise(q * 3.4 + vec3(3.7, 1.3 + 0.8 * roll.z, 5.1)).x * 0.62 + noise(q * 8.0 + 11.0 + roll.z).x * 0.38;
  }

  void main() {
    vec3 way = normalize(vAt - eye);
    float a = dot(way.xz, way.xz);
    float b = dot(eye.xz, way.xz);
    float root = b * b - a * (dot(eye.xz, eye.xz) - radius * radius);
    if (root <= 0.0) discard;
    root = sqrt(root);
    float near = max(0.0, (-b - root) / a);
    float far = (-b + root) / a;
    float up = (ridgeY - eye.y) / way.y;
    float down = (bottomY - eye.y) / way.y;
    near = max(near, min(up, down));
    far = min(far, max(up, down));
    if (far <= near) discard;
    float h = (far - near) / ${num(STEPS)};
    // Each pixel starts a little further in than its neighbour, always the same: the steps do not show as layers.
    float t = near + h * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    vec3 light = vec3(0.0);
    vec3 beam = vec3(0.0);
    float clear = 1.0;
    for (int i = 0; i < ${STEPS}; i++, t += h) {
      vec3 p = eye + way * t;
      float r = length(p.xz);
      if (p.y > ridgeY - slope * abs(p.x) || r > radius) continue;
      if (p.y < crownY && p.y < crownY - bowl.y * bowlForm(r / bowl.x)) continue;
      float n = swirl(p);
      vec2 at = along(p.x, p.y, p.z);
      // The fire's own part of the gas, with a ragged edge; far from the edge the raggedness changes nothing.
      float field = at.y + 5.0 * max(0.0, 1.0 - at.x / ${num(LIFT)});
      float burnt = reach > 0.0 ? 1.0 - smoothstep(0.86, 1.14, field / reach + 0.42 * n) : 0.0;
      float thick = mix(airDensity * (1.0 + 0.6 * n), fireDensity * (1.0 + 0.9 * n), burnt);
      vec3 color = mix(air, mix(fire, white, glow * smoothstep(0.0, 0.6, n)), burnt);
      float fog = 0.0;
      for (int k = 0; k < 2; k++) {
        if (jets[k].z <= 0.0 || at.x < jets[k].x || at.x > jets[k].y || at.y > ${num(EDGE)}) continue;
        float soft = ${num(SOFT)} * (jets[k].y - jets[k].x);
        float ends = 1.0 - smoothstep(jets[k].y - soft, jets[k].y, at.x);
        if (jets[k].x > 0.0) ends *= smoothstep(jets[k].x, jets[k].x + soft, at.x);
        fog += ends * jets[k].z * exp(-${num(STEEP)} * at.y * at.y) / (at.x + ${num(THIN)});
      }
      fog *= 1.0 + 0.3 * n;
      if (fog > 0.0) {
        // Thick along the middle and thin outside, so that one jet is told from the next behind it.
        vec3 wet = mix(fuel, vapour, smoothstep(0.6 * ${num(LIQUID)}, 1.8 * ${num(LIQUID)}, at.x) * smoothstep(0.15, 0.9, at.y));
        // In the fire the fuel is what burns: its own colour goes, its light stays.
        float seen = fog * (1.0 - 0.8 * burnt);
        color = (color * thick + wet * seen) / (thick + seen);
        thick += seen;
      }
      float stopped = 1.0 - exp(-thick * h);
      light += clear * stopped * color;
      clear *= 1.0 - stopped;
      // Soot glows where the fuel burns: about the jets, off the nozzle.
      float hot = burnt * shine * exp(-0.35 * at.y) * (0.75 + 0.9 * n);
      beam += clear * h * hot * soot;
      if (clear < 0.02) break;
    }
    float solid = 1.0 - clear;
    if (solid < 0.004 && dot(beam, beam) < 1e-6) discard;
    gl_FragColor = vec4(light / max(solid, 1e-4), 1.0);
    #include <colorspace_fragment>
    vec3 rays = linearToOutputTexel(vec4(1.0 - exp(-beam), 1.0)).rgb;
    gl_FragColor = vec4(gl_FragColor.rgb * solid + rays * (1.0 - 0.35 * solid), min(1.0, solid + 0.6 * max(rays.r, max(rays.g, rays.b))));
  }
`;

export class SprayVolume {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  /** Colours of the air and of the burnt gas now, for the caller to write. */
  readonly air = new THREE.Color();
  readonly fire = new THREE.Color();
  private readonly space: GasSpace;
  private readonly bowl: Bowl;

  constructor(space: GasSpace, bowl: Bowl) {
    this.space = space;
    this.bowl = bowl;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        eye: { value: new THREE.Vector3() },
        air: { value: this.air },
        fire: { value: this.fire },
        white: { value: new THREE.Color(OVERLAY_WHITE) },
        fuel: { value: new THREE.Color(FLUID.fuel) },
        vapour: { value: new THREE.Color(FLUID.fuelHot) },
        soot: { value: new THREE.Color(SOOT_GLOW) },
        airDensity: { value: 1 },
        fireDensity: { value: 1 },
        glow: { value: 0 },
        shine: { value: 0 },
        radius: { value: space.radius },
        ridgeY: { value: space.ridge },
        slope: { value: space.slope },
        crownY: { value: 0 },
        bottomY: { value: 0 },
        scaleY: { value: 1 },
        bowl: { value: new THREE.Vector2(bowl.radius, bowl.depth) },
        roll: { value: new THREE.Vector3(1, 0, 0) },
        reach: { value: 0 },
        jet: { value: new THREE.Vector4() },
        wall: { value: 0 },
        jets: { value: [new THREE.Vector3(), new THREE.Vector3()] },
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
      eye.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.parent!.worldToLocal(eye);
    };
  }

  /** The jets and the fire's place; `airDensity` and `fireDensity` are how opaque each is, `glow` how white the fire, `shine` how much soot glows in it. */
  set(shape: SprayShape, airDensity: number, fireDensity: number, glow: number, shine: number): void {
    const u = this.mesh.material.uniforms;
    const bottom = shape.crownY - this.bowl.depth;
    const height = this.space.ridge - bottom;
    this.mesh.position.y = bottom;
    this.mesh.scale.y = height;
    u.bottomY!.value = bottom;
    u.scaleY!.value = height;
    u.crownY!.value = shape.crownY;
    u.airDensity!.value = airDensity;
    u.fireDensity!.value = fireDensity;
    u.glow!.value = glow;
    u.shine!.value = shine;
    u.reach!.value = shape.reach;
    u.wall!.value = shape.wall;
    (u.jet!.value as THREE.Vector4).set(shape.cos, shape.sin, shape.back, shape.down);
    for (let i = 0; i < 2; i++) {
      const jet = shape.jets[i]!;
      (u.jets!.value as THREE.Vector3[])[i]!.set(jet.from, jet.to, jet.dense * FUEL_OPACITY);
    }
  }

  /** The swirl goes round the bore's axis, half a turn for a turn of the crank. */
  roll(angle: number): void {
    (this.mesh.material.uniforms.roll!.value as THREE.Vector3).set(Math.cos(angle / 2), Math.sin(angle / 2), 1.2 * Math.sin(angle / 2));
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
