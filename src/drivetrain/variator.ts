// The variator of a belt or chain CVT (gearbox plan, the variator; research §11): two pulleys of two cone sheaves each
// and a belt or chain of fixed length between them. The ratio is the ratio of the working radii, i = r_s/r_p
// (= ω_p/ω_s); one movable sheave on each pulley sets its radius, and the length of the belt ties the two radii.
//
// - Length of an open belt [T]: L = 2C·cos γ + π(r_p + r_s) + 2γ(r_s − r_p), sin γ = (r_s − r_p)/C. It is the same at
//   every ratio, so the secondary radius follows from the primary one (Newton), and the radii for a ratio from that.
// - The movable sheave moves along the shaft by Δx = 2Δr·tan λ for a change Δr of the working radius [T, one movable
//   sheave: the belt's flank keeps its width and slides 2·tan λ per unit of radius].
// - Torque the belt carries before it slips [T]: T_max = 2μ·F_s·r_p/cos λ. The control sets the clamp for the input
//   torque with a safety factor S_f, F_s = S_f·T·cos λ/(2μ·r_p), so the belt's capacity is S_f·T at any ratio.
// - The ratio follows its target at a bounded rate: the hydraulics move the sheaves no faster than maxRate in ln i per
//   second.
//
// Plain maths, no DOM: the control (control/cvt.ts) runs on the audio thread and the 3D on the main thread.

import type { Millimetres, NewtonMetres, Newtons, Radians, Seconds } from '../shared/units.ts';
import type { VariatorDef } from './spec.ts';

/** The geometry the length and the radii depend on, mm. */
export type VariatorGeometry = Pick<VariatorDef, 'rMin' | 'rMax' | 'centre'>;

/** Length of the open belt round two pulleys of working radii rp and rs at centre distance c, mm. @source gearboxes/belt-length */
export function beltLength(rp: Millimetres, rs: Millimetres, c: Millimetres): Millimetres {
  const g = Math.asin((rs - rp) / c);
  return (2 * c * Math.cos(g) + Math.PI * (rp + rs) + 2 * g * (rs - rp)) as Millimetres;
}

/** The belt's length of this variator: the primary at its smallest radius, the secondary at its largest. */
export const variatorLength = (v: VariatorGeometry): Millimetres => beltLength(v.rMin, v.rMax, v.centre);

/**
 * The secondary's working radius for a primary radius rp, with the belt of length `length`, mm. Newton on
 * L(rp, rs) − length: ∂L/∂rs = π + 2γ, always positive, so it converges from the equal-radius guess in a few steps.
 * @source gearboxes/belt-length
 */
export function secondaryRadius(rp: Millimetres, length: Millimetres, c: Millimetres): Millimetres {
  let rs = (length - 2 * c) / (2 * Math.PI) * 2 - rp;
  for (let k = 0; k < 30; k++) {
    const f = beltLength(rp, rs as Millimetres, c) - length;
    const g = Math.asin((rs - rp) / c);
    const step = f / (Math.PI + 2 * g);
    rs -= step;
    if (Math.abs(step) < 1e-12 * c) break;
  }
  return rs as Millimetres;
}

/** Pulley ratio range: from the primary at rMin (lowest gear) to the primary at rMax (overdrive). */
export function ratioLimits(v: VariatorGeometry): { low: number; high: number } {
  const length = variatorLength(v);
  return { low: secondaryRadius(v.rMin, length, v.centre) / v.rMin, high: secondaryRadius(v.rMax, length, v.centre) / v.rMax };
}

export interface VariatorPose {
  /** Pulley ratio r_s/r_p. */
  ratio: number;
  /** Working radii, mm. */
  rp: Millimetres;
  rs: Millimetres;
  /** Half the wrap angle difference: the belt's straight runs lean by γ from the line parallel to the centres, rad. */
  gamma: Radians;
  /** How far each movable sheave has moved from where it stands at its pulley's smallest radius, mm. */
  primaryShift: Millimetres;
  secondaryShift: Millimetres;
  /** The belt's length at this pose, mm: the same at every ratio. */
  length: Millimetres;
}

/**
 * The radii, the lean of the straight runs and the sheave positions at pulley ratio `ratio` (clamped to the range).
 * The primary radius comes from bisection on rs(rp)/rp, which falls as rp grows.
 * @source gearboxes/belt-length
 */
export function variatorPose(v: VariatorDef, ratio: number): VariatorPose {
  const length = variatorLength(v);
  const { low, high } = ratioLimits(v);
  const i = Math.min(low, Math.max(high, ratio));
  let lo = v.rMin;
  let hi = v.rMax;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (secondaryRadius(mid as Millimetres, length, v.centre) / mid > i) lo = mid as Millimetres;
    else hi = mid as Millimetres;
  }
  const rp = (lo + hi) / 2;
  const rs = secondaryRadius(rp as Millimetres, length, v.centre);
  const t = 2 * Math.tan((v.sheaveHalfAngle * Math.PI) / 180);
  return {
    ratio: rs / rp,
    rp: rp as Millimetres,
    rs,
    gamma: Math.asin((rs - rp) / v.centre) as Radians,
    primaryShift: (t * (rp - v.rMin)) as Millimetres,
    secondaryShift: (t * (rs - v.rMin)) as Millimetres,
    length: beltLength(rp as Millimetres, rs, v.centre),
  };
}

/** Clamp force on the secondary for input torque `torqueNm` at primary radius rp (mm), N: S_f·T·cos λ/(2μ·r_p). @source gearboxes/cvt-clamp */
export function clampForce(v: Pick<VariatorDef, 'mu' | 'safety' | 'sheaveHalfAngle'>, torqueNm: NewtonMetres, rpMm: Millimetres): Newtons {
  return ((v.safety * Math.abs(torqueNm) * Math.cos((v.sheaveHalfAngle * Math.PI) / 180)) / (2 * v.mu * (rpMm / 1000))) as Newtons;
}

/** Torque the belt carries at the primary before it slips, N·m: 2μ·F_s·r_p/cos λ. @source gearboxes/cvt-clamp */
export function beltCapacity(v: Pick<VariatorDef, 'mu' | 'sheaveHalfAngle'>, clampN: Newtons, rpMm: Millimetres): NewtonMetres {
  return ((2 * v.mu * clampN * (rpMm / 1000)) / Math.cos((v.sheaveHalfAngle * Math.PI) / 180)) as NewtonMetres;
}

/**
 * Rate of the ratio toward `target` for this step, 1/s: a first-order follow with time constant `tau` in ln i plus the
 * target's own rate `feed` (in ln i per second), never faster than maxRate in ln i per second, and never past the
 * target in one step of length h when it stands still.
 * @source gearboxes/cvt-control
 */
export function ratioRate(ratio: number, target: number, maxRate: number, tau: Seconds, h: Seconds, feed = 0): number {
  const err = Math.log(target / ratio);
  let rate = err / Math.max(tau, h) + feed;
  if (rate > maxRate) rate = maxRate;
  else if (rate < -maxRate) rate = -maxRate;
  // d(ln i)/dt = rate, so di/dt = i·rate.
  return ratio * rate;
}
