// The designer's dual-clutch box (stage K10b): how a design becomes a description of layouts/dct.ts. The core, the 3D
// and the tests take that description like a catalogue record's.
//
// Layout rules [estimates, after the DQ250 and PDK records of src/data/gearboxes/dct.ts]:
// - two output shafts at the design's centre distance, below the input 50° either side of straight down; speeds 1–4 on
//   the first (sleeves 1-3 and 2-4), the higher speeds and reverse on the second;
// - along the shafts the even speeds come first (they sit on the short hollow shaft), then reverse, then the odd ones;
//   reverse's plane stands next to first's, whose input gear drives the reverse shaft (reverse runs on the odd clutch,
//   as in the DQ250 and the PDK);
// - no shared forward gears: every speed has an input gear of its own;
// - the final drive at the front of the outputs: with front-wheel drive a pinion on each output shaft drives one ring
//   gear, both pinions alike (one final drive ratio); with rear-wheel drive a pair of equal constant gears from each
//   output shaft turns a pinion shaft with a crown wheel and pinion, as Porsche's "rear constant transaxle ratio" does;
// - two wet clutches one inside the other: K1 (odd) at the design's diameter, K2 (even) inside it.
//
// No DOM, no text.

import { centreDistance, helixForCentre } from '../drivetrain/gear-geometry.ts';
import { DCT_SHAFT_R, type DctClutchDesc, type DctFinalDesc, type DctSleeveDesc, type DctSpeed } from '../drivetrain/layouts/dct.ts';
import { Degrees, Millimetres, Newtons, RAD_PER_DEG } from '../shared/units.ts';
import type { GearboxDesign } from './design.ts';
import { unshiftedMinTeeth, type PickedPair } from './teeth.ts';

/**
 * Directions of the two output shafts, degrees clockwise from +Y seen from the front (the PDK record's) [estimate].
 * @source gearboxes/designer-layout
 */
export const DCT_OUTPUT_DEG: readonly [number, number] = [230, 130];
/** The output shaft a forward speed's loose gear sits on. */
export const dctOutputOf = (speed: number): 0 | 1 => (speed <= 4 ? 0 : 1);
/** Reverse runs on output shaft 1, its reverse shaft on this side of the line from the input to it (the records'). */
const REVERSE_OUTPUT = 1;
const REVERSE_SIDE = -1;
/** The forward speed whose input gear drives the reverse shaft. */
export const REVERSE_SHARES = 1;

/** Gear tips keep this far from a shaft they do not mesh with, and from tips they do not mesh with, mm (layouts/dct.ts). */
const SHAFT_CLEAR = DCT_SHAFT_R;
const TIP_CLEAR = 1;

/**
 * The constant pair of a rear-drive final drive: its module, within these, and its centre distance per output centre.
 * @source gearboxes/designer-layout
 */
const TRANSFER_MODULE = { min: 2.5, max: 4 };

/** The output shafts' axes, mm. */
export function dctOutputAxes(centreMm: number): Array<{ x: number; y: number }> {
  return DCT_OUTPUT_DEG.map((deg) => ({ x: centreMm * Math.sin(deg * RAD_PER_DEG), y: centreMm * Math.cos(deg * RAD_PER_DEG) }));
}

/** Sleeves and the order along the shafts for n forward speeds (6–8). @source gearboxes/designer-layout */
export function dctSleeves(n: number): { sleeves: DctSleeveDesc[]; stack: Array<DctSpeed | string> } {
  const sleeves: DctSleeveDesc[] = [{ id: '2-4', output: 0, front: 2, back: 4 }];
  const stack: Array<DctSpeed | string> = [2, '2-4', 4];
  if (n >= 8) {
    sleeves.push({ id: '6-8', output: 1, front: 6, back: 8 }, { id: 'R-N', output: 1, front: null, back: 'R' });
    stack.push(6, '6-8', 8, 'R-N', 'R');
  } else {
    sleeves.push({ id: '6-R', output: 1, front: 6, back: 'R' });
    stack.push(6, '6-R', 'R');
  }
  sleeves.push({ id: '1-3', output: 0, front: 1, back: 3 });
  stack.push(1, '1-3', 3);
  if (n >= 7) {
    sleeves.push({ id: '5-7', output: 1, front: 5, back: 7 });
    stack.push(5, '5-7', 7);
  } else {
    sleeves.push({ id: '5-N', output: 1, front: 5, back: null });
    stack.push(5, '5-N');
  }
  return { sleeves, stack };
}

/**
 * The two wet clutches [estimates after the PDK record: K2's outer radius 0.76 of K1's, inner radii 0.77 and 0.74 of
 * the outer, 8 and 10 friction faces], both at the design's clamp force.
 * @source gearboxes/wet-clutch
 */
export function dctClutches(d: Pick<GearboxDesign, 'clutchMm' | 'clampN'>): { odd: DctClutchDesc; even: DctClutchDesc } {
  const r1 = d.clutchMm / 2;
  const r2 = 0.76 * r1;
  return { odd: { rIn: Millimetres(0.77 * r1), rOut: Millimetres(r1), faces: 8, clampN: Newtons(d.clampN) }, even: { rIn: Millimetres(0.74 * r2), rOut: Millimetres(r2), faces: 10, clampN: Newtons(d.clampN) } };
}

const tip = (teeth: number, module: number, helix: number, shift: number): number => (module * teeth) / (2 * Math.cos(helix * RAD_PER_DEG)) + module * (1 + shift);

/** Where an axis lies at distance d1 from p and d2 from q, on `side` of the line from p to q (layouts/dct.ts). */
function axisFromTwo(p: { x: number; y: number }, d1: number, q: { x: number; y: number }, d2: number, side: 1 | -1): { x: number; y: number } | null {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const a = Math.hypot(dx, dy);
  const t = (d1 * d1 - d2 * d2 + a * a) / (2 * a);
  const h2 = d1 * d1 - t * t;
  if (!(h2 > 0)) return null;
  const h = side * Math.sqrt(h2);
  return { x: p.x + (t * dx) / a + (h * dy) / a, y: p.y + (t * dy) / a - (h * dx) / a };
}

export interface DctReverse {
  /** Reverse-shaft gear meshing first's input gear, reverse-shaft gear of the spur pair, the loose reverse gear. */
  teeth: [number, number, number];
  module: number;
  faceWidth: number;
  /** Magnitude of the own ratio: input over output shaft. */
  ratio: number;
  target: number;
}

const reverseCache = new Map<string, DctReverse | null>();

/**
 * Reverse through a reverse shaft (layouts/dct.ts): first's input gear drives gear A on it, gear B on it drives the
 * loose reverse gear on output shaft 1 through a spur pair of the low module. The reverse shaft's axis follows from
 * the two centre distances, so every gear must clear the shafts and gears of its plane it does not mesh with; of the
 * combinations that do, the nearest ratio, and among equals the smallest gears.
 * @source gearboxes/reverse-layout
 */
export function pickDctReverse(d: Pick<GearboxDesign, 'reverseRatio' | 'centreMm' | 'lowModule' | 'pressureAngle'>, first: PickedPair, faceWidth: number): DctReverse | null {
  const key = JSON.stringify([d.reverseRatio, d.centreMm, d.lowModule, d.pressureAngle, first.teeth, first.module, first.shift, faceWidth]);
  const hit = reverseCache.get(key);
  if (hit !== undefined || reverseCache.has(key)) return hit ?? null;
  const a = d.centreMm;
  const alpha = d.pressureAngle;
  const [z1, zL] = first.teeth;
  const m1 = first.module;
  const beta = helixForCentre(Millimetres(a), Millimetres(m1), z1, zL, Degrees(alpha), first.shift[0] + first.shift[1]);
  const m = d.lowModule;
  const [out0, out1] = dctOutputAxes(a);
  const loose1Tip = tip(zL, m1, beta, first.shift[1]);
  const between = Math.hypot(out1!.x - out0!.x, out1!.y - out0!.y);
  const minA = unshiftedMinTeeth(alpha, Number.isFinite(beta) ? beta : 0);
  const minSpur = unshiftedMinTeeth(alpha);
  let best: { teeth: [number, number, number]; err: number; size: number } | null = null;
  if (Number.isFinite(beta)) {
    for (let zA = minA; zA <= 80; zA++) {
      const tipA = tip(zA, m1, beta, 0);
      const dA = centreDistance(Millimetres(m1), z1, zA, beta, Degrees(alpha), first.shift[0]);
      for (let zB = minSpur; zB <= 60; zB++) {
        const want = (d.reverseRatio * z1 * zB) / zA;
        for (const zR of [Math.floor(want), Math.ceil(want)]) {
          if (zR < minSpur || zR > 120) continue;
          const err = Math.abs((zA / z1) * (zR / zB) - d.reverseRatio);
          const size = zA + zB + zR;
          if (best && (err > best.err + 1e-12 || (Math.abs(err - best.err) <= 1e-12 && size >= best.size))) continue;
          const tipB = tip(zB, m, 0, 0);
          const tipR = tip(zR, m, 0, 0);
          // The loose reverse gear clears the input shaft and the other output shaft.
          if (tipR + SHAFT_CLEAR > a || tipR + SHAFT_CLEAR > between) continue;
          const dB = centreDistance(Millimetres(m), zB, zR, Degrees(0), Degrees(alpha));
          const rev = axisFromTwo({ x: 0, y: 0 }, dA, out1!, dB, REVERSE_SIDE);
          if (!rev) continue;
          const toOut0 = Math.hypot(rev.x - out0!.x, rev.y - out0!.y);
          const toOut1 = Math.hypot(rev.x - out1!.x, rev.y - out1!.y);
          const toInput = Math.hypot(rev.x, rev.y);
          // Plane of first: gear A clears first's loose gear and both output shafts; plane of reverse: gear B clears the
          // input shaft and output shaft 0.
          if (toOut0 < tipA + loose1Tip + TIP_CLEAR || toOut0 < tipA + SHAFT_CLEAR || toOut0 < loose1Tip + SHAFT_CLEAR) continue;
          if (toOut1 < tipA + SHAFT_CLEAR) continue;
          if (toInput < tipB + SHAFT_CLEAR || toOut0 < tipB + SHAFT_CLEAR) continue;
          best = { teeth: [zA, zB, zR], err, size };
        }
      }
    }
  }
  const out = best ? { teeth: best.teeth, module: m, faceWidth, ratio: (best.teeth[0] / z1) * (best.teeth[2] / best.teeth[1]), target: d.reverseRatio } : null;
  if (reverseCache.size > 2000) reverseCache.clear();
  reverseCache.set(key, out);
  return out;
}

export { REVERSE_OUTPUT, REVERSE_SIDE };

/** The constant pair of a rear-drive final drive: equal gears whose centre distance is about the outputs' own. @source gearboxes/designer-layout */
export function dctTransfer(d: Pick<GearboxDesign, 'centreMm' | 'mainModule' | 'helix'>, faceWidth: number): NonNullable<Extract<DctFinalDesc, { kind: 'bevel' }>['transfer']> {
  const module = Math.min(TRANSFER_MODULE.max, Math.max(TRANSFER_MODULE.min, d.mainModule));
  const teeth = Math.max(17, Math.round((d.centreMm * Math.cos(d.helix * RAD_PER_DEG)) / module));
  return { teeth: [teeth, teeth], module: Millimetres(module), helix: Degrees(d.helix), faceWidth: Millimetres(faceWidth), side: 1 };
}

/**
 * Whether a helical final drive with these teeth fits: the two pinions, one on each output shaft in one plane, clear
 * each other and the input shaft, and the ring, whose axis follows from its mesh with both, clears the input shaft.
 */
export function dctHelicalFits(centreMm: number, module: number, pinion: number, ring: number, helix: number, pressureAngle: number): boolean {
  const [out0, out1] = dctOutputAxes(centreMm);
  const pinionTip = tip(pinion, module, helix, 0);
  if (2 * pinionTip + TIP_CLEAR > Math.hypot(out1!.x - out0!.x, out1!.y - out0!.y) || pinionTip + SHAFT_CLEAR > centreMm) return false;
  const df = centreDistance(Millimetres(module), pinion, ring, Degrees(helix), Degrees(pressureAngle));
  const axis = axisFromTwo(out0!, df, out1!, df, 1);
  if (!axis) return false;
  return Math.hypot(axis.x, axis.y) >= tip(ring, module, helix, 0) + SHAFT_CLEAR;
}
