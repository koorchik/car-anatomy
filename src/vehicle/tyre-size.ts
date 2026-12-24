// Tyre sizes as printed on the sidewall and in makers' data: '245/30 R20', '235/40 ZR 19', '245/40 R18 97W', and the
// US forms 'P225/75R15' (passenger) and 'LT265/75R16' (light truck), whose dimensions follow the same formula. A record
// stores the size, never a radius: radii come from here, so they cannot disagree with the size.
// A cross-ply size of the older kind, '5.90-13', gives the section and the rim in inches and no sidewall height: the
// height was then nearly the section itself, and CROSS_PLY_ASPECT below stands for it.

import type { Inches, Metres, Millimetres } from '../shared/units.ts';

export interface TyreSize {
  /** Section width, mm. */
  widthMm: Millimetres;
  /** Sidewall height as a percentage of the width. */
  aspect: number;
  /** Rim diameter, inches. */
  rimIn: Inches;
  /** Speed letters printed before the R ('Z', 'V'), empty when there are none. */
  speed: string;
}

// The rim may be followed by a load index or a letter such as the C of a van tyre, but not by another digit.
const SIZE = /^\s*(?:P|LT)?\s*(\d{3})\s*\/\s*(\d{2})\s*([A-Z]?)\s*R\s*(\d{2}(?:\.\d)?)(?![\d.])/;

/** A cross-ply size in inches: section, a hyphen for the bias carcass, rim. */
const CROSS_PLY = /^\s*(\d{1,2}\.\d{1,2})\s*[-–]\s*(\d{2})(?![\d.])/;

/** Sidewall height of a cross-ply tyre as a percentage of its section [estimate]. @source tyres/old-aspect */
export const CROSS_PLY_ASPECT = 95;

/** A bias carcass, by its size: it rolls harder than the radials every other figure of the site is taken on. */
export const isCrossPly = (size: string): boolean => CROSS_PLY.test(size);

/**
 * Reads a metric or a cross-ply size. Throws on anything else, so a mistyped record fails its test instead of rolling wrong.
 * @source tyres/size-code
 */
export function parseTyreSize(size: string): TyreSize {
  const old = CROSS_PLY.exec(size);
  if (old) return { widthMm: (Number(old[1]) * 25.4) as Millimetres, aspect: CROSS_PLY_ASPECT, rimIn: Number(old[2]) as Inches, speed: '' };
  const m = SIZE.exec(size);
  if (!m) throw new Error(`Not a tyre size: ${size}`);
  return { widthMm: Number(m[1]) as Millimetres, aspect: Number(m[2]), rimIn: Number(m[4]) as Inches, speed: m[3]! };
}

/** Unloaded outer diameter, m: the rim plus two sidewalls. @source tyres/size-code */
export const outerDiameterM = (s: TyreSize): Metres => ((s.rimIn * 25.4 + (2 * s.widthMm * s.aspect) / 100) / 1000) as Metres;

/**
 * Rim width as a share of the tyre's section: 8.5J on 245 and 11.5J on 305 (Porsche) give 0.88 and 0.96.
 * @source tyres/drawn-rim
 */
const RIM_WIDTH_SHARE = 0.9;
/**
 * How much narrower than the tyre a rim is at least, m, so that the lips of a narrow tyre's rim stay inside its sidewalls [estimate].
 * @source tyres/drawn-rim
 */
const RIM_LIPS_M = 0.015;

/** Rim width the 3D draws for a tyre of this section width, m: sizes do not give it. */
export const drawnRimWidthM = (tyreWidthM: Metres): Metres => Math.min(tyreWidthM * RIM_WIDTH_SHARE, tyreWidthM - RIM_LIPS_M) as Metres;

/** Share of the unloaded radius the tyre rolls on under load (docs/vehicle-model.md). @source tyres/rolling-radius */
export const ROLLING_SHARE = 0.97;

/** Rolling radius, m: 0.97 of half the outer diameter. */
export const rollingRadiusM = (s: TyreSize): Metres => ((ROLLING_SHARE * outerDiameterM(s)) / 2) as Metres;
