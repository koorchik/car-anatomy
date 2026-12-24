// The flame as it is drawn: the surface of flame-shape.ts, whose volume is the computed one, with a wrinkled front, a hot
// core and a skin that shines where charge still burns. The body's colour is the burnt gas's by its temperature. One
// draw call; a frame rewrites its buffers and makes nothing.
//
// It blends over what is behind it, with the skin's light added on top: light alone would wash out on the stage's bright
// backdrop, a painted ball alone would be dull in the dark of the bore.

import * as THREE from 'three';
import { RAY_COUNT, type Chamber } from '../../combustion/chamber.ts';
import type { MetresPerS, Metres } from '../../shared/units.ts';
import { GAS_COLORS, OVERLAY_WHITE } from '../palette.ts';
import { FlameShape, fineSurface, flameTriangles } from './flame-shape.ts';
import { gasColor } from './gas-color.ts';
import type { CylinderMoment } from './moment.ts';
import { NOISE_GLSL } from './noise.ts';
import { smooth, UNITS } from './scale.ts';
import { wrinkleHeight, Wrinkles } from './wrinkles.ts';

/** The flame's surface gives way to the gas behind it as the last of the charge burns, of the charge. */
export const FLAME_ENDS = 0.96;
/** Between these the burnt gas's core turns from its own colour to white-hot, kelvin. */
const WHITE_K = [1900, 2600] as const;

const VERTEX = /* glsl */ `
  attribute float front;
  attribute float loose;
  attribute vec3 folds;
  uniform vec3 blend;
  uniform float level;
  uniform float height;
  uniform vec4 walls;
  uniform vec2 plug;
  varying float vFront;
  varying float vFold;
  varying vec3 vAt;
  varying vec3 vNormalO;
  varying vec3 vToEye;
  void main() {
    vFront = front;
    vNormalO = normal;
    float fold = dot(folds, blend) - level;
    vFold = fold * loose;
    vAt = position + normalize(position) * (height * loose * fold);
    // The one factor that keeps the volume may push a point past a wall by a hundredth: here none crosses the metal.
    vec2 across = vec2(vAt.x, vAt.z + plug.y);
    across *= min(1.0, walls.x / max(length(across), 1e-6));
    float y = clamp(vAt.y + plug.x, walls.y, walls.z - walls.w * abs(across.x));
    vAt = vec3(across.x, y - plug.x, across.y - plug.y);
    vToEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - vAt;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 body;
  uniform vec3 fire;
  uniform vec3 skin;
  uniform vec3 white;
  uniform float hot;
  uniform float burning;
  uniform float opacity;
  uniform float cell;
  uniform vec3 drift;
  varying float vFront;
  varying float vFold;
  varying vec3 vAt;
  varying vec3 vNormalO;
  varying vec3 vToEye;
  ${NOISE_GLSL}
  void main() {
    // Smaller folds than the mesh has points for bend only the light.
    vec4 big = noise(vAt / cell + drift);
    vec4 fine = noise(vAt / cell * 2.3 - drift.yzx);
    float live = vFront * burning;
    vec3 n = normalize(normalize(vNormalO) - (0.35 + 0.35 * live) * (0.55 * big.yzw + 0.3 * fine.yzw));
    float facing = clamp(abs(dot(n, normalize(vToEye))), 0.0, 1.0);
    float grain = big.x * 0.65 + fine.x * 0.35;
    // Creases between the cells of the front: thin bright lines.
    float crease = live * (1.0 - smoothstep(0.02, 0.2, abs(grain)));
    float rim = pow(1.0 - facing, 2.0);
    float core = smoothstep(0.35, 1.15, facing + 0.3 * grain);
    vec3 color = mix(mix(body, fire, 0.35 + 0.55 * live), body, smoothstep(0.15, 0.85, facing + 0.35 * grain));
    color = mix(color, fire, 0.45 * smoothstep(0.05, 0.5, -grain) * (1.0 - 0.6 * core));
    color = mix(color, white, hot * 0.8 * core * core);
    color = mix(color, skin, 0.45 * crease * (1.0 - 0.6 * core));
    float light = live * (0.55 * rim * rim + 0.2 * crease * rim);
    float thick = opacity * mix(0.9, 0.97, max(core, rim * live));
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * thick + linearToOutputTexel(vec4(skin, 1.0)).rgb * light * opacity, thick);
  }
`;

export class FlameView {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly shape = new FlameShape();
  readonly wrinkles = new Wrinkles();
  /** The burnt gas's colour now. */
  readonly tint = new THREE.Color();
  /** How much of the flame is still drawn: it hands over to the gas as it ends. */
  share = 0;
  /** How thick the fire is, 1 as a full charge's: one with half the gas in it shines through twice as much. */
  strength = 1;
  /** Lit by a pre-chamber: it starts as jets. */
  jets = false;
  private readonly chamber: Chamber;
  private readonly calm: boolean;
  private roughness = wrinkleHeight(0 as MetresPerS);
  /** The rays' ends and normals, scene units: what the finer points are mixed from. */
  private readonly ends = new Float32Array(RAY_COUNT * 3);
  private readonly slopes = new Float32Array(RAY_COUNT * 3);

  constructor(chamber: Chamber, calm = false) {
    this.chamber = chamber;
    this.calm = calm;
    const { count, faces } = fineSurface();
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['front', 1]] as const) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setAttribute('loose', new THREE.BufferAttribute(this.wrinkles.loose, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('folds', new THREE.BufferAttribute(this.wrinkles.folds, 3));
    geometry.setIndex(new THREE.BufferAttribute(faces, 1));
    geometry.boundingBox = new THREE.Box3();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), chamber.radius * UNITS * 4);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        // The bore's radius, the crown, the ridge and the roof's slope, in the deck's frame; the plug's height and offset.
        walls: { value: new THREE.Vector4(chamber.radius * UNITS - 0.008, 0, chamber.ridge * UNITS - 0.002, chamber.ridge / chamber.radius) },
        plug: { value: new THREE.Vector2(chamber.plugHeight * UNITS, chamber.plugOffset * UNITS) },
        blend: { value: this.wrinkles.blend },
        level: { value: 0 },
        height: { value: 0 },
        body: { value: this.tint },
        fire: { value: new THREE.Color(GAS_COLORS.fire) },
        skin: { value: new THREE.Color(GAS_COLORS.flash) },
        white: { value: new THREE.Color(OVERLAY_WHITE) },
        hot: { value: 0 },
        burning: { value: 1 },
        opacity: { value: 1 },
        cell: { value: chamber.radius * UNITS * 0.17 },
        drift: { value: new THREE.Vector3() },
      },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(0, chamber.plugHeight * UNITS, chamber.plugOffset * UNITS);
    this.mesh.renderOrder = 4;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** The front's folds grow with the speed of the piston. */
  setSpeed(piston: MetresPerS): void {
    this.roughness = wrinkleHeight(piston);
  }

  update(m: CylinderMoment, travel: Metres): void {
    this.share = m.flameRadius > 0 ? 1 - smooth(FLAME_ENDS, 1, m.burnt) : 0;
    this.mesh.visible = this.share > 0;
    if (!this.mesh.visible) return;
    const { shape, ends, slopes, wrinkles } = this;
    shape.set(this.chamber, travel, m.flameRadius, m.volume, this.jets);
    for (let i = 0; i < RAY_COUNT; i++) {
      // The core's y across the ridge is X, its z up is Y, and its x along the ridge is Z: a turn, not a mirror.
      ends[i * 3] = shape.points[i * 3 + 1]! * UNITS;
      ends[i * 3 + 1] = shape.points[i * 3 + 2]! * UNITS;
      ends[i * 3 + 2] = shape.points[i * 3]! * UNITS;
    }
    writeNormals(ends, slopes, flameTriangles());
    const angle = this.calm ? 0 : (m.angle * Math.PI) / 180;
    wrinkles.set(angle, m.flameRadius, this.roughness, shape.room);

    const { geometry, material } = this.mesh;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const front = geometry.getAttribute('front') as THREE.BufferAttribute;
    const p = position.array as Float32Array;
    const n = normal.array as Float32Array;
    const f = front.array as Float32Array;
    const { count, rays, shares } = fineSurface();
    const { free } = shape;
    for (let i = 0; i < count; i++) {
      const at = i * 3;
      const a = rays[at]!;
      const b = rays[at + 1]!;
      const c = rays[at + 2]!;
      const u = shares[at]!;
      const v = shares[at + 1]!;
      const w = shares[at + 2]!;
      f[i] = free[a]! * u + free[b]! * v + free[c]! * w;
      const a3 = a * 3;
      const b3 = b * 3;
      const c3 = c * 3;
      // Written out, not a loop over the axes: this runs for two thousand points in every frame of the flame.
      p[at] = ends[a3]! * u + ends[b3]! * v + ends[c3]! * w;
      p[at + 1] = ends[a3 + 1]! * u + ends[b3 + 1]! * v + ends[c3 + 1]! * w;
      p[at + 2] = ends[a3 + 2]! * u + ends[b3 + 2]! * v + ends[c3 + 2]! * w;
      n[at] = slopes[a3]! * u + slopes[b3]! * v + slopes[c3]! * w;
      n[at + 1] = slopes[a3 + 1]! * u + slopes[b3 + 1]! * v + slopes[c3 + 1]! * w;
      n[at + 2] = slopes[a3 + 2]! * u + slopes[b3 + 2]! * v + slopes[c3 + 2]! * w;
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
    front.needsUpdate = true;
    geometry.getAttribute('loose').needsUpdate = true;

    gasColor(m.burntTemperature, this.tint);
    const un = material.uniforms;
    (un.walls!.value as THREE.Vector4).y = -(this.chamber.gap + travel) * UNITS + 0.004;
    un.level!.value = wrinkles.level;
    un.height!.value = wrinkles.height * UNITS;
    un.hot!.value = smooth(WHITE_K[0], WHITE_K[1], m.burntTemperature);
    un.burning!.value = 1 - smooth(0.85, 0.99, m.burnt);
    un.opacity!.value = this.share * this.strength;
    (un.drift!.value as THREE.Vector3).set(Math.cos(3 * angle), Math.sin(3 * angle), Math.sin(2 * angle)).multiplyScalar(1.1);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Smooth normals of a closed surface that moves every frame, without making anything. */
function writeNormals(p: Float32Array, n: Float32Array, faces: Uint16Array): void {
  n.fill(0);
  for (let k = 0; k < faces.length; k += 3) {
    const a = faces[k]! * 3;
    const b = faces[k + 1]! * 3;
    const c = faces[k + 2]! * 3;
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    n[a] = n[a]! + x;
    n[a + 1] = n[a + 1]! + y;
    n[a + 2] = n[a + 2]! + z;
    n[b] = n[b]! + x;
    n[b + 1] = n[b + 1]! + y;
    n[b + 2] = n[b + 2]! + z;
    n[c] = n[c]! + x;
    n[c + 1] = n[c + 1]! + y;
    n[c + 2] = n[c + 2]! + z;
  }
  for (let i = 0; i < n.length; i += 3) {
    const long = Math.sqrt(n[i]! * n[i]! + n[i + 1]! * n[i + 1]! + n[i + 2]! * n[i + 2]!) || 1;
    n[i] = n[i]! / long;
    n[i + 1] = n[i + 1]! / long;
    n[i + 2] = n[i + 2]! / long;
  }
}
