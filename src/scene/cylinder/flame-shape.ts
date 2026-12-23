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
  /** Of the flame in the record's own terms (flameOf), m³. */
  volume = 0 as CubicMetres;
  private readonly walls = new Float64Array(RAY_COUNT);
  private readonly flame = newFlame();

  /** The flame of this radius in a cylinder whose piston is `travel` below its TDC. */
  set(ch: Chamber, travel: Metres, radius: Metres, cylinderVolume: CubicMetres): void {
    const { points, free, walls } = this;
    wallDistances(ch, travel, walls);
    this.volume = flameOf(walls, raySolidAngle(walls, cylinderVolume), radius, this.flame).volume;
    const slope = ch.ridge / ch.radius;
    const bottom = -(ch.gap + travel) - ch.plugHeight;
    const roof = ch.ridge - ch.plugHeight;
    for (let i = 0; i < RAY_COUNT; i++) {
      let x = radius * RAYS.x[i]! + ch.plugOffset;
      let y = radius * RAYS.y[i]!;
      const out = Math.sqrt(x * x + y * y);
      if (out > ch.radius) {
        x *= ch.radius / out;
        y *= ch.radius / out;
      }
      const top = roof - slope * Math.abs(y);
      const z = radius * RAYS.z[i]!;
      points[i * 3] = x - ch.plugOffset;
      points[i * 3 + 1] = y;
      points[i * 3 + 2] = z < bottom ? bottom : z > top ? top : z;
      free[i] = walls[i]! > radius ? 1 : 0;
    }
    const drawn = enclosedVolume(points, flameTriangles());
    const k = drawn > 0 ? Math.cbrt(this.volume / drawn) : 1;
    for (let i = 0; i < points.length; i++) points[i] = points[i]! * k;
  }
}
