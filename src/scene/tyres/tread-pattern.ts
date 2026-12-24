// The tread of each type of tyre in 3D. A pattern is data (tread-data.ts), and one pitch of it, a sector of the wheel, is
// one geometry, which an InstancedMesh repeats round the tyre: a whole tread is one draw call. Hub frame: the spin axis +X,
// scene units (1 = 100 mm).

import * as THREE from 'three';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { lathe, tyreProfile } from '../suspension/geometry.ts';
import { TREAD_EDGE, type TreadPattern } from './tread-data.ts';

export { TREAD_PATTERNS } from './tread-data.ts';

/** Rim width as a share of the section's, as the wheels beside it have it (tyre-model.ts). */
export const RIM_SHARE = 0.86;

/** The outline of the unloaded tyre. */
export interface Outline {
  readonly half: number;
  readonly rim: number;
  readonly radius: number;
  /** The radius of the outer surface at `share` of half the width. */
  at(share: number): number;
}

export function outlineOf(size: TyreDims, radius: number): Outline {
  const rim = (size.rimIn * 25.4) / 200;
  // The superellipse of tyreProfile, solved for the radius.
  const middle = rim + (radius - rim) * 0.45;
  return {
    half: size.widthMm / 200, rim, radius,
    at: (share) => middle + (radius - middle) * Math.max(0, 1 - Math.abs(share) ** 5) ** 0.2,
  };
}

const withBelow = (geometry: THREE.BufferGeometry, below: readonly number[]): THREE.BufferGeometry =>
  geometry.setAttribute('aBelow', new THREE.Float32BufferAttribute(below, 1));

/** The tyre without its tread: sidewalls, and between the shoulders the bottom of the grooves. */
export function casingGeometry(line: Outline, depth: number): THREE.BufferGeometry {
  const { half, rim, radius } = line;
  const steps = 14;
  const floor = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const share = TREAD_EDGE * ((2 * i) / steps - 1);
    return [line.at(share) - depth, share * half];
  });
  const profile = tyreProfile(radius, rim, 2 * half, 2 * half * RIM_SHARE).filter(([r, x]) => !(Math.abs(x) < TREAD_EDGE * half && r > (rim + radius) / 2));
  const cut = profile.findIndex(([, x], i) => i > 0 && x > 0 && profile[i - 1]![1] < 0);
  const edge = (side: -1 | 1): [number, number] => [line.at(TREAD_EDGE), side * TREAD_EDGE * half];
  const all = [...profile.slice(0, cut), edge(-1), ...floor, edge(1), ...profile.slice(cut)];
  const geometry = lathe(all, 120).rotateZ(-Math.PI / 2);
  return belowTread(geometry, line, depth);
}

/** Every vertex of a part of the tyre told how far under the outer surface it lies, down to `most`: past that it belongs to the wall and stays where the wheel puts it. */
export function belowTread(geometry: THREE.BufferGeometry, line: Outline, most: number): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  return withBelow(geometry, Array.from({ length: at.count }, (_, i) => {
    const share = Math.min(1, Math.abs(at.getX(i)) / line.half);
    return Math.min(most, Math.max(0, line.at(share) - Math.hypot(at.getY(i), at.getZ(i))));
  }));
}

/** How light a face is drawn: the tread's top, a groove's wall, a sipe. */
const SHADE = { top: 1, wall: 0.5, sipe: 0.16 };
/** A sipe's width, and how far over the block it is drawn, so that it does not fight with it. */
const SIPE = { width: 0.013, over: 0.004 };

/** One pitch of the tread, its blocks down to the bottom of the grooves, centred under the wheel. */
export function pitchGeometry(pattern: TreadPattern, line: Outline, depth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const below: number[] = [];
  const pitch = (2 * Math.PI) / pattern.pitches;
  type Corner = readonly [share: number, turn: number, under: number];
  const put = ([share, turn, under]: Corner, shade: number, normal: THREE.Vector3 | null): void => {
    const r = line.at(share) - under;
    positions.push(share * line.half, -r * Math.cos(turn), r * Math.sin(turn));
    if (normal) normals.push(normal.x, normal.y, normal.z);
    else normals.push(0, -Math.cos(turn), Math.sin(turn));
    colours.push(shade, shade, shade);
    below.push(under);
  };
  const point = ([share, turn, under]: Corner): THREE.Vector3 => new THREE.Vector3(share * line.half, -(line.at(share) - under) * Math.cos(turn), (line.at(share) - under) * Math.sin(turn));
  /** Four corners round a face as seen from outside the rubber; `lit` by the tread's own curve or flat. */
  const face = (a: Corner, b: Corner, c: Corner, d: Corner, shade: number, lit: 'round' | 'flat'): void => {
    const p = point(a);
    const normal = lit === 'round' ? null : point(b).sub(p).cross(point(d).sub(p)).normalize();
    for (const corner of [a, b, c, a, c, d]) put(corner, shade, normal);
  };

  for (const { from, to, gap, skew = 0, sipes = 0 } of pattern.ribs) {
    const middle = (from + to) / 2;
    const across = Math.max(1, Math.ceil((to - from) / 0.16));
    const slant = (share: number): number => skew * (share - middle) * pitch;
    const span = pitch * (1 - gap);
    const turnAt = (share: number, along: number): number => slant(share) + (along - 0.5) * span;
    for (let i = 0; i < across; i++) {
      const [s0, s1] = [from + ((to - from) * i) / across, from + ((to - from) * (i + 1)) / across];
      for (const [t0, t1] of [[0, 0.5], [0.5, 1]] as const) {
        face([s0, turnAt(s0, t0), 0], [s1, turnAt(s1, t0), 0], [s1, turnAt(s1, t1), 0], [s0, turnAt(s0, t1), 0], SHADE.top, 'round');
      }
      if (gap > 0) {
        face([s0, turnAt(s0, 1), 0], [s1, turnAt(s1, 1), 0], [s1, turnAt(s1, 1), depth], [s0, turnAt(s0, 1), depth], SHADE.wall, 'flat');
        face([s1, turnAt(s1, 0), 0], [s0, turnAt(s0, 0), 0], [s0, turnAt(s0, 0), depth], [s1, turnAt(s1, 0), depth], SHADE.wall, 'flat');
      }
      for (let k = 1; k <= sipes; k++) {
        const along = k / (sipes + 1);
        const thick = SIPE.width / line.radius / 2;
        face(
          [s0, turnAt(s0, along) - thick, -SIPE.over], [s1, turnAt(s1, along) - thick, -SIPE.over],
          [s1, turnAt(s1, along) + thick, -SIPE.over], [s0, turnAt(s0, along) + thick, -SIPE.over], SHADE.sipe, 'round',
        );
      }
    }
    for (const [t0, t1] of [[0, 0.5], [0.5, 1]] as const) {
      face([from, turnAt(from, t1), 0], [from, turnAt(from, t1), depth], [from, turnAt(from, t0), depth], [from, turnAt(from, t0), 0], SHADE.wall, 'flat');
      face([to, turnAt(to, t0), 0], [to, turnAt(to, t0), depth], [to, turnAt(to, t1), depth], [to, turnAt(to, t1), 0], SHADE.wall, 'flat');
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return withBelow(geometry, below);
}

/** How far a stud stands out of the tread, scene units: 1.2 mm [estimate, for the drawing]. */
const STUD = { out: 0.012, radius: 0.03, deep: 0.05 };

/** The studs of one pitch, each in its place across the tread and spread along the pitch; null for a tread without them. */
export function studsGeometry(pattern: TreadPattern, line: Outline): THREE.BufferGeometry | null {
  if (!pattern.studs) return null;
  const pitch = (2 * Math.PI) / pattern.pitches;
  const positions: number[] = [];
  const normals: number[] = [];
  const below: number[] = [];
  pattern.studs.forEach((share, i) => {
    const stud = new THREE.CylinderGeometry(STUD.radius, STUD.radius, STUD.out + STUD.deep, 8).toNonIndexed();
    const turn = (((i * 2) % pattern.studs!.length) / pattern.studs!.length - 0.375) * pitch * 0.6;
    const r = line.at(share);
    stud.translate(0, -r - (STUD.out - STUD.deep) / 2, 0).rotateX(-turn).translate(share * line.half, 0, 0);
    const at = stud.getAttribute('position');
    positions.push(...at.array);
    normals.push(...stud.getAttribute('normal').array);
    for (let v = 0; v < at.count; v++) below.push(r - Math.hypot(at.getY(v), at.getZ(v)));
    stud.dispose();
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return withBelow(geometry, below);
}

/** The pitch's geometry all round the tyre, as one mesh. */
export function roundTheTyre(geometry: THREE.BufferGeometry, material: THREE.Material, pitches: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, pitches);
  const turn = new THREE.Matrix4();
  for (let i = 0; i < pitches; i++) mesh.setMatrixAt(i, turn.makeRotationX((2 * Math.PI * i) / pitches));
  return mesh;
}
