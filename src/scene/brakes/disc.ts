// The disc: two cheeks with vanes between them, or one plate, with real holes through it, dimples or grooves in its
// faces, and the hat that carries it on the hub. A face is a flat outline with its holes left out, so no boolean
// operation is needed: a dimple is a hole in the outer two millimetres with the rest of the cheek behind it.

import * as THREE from 'three';
import type { DiscBrake } from '../../brakes/spec.ts';
import { MM } from '../geometry.ts';
import { vaneWidth, type CornerLayout } from './layout.ts';
import { around, circle, fuse, rect, ring, sector, slab, type Outline } from './shapes.ts';

/** Hole through a disc and dimple in its face, mm across; how deep dimples and grooves go [typical]. */
const DRILL_MM = 5.5;
const DIMPLE_MM = 7;
const DIMPLE_DEPTH_MM = 2;
const GROOVE_MM = { width: 3.2, depth: 1.6, count: 8 };
/** Rows of holes from the inner edge outwards. Neighbouring channels take the rows in turn, which makes the spirals. */
const HOLE_ROWS = 9;
const HOLES_PER_CHANNEL = 2;
/** A solid disc has no channels to drill into: its holes stand as if it had this many. */
const SOLID_CHANNELS = 48;

export interface Detail {
  /** Steps round the disc and round a hole. */
  round: number;
  hole: number;
  /** Holes to a channel between two vanes; as many as are drilled when left out. */
  perChannel?: number;
}
export const DETAIL: Readonly<Record<'high' | 'low', Detail>> = { high: { round: 144, hole: 10 }, low: { round: 72, hole: 6 } };

/** Centres of the holes: in the middle of the channels, never over a vane. */
function holeCentres(brake: DiscBrake, l: CornerLayout, perChannel = HOLES_PER_CHANNEL): Array<{ r: number; a: number }> {
  const channels = brake.vanes || SOLID_CHANNELS;
  const from = l.innerR + 8 * MM;
  const pitch = (l.outerR - 8 * MM - from) / (HOLE_ROWS - 1);
  return Array.from({ length: channels * perChannel }, (_, i) => {
    const channel = i % channels;
    const row = (channel + Math.floor(i / channels) * Math.round(HOLE_ROWS / 2)) % HOLE_ROWS;
    return { r: from + row * pitch, a: ((channel + 0.5) / channels) * 2 * Math.PI };
  });
}

/** Slanted slots, swept back like the grooves of a road disc. */
function grooves(l: CornerLayout): THREE.Path[] {
  const steps = 10;
  const half = (GROOVE_MM.width * MM) / 2;
  const [from, to] = [l.innerR + 5 * MM, l.outerR - 5 * MM];
  return Array.from({ length: GROOVE_MM.count }, (_, k) => {
    const side = (s: 1 | -1): THREE.Vector2[] =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const r = from + ((to - from) * i) / steps;
        const a = (k / GROOVE_MM.count) * 2 * Math.PI + 0.42 * (i / steps) + (s * half) / r;
        return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
      });
    return new THREE.Path([...side(1), ...side(-1).reverse()]);
  });
}

/** The rubbing ring: its cheeks and, of a two-piece disc, the lugs its hat is bolted to. */
export function ringGeometry(brake: DiscBrake, l: CornerLayout, detail: Detail): THREE.BufferGeometry {
  const solid = brake.vanes === 0;
  const holes =
    brake.face === 'drilled' ? holeCentres(brake, l, detail.perChannel).map((h) => circle(h.r, h.a, (DRILL_MM * MM) / 2, detail.hole))
    : brake.face === 'dimpled' ? holeCentres(brake, l, detail.perChannel).map((h) => circle(h.r, h.a, (DIMPLE_MM * MM) / 2, detail.hole))
    : brake.face === 'grooved' ? grooves(l)
    : [];
  const depth = (brake.face === 'dimpled' ? DIMPLE_DEPTH_MM : GROOVE_MM.depth) * MM;
  const plate = (x0: number, x1: number, through: readonly THREE.Path[] = []): THREE.BufferGeometry => slab(ring(l.innerR, l.outerR, detail.round, through), x0, x1);
  const parts: THREE.BufferGeometry[] = [];
  if (brake.face === 'plain' || brake.face === 'drilled') {
    if (solid) parts.push(plate(l.ringIn, l.ringOut, holes));
    else parts.push(plate(l.ringIn, l.ringIn + l.cheek, holes), plate(l.ringOut - l.cheek, l.ringOut, holes));
  } else {
    parts.push(plate(l.ringIn, l.ringIn + depth, holes), plate(l.ringOut - depth, l.ringOut, holes));
    if (solid) parts.push(plate(l.ringIn + depth, l.ringOut - depth));
    else parts.push(plate(l.ringIn + depth, l.ringIn + l.cheek), plate(l.ringOut - l.cheek, l.ringOut - depth));
  }
  if (brake.hat === 'two-piece') {
    const { x0, x1 } = lugPlanes(l);
    for (const a of boltAngles()) parts.push(slab(sector(l.lugR, l.innerR + 0.5 * MM, a - LUG_HALF, a + LUG_HALF), x0, x1));
  }
  return fuse(parts);
}

const BOLTS = 10;
const LUG_HALF = 0.11;
const boltAngles = (): number[] => Array.from({ length: BOLTS }, (_, i) => ((i + 0.5) / BOLTS) * 2 * Math.PI);
/** The lugs lie behind the outboard face, and the hat's flange on them. */
const lugPlanes = (l: CornerLayout): { x0: number; x1: number } => ({ x0: l.ringOut - l.cheek, x1: l.ringOut - 3.5 * MM });

/** The ring in a section through its axis: its cheeks. */
export const ringSection = (l: CornerLayout, vented: boolean): Outline[] =>
  vented ? [rect(l.ringIn, l.ringIn + l.cheek, l.innerR, l.outerR), rect(l.ringOut - l.cheek, l.ringOut, l.innerR, l.outerR)] : [rect(l.ringIn, l.ringOut, l.innerR, l.outerR)];

/** Vanes between the cheeks, straight and evenly round. */
export function vanes(brake: DiscBrake, l: CornerLayout, material: THREE.Material): THREE.InstancedMesh {
  const long = l.outerR - l.innerR - 3 * MM;
  const box = new THREE.BoxGeometry(l.ringOut - l.ringIn - 2 * l.cheek, long, vaneWidth(brake.vanes, l.innerR));
  box.deleteAttribute('uv');
  return roundAxis(box, Array.from({ length: brake.vanes }, (_, i) => (i / brake.vanes) * 2 * Math.PI), (l.innerR + l.outerR) / 2, (l.ringIn + l.ringOut) / 2, material);
}

/** Copies of a part built pointing outwards along +Y, each at its angle, the radius and the plane given. */
export function roundAxis(geometry: THREE.BufferGeometry, angles: readonly number[], r: number, x: number, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, angles.length);
  const at = new THREE.Matrix4();
  angles.forEach((a, i) => {
    const [y, z] = around(1, a);
    at.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, y, z), new THREE.Vector3(0, -z, y)).setPosition(x, r * y, r * z);
    mesh.setMatrixAt(i, at);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

/** The hat: its plate on the hub, its wall and the flange that meets the ring. */
export function hatOutline(brake: DiscBrake, l: CornerLayout): Outline {
  const plateIn = l.hubFace - l.hatPlate;
  const bore = 0.34;
  // A one-piece disc grows out of the outboard cheek; a two-piece hat lies on the ring's lugs.
  const [x0, x1, reach] = brake.hat === 'one-piece' ? [l.ringOut - Math.min(2 * l.cheek, l.hatFlange), l.ringOut, l.innerR] : [lugPlanes(l).x1, lugPlanes(l).x1 + l.hatFlange, l.innerR - 1 * MM];
  return [
    [plateIn, bore],
    [l.hubFace, bore],
    [l.hubFace, l.hatOuterR - 2 * MM],
    [l.hubFace - 2 * MM, l.hatOuterR],
    [x1, l.hatOuterR],
    [x1, reach],
    [x0, reach],
    [x0, l.hatInnerR],
    [plateIn, l.hatInnerR],
  ];
}

/** Heads of the bolts of a two-piece disc, on the hat's flange. */
export function bolts(l: CornerLayout, material: THREE.Material): THREE.InstancedMesh {
  const head = new THREE.CylinderGeometry(3.6 * MM, 3.6 * MM, 4 * MM, 6).rotateZ(-Math.PI / 2);
  head.deleteAttribute('uv');
  return roundAxis(head, boltAngles(), (l.lugR + l.innerR) / 2 - 0.5 * MM, lugPlanes(l).x1 + l.hatFlange + 2 * MM, material);
}

/** The hub with its flange inside the hat, the spigot that centres the disc and the wheel, and the bearing inboard. */
export function hubOutline(l: CornerLayout): Outline {
  const flangeOut = l.hubFace - l.hatPlate;
  const flangeR = Math.min(0.72, l.hatInnerR - 5 * MM);
  const inboard = -0.8;
  return [
    [inboard, 0],
    [l.hubFace + 13 * MM, 0],
    [l.hubFace + 13 * MM, 0.27],
    [l.hubFace + 10 * MM, 0.33],
    [flangeOut, 0.33],
    [flangeOut, flangeR],
    [flangeOut - 11 * MM, flangeR],
    [flangeOut - 16 * MM, 0.42],
    [inboard, 0.42],
  ];
}

/** Dabs of temperature paint on the edge of each cheek: three side by side, at three places round the disc. */
export function paintDabs(l: CornerLayout, material: THREE.Material): THREE.InstancedMesh {
  const long = 24 * MM;
  const pitch = (long + 5 * MM) / l.outerR;
  const half = long / 2 / l.outerR;
  const wide = Math.min(l.cheek * 0.8, 8 * MM); // A solid disc's two rows meet in its middle and leave a gap.
  // Built round +Z's neighbour at a = 90°, where the outward direction is +Y, as roundAxis turns it.
  const dab = slab(sector(l.outerR + 0.1 * MM, l.outerR + 0.9 * MM, Math.PI / 2 - half, Math.PI / 2 + half, half / 3), -wide / 2, wide / 2);
  const angles = [0, 1, 2].flatMap((place) => [-1, 0, 1].map((k) => (place / 3) * 2 * Math.PI + k * pitch + 2));
  const mesh = roundAxis(dab, [...angles, ...angles], 0, 0, material);
  const at = new THREE.Matrix4();
  const planes = [l.ringOut - Math.max(l.cheek / 2, wide / 2 + 0.5 * MM), l.ringIn + Math.max(l.cheek / 2, wide / 2 + 0.5 * MM)];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, at);
    mesh.setMatrixAt(i, at.setPosition(planes[i < angles.length ? 0 : 1]!, 0, 0));
  }
  mesh.computeBoundingSphere();
  return mesh;
}

