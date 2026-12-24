// The heat that goes out of the gas into the walls, as a faint glow on what the gas touches: the liner over the piston, the
// crown and, on the liner's cut faces, a warm edge that fades into the metal. How bright it is comes from the computed
// heat flow over the area; how it fades into the metal is drawn. One draw call. Frame of the deck, scene units.

import * as THREE from 'three';
import type { Chamber } from '../../combustion/chamber.ts';
import { WALL_HEAT } from '../palette.ts';
import type { Bowl } from './bowl.ts';
import type { CylinderMoment } from './moment.ts';
import { UNITS } from './scale.ts';

/**
 * Heat flow on the scale of which the glow grows, W/m². The peak on this page runs from 1 MW/m² in an old air-cooled engine
 * to 10 in a boosted one: the glow has no top to be cut off at, so of two engines the hotter always glows more.
 */
const SCALE = 4e6;
/** 0 to 1; the square root, or the faint end would never be seen. */
export const glowOf = (flow: number): number => Math.sqrt(-Math.expm1(-Math.max(0, flow) / SCALE));
const AROUND = 40;

const VERTEX = /* glsl */ `
  // x: 0 at the crown to 1 at the deck; y: 0 at the gas to 1 where the glow ends in the metal.
  attribute vec2 place;
  uniform float crownY;
  varying vec2 vPlace;
  void main() {
    vPlace = place;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, crownY * (1.0 - place.x) + position.y, position.z, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec3 faint;
  uniform vec3 strong;
  uniform float glow;
  varying vec2 vPlace;
  void main() {
    float into = 1.0 - vPlace.y;
    // The top of the liner is under the gas for the whole stroke, its lower parts for less and less of it.
    float warm = glow * into * sqrt(into) * mix(0.55, 1.0, vPlace.x);
    gl_FragColor = vec4(mix(faint, strong, warm), 1.0);
    #include <colorspace_fragment>
    gl_FragColor *= warm;
    gl_FragColor.a *= 0.8;
  }
`;

export class WallHeat {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** glowOf the heat flow now. */
  glow = 0;
  /** Of the index: the crown's faces come first, the liner's after them. */
  private readonly crownFaces: number;
  private readonly chamber: Chamber;

  /** `wall` is how far into the liner the glow reaches; 0 where the liner is not cut. A crown with a bowl is cut in half. */
  constructor(chamber: Chamber, wall: number, bowl: Bowl | null = null) {
    this.chamber = chamber;
    const R = chamber.radius * UNITS;
    const at: number[] = [];
    const place: number[] = [];
    const index: number[] = [];
    const point = (x: number, y: number, z: number, up: number, into: number): number => {
      at.push(x, y, z);
      place.push(up, into);
      return at.length / 3 - 1;
    };
    const quad = (a: number, b: number, c: number, d: number): void => void index.push(a, b, c, a, c, d);
    // The crown.
    if (bowl) this.halfCrown(R, bowl, point, quad);
    else {
      const middle = point(0, 0.002, 0, 0, 0.45);
      const rim = Array.from({ length: 2 * AROUND }, (_, i) => point(R * 0.985 * Math.cos((Math.PI * i) / AROUND), 0.002, R * 0.985 * Math.sin((Math.PI * i) / AROUND), 0, 0.45));
      rim.forEach((p, i) => index.push(middle, rim[(i + 1) % rim.length]!, p));
    }
    this.crownFaces = index.length;
    // The back half of the liner's bore.
    for (let i = 0; i < AROUND; i++) {
      const [a, b] = [i, i + 1].map((k) => Math.PI + (Math.PI * k) / AROUND);
      const r = R - 0.002;
      const from = [r * Math.cos(a!), r * Math.sin(a!)] as const;
      const to = [r * Math.cos(b!), r * Math.sin(b!)] as const;
      quad(point(from[0], 0, from[1], 0, 0), point(to[0], 0, to[1], 0, 0), point(to[0], 0, to[1], 1, 0), point(from[0], 0, from[1], 1, 0));
    }
    // The cut faces' edges.
    if (wall > 0) {
      for (const side of [-1, 1]) {
        const z = 0.006;
        const inner = side * R;
        const outer = side * (R + wall);
        quad(point(inner, 0, z, 0, 0), point(outer, 0, z, 0, 1), point(outer, 0, z, 1, 1), point(inner, 0, z, 1, 0));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setAttribute('place', new THREE.Float32BufferAttribute(place, 2));
    geometry.setIndex(index);
    geometry.boundingBox = new THREE.Box3();
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { crownY: { value: 0 }, glow: { value: 0 }, faint: { value: new THREE.Color(WALL_HEAT.faint) }, strong: { value: new THREE.Color(WALL_HEAT.strong) } },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
  }

  /** Rings over the back half of the crown and down into its bowl. */
  private halfCrown(R: number, bowl: Bowl, point: (x: number, y: number, z: number, up: number, into: number) => number, quad: (a: number, b: number, c: number, d: number) => void): void {
    const radii = [...Array.from({ length: 17 }, (_, i) => (bowl.radius * i) / 16), bowl.radius * 1.001, R * 0.985];
    let last: number[] = [];
    radii.forEach((r, k) => {
      const ring = Array.from({ length: AROUND + 1 }, (_, i) => {
        const a = Math.PI + (Math.PI * i) / AROUND;
        return point(r * Math.cos(a), 0.003 - bowl.depthAt(r), r * Math.sin(a), 0, 0.45);
      });
      if (k > 0) for (let i = 0; i < AROUND; i++) quad(last[i]!, last[i + 1]!, ring[i + 1]!, ring[i]!);
      last = ring;
    });
  }

  /** Where the model hides its liner only the crown glows, or the light would stand in the air. */
  showLiner(on: boolean): void {
    this.mesh.geometry.setDrawRange(0, on ? Infinity : this.crownFaces);
  }

  update(m: CylinderMoment, crownY: number): void {
    const { chamber } = this;
    const area = chamber.crown + (2 * m.volume) / chamber.radius;
    this.glow = glowOf(m.wallHeat / area);
    this.mesh.visible = this.glow > 0.03;
    const u = this.mesh.material.uniforms;
    u.crownY!.value = crownY;
    u.glow!.value = this.glow;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
