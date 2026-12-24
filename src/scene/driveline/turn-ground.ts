// The ground a car turns on, under the page's car (stage V5d; made for any scene with a turn): a round pad of asphalt in
// the grass with the circle painted on it, the place where something happens to the car marked across it, the wheels'
// trails, and whatever else stands on the ground. The page's car stays where the camera frames it, and the ground moves
// and turns under it.
//
// The plane is a record's (k2-record.ts): x forward at the start, y to the left, the circle's centre at (0, radiusM). In
// the ground's frame a point (x, y) of it is drawn at (−10·y, 0, −10·x), as a car of train.ts looks along −Z.

import * as THREE from 'three';
import { GRASS_CELL_M, RibbonBuilder, ROAD_COLOURS, RoadLook } from '../car/road-look.ts';
import type { ViewMode } from '../model-types.ts';
import { M } from './train.ts';

/** The pad's reach past the circle and the grass past the pad, m; the painted line's width and the strokes across it, m [illustration]. */
export const PAD = { pastM: 34, grassM: 90, lineM: 0.15, strokeM: 0.7, strokeEveryM: 5, gasM: 0.5, gasReachM: 5 } as const;
/** A chord of the painted circle is this long, m: on the smallest one the line is still round. */
const CHORD_M = 0.7;
/** A trail lies this much over the road, scene units, and is this wide, m. */
const TRAIL_Y = 0.03;

/** A point of the plane in the ground's frame. */
export const onGround = (x: number, y: number, out: THREE.Vector3): THREE.Vector3 => out.set(-y * M, 0, -x * M);

export interface TurnGroundOptions {
  radiusM: number;
  /** The mark across the circle, by its angle about the centre, rad (−π/2 is where the circle heads along x), and its colour. */
  mark?: { angle: number; color: string };
  /** The painted circle alone, for a second car on the pad of the first one's ground. */
  bare?: boolean;
  /** The colour of the circle where a car has one of its own; absent: the road's white. */
  paint?: string;
}

/** What a wheel, or an axle's middle, left on the ground: `x, y` a sample on the plane, and how wide, m. */
export interface Trail {
  path: ArrayLike<number>;
  widthM: number;
}

/** Trails of one car in one colour, as one mesh that is drawn up to a moment of the run. */
export class WheelTrails {
  readonly mesh: THREE.Mesh;
  private readonly strips: number;
  private readonly last: number;
  private readonly from: number;

  /** All paths have the same samples; `from` is the first one drawn. */
  constructor(trails: readonly Trail[], { color, opacity = 1, from = 0 }: { color: string; opacity?: number; from?: number }) {
    const samples = trails[0]!.path.length / 2;
    const drawn = Math.max(2, samples - from);
    const pos = new Float32Array(trails.length * drawn * 6);
    const index: number[] = [];
    trails.forEach(({ path, widthM }, k) => {
      let [nx, ny] = [0, 1];
      for (let i = 0; i < drawn; i++) {
        const s = Math.min(samples - 1, from + i);
        const [a, b] = [Math.max(0, s - 1), Math.min(samples - 1, s + 1)];
        const [dx, dy] = [path[2 * b]! - path[2 * a]!, path[2 * b + 1]! - path[2 * a + 1]!];
        const way = Math.hypot(dx, dy);
        // A car that hardly moves keeps the way it was going.
        if (way > 1e-6) [nx, ny] = [-dy / way, dx / way];
        for (const [e, side] of [0.5, -0.5].entries()) {
          const o = 6 * (k * drawn + i) + 3 * e;
          pos[o] = -(path[2 * s + 1]! + side * widthM * ny) * M;
          pos[o + 1] = TRAIL_Y;
          pos[o + 2] = -(path[2 * s]! + side * widthM * nx) * M;
        }
      }
    });
    // Sample by sample through all the trails, so that a share of the indices is all of them up to a moment.
    for (let i = 1; i < drawn; i++) {
      for (let k = 0; k < trails.length; k++) {
        const v = 2 * (k * drawn + i);
        index.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = -1;
    this.strips = trails.length;
    this.last = drawn - 1;
    this.from = from;
  }

  /** Draws them up to `sample`, a whole one or between two. */
  upTo(sample: number): void {
    const i = Math.min(this.last, Math.max(0, Math.floor(sample - this.from)));
    this.mesh.geometry.setDrawRange(0, i * this.strips * 6);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export class TurnGround {
  /** Stands in the stage's scene, turned about the page's car. */
  readonly group = new THREE.Group();
  /** What stands on the ground goes here, in its frame. */
  readonly on = new THREE.Group();
  readonly look = new RoadLook();
  private readonly geometry: THREE.BufferGeometry;

  constructor({ radiusM, mark, bare = false, paint = ROAD_COLOURS.paint }: TurnGroundOptions) {
    const b = new RibbonBuilder();
    /** A ring round the circle's centre between two radii, or the part of it from one angle to another. */
    const ring = (r0: number, r1: number, from = 0, to = 2 * Math.PI, chordM = 3): void => {
      const n = Math.max(1, Math.ceil(((to - from) * r1) / chordM));
      let [a0, b0] = [-1, -1];
      for (let i = 0; i <= n; i++) {
        const at = from + ((to - from) * i) / n;
        const [c, s] = [Math.cos(at), Math.sin(at)];
        // Round to the left the centre is on the left.
        const [a1, b1] = [b.vertex(r0 * c, radiusM + r0 * s), b.vertex(r1 * c, radiusM + r1 * s)];
        if (i > 0) b.quad(a0, b0, a1, b1);
        [a0, b0] = [a1, b1];
      }
    };
    const pad = radiusM + PAD.pastM;
    const grass = Math.ceil((pad + PAD.grassM) / GRASS_CELL_M) * GRASS_CELL_M;
    if (!bare) {
      b.set('grass', ROAD_COLOURS.grass);
      ring(0, grass, 0, 2 * Math.PI, 30);
      b.set('asphalt', ROAD_COLOURS.asphalt);
      ring(0, pad);
    }
    b.set('paint', paint);
    ring(radiusM - PAD.lineM / 2, radiusM + PAD.lineM / 2, 0, 2 * Math.PI, CHORD_M);
    // Strokes across the line, so its passing shows the speed.
    const strokes = Math.max(6, Math.round((2 * Math.PI * radiusM) / PAD.strokeEveryM));
    const half = PAD.lineM / 2 / radiusM;
    for (let i = 0; i < strokes; i++) {
      const at = -Math.PI / 2 + (2 * Math.PI * i) / strokes;
      ring(radiusM - PAD.strokeM / 2, radiusM + PAD.strokeM / 2, at - half, at + half);
    }
    if (mark) {
      b.set('paint', mark.color);
      const reach = Math.min(PAD.gasReachM, 0.6 * radiusM);
      ring(radiusM - reach, radiusM + reach, mark.angle - PAD.gasM / 2 / radiusM, mark.angle + PAD.gasM / 2 / radiusM);
    }
    this.geometry = b.build();
    const road = this.look.mesh(this.geometry);
    road.raycast = () => {};
    // The road's own scene looks along +Z.
    road.rotation.y = Math.PI;
    this.on.add(road);
    this.group.add(this.on);
  }

  /** The ground as the page's car stands on it: its origin at (x, y) of the plane, heading `yaw`. */
  place(x: number, y: number, yaw: number): void {
    onGround(-x, -y, this.on.position);
    this.group.rotation.y = -yaw;
  }

  setView(view: ViewMode): void {
    this.look.setView(view);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.look.dispose();
  }
}
