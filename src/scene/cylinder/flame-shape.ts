// The flame as one closed surface over the core's 240 rays (src/combustion/chamber.ts). Each ray runs from the plug to the
// flame's radius; where a wall stands nearer, its end lies on that wall, straight up, down or in from where the sphere
// would have carried it, so the surface spreads along the piston and the roof as the flame does. Rays simply cut off at
// the wall would join across the corners and lose up to a third of the volume of a flat chamber. What is left, up to 4 %
// of facets, one factor for the whole surface takes out: the drawn volume is the computed one, and no point goes more
// than about 1 % past a wall.
//
// Axes and metres are the core's: z up from the deck, x along the ridge, y across it.

import * as THREE from 'three';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { RAY_COUNT, RAYS, wallDistances, type Chamber } from '../../combustion/chamber.ts';
import { flameOf, newFlame, raySolidAngle } from '../../combustion/flame.ts';
import type { CubicMetres, Metres } from '../../shared/units.ts';
import { jetReach } from './jet-lobes.ts';

/** Triangles over the ends of the rays, facing outwards. The directions never change, so neither does the list. */
let triangles: Uint16Array | null = null;
export function flameTriangles(): Uint16Array {
  if (triangles) return triangles;
  const points: THREE.Vector3[] = [];
  const number = new Map<THREE.Vector3, number>();
  for (let i = 0; i < RAY_COUNT; i++) {
    const p = new THREE.Vector3(RAYS.x[i], RAYS.y[i], RAYS.z[i]);
    points.push(p);
    number.set(p, i);
  }
  const list: number[] = [];
  for (const face of new ConvexHull().setFromPoints(points).faces) {
    const ring: number[] = [];
    let edge = face.edge;
    do {
      ring.push(number.get(edge.head().point)!);
      edge = edge.next;
    } while (edge !== face.edge);
    for (let k = 2; k < ring.length; k++) list.push(ring[0]!, ring[k - 1]!, ring[k]!);
  }
  triangles = Uint16Array.from(list);
  return triangles;
}

/** Volume inside a closed surface of these points. */
export function enclosedVolume(points: ArrayLike<number>, faces: Uint16Array): CubicMetres {
  let v = 0;
  for (let k = 0; k < faces.length; k += 3) {
    const a = faces[k]! * 3;
    const b = faces[k + 1]! * 3;
    const c = faces[k + 2]! * 3;
    const bx = points[b]!;
    const by = points[b + 1]!;
    const bz = points[b + 2]!;
    const cx = points[c]!;
    const cy = points[c + 1]!;
    const cz = points[c + 2]!;
    v += points[a]! * (by * cz - bz * cy) - points[a + 1]! * (bx * cz - bz * cx) + points[a + 2]! * (bx * cy - by * cx);
  }
  return (v / 6) as CubicMetres;
}

export class FlameShape {
  /** Ends of the rays from the plug's gap, m. */
  readonly points = new Float32Array(RAY_COUNT * 3);
  /** 1 where the front still has fresh charge before it, 0 where it has met a wall. */
  readonly free = new Float32Array(RAY_COUNT);
  /** The way still open before the front along each ray, m; 0 where it has met a wall. */
  readonly room = new Float32Array(RAY_COUNT);
  /** Of the flame in the record's own terms (flameOf), m³. */
  volume = 0 as CubicMetres;
  private readonly walls = new Float64Array(RAY_COUNT);
  private readonly flame = newFlame();
  /** Its share of the cylinder. */
  private filled = 0;

  /** The flame of this radius in a cylinder whose piston is `travel` below its TDC; `jets` draws a pre-chamber's, as much of it. */
  set(ch: Chamber, travel: Metres, radius: Metres, cylinderVolume: CubicMetres, jets = false): void {
    wallDistances(ch, travel, this.walls);
    this.volume = flameOf(this.walls, raySolidAngle(this.walls, cylinderVolume), radius, this.flame).volume;
    this.filled = this.volume / cylinderVolume;
    let k = this.place(ch, travel, radius, 1, jets);
    // Lobes hold more than a ball, and what the walls cut off them grows elsewhere: drawn again until as much is there.
    for (let again = 0, by = 1; jets && again < 6 && Math.abs(k - 1) > 0.004; again++) k = this.place(ch, travel, radius, (by *= k), true);
    const { points } = this;
    for (let i = 0; i < points.length; i++) points[i] = points[i]! * k;
  }

  /** The rays' ends at `by` of the radius; gives back what is still missing, as a factor of the length. */
  private place(ch: Chamber, travel: Metres, radius: Metres, by: number, jets: boolean): number {
    const { points, free, room, walls, filled } = this;
    const slope = ch.ridge / ch.radius;
    const bottom = -(ch.gap + travel) - ch.plugHeight;
    const roof = ch.ridge - ch.plugHeight;
    for (let i = 0; i < RAY_COUNT; i++) {
      const reach = jets ? radius * by * jetReach(i, filled) : radius;
      let x = reach * RAYS.x[i]! + ch.plugOffset;
      let y = reach * RAYS.y[i]!;
      const out = Math.sqrt(x * x + y * y);
      if (out > ch.radius) {
        x *= ch.radius / out;
        y *= ch.radius / out;
      }
      const top = roof - slope * Math.abs(y);
      const z = reach * RAYS.z[i]!;
      points[i * 3] = x - ch.plugOffset;
      points[i * 3 + 1] = y;
      points[i * 3 + 2] = z < bottom ? bottom : z > top ? top : z;
      free[i] = walls[i]! > reach ? 1 : 0;
      room[i] = Math.max(0, walls[i]! - reach);
    }
    const drawn = enclosedVolume(points, flameTriangles());
    return drawn > 0 ? Math.cbrt(this.volume / drawn) : 1;
  }
}

/**
 * The same surface cut finer, each triangle into nine: every point is a mix of three of the rays, the first RAY_COUNT the
 * rays themselves. It gives the wrinkles of the front something to bend without moving the surface.
 */
export interface FineSurface {
  readonly count: number;
  readonly faces: Uint16Array;
  /** Three rays of each point and their shares. */
  readonly rays: Uint16Array;
  readonly shares: Float32Array;
}
const CUTS = 3;
let fine: FineSurface | null = null;
export function fineSurface(): FineSurface {
  if (fine) return fine;
  const coarse = flameTriangles();
  const rays: number[] = [];
  const shares: number[] = [];
  const known = new Map<string, number>();
  const point = (list: ReadonlyArray<readonly [ray: number, part: number]>): number => {
    const used = list.filter(([, part]) => part > 0).sort((a, b) => a[0] - b[0]);
    const key = used.map(([ray, part]) => `${ray}:${part}`).join(' ');
    const seen = known.get(key);
    if (seen !== undefined) return seen;
    const n = rays.length / 3;
    for (let k = 0; k < 3; k++) {
      rays.push(used[k]?.[0] ?? used[0]![0]);
      shares.push((used[k]?.[1] ?? 0) / CUTS);
    }
    known.set(key, n);
    return n;
  };
  for (let i = 0; i < RAY_COUNT; i++) point([[i, CUTS]]);
  const faces: number[] = [];
  for (let t = 0; t < coarse.length; t += 3) {
    const [a, b, c] = [coarse[t]!, coarse[t + 1]!, coarse[t + 2]!];
    const at = (i: number, j: number): number => point([[a, CUTS - i - j], [b, i], [c, j]]);
    for (let i = 0; i < CUTS; i++) {
      for (let j = 0; j < CUTS - i; j++) {
        faces.push(at(i, j), at(i + 1, j), at(i, j + 1));
        if (i + j < CUTS - 1) faces.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      }
    }
  }
  fine = { count: rays.length / 3, faces: Uint16Array.from(faces), rays: Uint16Array.from(rays), shares: Float32Array.from(shares) };
  return fine;
}
