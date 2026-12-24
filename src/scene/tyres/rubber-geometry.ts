// The meshes of the scene «Rubber» (rubber-model.ts) as plain geometry: the road with its cut face, the tread block with
// its sipes, and what fills the sipes. Millimetres of the drawing, which are scene units; the block's frame of
// rubber-press.ts: the slide +Z, the cut the visitor sees at −X, the road's highest stone at y = 0.

import * as THREE from 'three';
import { seeded } from '../materials.ts';
import type { RubberRoad } from './rubber-look.ts';
import { BLOCK, ROAD_ACROSS, ROAD_PERIOD, roadAt, STONES } from './rubber-press.ts';

/** The road is cut off this far down. */
const ROAD_BOTTOM = -5.5;
const GRID = 0.25;
/** Loose snow stands this high beside the rut the block presses, whose bottom is 0. */
const SNOW = 1.5;

const CUT = ROAD_ACROSS.from;

class Mesh {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly index: number[] = [];
  readonly extra: Readonly<Record<string, number[]>>;
  private readonly sizes: Readonly<Record<string, number>>;

  constructor(sizes: Readonly<Record<string, number>>) {
    this.sizes = sizes;
    this.extra = Object.fromEntries(Object.keys(sizes).map((name) => [name, []]));
  }

  /** A sheet of nu × nv cells; `at` gives a point, its normal and the rest for shares u, v of it. The outer side is where u × v points. */
  sheet(nu: number, nv: number, at: (u: number, v: number) => { p: readonly number[]; n: readonly number[]; extra: Readonly<Record<string, readonly number[]>> }): void {
    const first = this.positions.length / 3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const { p, n, extra } = at(i / nu, j / nv);
        this.positions.push(...p);
        this.normals.push(...n);
        for (const [name, values] of Object.entries(extra)) this.extra[name]!.push(...values);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = first + j * (nu + 1) + i;
        const b = a + nu + 1;
        this.index.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    for (const [name, size] of Object.entries(this.sizes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this.extra[name]!, size));
    geometry.setIndex(this.index);
    return geometry;
  }
}

const around = (i: number, n: number): number => ((i % n) + n) % n;

/** A noise that repeats with the road, 0–1, smooth over `cell` millimetres. */
function wander(seed: number, cell: number): (x: number, z: number) => number {
  const along = Math.max(1, Math.round(ROAD_PERIOD / cell));
  const across = Math.ceil((ROAD_ACROSS.to - ROAD_ACROSS.from) / cell) + 2;
  const random = seeded(seed);
  const knots = Array.from({ length: along * across }, random);
  const knot = (i: number, j: number): number => knots[around(j, across) * along + around(i, along)]!;
  const ease = (t: number): number => t * t * (3 - 2 * t);
  return (x, z) => {
    const [u, v] = [(z / ROAD_PERIOD) * along, (x - ROAD_ACROSS.from) / cell];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [ease(u - i), ease(v - j)];
    return (knot(i, j) * (1 - s) + knot(i + 1, j) * s) * (1 - t) + (knot(i, j + 1) * (1 - s) + knot(i + 1, j + 1) * s) * t;
  };
}

interface Ground {
  height(x: number, z: number): number;
  /** The colour at depth `y`; on the surface y is its height. */
  colour(x: number, y: number, z: number): THREE.Color;
}

function asphalt(): Ground {
  const random = seeded(0x51ab);
  const shades = STONES.map(() => new THREE.Color().setHSL(0.07 + 0.05 * random(), 0.05 + 0.1 * random(), 0.24 + 0.16 * random()));
  const bitumen = new THREE.Color('#1c1e21');
  const grain = wander(3, 0.5);
  const out = new THREE.Color();
  return {
    height: roadAt,
    colour(x, y, z) {
      // A stone is a lens: its paraboloid above and a like one under it.
      let inside = -1;
      let highest = -Infinity;
      STONES.forEach((stone, i) => {
        let along = z - stone.z;
        along -= ROAD_PERIOD * Math.round(along / ROAD_PERIOD);
        const drop = stone.fall * ((x - stone.x) ** 2 + along * along);
        const surface = stone.top - drop;
        if (y <= surface + 0.02 && y >= stone.top - 4.4 + 1.1 * drop && surface > highest) {
          highest = surface;
          inside = i;
        }
      });
      const speck = 0.82 + 0.36 * grain(x, z + 7 * y);
      return inside < 0 ? out.copy(bitumen).multiplyScalar(speck) : out.copy(shades[inside]!).multiplyScalar(speck);
    },
  };
}

function snow(): Ground {
  const [lumps, grain] = [wander(5, 2.6), wander(6, 0.7)];
  const out = new THREE.Color();
  return {
    height: (x, z) => SNOW + 0.5 * (lumps(x, z) - 0.5) + 0.22 * (grain(x, z) - 0.5),
    colour: (x, y, z) => out.setHSL(0.56, 0.35, 0.8 + 0.12 * grain(x, z + 3 * y)),
  };
}

function ice(): Ground {
  const [veins, clouds] = [wander(8, 1.4), wander(9, 6)];
  const out = new THREE.Color();
  return {
    height: () => 0,
    colour(x, y, z) {
      // White cracks through blue ice, which show that it moves.
      const crack = Math.max(0, 1 - Math.abs(veins(x + 0.6 * y, z + 0.4 * y) - 0.5) * 16);
      return out.setHSL(0.545, 0.42, 0.4 + 0.12 * clouds(x, z + 2 * y) + 0.24 * crack);
    },
  };
}

const GROUNDS: Readonly<Record<RubberRoad, () => Ground>> = { dry: asphalt, snow, ice };

/** One period of the road, its surface and the cut through it. aTop is 1 on the surface and 0 at the bottom of the cut. */
export function roadGeometry(road: RubberRoad): THREE.BufferGeometry {
  const ground = GROUNDS[road]();
  const mesh = new Mesh({ color: 3, aTop: 1 });
  const width = ROAD_ACROSS.to - CUT;
  const step = 0.1;
  const along = Math.round(ROAD_PERIOD / GRID);
  mesh.sheet(along, Math.round(width / GRID), (u, v) => {
    const [x, z] = [CUT + v * width, u * ROAD_PERIOD];
    const y = ground.height(x, z);
    const slope = [(ground.height(x - step, z) - ground.height(x + step, z)) / (2 * step), (ground.height(x, z - step) - ground.height(x, z + step)) / (2 * step)] as const;
    const n = Math.hypot(slope[0], 1, slope[1]);
    return { p: [x, y, z], n: [slope[0] / n, 1 / n, slope[1] / n], extra: { color: ground.colour(x, y, z).toArray(), aTop: [1] } };
  });
  // The cut shows each stone's edge, so it is finer than the surface.
  mesh.sheet(2 * along, road === 'snow' ? 14 : 44, (u, v) => {
    const z = u * ROAD_PERIOD;
    const top = ground.height(CUT, z);
    const y = ROAD_BOTTOM + v * (top - ROAD_BOTTOM);
    return { p: [CUT, y, z], n: [-1, 0, 0], extra: { color: ground.colour(CUT, y, z).toArray(), aTop: [v] } };
  });
  return mesh.build();
}

/** The middles of the lamellae the sipes leave, and half the width of one. */
export function lamellae(sipes: number): { middles: readonly number[]; half: number } {
  const half = BLOCK.length / (2 * (sipes + 1));
  return { middles: Array.from({ length: sipes + 1 }, (_, i) => -BLOCK.length / 2 + half * (2 * i + 1)), half };
}

/**
 * The block, `height` from the road to its root, one lamella beside another. y counts from the road up; aLamella is the
 * middle of the vertex's own lamella and aUnder is 1 on the face that meets the road.
 */
export function blockGeometry(sipes: number, height: number): THREE.BufferGeometry {
  const mesh = new Mesh({ aLamella: 1, aUnder: 1 });
  const { middles, half } = lamellae(sipes);
  const [near, far] = [CUT, CUT + BLOCK.width];
  const across = Math.round(BLOCK.width / 0.3);
  const along = Math.max(6, Math.round((2 * half) / GRID));
  // Close rows at the road, where the stones press; wide ones above.
  const rows = 14;
  const rise = (v: number): number => height * v ** 1.8;
  for (const middle of middles) {
    const z = (u: number): number => middle - half + 2 * half * u;
    const side = { aLamella: [middle], aUnder: [0] };
    mesh.sheet(across, along, (u, v) => ({ p: [near + u * BLOCK.width, 0, z(v)], n: [0, -1, 0], extra: { aLamella: [middle], aUnder: [1] } }));
    mesh.sheet(along, rows, (u, v) => ({ p: [near, rise(v), z(u)], n: [-1, 0, 0], extra: side }));
    mesh.sheet(rows, along, (u, v) => ({ p: [far, rise(u), z(v)], n: [1, 0, 0], extra: side }));
    mesh.sheet(rows, across, (u, v) => ({ p: [near + v * BLOCK.width, rise(u), z(0)], n: [0, 0, -1], extra: side }));
    mesh.sheet(across, rows, (u, v) => ({ p: [near + u * BLOCK.width, rise(v), z(1)], n: [0, 0, 1], extra: side }));
  }
  return mesh.build();
}

/** What stands in the sipes: a wedge each, its side ±1 in z and its height 0–1 in y, which the shader lays into the open sipe. */
export function fillGeometry(sipes: number): THREE.BufferGeometry | null {
  if (sipes === 0) return null;
  const mesh = new Mesh({ aLamella: 1 });
  const { middles, half } = lamellae(sipes);
  const [near, far] = [CUT - 0.02, CUT + BLOCK.width];
  for (const middle of middles.slice(0, -1)) {
    const extra = { aLamella: [middle + half] };
    mesh.sheet(2, 8, (u, v) => ({ p: [near, v, 2 * u - 1], n: [-1, 0, 0], extra }));
    mesh.sheet(8, 1, (u, v) => ({ p: [near + v * (far - near), u, -1], n: [0, 0, -1], extra }));
    mesh.sheet(1, 8, (u, v) => ({ p: [near + u * (far - near), v, 1], n: [0, 0, 1], extra }));
  }
  return mesh.build();
}
