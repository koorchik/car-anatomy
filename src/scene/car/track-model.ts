// The drive's test circuit under the car (stage C6b): the circuit's asphalt LAP_TRACK_WIDTH_M wide along its centre
// line, white edge lines and the start line. As on the straight (road-model.ts) the car stays where the camera frames
// it, facing ahead, and the circuit turns and moves under it (setPose), so the camera follows the car round the lap.
// Two meshes, built once: the drive shares the overview's draw budget (tests/car-detail).

import * as THREE from 'three';
import { merge } from '../geometry.ts';
import { LAP_TRACK_WIDTH_M, type TrackPathSpec } from '../../vehicle/track-path.ts';

const UNIT = 10;
/** The painted lines' width and how far inside the edge they run, m [illustration]. */
const LINE_M = 0.15;
const LINE_IN_M = 0.3;
/** The start line's depth along the track, m [illustration]. */
const START_M = 0.6;

/**
 * A strip along the loop between `from` and `to` metres left of the centre line (negative: right), as scene
 * coordinates of the plan: scene x is the plan's y, scene z the plan's x (setPose turns it under the car).
 */
function strip(path: TrackPathSpec, from: number, to: number, y: number): THREE.BufferGeometry {
  const { x: X, y: Y } = path;
  const n = X.length;
  const pos = new Float32Array((n + 1) * 2 * 3);
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    const j = (i + 1) % n;
    const h = (i + n - 1) % n;
    // The normal to the left, from the neighbours either side.
    const dx = X[j]! - X[h]!;
    const dy = Y[j]! - Y[h]!;
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l;
    const ny = dx / l;
    for (const [m, off] of [[0, from], [1, to]] as const) {
      const o = (k * 2 + m) * 3;
      pos[o] = (Y[i]! + ny * off) * UNIT;
      pos[o + 1] = y;
      pos[o + 2] = (X[i]! + nx * off) * UNIT;
    }
  }
  const index: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = k * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // The plan's axes swapped make a mirror image: turn the faces up if they came out facing down.
  const normal = g.getAttribute('normal') as THREE.BufferAttribute;
  if (normal.getY(0) < 0) {
    for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2]!, index[t + 1]!];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  return g;
}

export class TrackModel {
  readonly group = new THREE.Group();
  private readonly owned: Array<THREE.BufferGeometry | THREE.Material> = [];
  private readonly turned = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor(path: TrackPathSpec) {
    const asphalt = this.own(new THREE.MeshStandardMaterial({ color: '#30363a', roughness: 0.95, metalness: 0 }));
    const paint = this.own(new THREE.MeshStandardMaterial({ color: '#e8e6dc', roughness: 0.7, metalness: 0 }));
    const half = LAP_TRACK_WIDTH_M / 2;
    this.group.add(new THREE.Mesh(this.own(strip(path, half, -half, -0.03)), asphalt));
    const edge = half - LINE_IN_M;
    // The start line: across the track at the loop's start, along its first metres.
    const x0 = path.x[0]!;
    const y0 = path.y[0]!;
    const h = Math.atan2(path.y[1]! - y0, path.x[1]! - x0);
    const start = new THREE.PlaneGeometry(2 * edge * UNIT, START_M * UNIT);
    start.deleteAttribute('uv');
    start.rotateX(-Math.PI / 2);
    // The plane's x across, z along; in the swapped axes the track's direction (cos h, sin h) is scene (sin h, cos h).
    start.rotateY(h);
    start.translate(y0 * UNIT, -0.02, x0 * UNIT);
    const lines = merge([strip(path, edge, edge - LINE_M, -0.02), strip(path, -edge + LINE_M, -edge, -0.02), start]);
    this.group.add(new THREE.Mesh(this.own(lines), paint));
    for (const mesh of this.group.children as THREE.Mesh[]) mesh.receiveShadow = true;
  }

  /** Meshes drawn: for the budget. */
  get meshCount(): number {
    return this.group.children.length;
  }

  /** Turns and moves the circuit so the car at (x, y) on it heading `yaw` (plan frame, rad) stands at the origin facing +z. */
  setPose(x: number, y: number, yaw: number): void {
    const g = this.group;
    g.rotation.set(0, -yaw, 0);
    this.turned.set(y * UNIT, 0, x * UNIT).applyAxisAngle(TrackModel.UP, -yaw);
    g.position.set(-this.turned.x, 0, -this.turned.z);
  }

  private own<T extends THREE.BufferGeometry | THREE.Material>(o: T): T {
    this.owned.push(o);
    return o;
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
  }
}
