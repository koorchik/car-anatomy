// Solids of a disc brake in the hub's frame: +X outboard along the wheel's axis, +Y up, +Z the way the car goes, the
// origin at the wheel's centre, scene units. A direction round the axis is an angle `a` from +Z over the top, so 90° is
// up and 180° is behind the axle; a rolling wheel turns towards smaller `a`.
//
// Two kinds of body, and each knows its own section by a half-plane through the axis: a turned one (a closed outline
// of [x, radius]) and a cast one (blocks, each a sector of a ring between two planes, with bores along the axis). So
// the section cut needs no boolean operation: the shader leaves a wedge of the body out (heat-material.ts) and the
// section drawn here closes it.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** A corner of an outline in the half-plane through the axis: [x, radius]. */
export type SectionPoint = readonly [x: number, r: number];
export type Outline = readonly SectionPoint[];

/** Edges sharper than this stay sharp. */
const CREASE = THREE.MathUtils.degToRad(32);

/** Round where the body is round, sharp at its edges. */
export function creased(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  return toCreasedNormals(g, CREASE);
}

/** One mesh of several closed solids. Surface coordinates go: nothing here has a texture. */
export function fuse(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const plain = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    return g;
  });
  const out = mergeGeometries(plain, false);
  if (!out) throw new Error('Could not merge the brake’s geometries');
  return out;
}

/** The body without its flat faces in the plane x from the radius r out, where another body covers them. */
export function withoutFace(g: THREE.BufferGeometry, x: number, r: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) if (![0, 1, 2].every((k) => Math.abs(p.getX(i + k) - x) < 1e-6 && Math.hypot(p.getY(i + k), p.getZ(i + k)) > r)) keep.push(i, i + 1, i + 2);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal'] as const) {
    const from = g.getAttribute(name);
    out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(keep.flatMap((i) => [from.getX(i), from.getY(i), from.getZ(i)])), 3));
  }
  return out;
}

/** (y, z) of the point at radius r in the direction a. */
export const around = (r: number, a: number): [y: number, z: number] => [r * Math.sin(a), r * Math.cos(a)];

/** A turned body: the closed outline, counter-clockwise with x to the right and r up, once round the axis. */
export function turned(outline: Outline, segments: number): THREE.BufferGeometry {
  // Round the outline the other way: a lathe faces out where its line runs along its axis.
  const points = [...outline, outline[0]!].reverse().map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-4), x));
  const g = new THREE.LatheGeometry(points, segments);
  // The lathe turns about +Y with its first meridian on +Z; its axis goes onto +X and +Z stays.
  g.rotateZ(-Math.PI / 2);
  return creased(g);
}

export const rect = (x0: number, x1: number, r0: number, r1: number): Outline => [
  [x0, r0],
  [x1, r0],
  [x1, r1],
  [x0, r1],
];

/** A round hole along the axis, from the block's inboard to its outboard plane. */
export interface Bore {
  r: number;
  a: number;
  radius: number;
}

/** A sector of a ring between the planes x0 and x1. A whole ring has a1 − a0 = 2π. */
export interface Block {
  x0: number;
  x1: number;
  r0: number;
  r1: number;
  a0: number;
  a1: number;
  bores?: readonly Bore[];
  bevel?: number;
}

/** Shape plane (u, v) = (z, y), so that extruding it runs along −X: turned about to +X below. */
const point = (r: number, a: number): THREE.Vector2 => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));

export function circle(r: number, a: number, radius: number, segments: number): THREE.Path {
  const c = point(r, a);
  return new THREE.Path(Array.from({ length: segments }, (_, i) => point(radius, (-i / segments) * 2 * Math.PI).add(c)));
}

/** The flat outline of a sector, its arcs in steps no longer than `step` radians. */
export function sector(r0: number, r1: number, a0: number, a1: number, step = Math.PI / 48): THREE.Shape {
  const n = Math.max(1, Math.ceil((a1 - a0) / step));
  const arc = (r: number): THREE.Vector2[] => Array.from({ length: n + 1 }, (_, i) => point(r, a0 + ((a1 - a0) * i) / n));
  return new THREE.Shape([...arc(r1), ...arc(r0).reverse()]);
}

/** A flat ring with its holes. */
export function ring(r0: number, r1: number, segments: number, holes: readonly THREE.Path[] = []): THREE.Shape {
  const shape = new THREE.Shape(Array.from({ length: segments }, (_, i) => point(r1, (i / segments) * 2 * Math.PI)));
  shape.holes.push(circle(0, 0, r0, segments), ...holes);
  return shape;
}

/** A flat shape made solid between the planes x0 and x1. The bevel takes metal away, so the sizes stay as asked. */
export function slab(shape: THREE.Shape, x0: number, x1: number, bevel = 0, bevelSegments = 2): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: x1 - x0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments,
    curveSegments: 1,
  });
  // The shape's plane is (z, y) and its normal −X, so the extrusion starts at the outboard plane and runs inboard.
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
  return creased(g.translate(x1 - bevel, 0, 0));
}

/** How finely a casting is cut: the steps round a bore, the longest step along an arc, rad, and the steps of a bevel. */
export interface CastDetail {
  bore: number;
  arc: number;
  bevel: number;
}
const FINE: CastDetail = { bore: 32, arc: Math.PI / 48, bevel: 2 };

export function cast(blocks: readonly Block[], detail: CastDetail = FINE): THREE.BufferGeometry {
  return fuse(
    blocks.map((b) => {
      const shape = b.a1 - b.a0 > 2 * Math.PI - 1e-6 ? ring(b.r0, b.r1, 72) : sector(b.r0, b.r1, b.a0, b.a1, detail.arc);
      for (const bore of b.bores ?? []) shape.holes.push(circle(bore.r, bore.a, bore.radius, detail.bore));
      return slab(shape, b.x0, b.x1, b.bevel ?? 0, detail.bevel);
    }),
  );
}

/** What a half-plane at `a` cuts out of the blocks. A bore is cut through its middle or not at all. */
export function castSection(blocks: readonly Block[], a: number): Outline[] {
  return blocks.flatMap((b) => {
    if (a < b.a0 || a > b.a1) return [];
    const cut = (b.bores ?? []).filter((bore) => Math.abs(bore.a - a) < 1e-6).sort((p, q) => p.r - q.r);
    const out: Outline[] = [];
    let from = b.r0;
    for (const bore of cut) {
      out.push(rect(b.x0, b.x1, from, bore.r - bore.radius));
      from = bore.r + bore.radius;
    }
    out.push(rect(b.x0, b.x1, from, b.r1));
    return out;
  });
}

/** The outlines as flat faces standing in the half-planes `a` they are cut by. */
export function sectionFaces(cuts: ReadonlyArray<{ a: number; outlines: readonly Outline[] }>): THREE.BufferGeometry | null {
  const parts = cuts.flatMap(({ a, outlines }) => {
    const [y, z] = around(1, a);
    const stand = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, y, z), new THREE.Vector3(0, -z, y));
    return outlines.map((o) => new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, r]) => new THREE.Vector2(x, r)))).applyMatrix4(stand));
  });
  return parts.length > 0 ? fuse(parts) : null;
}

/** A bar of radius r along the axis from x0 to x1, its middle at (radius, a). */
export function bar(r: number, x0: number, x1: number, radius: number, a: number, segments = 16): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, x1 - x0, segments).rotateZ(-Math.PI / 2);
  const [y, z] = around(radius, a);
  return g.translate((x0 + x1) / 2, y, z);
}
