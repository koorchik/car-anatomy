// The way of a car over the road, drawn on it as a thin band (stage B5e): laid out at once for a whole recorded stop and
// shown up to a moment by the length of the draw range, as the marks of its wheels are (skid-trails.ts). With the way
// goes the outline of the car itself, for a car that is not drawn otherwise. Two meshes at most, a draw call each.
//
// In the frame of the balance model: forward is −Z and left −X, the origin under the centre of mass at the moment shown.

import * as THREE from 'three';
import { SCENE_PER_M } from '../../shared/units.ts';

/** Over the road, scene units: over the wheels' marks. */
const Y = -0.018;
/** The outline's line, m. */
const LINE_M = 0.07;

/** A place of the centre of mass: m along the road, m to the left, heading to the left, rad, and the time, s. */
export type PathPoint = readonly [x: number, y: number, yaw: number, t: number];

export interface PathCar {
  /** The car's ends ahead of its centre of mass, and half its width, m. */
  noseM: number;
  tailM: number;
  halfWidthM: number;
}

/** The corners of a car seen from above, m ahead and to the left, the nose narrower so that it tells itself. */
export const carOutline = ({ noseM, tailM, halfWidthM: w }: PathCar): Array<readonly [ahead: number, left: number]> => [
  [tailM, w * 0.94], [tailM + 0.25, w], [noseM - 0.9, w], [noseM - 0.25, w * 0.86], [noseM, w * 0.5],
  [noseM, -w * 0.5], [noseM - 0.25, -w * 0.86], [noseM - 0.9, -w], [tailM + 0.25, -w], [tailM, -w * 0.94],
];

export class PathTrace {
  readonly group = new THREE.Group();
  private readonly band: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly outline: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private readonly points: readonly PathPoint[];
  /** The road's own frame: it goes back under the car shown. */
  private readonly road = new THREE.Group();

  constructor(points: readonly PathPoint[], { color, widthM, car = null, opacity = 1 }: { color: string; widthM: number; car?: PathCar | null; opacity?: number }) {
    this.points = points;
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    const position: number[] = [];
    const index: number[] = [];
    points.forEach(([x, y], i) => {
      const [bx, by] = points[Math.max(0, i - 1)]!;
      const [ax, ay] = points[Math.min(points.length - 1, i + 1)]!;
      const length = Math.hypot(ax - bx, ay - by) || 1;
      const [nx, ny] = [-(ay - by) / length, (ax - bx) / length];
      for (const side of [widthM / 2, -widthM / 2]) position.push(-(y + side * ny) * SCENE_PER_M, 0, -(x + side * nx) * SCENE_PER_M);
      if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    });
    this.band = flat(position, index, material);
    this.band.position.y = Y;
    this.road.add(this.band);
    if (car) {
      const corners = carOutline(car);
      const p: number[] = [];
      const ix: number[] = [];
      // A closed line: every corner twice, inside and out, the ring joined to its start.
      corners.forEach(([a, l], i) => {
        const inset = (v: number, by: number): number => v - Math.sign(v) * by;
        p.push(-l * SCENE_PER_M, 0, -a * SCENE_PER_M, -inset(l, LINE_M) * SCENE_PER_M, 0, -inset(a, LINE_M) * SCENE_PER_M);
        const n = (i + 1) % corners.length;
        ix.push(2 * i, 2 * i + 1, 2 * n, 2 * i + 1, 2 * n + 1, 2 * n);
      });
      this.outline = flat(p, ix, material);
      this.outline.position.y = Y;
      this.road.add(this.outline);
    }
    this.group.add(this.road);
  }

  /** Which of the bands on the road is drawn over which: they all lie at one height. */
  setOrder(order: number): void {
    this.group.traverse((o) => (o.renderOrder = order));
  }

  /** The way up to `t`, s of its own record, seen from a centre of mass at x along the road and y to its left, m; `base` is where that stands along Z, scene units. */
  show(t: number, x: number, y: number, base: number): void {
    const { points } = this;
    this.road.position.set(y * SCENE_PER_M, 0, base + x * SCENE_PER_M);
    let i = 0;
    let hi = points.length - 1;
    while (i < hi) {
      const mid = (i + hi + 1) >> 1;
      if (points[mid]![3] <= t) i = mid;
      else hi = mid - 1;
    }
    this.band.visible = i > 0;
    this.band.geometry.setDrawRange(0, 6 * i);
    if (!this.outline) return;
    const a = points[i]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const f = b[3] > a[3] ? Math.min(1, Math.max(0, (t - a[3]) / (b[3] - a[3]))) : 0;
    const at = (k: 0 | 1 | 2): number => a[k] + (b[k] - a[k]) * f;
    this.outline.position.set(-at(1) * SCENE_PER_M, Y, -at(0) * SCENE_PER_M);
    this.outline.rotation.y = at(2);
  }

  dispose(): void {
    this.band.geometry.dispose();
    this.band.material.dispose();
    this.outline?.geometry.dispose();
  }
}

function flat(position: number[], index: number[], material: THREE.MeshBasicMaterial): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  mesh.userData.noFit = true;
  mesh.raycast = () => {};
  return mesh;
}
