// The skidpad limit taken apart (steady-limit.ts), as understeer-breakdown.ts takes the gradient: why a car holds less
// than its tyres' peaks add up to. The first step is that sum, each tyre at its own peak at the load and the camber the
// limit gives it; every next one adds a term to the steady turn, and the last is the limit the designer shows. A share is
// the limit with the term less the limit without it, so the shares add up to the whole gap; a share depends a little on
// the order. scripts/limit-table.ts prints them for every car, docs/suspension-model.md says what they come to. No DOM.

import type { Chassis } from './chassis.ts';
import type { Compliance } from './free-car.ts';
import { settle, type SteadyState } from './statics.ts';
import { steadyLimit, type LimitTerms } from './steady-limit.ts';
import { G, type Metres, type MetresPerS2, type Newtons } from '../shared/units.ts';
import type { AxleTyres } from '../vehicle/car-tyre.ts';
import { camberThrustN, inclinationOf, lateralPeakN } from '../vehicle/tyre.ts';

export type LimitTerm = 'slip' | 'aligning' | 'steers' | 'pull' | 'along' | 'speeding';

/**
 * The terms in the order they are added:
 *   - slip: the two tyres of an axle run at one slip angle, and the lighter one peaks before the heavier one does;
 *   - aligning: the tyres' own moments turn the car out of the turn, and the rear axle, or the front one, pays for that;
 *   - steers: the toe the wheels take with travel and their compliance, one per wheel;
 *   - pull: the front tyres' forces lean back with their steer, and the driven wheels hold the speed against that, the air
 *     and the rolling resistance on friction circles the side force already fills;
 *   - along: that pull moves load to the rear axle;
 *   - speeding: the skidpad's own slow rise of the speed.
 */
export const LIMIT_TERM_ORDER: readonly LimitTerm[] = ['slip', 'aligning', 'steers', 'pull', 'along', 'speeding'];

export interface LimitBreakdown {
  /** The sum of the peaks and the whole limit, m/s². */
  peaks: MetresPerS2;
  limit: MetresPerS2;
  /** What each term adds, m/s²; with `peaks` they add up to `limit`. */
  shares: Record<LimitTerm, MetresPerS2>;
}

/** The most lateral acceleration at which each tyre at its own peak could still hold its axle's part of the car, m/s². */
export function peaksLimit(chassis: Chassis, tyres: AxleTyres): MetresPerS2 {
  const { corners, massKg, frontShare } = chassis;
  const holds = (ay: MetresPerS2): boolean => {
    let s: SteadyState;
    try {
      s = settle(chassis, ay);
    } catch {
      return false; // It tips over before.
    }
    return ([0, 1] as const).every((k) => {
      const { set } = tyres[k];
      let peak = 0;
      for (const i of [2 * k, 2 * k + 1]) {
        const fz = Math.max(0, s.fz[i]!) as Newtons;
        const gamma = inclinationOf(corners[i]!.side, s.camberRoad[i]!);
        peak += lateralPeakN(set, fz, gamma) + camberThrustN(set, fz, gamma);
      }
      return peak >= massKg * ay * (k === 0 ? frontShare : 1 - frontShare);
    });
  };
  let lo = 0;
  let hi = 3 * G;
  while (hi - lo > 1e-3) {
    const ay = ((lo + hi) / 2) as MetresPerS2;
    if (holds(ay)) lo = ay;
    else hi = ay;
  }
  return lo as MetresPerS2;
}

/** @source suspension/steady-limit */
export function limitBreakdown(chassis: Chassis, options: { radiusM: Metres; tyres: AxleTyres; compliance: Compliance | null; speedingGPerS: number }): LimitBreakdown {
  const peaks = peaksLimit(chassis, options.tyres);
  const shares = {} as Record<LimitTerm, MetresPerS2>;
  let before = peaks;
  LIMIT_TERM_ORDER.forEach((term, at) => {
    const on = (t: LimitTerm): boolean => LIMIT_TERM_ORDER.indexOf(t) <= at;
    const terms: LimitTerms = { aligning: on('aligning'), steers: on('steers'), pull: on('pull'), along: on('along') };
    const { ay } = steadyLimit(chassis, { ...options, terms, levelled: false, speedingGPerS: on('speeding') ? options.speedingGPerS : 0 });
    shares[term] = (ay - before) as MetresPerS2;
    before = ay;
  });
  return { peaks, limit: before, shares };
}
