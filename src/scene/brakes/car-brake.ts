// The brake of one wheel as a whole-car scene shows it behind the spokes: a rotor or a drum by its record's sizes, and
// what holds its pads or shoes, one mesh that turns and one that does not. A wheel's own scenes draw the brake with every
// part of it; here it says at a glance which kind the axle has. Sizes come from the record; the hat, the walls, the shape
// of the calliper and its bolts are [illustration].
//
// The wheel's own frame: Z outward from the car, the brake's middle at z = 0. Millimetres in, scene units out.

import * as THREE from 'three';
import type { Calliper, DiscBrake, DrumBrake, WheelBrake } from '../../brakes/spec.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, merge, MM, zCylinder } from '../geometry.ts';

/** Room between a calliper and the rim it stands in, mm. */
const RIM_ROOM = 12;
/** What goes over the disc's edge, mm. */
const BRIDGE = 16;
/** A drum's cast wall, and its plate of sheet, mm. */
const DRUM_WALL = 9;
const PLATE = 3;

export interface CarBrakeShape {
  turning: THREE.BufferGeometry;
  /** The calliper about +Y, or the drum's back plate with its cylinders. */
  standing: THREE.BufferGeometry;
}

/** The colours of a calliper: Porsche paints those over its ceramic discs yellow; the rest is [illustration]. */
export const calliperPaint = (disc: DiscBrake): string => (disc.material === 'carbon-ceramic' ? '#e2b21c' : disc.calliper.kind === 'fixed' ? '#a33a30' : '#46525e');
export const discColor = (disc: DiscBrake): string => (disc.material === 'carbon-ceramic' ? '#5d6264' : '#8d9296');

/** The brake inside a rim of radius `rimMm`. */
export function carBrakeShape(brake: WheelBrake, rimMm: number): CarBrakeShape {
  return brake.kind === 'disc' ? { turning: discShape(brake), standing: calliperShape(brake, rimMm) } : drumShape(brake);
}

function discShape(disc: DiscBrake): THREE.BufferGeometry {
  const [R, r, half] = [disc.outerM * 500, disc.innerM * 500, disc.thicknessM * 500];
  const cheek = disc.cheekM * 1000;
  // A vented disc shows its channel at the edge.
  const edge: Array<[number, number]> = disc.vanes > 0 ? [[R, -half], [R, cheek - half], [R - 7, cheek - half], [R - 7, half - cheek], [R, half - cheek], [R, half]] : [[R, -half], [R, half]];
  return merge([lathe([[r, -half], ...edge, [r, half], [r, -half]], 64), zCylinder((r - 4) * MM, (2 * half + 20) * MM, 40, 0, 0, 8 * MM)]);
}

/** An arc of the wheel's plane about +Y. */
function arc(r0: number, r1: number, span: number, at = 0): THREE.Shape {
  const s = new THREE.Shape();
  const [a0, a1] = [Math.PI / 2 + at - span / 2, Math.PI / 2 + at + span / 2];
  s.moveTo(Math.cos(a0) * r0 * MM, Math.sin(a0) * r0 * MM);
  s.absarc(0, 0, r1 * MM, a0, a1, false);
  s.absarc(0, 0, r0 * MM, a1, a0, true);
  return s;
}

/** Bolts, pistons and pins along a span: their angles from its middle. */
const spread = (count: number, span: number): number[] => Array.from({ length: count }, (_, i) => ((i - (count - 1) / 2) * span) / (count + 0.4));

function calliperShape(disc: DiscBrake, rimMm: number): THREE.BufferGeometry {
  const { calliper } = disc;
  const R = disc.outerM * 500;
  const half = disc.thicknessM * 500;
  const outer = Math.min(R + BRIDGE, rimMm - RIM_ROOM);
  const inner = Math.min(disc.innerM * 500 + 4, R - 30);
  const span = spanOf(calliper);
  const mid = (inner + outer) / 2;
  const at = (a: number, r: number): [number, number] => [Math.cos(Math.PI / 2 + a) * r * MM, Math.sin(Math.PI / 2 + a) * r * MM];
  const plate = (shape: THREE.Shape, from: number, to: number): THREE.BufferGeometry =>
    extrude(shape, (to - from) * MM, { thickness: 3 * MM, segments: 2 }).translate(0, 0, ((from + to) / 2) * MM);
  const bridge = extrude(arc(R + 3, outer, span), (2 * half + 24) * MM);
  const pads = [-1, 1].map((side) => extrude(arc(inner + 6, R - 2, span * 0.86), 10 * MM).translate(0, 0, side * (half + 6) * MM));

  if (calliper.kind === 'fixed') {
    const side = half + 5;
    const covers = calliper.pistonsM.flatMap((bore, i) => {
      const [x, y] = at(spread(calliper.pistonsM.length, span)[i]!, mid);
      return [-1, 1].map((s) => zCylinder((bore * 500 + 4) * MM, 7 * MM, 20, x, y, s * (side + 28) * MM));
    });
    return merge([...pads, plate(arc(inner, outer, span), side, side + 26), plate(arc(inner, outer, span), -side - 26, -side), bridge, ...covers]);
  }
  // A fist: the piston in its cylinder on the car's side, two fingers on the wheel's, and the pins it slides on.
  const side = half + 9;
  const bore = calliper.pistonsM[0]! * 500;
  const [px, py] = at(0, mid);
  const fingers = [-1, 1].map((s) => plate(arc(inner + 8, outer, span * 0.34, s * span * 0.3), side, side + 13));
  const pins = [-1, 1].map((s) => {
    const [x, y] = at(s * (span / 2 + 0.1), outer - 14);
    return zCylinder(8 * MM, 52 * MM, 14, x, y, (-side - 14) * MM);
  });
  const ears = plate(arc(outer - 24, outer - 4, span + 0.36), -side - 16, -side - 4);
  return merge([...pads, bridge, ...fingers, plate(arc(inner, outer, span * 0.8), -side - 16, -side), zCylinder((bore + 8) * MM, 40 * MM, 28, px, py, (-side - 32) * MM), ears, ...pins]);
}

/** How far a calliper reaches round its disc, rad. */
const spanOf = ({ kind, pistonsM }: Calliper): number => (kind === 'floating' ? 0.72 : 0.5 + 0.17 * pistonsM.length);

function drumShape(drum: DrumBrake): CarBrakeShape {
  const r = drum.radiusM * 1000;
  const half = drum.widthM * 500 + 6;
  const R = r + DRUM_WALL;
  const bowl = lathe([[R, -half], [R, half], [26, half], [26, half - DRUM_WALL], [r, half - DRUM_WALL], [r, -half], [R, -half]], 64);
  // A lip at the open end and ribs across the rim: cast iron that has to stay round and cool.
  const lip = lathe([[r, -half], [R + 5, -half], [R + 5, -half + 6], [r, -half + 6], [r, -half]], 64);
  const ribs = Array.from({ length: 24 }, (_, i) => new THREE.BoxGeometry(5 * MM, 6 * MM, (2 * half - 12) * MM).translate(0, (R + 1) * MM, 2 * MM).rotateZ((i * Math.PI) / 12));
  const turning = merge([bowl, lip, ...ribs, zCylinder(44 * MM, 16 * MM, 28, 0, 0, (half + 6) * MM)]);

  const back = -half - 4;
  const plate = lathe([[24, back - PLATE], [r + 4, back - PLATE], [r + 4, back], [24, back], [24, back - PLATE]], 48);
  // A cylinder for each leading shoe of a duplex drum, one between the shoes of any other.
  const tops = drum.layout === 'duplex' ? [1, -1] : [1];
  const cylinders = tops.map((s) => new THREE.BoxGeometry(64 * MM, (drum.cylinderM * 1000 + 8) * MM, 16 * MM).translate(0, s * r * 0.8 * MM, (back - 10) * MM));
  return { turning, standing: merge([plate, ...cylinders]) };
}
