// The calliper with all it holds: its body (one casting of blocks, so the section cut knows what it goes through),
// the pistons in their bores with the fluid behind them, the pads, and of a floating one the carrier bolted to the
// knuckle and the pins its body slides on. Everything stands as at rest; corner-brake.ts moves it.

import * as THREE from 'three';
import { RAD_PER_DEG } from '../../shared/units.ts';
import { MM } from '../geometry.ts';
import { CALLIPER_AT, type CornerLayout } from './layout.ts';
import { around, bar, circle, creased, fuse, rect, slab, type Block, type Bore, type Outline } from './shapes.ts';

/** The planes of one side, from the disc outwards; `out` is +1 outboard and −1 inboard. */
export interface Side {
  out: 1 | -1;
  /** The pad at rest: its rubbing face, where it meets its backing plate, and the plate's back. */
  face: number;
  plate: number;
  back: number;
  /** The front of the calliper's body, the bottom of its bores and its back. */
  body: number;
  bottom: number;
  end: number;
}

export function sidePlanes(l: CornerLayout, out: 1 | -1): Side {
  const face = (out > 0 ? l.ringOut : l.ringIn) + out * l.gap;
  const plate = face + out * l.friction;
  const back = plate + out * l.backing;
  const bottom = back + out * (l.pistonLength + l.chamber);
  return { out, face, plate, back, body: back + out * (l.gap + 1 * MM), bottom, end: bottom + out * l.wall };
}

/** A block between two planes given in any order. */
const between = (p: number, q: number, rest: Omit<Block, 'x0' | 'x1'>): Block => ({ x0: Math.min(p, q), x1: Math.max(p, q), ...rest });
const spread = (half: number, at = CALLIPER_AT): { a0: number; a1: number } => ({ a0: at - half, a1: at + half });

/** Clearance round a piston in its bore. */
const BORE_PLAY = 0.15 * MM;
const bores = (l: CornerLayout): Bore[] => l.pistons.map((p) => ({ r: l.pistonAt, a: p.a, radius: p.radius + BORE_PLAY }));

/** The half of the body that holds one side's pistons: the bored part and the wall behind it. */
const cylinderBlocks = (l: CornerLayout, s: Side, half: number, r1 = l.bodyR[1]): Block[] => [
  between(s.body, s.bottom, { r0: l.bodyR[0], r1, ...spread(half), bores: bores(l), bevel: 1.2 * MM }),
  between(s.bottom, s.end, { r0: l.bodyR[0], r1, ...spread(half), bevel: 2.5 * MM }),
];

/** Blocks of one casting that overlap end at different radii, so that no two faces lie in each other. */
const STEP = 0.6 * MM;

/** Fixed: a half with its own pistons on each side, joined over the disc's edge past the pad's ends and in the middle. */
export function fixedBody(l: CornerLayout): Block[] {
  const [inner, outer] = [sidePlanes(l, -1), sidePlanes(l, 1)];
  const over = (a0: number, a1: number): Block => ({ x0: inner.body - 1 * MM, x1: outer.body + 1 * MM, r0: l.edgeR, r1: l.bodyR[1] - STEP, a0, a1, bevel: 1.2 * MM });
  const { a0, a1 } = spread(l.bodyHalf);
  const end = l.padHalf + 2.5 * RAD_PER_DEG;
  return [...cylinderBlocks(l, inner, l.bodyHalf), ...cylinderBlocks(l, outer, l.bodyHalf), over(a0, CALLIPER_AT - end), over(CALLIPER_AT + end, a1), over(CALLIPER_AT - 4 * RAD_PER_DEG, CALLIPER_AT + 4 * RAD_PER_DEG)];
}

/** How far the round bosses over the cylinders stand out of the body's back, and their width as a share of the piston's. */
const BOSS = { out: 3 * MM, share: 0.86, edge: 1.2 * MM };

const bossOutline = (s: Side, radius: number): Array<[x: number, r: number]> => [
  [s.end - s.out * 1 * MM, 0],
  [s.end - s.out * 1 * MM, radius * BOSS.share],
  [s.end + s.out * (BOSS.out - BOSS.edge), radius * BOSS.share],
  [s.end + s.out * BOSS.out, radius * BOSS.share - BOSS.edge],
  [s.end + s.out * BOSS.out, 0],
];

/** Bosses on the back of the body, one over each cylinder. */
export const bosses = (l: CornerLayout, sides: ReadonlyArray<1 | -1>, segments = 32): THREE.BufferGeometry[] =>
  sides.flatMap((out) => l.pistons.map((p) => aboutOwnAxis(bossOutline(sidePlanes(l, out), p.radius), { r: l.pistonAt, a: p.a }, segments)));

export const bossSection = (l: CornerLayout, sides: ReadonlyArray<1 | -1>): Outline[] =>
  sides.flatMap((out) => {
    const { end } = sidePlanes(l, out);
    return cutPistons(l).map((p) => rect(Math.min(end, end + out * BOSS.out), Math.max(end, end + out * BOSS.out), l.pistonAt - p.radius * BOSS.share, l.pistonAt + p.radius * BOSS.share));
  });

/** The pistons the section cut passes through. */
const cutPistons = (l: CornerLayout): CornerLayout['pistons'] => l.pistons.filter((p) => Math.abs(p.a - l.cutAt) < 1e-6);

/** Half the angle of a floating calliper's cylinder. */
const cylinderHalf = (l: CornerLayout): number => Math.asin(Math.min(0.9, (Math.max(...l.pistons.map((p) => p.radius)) + 9 * MM) / l.pistonAt)) + (l.pistons.length - 1) * (l.padHalf / l.pistons.length);

interface Slide {
  /** The carrier's legs beside the pads: from the pad's end by half this angle, and the angle of a pin. */
  from: number;
  to: number;
  pin: number;
  pinR: number;
  /** Planes of the carrier's inboard side and of the lug that a pin is bolted to. */
  carrierIn: number;
  lug: number;
}

const slide = (l: CornerLayout): Slide => {
  const carrierIn = sidePlanes(l, -1).back - 18 * MM;
  const from = l.padHalf + 2 * RAD_PER_DEG;
  return { from, to: l.bodyHalf, pin: (from + l.bodyHalf) / 2, pinR: l.pistonAt, carrierIn, lug: carrierIn - 5 * MM };
};

/** Floating: the cylinder inboard, the bridge over the disc and the paw that pulls the outboard pad on. */
export function floatingBody(l: CornerLayout): Block[] {
  const inner = sidePlanes(l, -1);
  const outer = sidePlanes(l, 1);
  const half = cylinderHalf(l);
  const s = slide(l);
  const wide = Math.min(l.padHalf - 1 * RAD_PER_DEG, half + 6 * RAD_PER_DEG);
  return [
    ...cylinderBlocks(l, inner, half, l.bodyR[1] - STEP),
    { x0: inner.body - 6 * MM, x1: outer.back + l.paw, r0: l.edgeR, r1: l.bodyR[1], ...spread(wide), bevel: 2 * MM },
    { x0: outer.back, x1: outer.back + l.paw, r0: l.pistonAt - 0.5 * (l.pistonAt - l.bodyR[0]), r1: l.edgeR + 3 * MM, ...spread(half), bevel: 1.5 * MM },
    // The lugs of the pins: an arm to each side behind the carrier.
    ...([-1, 1] as const).map((side): Block => {
      const [near, far] = [CALLIPER_AT + side * (half - 2 * RAD_PER_DEG), CALLIPER_AT + side * (l.bodyHalf - 1 * RAD_PER_DEG)];
      return { x0: s.lug - 9 * MM, x1: s.lug, r0: s.pinR - 8 * MM, r1: s.pinR + 8 * MM, a0: Math.min(near, far), a1: Math.max(near, far), bevel: 1.5 * MM };
    }),
  ];
}

const PIN_R = 4.5 * MM;
const PIN_HOLE_R = 5.4 * MM;
const PIN_DEPTH = 26 * MM;

/** The carrier: a leg beside each end of the pads, over the disc and down on both sides, and the beam that joins them. */
export function carrier(l: CornerLayout): Block[] {
  const s = slide(l);
  const inner = sidePlanes(l, -1);
  const outer = sidePlanes(l, 1);
  const beamR = l.bodyR[0] - 4 * MM;
  const legOut = l.ringOut + 5 * MM;
  const legIn = l.ringIn - 5 * MM;
  const drilled = Math.min(s.carrierIn + PIN_DEPTH, legIn - 2 * MM);
  const legs = ([-1, 1] as const).flatMap((side): Block[] => {
    const [a0, a1] = side < 0 ? [CALLIPER_AT - s.to, CALLIPER_AT - s.from] : [CALLIPER_AT + s.from, CALLIPER_AT + s.to];
    const hole: Bore = { r: s.pinR, a: CALLIPER_AT + side * s.pin, radius: PIN_HOLE_R };
    return [
      { x0: s.carrierIn, x1: drilled, r0: beamR - 14 * MM, r1: l.bodyR[1] - 2 * MM, a0, a1, bores: [hole] },
      { x0: drilled, x1: legIn, r0: beamR - 14 * MM, r1: l.bodyR[1] - 2 * MM, a0, a1 },
      { x0: legIn, x1: outer.back, r0: l.edgeR, r1: l.bodyR[1] - 2 * MM, a0, a1 },
      { x0: legOut, x1: outer.back, r0: l.padR[0] + 8 * MM, r1: l.edgeR + 1 * MM, a0, a1 },
    ];
  });
  return [...legs, { x0: s.carrierIn, x1: Math.min(s.carrierIn + 12 * MM, inner.plate), r0: beamR - 14 * MM, r1: beamR, ...spread(s.to), bevel: 1 * MM }];
}

/** The two pins, bolted to the body's lugs and free in the carrier's holes. */
export function pins(l: CornerLayout): THREE.BufferGeometry {
  const s = slide(l);
  return fuse(
    [-1, 1].flatMap((side) => {
      const a = CALLIPER_AT + side * s.pin;
      return [bar(PIN_R, s.lug, s.carrierIn + PIN_DEPTH - 6 * MM, s.pinR, a, 18), bar(7 * MM, s.lug - 14 * MM, s.lug - 9 * MM, s.pinR, a, 6)];
    }),
  );
}

/** Rubbing part and backing plate of one side's pad. */
export function pad(l: CornerLayout, s: Side): { friction: Block; backing: Block } {
  return {
    friction: between(s.face, s.plate, { r0: l.padR[0], r1: l.padR[1], ...spread(l.padHalf) }),
    backing: between(s.plate, s.back, { r0: l.padR[0] - 1 * MM, r1: l.padR[1] + 2 * MM, ...spread(l.padHalf + 0.8 * RAD_PER_DEG) }),
  };
}

/** The piston's cup: its rim, and how thick its wall and its closed end are, as shares of its radius. */
const CUP = { wall: 0.24, end: 0.35, rim: 1.2 * MM };

/** Outline of a piston of radius R by its own axis: open towards the pad at x = 0, closed in the fluid. */
function cup(radius: number, length: number, out: 1 | -1): Array<[x: number, r: number]> {
  const inside = radius * (1 - CUP.wall);
  const points: Array<[number, number]> = [
    [0, inside],
    [0, radius - CUP.rim],
    [out * CUP.rim, radius],
    [out * (length - CUP.rim), radius],
    [out * length, radius - CUP.rim],
    [out * length, 0],
    [out * (length - radius * CUP.end), 0],
    [out * (length - radius * CUP.end), inside],
  ];
  return points;
}

function aboutOwnAxis(outline: ReadonlyArray<[x: number, r: number]>, at: { r: number; a: number }, segments: number): THREE.BufferGeometry {
  // A lathe faces out where its line runs along its axis.
  const closed = [...outline, outline[0]!].map(([x, r]) => new THREE.Vector2(r, x));
  const area = closed.slice(1).reduce((sum, p, i) => sum + closed[i]!.x * p.y - p.x * closed[i]!.y, 0);
  const g = new THREE.LatheGeometry(area > 0 ? closed : closed.reverse(), segments).rotateZ(-Math.PI / 2);
  const [y, z] = around(at.r, at.a);
  return creased(g.translate(0, y, z));
}

/** The pistons of one side, their open ends in the plane x = 0. */
export const pistons = (l: CornerLayout, out: 1 | -1, segments: number): THREE.BufferGeometry =>
  fuse(l.pistons.map((p) => aboutOwnAxis(cup(p.radius, l.pistonLength, out), { r: l.pistonAt, a: p.a }, segments)));

/** What the cut finds of them: the wall on both sides of the axis and the closed end. */
export function pistonSection(l: CornerLayout, out: 1 | -1): Outline[] {
  return cutPistons(l).flatMap((p) => {
    const inside = p.radius * (1 - CUP.wall);
    const end = out * (l.pistonLength - p.radius * CUP.end);
    const back = out * l.pistonLength;
    const box = (x0: number, x1: number, r0: number, r1: number): Outline => rect(Math.min(x0, x1), Math.max(x0, x1), l.pistonAt + r0, l.pistonAt + r1);
    return [box(0, end, inside, p.radius), box(0, end, -p.radius, -inside), box(end, back, -p.radius, p.radius)];
  });
}

/** The fluid behind the pistons, one unit long from the bottom of the bores at x = 0 towards the disc. */
export function fluid(l: CornerLayout, out: 1 | -1, segments: number): THREE.BufferGeometry {
  const shapes = l.pistons.map((p) => new THREE.Shape(circle(l.pistonAt, p.a, p.radius, segments).getPoints(1).reverse()));
  return fuse(shapes.map((s) => slab(s, out > 0 ? -1 : 0, out > 0 ? 0 : 1)));
}

export const fluidSection = (l: CornerLayout, out: 1 | -1): Outline[] =>
  cutPistons(l).map((p) => rect(out > 0 ? -1 : 0, out > 0 ? 0 : 1, l.pistonAt - p.radius, l.pistonAt + p.radius));

/** Where the hose screws in, behind the lowest piston, and the pipe over the disc's edge of a fixed calliper. */
export function port(l: CornerLayout): THREE.Vector3 {
  const s = sidePlanes(l, -1);
  const [y, z] = around(l.pistonAt, l.pistons[l.pistons.length - 1]!.a);
  return new THREE.Vector3(s.end - BOSS.out - 9 * MM, y, z);
}

export function fittings(l: CornerLayout, fixed: boolean): THREE.BufferGeometry {
  const at = port(l);
  const s = sidePlanes(l, -1);
  const lowest = l.pistons[l.pistons.length - 1]!.a;
  const parts = [bar(5.5 * MM, at.x, s.end - BOSS.out, l.pistonAt, lowest, 6)];
  if (fixed) {
    const outer = sidePlanes(l, 1);
    const a = CALLIPER_AT + l.bodyHalf;
    const r = l.edgeR + 7 * MM;
    const spot = (x: number, da: number): THREE.Vector3 => new THREE.Vector3(x, ...around(r, a + da));
    const [x0, x1] = [(s.body + s.end) / 2, (outer.body + outer.end) / 2];
    const line = new THREE.CatmullRomCurve3([spot(x0, 0), spot(x0 + 1 * MM, 2.2 * RAD_PER_DEG), spot(x0 + 9 * MM, 3.4 * RAD_PER_DEG), spot(x1 - 9 * MM, 3.4 * RAD_PER_DEG), spot(x1 - 1 * MM, 2.2 * RAD_PER_DEG), spot(x1, 0)]);
    parts.push(new THREE.TubeGeometry(line, 40, 2.4 * MM, 8));
  }
  return fuse(parts);
}

/** The dust shield: a thin plate inboard of the disc, open where the calliper stands. */
export function shield(l: CornerLayout): THREE.BufferGeometry {
  const open = l.bodyHalf + 5 * RAD_PER_DEG;
  const collar = Math.min(0.6, l.bodyR[0] - 22 * MM);
  const n = 72;
  const at = (r: number, a: number): THREE.Vector2 => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  const from = CALLIPER_AT + open;
  const by = 2 * Math.PI - 2 * open;
  const edge = Array.from({ length: n + 1 }, (_, i) => at(l.outerR + 1 * MM, from + (by * i) / n));
  const under = Array.from({ length: 13 }, (_, i) => at(collar, CALLIPER_AT - open + (2 * open * i) / 12));
  const shape = new THREE.Shape([...edge, ...under]);
  shape.holes.push(circle(0, 0, SHIELD_HOLE, 48));
  return slab(shape, l.shieldIn, l.shieldOut);
}

const SHIELD_HOLE = 0.47;
/** The shield in a section on the side away from the calliper, and under the calliper. */
export const shieldSection = (l: CornerLayout, underCalliper: boolean): Outline[] => [
  rect(l.shieldIn, l.shieldOut, SHIELD_HOLE, underCalliper ? Math.min(0.6, l.bodyR[0] - 22 * MM) : l.outerR + 1 * MM),
];

