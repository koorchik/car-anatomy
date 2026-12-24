// A tyre on standing water (docs/tyre-model.md). Water that the tread cannot take away in time lifts the front of
// the patch; at the spin-up speed V_a the whole patch floats, and below it the water carries the share (V/V_a)² of the
// load, as its pressure grows with the square of speed. What is left, the dry share, multiplies the wet friction of
// grip.ts, which was measured on a thin film.
//
//   V_a = 85 km/h · √(p / 2.3 bar) · √(225 mm / w) · √(4.8 mm / h_e),   h_e = max(h − φ·D, 0.5 mm), but no more than h,
//
// h the water, D the tread, φ the share of the tread that takes water out (TyreType.grooves). √p is Horne's, √(1/w) and
// √(1/h) Gengenbach's. Two numbers were fitted to two tests [estimate]: 85 km/h to new tyres of 235/55 R17, which floated
// at 80 to 86 on 8 mm (TCS), and φ = 0.4 of a road pattern to winter tyres worn from 8 to 4 and to 2 mm, which lost 12 and
// 22 % of the speed (ADAC). Other widths it foretells. It does not know the profile: a 225/40 R18 floated at 76 km/h.
//
// Nothing allocates, so a step may ask.

import { barToKpa, KmPerH, kmhToMps, Millimetres, type BarGauge, type MetresPerS } from '../shared/units.ts';

export interface WetTyre {
  readonly width: Millimetres;
  readonly pressure: BarGauge;
  /** Depth of the tread that is left. */
  readonly tread: Millimetres;
  /** φ of the type (TyreType.grooves): 0 for a slick. */
  readonly grooves: number;
}

/** @source tyres/spin-up */
const FITTED = { speed: kmhToMps(KmPerH(85)), bar: 2.3, widthMm: 225, waterMm: 4.8 } as const;
/** Some water is left under any tread, though never more than stands on the road: a film thinner than this lifts less,
 *  so the first drop changes nothing. @source tyres/spin-up */
const LEAST_WATER = Millimetres(0.5);
/** No tyre floats below this share of Horne's speed, however little tread it has [estimate]. @source tyres/horne */
export const LEAST_OF_HORNE = 0.6;

/** Horne's speed: a smooth tyre on deep water, 6.35·√p km/h with p in kPa. @source tyres/horne */
export const horneSpeed = (pressure: BarGauge): MetresPerS => kmhToMps((6.35 * Math.sqrt(barToKpa(pressure))) as KmPerH);

/** The speed at which the tyre floats up on `water` standing on the road; infinite where none stands. @source tyres/spin-up */
export function spinUpSpeed(tyre: WetTyre, water: Millimetres): MetresPerS {
  if (!(water > 0)) return Infinity as MetresPerS;
  const left = Math.min(water, Math.max(water - tyre.grooves * tyre.tread, LEAST_WATER));
  const speed = FITTED.speed * Math.sqrt(((tyre.pressure / FITTED.bar) * FITTED.widthMm * FITTED.waterMm) / (tyre.width * left));
  return Math.max(speed, LEAST_OF_HORNE * horneSpeed(tyre.pressure)) as MetresPerS;
}

/** The share of the patch still on the road at speed `v`: 1 standing, 0 from the spin-up speed on. @source tyres/dry-share */
export function dryShare(v: MetresPerS, spinUp: MetresPerS): number {
  const lifted = v / spinUp;
  return Math.max(0, 1 - lifted * lifted);
}

/**
 * What standing water leaves of a friction measured on a thin film: the dry share over the film's own, which is in the
 * measured friction already. So a tyre whose grooves still take the water away loses nothing at all, and with no water
 * standing (0: the film of the tests) the share is exactly 1.
 */
export function shareOfFilm(v: MetresPerS, tyre: WetTyre, water: Millimetres): number {
  if (!(water > LEAST_WATER)) return 1;
  const onFilm = dryShare(v, spinUpSpeed(tyre, LEAST_WATER));
  return onFilm > 0 ? Math.min(1, dryShare(v, spinUpSpeed(tyre, water)) / onFilm) : 0;
}
