// The tread of each type of tyre as data: ribs of blocks between grooves, with sipes, studs or nothing at all. The 3D cuts
// its blocks from it (tread-pattern.ts) and the table of the types draws its sketches (src/ui/tyres/glyph.ts), which must
// not bring Three.js along. The patterns are drawings of a kind of tyre, no maker's tread; the share of grooves and the
// depth the model reckons with are in src/tyres/types.ts.

import type { TyreId } from '../../vehicle/vehicle.ts';

/** A rib of the tread, across it in shares of half the section's width: −1 the side of the car, +1 the outer one. */
export interface Rib {
  readonly from: number;
  readonly to: number;
  /** The groove across it at the end of every pitch, a share of the pitch; 0 runs the rib round the tyre unbroken. */
  readonly gap: number;
  /** How far, in pitches, its grooves and sipes run on from its middle over half the section's width. */
  readonly skew?: number;
  /** Fine cuts across each block. */
  readonly sipes?: number;
}

export interface TreadPattern {
  /** Blocks round the tyre. */
  readonly pitches: number;
  readonly ribs: readonly Rib[];
  /** Studs in each pitch, across it as the ribs are. */
  readonly studs?: readonly number[];
}

/** The tread ends here, in shares of half the section's width; past it the shoulder. */
export const TREAD_EDGE = 0.92;

/** Five ribs, as most road tyres have: shoulders of blocks and three ribs between four grooves. */
const road = (centre: Partial<Rib>, shoulder: Partial<Rib>): Rib[] => [
  { from: -TREAD_EDGE, to: -0.6, gap: 0.16, skew: 0.5, ...shoulder },
  { from: -0.52, to: -0.2, gap: 0, skew: 0.6, ...centre },
  { from: -0.13, to: 0.13, gap: 0, skew: 0.6, ...centre },
  { from: 0.2, to: 0.52, gap: 0, skew: 0.6, ...centre },
  { from: 0.6, to: TREAD_EDGE, gap: 0.16, skew: 0.5, ...shoulder },
];

const WINTER: TreadPattern = { pitches: 64, ribs: road({ gap: 0.18, sipes: 3, skew: 1 }, { gap: 0.2, sipes: 3, skew: 0.6 }) };
const NORDIC: TreadPattern = { pitches: 58, ribs: road({ gap: 0.24, sipes: 4, skew: 1.2 }, { gap: 0.26, sipes: 4, skew: 0.7 }) };

export const TREAD_PATTERNS: Readonly<Record<TyreId, TreadPattern>> = {
  touring: { pitches: 66, ribs: road({ sipes: 1 }, { gap: 0.12, sipes: 1 }) },
  street: { pitches: 60, ribs: road({}, {}) },
  track200: {
    pitches: 44,
    ribs: [
      { from: -TREAD_EDGE, to: -0.42, gap: 0.09, skew: 0.8 },
      { from: -0.34, to: 0.02, gap: 0 },
      { from: 0.1, to: TREAD_EDGE, gap: 0.07, skew: 0.8 },
    ],
  },
  semi: {
    pitches: 30,
    ribs: [
      { from: -TREAD_EDGE, to: -0.3, gap: 0.07, skew: 0.9 },
      { from: -0.2, to: 0.2, gap: 0 },
      { from: 0.3, to: TREAD_EDGE, gap: 0.07, skew: 0.9 },
    ],
  },
  slick: { pitches: 48, ribs: [{ from: -TREAD_EDGE, to: TREAD_EDGE, gap: 0 }] },
  rain: { pitches: 40, ribs: road({ gap: 0.22, skew: 1.6 }, { gap: 0.24, skew: 1.2 }) },
  allseason: { pitches: 64, ribs: road({ gap: 0.1, sipes: 2, skew: 0.9 }, { gap: 0.16, sipes: 2 }) },
  winter: WINTER,
  nordic: NORDIC,
  studded: { ...NORDIC, studs: [-0.78, -0.36, 0.36, 0.78] },
  offroad: {
    pitches: 30,
    ribs: [
      { from: -TREAD_EDGE, to: -0.5, gap: 0.34, skew: 0.3 },
      { from: -0.38, to: -0.04, gap: 0.32, skew: 0.5, sipes: 1 },
      { from: 0.04, to: 0.38, gap: 0.32, skew: 0.5, sipes: 1 },
      { from: 0.5, to: TREAD_EDGE, gap: 0.34, skew: 0.3 },
    ],
  },
  classic: {
    pitches: 72,
    ribs: [
      { from: -TREAD_EDGE, to: -0.62, gap: 0.1 },
      { from: -0.55, to: -0.34, gap: 0, sipes: 1 },
      { from: -0.27, to: -0.05, gap: 0, sipes: 1 },
      { from: 0.05, to: 0.27, gap: 0, sipes: 1 },
      { from: 0.34, to: 0.55, gap: 0, sipes: 1 },
      { from: 0.62, to: TREAD_EDGE, gap: 0.1 },
    ],
  },
};
