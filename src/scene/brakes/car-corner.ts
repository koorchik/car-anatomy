// A car's own disc brake in the corner of a suspension model (stage B7c): the disc and the calliper of its record in
// place of the corner's typical ones, so the overview shows a 410 mm composite disc on one car and a 280 mm iron one on
// another. The shapes are the brake page's own (layout.ts, disc.ts, calliper.ts), at its low detail and without what
// moves or hides inside, and every part is fused into two meshes, one that turns and one that does not: a corner costs as many
// draws as with the typical brake. The parts keep their colours on their vertices. The hub's frame, as there.

import * as THREE from 'three';
import type { DiscBrake } from '../../brakes/spec.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MM } from '../geometry.ts';
import type { OwnBrake } from '../suspension/corner-model.ts';
import { rimRoom } from '../suspension/geometry.ts';
import { bosses, carrier, fixedBody, floatingBody, pad, pins, sidePlanes } from './calliper.ts';
import { calliperPaint, discColor } from './car-brake.ts';
import { bolts, hatOutline, ringGeometry, vanes, type Detail } from './disc.ts';
import { cornerLayout, M_TO_SCENE, RIM_WELL, type CornerLayout, type LayoutInput } from './layout.ts';
import { cast, fuse, turned, withoutFace, type Block, type CastDetail } from './shapes.ts';

/** Colours of what the paint does not cover. */
const LOOK = { aluminium: '#b9bcbe', iron: '#74787b', steel: '#8d9093', carrier: '#6d7276', chrome: '#dfe3e6', friction: '#4a423b' } as const;
/** Four such corners share the phone's 300 thousand triangles with the whole car: every other hole, and coarse ones. */
const DETAIL: Detail = { round: 64, hole: 5, perChannel: 1 };
const HAT_STEPS = 40;
const BOSS_STEPS = 12;
const CASTING: CastDetail = { bore: 0, arc: Math.PI / 24, bevel: 1 };
/** The lug stands inboard of the body it holds by its own radius, less what it goes into it. */
const LUG_IN = 5 * MM;

/**
 * How deep the hat is drawn in a corner, m: a little flatter than on the brakes' own page. The suspension's hardpoints are
 * typical, and with them the joint of a steering or toe link ends just inboard of the ring, while the spokes begin just
 * outboard of the calliper. This depth leaves both clear on every car of the overview (tests/car-brakes.test.ts).
 */
const HAT_DEPTH_M = 0.034;

/** Copies of an instanced part as plain geometry. */
function baked(mesh: THREE.InstancedMesh): THREE.BufferGeometry {
  const at = new THREE.Matrix4();
  return fuse(Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, at), mesh.geometry.clone().applyMatrix4(at))));
}
/** The instanced parts want a material to be built with; nothing is ever drawn with this one. */
const UNSEEN = new THREE.MeshBasicMaterial();

/** Parts fused into one mesh, each with its colour on its vertices. */
export function painted(parts: ReadonlyArray<readonly [color: string, geometry: THREE.BufferGeometry]>): THREE.BufferGeometry {
  const c = new THREE.Color();
  const out = mergeGeometries(
    parts.map(([color, geometry]) => {
      const g = fuse([geometry]);
      const n = g.getAttribute('position').count;
      c.set(color);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n).map((_, i) => [c.r, c.g, c.b][i % 3]!), 3));
      return g;
    }),
    false,
  );
  if (!out) throw new Error('Could not merge the corner’s brake');
  return out;
}

function discShape(brake: DiscBrake, l: CornerLayout): THREE.BufferGeometry {
  const ring = discColor(brake);
  // Nobody sees into the channels here: the cheeks go without the faces that close them, and the vanes without their ends.
  const inChannel = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    // The ring's inner edge is a polygon, whose sides come nearer the axis than its corners; a two-piece disc's lugs, inside it, stay whole.
    const from = l.innerR * Math.cos(Math.PI / DETAIL.round) - 1e-6;
    return brake.vanes > 0 ? withoutFace(withoutFace(g, l.ringIn + l.cheek, from), l.ringOut - l.cheek, from) : g;
  };
  return painted([
    [ring, inChannel(ringGeometry(brake, l, DETAIL))],
    ...(brake.vanes > 0 ? [[ring, inChannel(baked(vanes(brake, l, UNSEEN)))] as const] : []),
    [brake.hat === 'two-piece' ? LOOK.aluminium : LOOK.iron, turned(hatOutline(brake, l), HAT_STEPS)],
    ...(brake.hat === 'two-piece' ? [[LOOK.steel, baked(bolts(l, UNSEEN))] as const] : []),
  ]);
}

/** A casting without its bores: the pads and the pistons hide them. */
const solid = (blocks: readonly Block[]): THREE.BufferGeometry => cast(blocks.map(({ bores: _bores, ...block }) => block), CASTING);

function calliperShape(brake: DiscBrake, l: CornerLayout): THREE.BufferGeometry {
  const floating = brake.calliper.kind === 'floating';
  const pads = ([-1, 1] as const).map((out) => pad(l, sidePlanes(l, out)));
  return painted([
    [calliperPaint(brake), fuse([solid(floating ? floatingBody(l) : fixedBody(l)), ...bosses(l, floating ? [-1] : [-1, 1], BOSS_STEPS)])],
    ...(floating ? [[LOOK.carrier, solid(carrier(l))] as const, [LOOK.chrome, pins(l)] as const] : []),
    [LOOK.friction, cast(pads.flatMap((p) => [p.friction, p.backing]), CASTING)],
  ]);
}

/** Where the knuckle's lugs meet the calliper: a fixed one's inboard half at its ends, a floating one's carrier. */
function lugOf(brake: DiscBrake, l: CornerLayout): OwnBrake['lug'] {
  const inner = sidePlanes(l, -1);
  const [r, x, a] = brake.calliper.kind === 'fixed' ? [l.bodyR[0], (inner.body + inner.end) / 2, l.bodyHalf * 0.8] : [l.bodyR[0] - 6 * MM, inner.back - 24 * MM, l.bodyHalf * 0.9];
  return { x, r: r - LUG_IN, by: a };
}

/** Where the parts of a brake stand in a corner of a car. */
export const carCornerLayout = (input: LayoutInput): CornerLayout => cornerLayout({ ...input, hatDepthM: HAT_DEPTH_M });

/**
 * Whether the brake goes into a wheel of this rim radius, m: the calliper's back is the farthest out of all of it. The car
 * builder puts any tyre of the site on any car, and a 15-inch wheel does not go over a 390 mm disc.
 */
export const fitsRim = (input: LayoutInput, rimRadiusM: number): boolean => carCornerLayout(input).bodyR[1] < rimRoom(rimRadiusM * M_TO_SCENE, RIM_WELL);

/** The brake of one axle for the corners of its suspension model, with the words of its two parts. */
export function carCorner(input: LayoutInput, parts: OwnBrake['parts']): OwnBrake {
  const l = carCornerLayout(input);
  return { disc: discShape(input.brake, l), calliper: calliperShape(input.brake, l), discR: l.outerR, lug: lugOf(input.brake, l), rimWell: RIM_WELL, parts };
}
