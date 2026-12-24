// From pressure to torque: the disc, the drum and the parking brake. The friction coefficient comes in as a number;
// padMu gives it by the pad's temperature and how fast it slides.
//
// C*, the brake factor, is the friction force at the working radius over the force that presses one pad or shoe on, so
// that T = C*·F·r. A disc has 2μ and nothing more: its two pads neither help nor hinder themselves.
//
// A drum does. Seen by a shoe on a pivot, the drum's friction either pulls it further in (the leading shoe) or pushes
// it off (the trailing one). The lining's pressure grows from the pivot as p = p_a·sin θ, so with the drum's radius r,
// the pivot a from its centre and the cylinder h from the pivot, per metre of width and per p_a [derived]:
//   M_n = a·r·∫sin²θ dθ                 the moment of the pressure about the pivot,
//   M_f = μ·r·∫sin θ·(r − a·cos θ) dθ   the moment of the friction about it,
//   F·h = p_a·(M_n ∓ M_f),   T = p_a·μ·r²·∫sin θ dθ,   C* = T/(F·r)   minus leading, plus trailing.
// Once M_f reaches M_n the leading shoe needs no cylinder any more: it locks itself. The model then holds C* at
// C_STAR_MAX and says so, for an infinite torque is of no use to a wheel.
//
// The shoes of a duo-servo float. The first one leans on the link instead of a pivot; the moments about the drum's
// centre give the link's force, S = F·((h − a) + C*·r)/a, and with it the first shoe presses the second against the
// anchor at the other end: C* = C*₁ + C*₂·S/F, where the second shoe is measured from that anchor.
//
// No DOM, no t(). The functions called per step take what shoeTerms worked out once and allocate nothing.

import type { Calliper, DiscBrake, DiscFace, DiscMaterial, PadCompound, ParkingBrake, Shoes, WheelBrake } from './spec.ts';
import type { Celsius, M, M2, Ms, N, Nm, Pa, Rad } from './units.ts';

/**
 * Friction of cold pads and linings on the disc or drum. Street: an estimate, the middle of what makers print for
 * organic pads; track-day: Ferodo's mean of the DS2500; race: read off Pagid's chart of the RST 3 at 100 °C;
 * lining: an estimate, the middle of the drum table of docs/research/brakes.md.
 * @source brakes/pad-mu-street, brakes/pad-mu-track, brakes/pad-mu-race
 */
export const COLD_MU: Readonly<Record<PadCompound, number>> = { street: 0.4, 'track-day': 0.41, race: 0.4, lining: 0.35 };

/**
 * Friction by the temperature of the rubbed face, 0, 100, 200 … °C, straight between them and level past the last.
 * - street: an estimate of an organic pad: level until some 350 °C, then the fade.
 * - track-day: Ferodo's mean of the DS2500, 0.41, over the 0–500 °C the maker gives it for; the fall past them is an estimate.
 * - race: Pagid's chart of the RST 3, read at each hundred from 100 to 700 °C; outside them an estimate.
 * - lining: an estimate of a drum's shoe, which fades sooner.
 * - streetOnCeramic: the road pad made for a carbon-ceramic disc, an estimate. No chart of one is published; dealers of a
 *   racing pad for such discs give it a friction that holds from 100 to 700–800 °C, and Porsche sells its ceramic discs by the
 *   braking they keep under a long load, so it is level to 700 °C and falls past them.
 * @source brakes/pad-mu-street, brakes/pad-mu-track, brakes/pad-mu-race
 */
const MU_CURVE: Readonly<Record<PadCompound | 'streetOnCeramic', readonly number[]>> = {
  street: [0.4, 0.4, 0.41, 0.41, 0.38, 0.31, 0.25, 0.21, 0.19],
  'track-day': [0.41, 0.41, 0.41, 0.41, 0.41, 0.41, 0.38, 0.33, 0.28],
  race: [0.4, 0.4, 0.42, 0.425, 0.45, 0.48, 0.45, 0.42, 0.38],
  lining: [0.35, 0.35, 0.36, 0.33, 0.27, 0.21, 0.17, 0.15, 0.14],
  streetOnCeramic: [0.4, 0.4, 0.41, 0.41, 0.41, 0.41, 0.41, 0.4, 0.36, 0.31, 0.26],
};
/** What the friction loses with each m/s that the pad slides faster than SLIDE_REF, where the curves hold [estimates]. @source brakes/pad-slide */
const MU_PER_SLIDE: Readonly<Record<keyof typeof MU_CURVE, number>> = { street: 0.004, 'track-day': 0.002, race: 0.001, lining: 0.005, streetOnCeramic: 0.002 };
/** @source brakes/pad-slide */
const SLIDE_REF = 8;
/** @source brakes/pad-slide */
const SLIDE_MAX = 30;
/** Share of the fade that the edges of a worked face save, for they scrape off the film a hot pad lays under itself [estimates]. @source brakes/pad-slide */
const WIPING: Readonly<Record<DiscFace, number>> = { plain: 0, dimpled: 0.15, drilled: 0.2, grooved: 0.25 };

/** Friction of a pad or lining whose rubbed face stands at a temperature, sliding at a speed (the wheel's turning times the effective radius) on a disc of a material. @source brakes/pad-friction */
export function padMu(pad: PadCompound, face: Celsius, slide: Ms, worked: DiscFace = 'plain', material: DiscMaterial = 'iron'): number {
  const compound = pad === 'street' && material === 'carbon-ceramic' ? 'streetOnCeramic' : pad;
  const curve = MU_CURVE[compound];
  const at = Math.min(curve.length - 1, Math.max(0, face / 100));
  const i = Math.min(curve.length - 2, Math.floor(at));
  let mu = curve[i]! + (curve[i + 1]! - curve[i]!) * (at - i);
  const lost = curve[0]! - mu;
  if (lost > 0) mu += WIPING[worked] * lost;
  return mu * (1 - MU_PER_SLIDE[compound] * (Math.min(SLIDE_MAX, Math.abs(slide)) - SLIDE_REF));
}

/** The brake factor at which a shoe that locks itself is held [our bound: ten times a good duo-servo]. @source brakes/self-lock-bound */
export const C_STAR_MAX = 60;

const circle = (d: number): number => (Math.PI * d * d) / 4;

/** The pistons of one side of a calliper: the area that presses each pad. */
export function clampArea(calliper: Calliper): M2 {
  let area = 0;
  for (const bore of calliper.pistonsM) area += circle(bore);
  return area as M2;
}

/** Force on each pad: from its own pistons in a fixed calliper, by the bracket's reaction on the far side of a floating one. @source brakes/disc-torque */
export const padForce = (calliper: Calliper, pressure: Pa): N => (Math.max(0, pressure) * clampArea(calliper)) as N;

/** @source brakes/disc-torque */
export const discCStar = (mu: number): number => 2 * mu;

/** @source brakes/disc-torque */
export const discTorque = (disc: DiscBrake, pressure: Pa, mu: number): Nm =>
  (discCStar(mu) * padForce(disc.calliper, pressure) * disc.effectiveRadiusM) as Nm;

/** A pair of shoes with the integrals of their linings worked out, seen from the pivot and from the other end. */
export interface ShoeTerms {
  shoes: Shoes;
  pivot: LiningTerms;
  anchor: LiningTerms;
}

/** One lining about one pivot, per metre of width and per unit of p_a. */
export interface LiningTerms {
  /** M_n, and M_f per unit of μ, both over h·r; ∫sin θ dθ; so that C* = μ·pull/(normal ∓ μ·friction). */
  normal: number;
  friction: number;
  pull: number;
  /** Where the lining starts and ends, rad from this pivot. */
  from: Rad;
  to: Rad;
}

/** @source brakes/drum-shoe */
function liningTerms(radius: number, pivot: number, arm: number, from: number, to: number): LiningTerms {
  const sin = Math.cos(from) - Math.cos(to);
  const sin2 = (to - from) / 2 - (Math.sin(2 * to) - Math.sin(2 * from)) / 4;
  const sinCos = (Math.sin(to) ** 2 - Math.sin(from) ** 2) / 2;
  return {
    normal: (pivot * sin2) / arm,
    friction: (radius * sin - pivot * sinCos) / arm,
    pull: sin,
    from: from as Rad,
    to: to as Rad,
  };
}

export function shoeTerms(shoes: Shoes): ShoeTerms {
  const from = (shoes.arcDeg[0] * Math.PI) / 180;
  const to = (shoes.arcDeg[1] * Math.PI) / 180;
  return {
    shoes,
    pivot: liningTerms(shoes.radiusM, shoes.pivotM, shoes.armM, from, to),
    // The duo-servo's second shoe stands on the anchor, which is where the first one has its cylinder.
    anchor: liningTerms(shoes.radiusM, shoes.armM - shoes.pivotM, shoes.armM, Math.PI - to, Math.PI - from),
  };
}

/** Friction at which a leading shoe about this pivot locks itself. @source brakes/drum-shoe */
export const lockMu = (lining: LiningTerms): number => (lining.friction > 0 ? lining.normal / lining.friction : Infinity);

/** C* of one shoe that turns about a pivot. @source brakes/drum-shoe */
export function shoeCStar(lining: LiningTerms, mu: number, leading: boolean): number {
  const left = lining.normal + (leading ? -mu : mu) * lining.friction;
  const factor = left > 0 ? (mu * lining.pull) / left : Infinity;
  return Math.min(factor, C_STAR_MAX);
}

/** Force of the link between the shoes of a duo-servo over the cylinder's, from the C* of the first shoe. @source brakes/duo-servo-link */
export const linkShare = (shoes: Shoes, first: number): number => (shoes.armM - shoes.pivotM + first * shoes.radiusM) / shoes.pivotM;

/**
 * C* of one of the two shoes, over the cylinder's force. Shoe 0 is the one the drum turns into from its cylinder when
 * the car goes forwards: the leading one of a simplex, the first of a duo-servo.
 * @source brakes/drum-shoe, brakes/duo-servo-link
 */
export function drumShoeCStar(terms: ShoeTerms, mu: number, forward: boolean, shoe: 0 | 1): number {
  switch (terms.shoes.layout) {
    case 'simplex':
      return shoeCStar(terms.pivot, mu, (shoe === 0) === forward);
    case 'duplex':
      return shoeCStar(terms.pivot, mu, forward);
    case 'duo-servo': {
      // Backwards the shoes change places: the cylinder presses both, and the anchor holds whichever comes second.
      const first = shoeCStar(terms.pivot, mu, true);
      if ((shoe === 0) === forward) return first;
      return Math.min(C_STAR_MAX, shoeCStar(terms.anchor, mu, true) * linkShare(terms.shoes, first));
    }
  }
}

export const drumCStar = (terms: ShoeTerms, mu: number, forward: boolean): number =>
  drumShoeCStar(terms, mu, forward, 0) + drumShoeCStar(terms, mu, forward, 1);

/** Whether a shoe locks itself: the drum stops with no more pressure, and the figures above are only their bound. */
export function selfLocks(terms: ShoeTerms, mu: number, forward: boolean): boolean {
  const { layout } = terms.shoes;
  if (layout === 'duplex' && !forward) return false;
  return mu >= lockMu(terms.pivot) || (layout === 'duo-servo' && mu >= lockMu(terms.anchor));
}

/** Torque of a drum whose shoes are each pressed with a force at the cylinder's line. */
export const shoesTorque = (terms: ShoeTerms, force: N, mu: number, forward: boolean): Nm =>
  (drumCStar(terms, mu, forward) * Math.max(0, force) * terms.shoes.radiusM) as Nm;

/**
 * Pressure of a lining on the drum at an angle from its pivot, when its shoe has a given C* and cylinder force: the
 * one whose integral is the torque, for the arrows of the scene. 0 past the lining's ends.
 * @source brakes/drum-shoe
 */
export function liningPressure(terms: ShoeTerms, lining: LiningTerms, cStar: number, force: N, mu: number, at: Rad): Pa {
  if (at < lining.from || at > lining.to || !(mu > 0)) return 0 as Pa;
  const peak = (cStar * force) / (mu * terms.shoes.radiusM * terms.shoes.widthM * lining.pull);
  return (peak * Math.sin(at)) as Pa;
}

/** A wheel's service brake with what is worked out once. */
export class WheelFriction {
  readonly brake: WheelBrake;
  /** Area that presses one pad or one shoe. */
  readonly area: M2;
  /** Radius at which the friction acts. */
  readonly radius: M;
  readonly shoes: ShoeTerms | null;

  constructor(brake: WheelBrake) {
    this.brake = brake;
    this.area = brake.kind === 'disc' ? clampArea(brake.calliper) : (circle(brake.cylinderM) as M2);
    this.radius = brake.kind === 'disc' ? brake.effectiveRadiusM : brake.radiusM;
    this.shoes = brake.kind === 'drum' ? shoeTerms(brake) : null;
  }

  cStar(mu: number, forward: boolean): number {
    return this.shoes ? drumCStar(this.shoes, mu, forward) : discCStar(mu);
  }

  torque(pressure: Pa, mu: number, forward: boolean): Nm {
    return (this.cStar(mu, forward) * Math.max(0, pressure) * this.area * this.radius) as Nm;
  }

  /** The pressure that gives a torque; Infinity where there is no friction to give it. */
  pressureFor(torque: Nm, mu: number, forward: boolean): Pa {
    if (!(torque > 0)) return 0 as Pa;
    return (torque / (this.cStar(mu, forward) * this.area * this.radius)) as Pa;
  }
}

/**
 * Torque with which the parking brake holds one rear wheel that is about to turn forwards or backwards. `force` is on
 * the lever or of the motor, by default the most the record gives it; a motor on the calliper has its clamp instead.
 * @source brakes/parking-hold
 */
export function parkingTorque(parking: ParkingBrake, rear: WheelBrake, mu: number, forward: boolean, force?: N): Nm {
  if (parking.kind === 'calliper') {
    if (rear.kind !== 'disc') return 0 as Nm;
    return (discCStar(mu) * (force ?? parking.clampN) * rear.effectiveRadiusM) as Nm;
  }
  const shoes = parking.kind === 'drum-in-disc' ? parking.shoes : rear.kind === 'drum' ? rear : null;
  if (!shoes) return 0 as Nm;
  return shoesTorque(shoeTerms(shoes), ((force ?? parking.pull.forceN) * parking.pull.ratio) as N, mu, forward);
}
