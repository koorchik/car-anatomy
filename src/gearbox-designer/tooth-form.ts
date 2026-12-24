// The root of a tooth under a load at its tip (ISO 6336-3, method B: the form factor Y_Fa and the stress correction
// factor Y_Sa, multiplied): the bending moment on the 30° tangent section over the section, times the notch the fillet
// makes. It is what tells a 25° tooth from a 20° one and a tooth with a profile shift from one without:
// - a larger pressure angle thickens the root, so the stress falls (its rack leaves room only for a smaller fillet,
//   which takes back part of the gain);
// - a positive shift thickens the root of a small pinion, a negative one thins it.
// The equations are ISO 6336-3's for an external gear cut by a rack, as textbooks repeat them [the standard's text not
// seen]. The whole force stands at the tip: a second pair of teeth that shares it there is not credited, so the stress
// is on the safe side by about the same share for every pair. Lengths in modules, angles in radians. No DOM, no text.

import { ADDENDUM, DEDENDUM, ROOT_FILLET } from '../drivetrain/gear-geometry.ts';

const inv = (a: number): number => Math.tan(a) - a;

/** The rack tool's tip radius at this pressure angle, modules: ROOT_FILLET, or the full fillet where it has less room. */
export const toolTipRadius = (alpha: number): number =>
  Math.min(ROOT_FILLET, ((Math.PI / 4 - DEDENDUM * Math.tan(alpha)) * Math.cos(alpha)) / (1 - Math.sin(alpha)));

/**
 * Y_Fa·Y_Sa of a tooth of the virtual spur gear with `zn` teeth, normal pressure angle `alpha` and profile shift `x`
 * (in modules), its tip shortened by `shortening` modules.
 * @source gearboxes/tooth-bending
 */
export function toothFormFactor(zn: number, alpha: number, x: number, shortening = 0): number {
  const rho = toolTipRadius(alpha);
  const e = Math.PI / 4 - DEDENDUM * Math.tan(alpha) - ((1 - Math.sin(alpha)) * rho) / Math.cos(alpha);
  const g = rho - DEDENDUM + x;
  const h = (2 / zn) * (Math.PI / 2 - e) - Math.PI / 3;
  let theta = Math.PI / 6;
  for (let i = 0; i < 12; i++) theta = ((2 * g) / zn) * Math.tan(theta) - h;
  // The 30° tangent section: its width and the fillet's radius there.
  const s = zn * Math.sin(Math.PI / 3 - theta) + Math.sqrt(3) * (g / Math.cos(theta) - rho);
  const fillet = rho + (2 * g * g) / (Math.cos(theta) * (zn * Math.cos(theta) ** 2 - 2 * g));
  // The force at the tip: its direction and its arm over the section.
  const da = zn + 2 * (ADDENDUM + x - shortening);
  const tip = Math.acos((zn * Math.cos(alpha)) / da);
  const gamma = (Math.PI / 2 + 2 * x * Math.tan(alpha)) / zn + inv(alpha) - inv(tip);
  const dir = tip - gamma;
  const arm = ((Math.cos(gamma) - Math.sin(gamma) * Math.tan(dir)) * da - zn * Math.cos(Math.PI / 3 - theta) - g / Math.cos(theta) + rho) / 2;
  const form = (6 * arm * Math.cos(dir)) / (s * s * Math.cos(alpha));
  const l = s / arm;
  return form * (1.2 + 0.13 * l) * (s / (2 * fillet)) ** (1 / (1.21 + 2.3 / l));
}
