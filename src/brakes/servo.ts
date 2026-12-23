// The brakes that a drum's own friction helps, side by side with the disc that nothing helps: the three layouts of one
// pair of shoes and a pair of pads, each pressed with the same force, at any friction. All of it is friction.ts; this
// only puts the four under one question, 'how many newtons of friction for a newton on the shoe', and says when the
// answer has no number, because a shoe has locked itself.

import { C_STAR_MAX, discCStar, drumShoeCStar, lockMu, selfLocks, shoeTerms, type ShoeTerms } from './friction.ts';
import type { ShoeLayout, Shoes } from './spec.ts';

export const SERVO_KINDS = ['simplex', 'duplex', 'duo-servo', 'disc'] as const;
export type ServoKind = (typeof SERVO_KINDS)[number];

const LAYOUTS: readonly ShoeLayout[] = ['simplex', 'duplex', 'duo-servo'];

export interface ServoPoint {
  /** C* of the brake and of each of its shoes or pads; Infinity for one that has locked itself, or past the model's bound. */
  cStar: number;
  shoes: [number, number];
  /** Whether a shoe holds itself with no more pressure. */
  locks: boolean;
}

export class ServoBrakes {
  private readonly terms: ReadonlyMap<ServoKind, ShoeTerms>;

  constructor(shoes: Shoes) {
    this.terms = new Map(LAYOUTS.map((layout) => [layout, shoeTerms({ ...shoes, layout })]));
  }

  at(kind: ServoKind, mu: number, forward: boolean): ServoPoint {
    const terms = this.terms.get(kind);
    if (!terms) return { cStar: discCStar(mu), shoes: [mu, mu], locks: false };
    const one = (shoe: 0 | 1): number => {
      const c = drumShoeCStar(terms, mu, forward, shoe);
      return c < C_STAR_MAX ? c : Infinity;
    };
    const shoes: [number, number] = [one(0), one(1)];
    return { cStar: shoes[0] + shoes[1], shoes, locks: selfLocks(terms, mu, forward) };
  }

  /** The friction at which a shoe of this brake locks itself; Infinity where none ever does. */
  lockMu(kind: ServoKind, forward: boolean): number {
    const terms = this.terms.get(kind);
    if (!terms || (kind === 'duplex' && !forward)) return Infinity;
    return kind === 'duo-servo' ? Math.min(lockMu(terms.pivot), lockMu(terms.anchor)) : lockMu(terms.pivot);
  }

  /** How many times C* grows when the friction does by `more` (0.14 for 14 %); Infinity when that locks a shoe. */
  growth(kind: ServoKind, mu: number, forward: boolean, more: number): number {
    return this.at(kind, mu * (1 + more), forward).cStar / this.at(kind, mu, forward).cStar;
  }
}
