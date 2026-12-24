// The code moulded on a tyre's sidewall, read the way «What is written on a tyre» explains it: «245/40 R18 97Y» is a section width
// of 245 mm, a sidewall 40 % of it high (98 mm), radial construction, an 18-inch rim, load index 97 (730 kg per tyre)
// and speed symbol Y (300 km/h). The wheel's outer diameter (653 mm) follows from the same numbers, and the 3D wheel of
// the scene is built from the TyreSize this returns, so the picture and the decoder cannot disagree. No DOM and no text:
// names of the parts live in the UI.
//
// Tables: load indices up to 120 and the speed symbols from L to Y are those of UN Regulation 30 (Annex 4 and §2.34),
// the higher indices those of Regulation 54. The slow letters B to K and the open-ended marks are in neither, so they
// come from the ETRTO tables as Wikipedia, «Tire code», has them (read 2026-11-26).

import { type Inches, Kilograms, KmPerH, type Millimetres } from '../shared/units.ts';
import { outerDiameterM, type TyreSize } from './tyre-size.ts';

/** How the carcass plies run: R radial; D diagonal (cross-ply), also written as a dash; B bias-belted. */
export type Construction = 'radial' | 'bias' | 'bias-belted';

/** Load per tyre, kg, for load index 50–130 (the passenger-car and light-truck range). @source tyres/service-tables */
export const LOAD_INDEX_KG: Readonly<Record<number, Kilograms>> = {
  50: Kilograms(190), 51: Kilograms(195), 52: Kilograms(200), 53: Kilograms(206), 54: Kilograms(212), 55: Kilograms(218), 56: Kilograms(224), 57: Kilograms(230), 58: Kilograms(236), 59: Kilograms(243),
  60: Kilograms(250), 61: Kilograms(257), 62: Kilograms(265), 63: Kilograms(272), 64: Kilograms(280), 65: Kilograms(290), 66: Kilograms(300), 67: Kilograms(307), 68: Kilograms(315), 69: Kilograms(325),
  70: Kilograms(335), 71: Kilograms(345), 72: Kilograms(355), 73: Kilograms(365), 74: Kilograms(375), 75: Kilograms(387), 76: Kilograms(400), 77: Kilograms(412), 78: Kilograms(425), 79: Kilograms(437),
  80: Kilograms(450), 81: Kilograms(462), 82: Kilograms(475), 83: Kilograms(487), 84: Kilograms(500), 85: Kilograms(515), 86: Kilograms(530), 87: Kilograms(545), 88: Kilograms(560), 89: Kilograms(580),
  90: Kilograms(600), 91: Kilograms(615), 92: Kilograms(630), 93: Kilograms(650), 94: Kilograms(670), 95: Kilograms(690), 96: Kilograms(710), 97: Kilograms(730), 98: Kilograms(750), 99: Kilograms(775),
  100: Kilograms(800), 101: Kilograms(825), 102: Kilograms(850), 103: Kilograms(875), 104: Kilograms(900), 105: Kilograms(925), 106: Kilograms(950), 107: Kilograms(975), 108: Kilograms(1000), 109: Kilograms(1030),
  110: Kilograms(1060), 111: Kilograms(1090), 112: Kilograms(1120), 113: Kilograms(1150), 114: Kilograms(1180), 115: Kilograms(1215), 116: Kilograms(1250), 117: Kilograms(1285), 118: Kilograms(1320), 119: Kilograms(1360),
  120: Kilograms(1400), 121: Kilograms(1450), 122: Kilograms(1500), 123: Kilograms(1550), 124: Kilograms(1600), 125: Kilograms(1650), 126: Kilograms(1700), 127: Kilograms(1750), 128: Kilograms(1800), 129: Kilograms(1850),
  130: Kilograms(1900),
};

/**
 * Highest speed for each speed symbol, km/h; `above` marks the open-ended ones ((W), (Y) and the old Z in «ZR»), whose
 * number is the bound the tyre is rated over, not its limit. @source tyres/service-tables
 */
export const SPEED_SYMBOL_KMH: Readonly<Record<string, { kmh: KmPerH; above?: true }>> = {
  // Below L: the slow symbols of space-saver spares, trailers and utility tyres.
  B: { kmh: KmPerH(50) }, C: { kmh: KmPerH(60) }, D: { kmh: KmPerH(65) }, E: { kmh: KmPerH(70) }, F: { kmh: KmPerH(80) }, G: { kmh: KmPerH(90) }, J: { kmh: KmPerH(100) }, K: { kmh: KmPerH(110) },
  L: { kmh: KmPerH(120) }, M: { kmh: KmPerH(130) }, N: { kmh: KmPerH(140) }, P: { kmh: KmPerH(150) }, Q: { kmh: KmPerH(160) }, R: { kmh: KmPerH(170) },
  S: { kmh: KmPerH(180) }, T: { kmh: KmPerH(190) }, U: { kmh: KmPerH(200) }, H: { kmh: KmPerH(210) }, V: { kmh: KmPerH(240) }, Z: { kmh: KmPerH(240), above: true },
  W: { kmh: KmPerH(270) }, '(W)': { kmh: KmPerH(270), above: true }, Y: { kmh: KmPerH(300) }, '(Y)': { kmh: KmPerH(300), above: true },
};

/**
 * The letter printed before the R on codes before 1991 (SR, HR, VR, ZR): VR meant over 210 km/h, not 240.
 * @source tyres/service-tables
 */
export const OLD_SPEED_KMH: Readonly<Record<string, { kmh: KmPerH; above?: true }>> = {
  S: { kmh: KmPerH(180) }, H: { kmh: KmPerH(210) }, V: { kmh: KmPerH(210), above: true }, Z: { kmh: KmPerH(240), above: true },
};

export interface SidewallCode {
  size: TyreSize;
  construction: Construction;
  /** True when the code leaves the aspect ratio out and size.aspect is OLD_RADIAL_ASPECT, not a printed number. */
  aspectAssumed: boolean;
  /** Sidewall height, mm: width × aspect / 100. */
  sidewallMm: Millimetres;
  /** Rim diameter, mm. */
  rimMm: Millimetres;
  /** Unloaded outer diameter of the wheel, mm: the rim plus two sidewalls. */
  outerDiameterMm: Millimetres;
  /** Load index and the load it stands for, kg per tyre; null when the code has none or it is off the table. */
  loadIndex: number | null;
  loadKg: Kilograms | null;
  /** Speed symbol as printed after the load index ('Y', '(Y)'), or the letter before the R on an old code ('Z'). */
  speedSymbol: string | null;
  speedKmh: KmPerH | null;
  /** True when speedKmh is a bound the tyre is rated above. */
  speedAbove: boolean;
}

/** Sidewall height, % of the width, of a metric code without a ratio, as tyres were marked before low profiles
 *  («165 R13»): such tyres were the 80–82 series [estimate; the middle of what references give for them].
 *  @source tyres/old-aspect */
export const OLD_RADIAL_ASPECT = 81;

// The width, the aspect ratio unless the code is an old one, an optional old speed letter, the construction (R, D, B or
// a dash; «R-18» as some makers print it), the rim, the C of a van tyre, then whatever follows. P, LT, T (a temporary
// spare) and HL (high load) may stand in front.
const CODE = /^\s*(?:P|LT|T|HL)?\s*(\d{3})(?:\s*\/\s*(\d{2}))?\s*([SHVZ]?)\s*(R|D|B|-)\s*-?\s*(\d{2}(?:\.\d)?)(?![\d.])\s*C?(?![A-Z])(.*)$/;
// The service description after the rim: a load index and a speed symbol, «97Y», or open-ended in parentheses, «(97Y)»
// or «97(Y)». A van tyre gives two indices, single and dual fitting, «104/102R»: the first is the tyre's own.
const SERVICE = /^(\()?(\d{2,3})(?:\/\d{2,3})?(\()?([A-Z])?\)?$/;
// Marks printed after the service description that change none of its numbers: XL or RF (reinforced: the load index
// already says how much more it carries), SL (standard load), and the winter marks a shop lists with the size, M+S and
// 3PMSF; HL (high load); run-flat marks (RFT, ZP, SSR, RUNFLAT); a carmaker's own version of the tyre (N0–N9 Porsche,
// MO and MOE Mercedes, AO Audi, RO1 and RO2 Audi Sport, * BMW); and DOT, which opens the plant code. A code may carry
// several («95Y XL N0»): they come off one by one from the end. A list and not «anything», so a slip of the finger is
// still told from a mark.
const TRAILING = /(?:XL|HL|RF|RFT|ZP|SSR|RUN-?FLAT|SL|REINFORCED|EXTRALOAD|M\+S|M&S|3PMSF|N\d|MOE?|AO|RO[12]|\*|DOT)$/;
// Sizes in inches: a cross-ply «5.90-13», and an off-road «31x10.50 R15», whose first number is the whole diameter.
const INCHES = /^\s*(?:\d{1,2}[.,]\d{1,2}\s*(?:[SHV]?R|[-–D/])\s*\d{2}|(?:LT)?\s*\d{2}(?:[.,]\d{1,2})?\s*[X×]\s*\d{1,2}(?:[.,]\d{1,2})?\s*(?:R|[-–D])?\s*\d{2})(?!\d)/;

/** Whether a text is a size in inches: a true tyre code, but one that says other things than the metric code read here. */
export const isInchSize = (code: string): boolean => INCHES.test(code.toUpperCase());

/** Reads a sidewall code; null for anything that is not one, so the visitor's typing never throws. @source tyres/size-code */
export function decodeSidewall(code: string): SidewallCode | null {
  const m = CODE.exec(code.toUpperCase());
  if (!m) return null;
  const widthMm = Number(m[1]);
  const aspectAssumed = m[2] === undefined;
  const aspect = aspectAssumed ? OLD_RADIAL_ASPECT : Number(m[2]);
  const rimIn = Number(m[5]);
  if (widthMm < 100 || aspect < 20 || rimIn < 8 || rimIn > 26) return null;
  let rest = m[6]!.replace(/\s+/g, '');
  for (let left = rest.replace(TRAILING, ''); left !== rest; left = rest.replace(TRAILING, '')) rest = left;
  const service = rest ? SERVICE.exec(rest) : null;
  if (rest && !service) return null;
  const oldSpeed = m[3] ?? '';
  const size: TyreSize = { widthMm: widthMm as Millimetres, aspect, rimIn: rimIn as Inches, speed: oldSpeed };
  const construction: Construction = m[4] === 'R' ? 'radial' : m[4] === 'B' ? 'bias-belted' : 'bias';
  const loadIndex = service ? Number(service[2]) : null;
  const loadKg = loadIndex !== null ? (LOAD_INDEX_KG[loadIndex] ?? null) : null;
  const letter = service?.[4];
  const open = Boolean(service?.[1] || service?.[3]);
  const speedSymbol = letter ? (open && SPEED_SYMBOL_KMH[`(${letter})`] ? `(${letter})` : letter) : oldSpeed || null;
  const speed = letter ? SPEED_SYMBOL_KMH[speedSymbol!] : oldSpeed ? OLD_SPEED_KMH[oldSpeed] : undefined;
  return {
    size,
    construction,
    aspectAssumed,
    sidewallMm: ((widthMm * aspect) / 100) as Millimetres,
    rimMm: (rimIn * 25.4) as Millimetres,
    outerDiameterMm: (outerDiameterM(size) * 1000) as Millimetres,
    loadIndex,
    loadKg,
    speedSymbol: speed ? speedSymbol : null,
    speedKmh: speed ? speed.kmh : null,
    speedAbove: speed?.above === true,
  };
}
