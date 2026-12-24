// What a tyre's size does to it (stage P2 of the audit of 2026-12-23). The Magic Formula sets and the vertical data come
// from two measured tyres (tyre-data.ts), and until this stage every size of a kind was that tyre: 185 and 285 mm held
// the same load with the same grip, on the same spring. Here a size gets two numbers of its own, both as a ratio to the
// measured tyre's, so the measured size keeps what was measured:
//
//   - the load its Magic Formula set is centred on (LFZO·FNOMIN). The set's μ falls and its cornering stiffness levels
//     off with F_z over that load, so a larger tyre under the same weight works nearer the easy end of the curve: more
//     grip for the wheel, a smaller slip angle for the axle. The load a tyre is made for is taken to grow with section
//     width times outer diameter, the strip it can lay on the road [estimate]. The load index would not serve: it says
//     what the tyre carries safely, and 195/65 R15, 205/55 R16 and 225/45 R17 share one index, 91, yet did not hold the
//     same in Car and Driver's test of one Golf on several sizes of one tyre model (May 2010, read through reprints):
//     0.83, 0.85 and 0.85 g. The model has the order right and gives the widest 5 % over the narrowest where they
//     measured 2–3 % (tests/tyre-size.test.ts), so the size of the effect is an estimate and the site says so;
//   - the vertical stiffness, by Rhyne's formula from section, aspect ratio, rim and pressure (Tire Science and
//     Technology 33(3), 2005, as the thesis of Redrouthu and Das, Chalmers 2014, has it). It gives 270 against the measured 281 N/mm for
//     245/40 R18, 186 against 175 for 185/80 R14 and 322 against 315 for a 255/55 R20, so its ratio between sizes is
//     what is used, never its value.
//
// Compound, tread and construction are the kind's (classic, street, semi, slick) and do not follow from the size.
// Plain numbers, no text, no DOM: the audio worklet may load it.

import { type BarGauge, Inches, KGF_N, Millimetres, type Newtons, type NewtonsPerMetre } from '../shared/units.ts';
import { outerDiameterM, type TyreSize } from './tyre-size.ts';
import { TYRE_SETS, tyreVertical, type TyreChoice, type TyreFileId, type TyreVertical } from './tyre-data.ts';

/** A size as its physics needs it: section, sidewall and rim. */
export type TyreDims = Pick<TyreSize, 'widthMm' | 'aspect' | 'rimIn'>;

/** The sizes the two files were measured on. @source tyres/mf-sets */
export const FILE_SIZE: Readonly<Record<TyreFileId, TyreDims>> = {
  'sedan-pac02': { widthMm: Millimetres(245), aspect: 40, rimIn: Inches(18) },
  'mf-185-80r14': { widthMm: Millimetres(185), aspect: 80, rimIn: Inches(14) },
};

const outerMm = (s: TyreDims): number => outerDiameterM({ ...s, speed: '' }) * 1000;

/** How much more load a tyre of size `size` is made for than one of size `than`: section width times outer diameter. */
export const loadRatio = (size: TyreDims, than: TyreDims): NewtonsPerMetre =>
  size.widthMm === than.widthMm && size.aspect === than.aspect && size.rimIn === than.rimIn ? 1 as NewtonsPerMetre : ((size.widthMm * outerMm(size)) / (than.widthMm * outerMm(than))) as NewtonsPerMetre;

/** The load a tyre of this kind and size has its Magic Formula set centred on, N. */
export function nominalLoadN(id: TyreChoice, size: TyreDims): Newtons {
  const set = TYRE_SETS[id];
  return (set.LFZO * set.FNOMIN * loadRatio(size, FILE_SIZE[tyreVertical(id).file])) as Newtons;
}

/** Rhyne's vertical stiffness of a radial tyre, N/m (see the header). @source tyres/rhyne */
export function rhyneStiffnessNm(size: TyreDims, bar: BarGauge): NewtonsPerMetre {
  const s = size.widthMm;
  const kgPerMm = 0.00028 * bar * 100 * Math.sqrt((1.03 - 0.004 * size.aspect) * s * ((s * size.aspect) / 50 + size.rimIn * 25.4)) + 3.45;
  return (kgPerMm * KGF_N * 1000) as NewtonsPerMetre;
}

/**
 * The vertical data of a kind of tyre in a size: the file's stiffness times Rhyne's ratio between the two sizes, at the
 * file's pressure. Without a size (a template corner that names none) it is the measured tyre itself.
 */
export function sizedVertical(id: TyreChoice, size: TyreDims | null | undefined): TyreVertical {
  const file = tyreVertical(id);
  const own = FILE_SIZE[file.file];
  if (!size || loadRatio(size, own) === 1) return file;
  return { ...file, ktNm: ((file.ktNm * rhyneStiffnessNm(size, file.nominalBar)) / rhyneStiffnessNm(own, file.nominalBar)) as NewtonsPerMetre };
}
