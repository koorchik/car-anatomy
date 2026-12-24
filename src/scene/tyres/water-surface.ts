// The water round a rolling tyre as heights over the road, for the scene «Water» (water-model.ts): the film on the road,
// the wedge heaped up ahead of the print and pressed under its front, the water in the grooves, what is thrown aside and
// the track behind. How far the wedge reaches under the print is the model's dry share (src/tyres/water.ts) and nothing
// else; the heights ahead, aside and behind are drawn, not reckoned [illustration].
//
// Scene units (1 = 100 mm) in the frame of the wheel's heading: x across, y up from the road, z ahead. Pure and without
// allocation in the calls of a frame, so the tests ask what the mesh draws.

import type { TreadPattern } from './tread-data.ts';
import { SHOULDER } from './flatten.ts';

/** A groove round the tyre, or the room between two ribs of blocks, x from and to. */
export interface Groove {
  readonly from: number;
  readonly to: number;
}

export interface WaterShape {
  /** Water on the open road. */
  film: number;
  /** Half the print across and half of it along. */
  half: number;
  front: number;
  /** The share of the print on the road, 0 to 1. */
  dry: number;
  /** The wheel's radius. */
  radius: number;
  /** Depth of the tread that is left. */
  tread: number;
  grooves: readonly Groove[];
}

/** The wedge lifts the front edge of a floating tyre by this share of the film [illustration]. */
const RISE = 0.45;
/** The heap ahead of a floating tyre over the film, a share of it, and how far ahead and aside it reaches. */
const HEAP = { height: 1.3, ahead: 0.55, aside: 0.35 } as const;
/** What a print that stands dry leaves of the film behind it, and how soon the track closes. */
const TRACK = { left: 0.12, closes: 1.8 } as const;

export const newShape = (): WaterShape => ({ film: 0, half: 1, front: 0.5, dry: 1, radius: 3, tread: 0.08, grooves: [] });

export function groovesOf({ ribs }: TreadPattern, halfSection: number): readonly Groove[] {
  return ribs.slice(1).map((rib, i) => ({ from: ribs[i]!.to * halfSection, to: rib.from * halfSection }));
}

/** Where along the print the road is dry up to; its rear edge where nothing is. */
export const dryTo = ({ front, dry }: WaterShape): number => front * (2 * dry - 1);

/** How high the water carries the front edge of the print. */
export const riseOf = ({ film, dry }: WaterShape): number => RISE * film * (1 - dry);

const inGroove = ({ grooves }: WaterShape, x: number): boolean => {
  for (let i = 0; i < grooves.length; i++) if (x >= grooves[i]!.from && x <= grooves[i]!.to) return true;
  return false;
};

/** The room between the road and the rubber over it, as flatten.ts lays the tread. */
export function roomAt(s: WaterShape, x: number, z: number): number {
  const ahead = Math.max(0, Math.abs(z) - s.front);
  const aside = Math.max(0, Math.abs(x) - s.half);
  const from = dryTo(s);
  const lift = s.dry < 1 ? riseOf(s) * Math.min(1, Math.max(0, (z - from) / (s.front - from))) : 0;
  return (ahead * ahead) / (2 * s.radius) + (aside * aside) / (2 * SHOULDER) + lift + (aside === 0 && inGroove(s, x) ? s.tread : 0);
}

/** How high the water would stand here with no tyre over it. */
export function heapAt(s: WaterShape, x: number, z: number): number {
  const aside = Math.max(0, Math.abs(x) - s.half);
  const heap = HEAP.height * s.film * (1 - s.dry);
  const beside = Math.exp(-((aside / HEAP.aside) ** 2));
  if (z > s.front) return s.film + heap * Math.exp(-(z - s.front) / HEAP.ahead) * beside;
  const behind = Math.max(0, -s.front - z);
  if (aside > 0) return s.film + 0.6 * heap * beside * Math.exp(-behind / TRACK.closes);
  if (behind === 0) return s.film + heap;
  const left = 1 - (1 - TRACK.left) * s.dry;
  return s.film * (1 - (1 - left) * Math.exp(-behind / TRACK.closes));
}

/** The water here: what stands there, as far as the rubber leaves it room. */
export const waterAt = (s: WaterShape, x: number, z: number): number => Math.min(heapAt(s, x, z), roomAt(s, x, z));

/**
 * How far the water here is the wedge that carries the rubber, 0 to 1: whole where it fills the room ahead of the dry
 * part, nothing behind and on the open road, and over a little way between, so that the mesh draws its edge smooth.
 */
export function pressedAt(s: WaterShape, x: number, z: number): number {
  const room = roomAt(s, x, z);
  if (room < 1e-5 || z < Math.max(-s.front, dryTo(s))) return 0;
  return Math.min(1, Math.max(0, (heapAt(s, x, z) / room - 0.6) / 0.4));
}

/** A fleck of foam on the water: across and along. */
export interface Fleck {
  x: number;
  z: number;
}

/** From how far ahead of the print the tyre gathers the water. */
const GATHERS = 1.1;

/**
 * Takes a fleck that lay at `x` on the open road past the tyre: into the nearest groove while the print stands on the
 * road, aside from its edges and where there is no groove, and straight on under a tyre that floats. In a record, not
 * in numbers: a frame moves a hundred, and V8 boxes every fraction handed to a function it does not inline.
 */
export function carryFleck(s: WaterShape, fleck: Fleck): void {
  const { half, front, dry, grooves } = s;
  const { x } = fleck;
  if (Math.abs(x) > half || dry === 0) return;
  const near = Math.min(1, Math.max(0, (front + GATHERS - fleck.z) / GATHERS));
  if (near === 0) return;
  let to = Math.sign(x || 1) * (half + 0.12 + 0.25 * Math.abs(x / half));
  if (Math.abs(x) < 0.8 * half) {
    let best = Infinity;
    for (let i = 0; i < grooves.length; i++) {
      const groove = grooves[i]!;
      const middle = (groove.from + groove.to) / 2;
      const off = Math.abs(middle - x);
      if (off >= best) continue;
      best = off;
      // Kept in its place across the groove, so that they do not all run in one line.
      to = middle + 0.3 * (groove.to - groove.from) * Math.sin(40 * x);
    }
  }
  fleck.x = x + (to - x) * near * near * (3 - 2 * near) * Math.sqrt(dry);
}
