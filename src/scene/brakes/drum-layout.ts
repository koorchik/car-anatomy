// Where the parts of a drum brake stand and how its shoes move, in the plane of the wheel, without Three.js: the model
// (drum-brake.ts) draws what this works out, and the tests check it.
//
// The plane is seen from outside the left wheel: z forwards, y up, metres, the wheel's axis at the origin. A turn is
// positive the way the wheel turns as the car goes forwards, its top towards +z. Shoe 0 stands in front, as in
// friction.ts: the shoe the drum turns into from its cylinder when the car goes forwards.
//
// The shoes are drawn where they touch the drum, their linings on its very radius, and are turned back from there. A
// shoe on a pivot a below the centre that turns by δ moves its lining off the drum by a·δ·sin θ, θ from the pivot: the
// same sin θ as the lining's pressure, for the lining is squeezed by what the shoe would travel on. At full travel the
// whole arc touches at once, and on the way no point of the shoe goes past the drum.
//
// The shoes of a duo-servo have no pivot: each turns about the end of the link between them, and the drum then drags
// both round about its own axis until the second one stands on the anchor again. The two turns together leave that
// shoe's end where it was, so it has turned about the anchor, as friction.ts has it.
//
// What sets the three layouts apart is DRUM_PLANS; nothing else asks for a layout's name.

import {
  COLD_MU, drumShoeCStar, liningPressure, linkShare, shoeTerms, type LiningTerms, type ShoeTerms,
} from '../../brakes/friction.ts';
import { SHOE_TRAVEL } from '../../brakes/hydraulics.ts';
import type { BrakeSpec, DiscBrake, ShoeLayout, Shoes } from '../../brakes/spec.ts';
import { N, type M, type Rad } from '../../brakes/units.ts';

/** How many times larger than life the shoes' travel is drawn; the cards and the scenes say so. */
export const TRAVEL_SCALE = 8;
/** The cylinder's pressure at which the arrows have their full size: a hard stop [illustration]. */
const FULL_PRESSURE = 4e6;

export type Which = 0 | 1;
/** A point of the plane, [z, y]. */
export type Pt = readonly [number, number];

export interface SpringPlan {
  /** Height at which the spring hooks into the shoes, over the drum's radius. */
  y: number;
  /** From shoe to shoe, or from each shoe to the anchor pin. */
  to: 'shoe' | 'pin';
}

/** What a layout of shoes is made of. */
export interface DrumPlan {
  /** The second shoe is the first one mirrored in the upright, or turned half round about the wheel's axis. */
  second: 'mirror' | 'turn';
  /** What spreads the shoes: one cylinder with a piston for each, or a cylinder of its own for each. */
  cylinders: 'shared' | 'own';
  /** What the shoes' other ends stand on: a block of the back plate, the other shoe's cylinder, or the floating link. */
  support: 'block' | 'cylinder' | 'link';
  /** A pin of the back plate that the pushed ends rest on, above the cylinder. */
  pin: boolean;
  /** The drum drags the shoes round until one stands on the pin. */
  floats: boolean;
  adjuster: 'strut' | 'cams' | 'link';
  springs: readonly SpringPlan[];
}

export const DRUM_PLANS: Readonly<Record<ShoeLayout, DrumPlan>> = {
  simplex: {
    second: 'mirror', cylinders: 'shared', support: 'block', pin: false, floats: false, adjuster: 'strut',
    springs: [{ y: 0.56, to: 'shoe' }, { y: -0.56, to: 'shoe' }],
  },
  duplex: {
    second: 'turn', cylinders: 'own', support: 'cylinder', pin: false, floats: false, adjuster: 'cams',
    springs: [{ y: 0.54, to: 'shoe' }, { y: -0.54, to: 'shoe' }],
  },
  'duo-servo': {
    second: 'mirror', cylinders: 'shared', support: 'link', pin: true, floats: true, adjuster: 'link',
    springs: [{ y: 0.5, to: 'pin' }, { y: -0.6, to: 'shoe' }],
  },
};

/** What a drum brake is drawn from: its shoes, what presses them and what the drum belongs to. */
export interface DrumSetup {
  shoes: Shoes;
  /** Bore of the wheel cylinder, or null where only the cable's expander stands. */
  cylinderM: M | null;
  /** A lever on the second shoe for the parking cable. */
  lever: boolean;
  /** The disc whose hat is this drum, or null for a drum of its own. */
  disc: DiscBrake | null;
  /** Force on each shoe's end at which the arrows have their full size. */
  fullForceN: N;
}

/** The drum of one axle: its service brake, or the parking brake inside its disc. Null where it has neither. */
export function drumSetup(spec: BrakeSpec, axle: 'front' | 'rear'): DrumSetup | null {
  const brake = spec[axle];
  const parking = axle === 'rear' ? spec.parking : null;
  if (brake.kind === 'drum') {
    const fullForceN = N((FULL_PRESSURE * Math.PI * brake.cylinderM ** 2) / 4);
    return { shoes: brake, cylinderM: brake.cylinderM, lever: parking?.kind === 'cable-drum', disc: null, fullForceN };
  }
  if (parking?.kind !== 'drum-in-disc') return null;
  return { shoes: parking.shoes, cylinderM: null, lever: false, disc: brake, fullForceN: N(parking.pull.forceN * parking.pull.ratio) };
}

/** A turn about the wheel's axis and then a shift: how a rigid part has moved from where it was drawn. */
export interface Motion {
  angle: number;
  z: number;
  y: number;
}

export const newMotion = (): Motion => ({ angle: 0, z: 0, y: 0 });

export const movedZ = (m: Motion, z: number, y: number): number => z * Math.cos(m.angle) + y * Math.sin(m.angle) + m.z;
export const movedY = (m: Motion, z: number, y: number): number => y * Math.cos(m.angle) - z * Math.sin(m.angle) + m.y;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Sizes that the spec does not give, for a drum of 115 mm, and scaled with the drum [illustration]. */
const REFERENCE_R = 0.115;

export class DrumLayout {
  readonly setup: DrumSetup;
  readonly shoes: Shoes;
  readonly plan: DrumPlan;
  readonly terms: ShoeTerms;
  /** The drum over one of 115 mm. */
  readonly k: number;
  /** Turn of a shoe between its rest and the drum, rad, drawn TRAVEL_SCALE times larger than life. */
  readonly swing: number;
  /** What the pushed end moves by, as drawn. */
  readonly travelM: number;
  /** Radii of the lining's back, of the platform's back and of the web's inner edge. */
  readonly backR: number;
  readonly platformR: number;
  readonly webR: number;
  /** Radius of the middle of the web, where springs and pins hold it. */
  readonly midR: number;
  /** Height of the pin over the axis, and of what the shoes' other ends stand on under it: the core's, inside the drum. */
  readonly pinY: number;
  readonly footY: number;
  /** The line the pistons push on: under the pin when there is one, else the one of the core. */
  readonly pushY: number;
  /** The pushed end of shoe 0 against the drum: how far forwards its edge stands. */
  readonly toeZ: number;
  readonly heelZ: number;
  readonly pinR: number;
  /** The cylinder's body: radius and half length; or of the expander. */
  readonly bodyR: number;
  readonly bodyHalf: number;
  /** The strut's height and the lever's pin above it. */
  readonly strutY: number;
  readonly leverY: number;
  private readonly scratch = newMotion();

  constructor(setup: DrumSetup) {
    const s = setup.shoes;
    const r = s.radiusM;
    this.setup = setup;
    this.shoes = s;
    this.plan = DRUM_PLANS[s.layout];
    this.terms = shoeTerms(s);
    const k = r / REFERENCE_R;
    this.k = k;
    this.travelM = SHOE_TRAVEL * TRAVEL_SCALE;
    this.swing = this.travelM / s.armM;
    this.backR = r - 0.0055 * k;
    this.platformR = this.backR - 0.003 * k;
    this.webR = 0.64 * r;
    this.midR = (this.webR + this.platformR) / 2;
    const top = s.armM - s.pivotM;
    this.pinR = 0.0065 * k;
    this.pinY = Math.min(top, 0.87 * r);
    this.footY = Math.min(s.pivotM, 0.87 * r);
    this.bodyR = setup.cylinderM === null ? 0.009 * k : setup.cylinderM / 2 + 0.0035;
    this.bodyHalf = (setup.cylinderM === null ? 0.012 : 0.02) * k;
    this.pushY = this.plan.pin ? this.pinY - this.pinR - this.bodyR - 0.002 * k : Math.min(top, r - this.bodyR - 0.002 * k);
    this.toeZ = this.bodyHalf + 0.003 * k + this.travelM;
    this.heelZ = { block: 0.012 * k, cylinder: this.bodyHalf + 0.004 * k, link: 0.02 * k }[this.plan.support];
    this.strutY = 0.4 * r;
    this.leverY = 0.66 * r;
  }

  /** A point given for shoe 0 as the same point of either shoe. */
  of(shoe: Which, z: number, y: number): Pt {
    if (shoe === 0) return [z, y];
    return this.plan.second === 'mirror' ? [-z, y] : [-z, -y];
  }

  /** A point at a radius and an angle from the shoe's own pivot, or from the link's end. */
  at(shoe: Which, radius: number, theta: number): Pt {
    return this.of(shoe, radius * Math.sin(theta), -radius * Math.cos(theta));
  }

  /** The web's point at a height, on a radius: where something holds it. */
  webAt(shoe: Which, radius: number, y: number): Pt {
    return this.of(shoe, Math.sqrt(Math.max(0, radius * radius - y * y)), y);
  }

  /**
   * Outline of a shoe's web against the drum: up the outer arc from its foot to the pushed end and back down the inner
   * one. A shoe with a pin has a finger over the cylinder that reaches it.
   */
  webOutline(shoe: Which, steps = 40): Pt[] {
    const { k, toeZ, heelZ, webR } = this;
    const { arcDeg } = this.shoes;
    const { footY } = this;
    // The web ends inside the platform's back, so the two read as one part.
    const outer = this.platformR + 0.001 * k;
    const out: Pt[] = [];
    const within = (z: number, y: number): number => Math.sign(y) * Math.min(Math.abs(y), Math.sqrt(Math.max(0, outer * outer - z * z)));
    const arc = (radius: number, from: number, to: number): void => {
      for (let i = 0; i <= steps; i++) out.push(this.at(shoe, radius, from + ((to - from) * i) / steps));
    };
    const push = (z: number, y: number): void => void out.push(this.of(shoe, z, y));
    const top = this.plan.pin ? this.pinY : this.pushY;
    const half = 0.0065 * k;
    push(heelZ, within(heelZ, -footY - half));
    const foot = Math.asin(clamp((heelZ + 0.004 * k) / outer, 0, 1));
    const head = Math.PI - Math.asin(clamp((toeZ + 0.004 * k) / outer, 0, 1));
    arc(outer, Math.max(foot, ((arcDeg[0] - 6) * Math.PI) / 180), Math.min(head, ((arcDeg[1] + 6) * Math.PI) / 180));
    push(toeZ, within(toeZ, top + half));
    if (this.plan.pin) {
      const tip = this.pinR + this.travelM;
      push(tip, top + half * 0.8);
      push(tip, top - half * 0.8);
      push(toeZ, top - half * 0.8);
    }
    push(toeZ, Math.min(this.pushY - 0.7 * this.bodyR, top - half));
    const inHead = Math.PI - Math.asin(clamp((toeZ + 0.004 * k) / webR, 0, 1));
    const inFoot = Math.asin(clamp((heelZ + 0.012 * k) / webR, 0, 1));
    arc(webR, inHead, inFoot);
    push(heelZ, -footY + half);
    return out;
  }

  /** Part of a ring from one angle to another, from the shoe's own pivot: a lining or its platform. */
  sector(shoe: Which, inner: number, outer: number, from: number, to: number, steps = 48): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i <= steps; i++) out.push(this.at(shoe, outer, from + ((to - from) * i) / steps));
    for (let i = steps; i >= 0; i--) out.push(this.at(shoe, inner, from + ((to - from) * i) / steps));
    return out;
  }

  /**
   * How far the drum has dragged the shoes round at a travel, rad: just so far that the second one, moved out about the
   * link, stands on the pin again.
   */
  drag(travel: number, forward: boolean): number {
    if (!this.plan.floats) return 0;
    return ((forward ? 1 : -1) * travel * this.swing * (this.pinY + this.shoes.pivotM)) / this.pinY;
  }

  /** How a shoe has moved from where it is drawn, at a travel from 0, at rest, to 1, against the drum. */
  shoeMotion(shoe: Which, travel: number, forward: boolean, out: Motion): Motion {
    // Outwards is with the wheel for the front shoe and for one turned half round, against it for a mirrored one.
    const outwards = shoe === 0 || this.plan.second === 'turn' ? 1 : -1;
    const open = -outwards * this.swing * (1 - clamp(travel, 0, 1));
    // Its pivot, straight under the axis, or over it for a shoe turned half round.
    const py = (shoe === 1 && this.plan.second === 'turn' ? 1 : -1) * this.shoes.pivotM;
    const drag = this.drag(clamp(travel, 0, 1), forward);
    // Turned about the pivot: p' = P + R(p − P); then all about the wheel's axis.
    const sz = -py * Math.sin(open);
    const sy = py - py * Math.cos(open);
    out.angle = open + drag;
    out.z = sz * Math.cos(drag) + sy * Math.sin(drag);
    out.y = sy * Math.cos(drag) - sz * Math.sin(drag);
    return out;
  }

  /** Where the strut meets the inner edge of the front web, against the drum; behind, the same mirrored. */
  get strutZ(): number {
    return Math.sqrt(Math.max(0, this.webR ** 2 - this.strutY ** 2));
  }

  /** How far the two shoes have moved apart at the strut since they stood at rest. */
  apart(travel: number, forward: boolean): number {
    return this.gapAt(travel, forward) - this.gapAt(0, forward);
  }

  private gapAt(travel: number, forward: boolean): number {
    const front = movedZ(this.shoeMotion(0, travel, forward, this.scratch), this.strutZ, this.strutY);
    return front - movedZ(this.shoeMotion(1, travel, forward, this.scratch), -this.strutZ, this.strutY);
  }

  /** Turn of the parking lever on its shoe: the strut under its pin has to push the other shoe away by all of that. */
  leverTurn(travel: number, forward: boolean): number {
    return -Math.asin(clamp(this.apart(travel, forward) / (this.leverY - this.strutY), 0, 0.9));
  }

  /**
   * Whether the cable pushes the shoes by the lever and its strut, lower than the cylinder does. An expander stands in
   * the cylinder's place, and two shoes that pivot at opposite ends are left with the push on their ends.
   */
  private get levered(): boolean {
    return this.setup.lever && this.plan.second === 'mirror';
  }

  /** Where the cable's force comes onto a shoe: the strut's end in front, the lever's pin behind. */
  cablePoint(shoe: Which): Pt {
    if (!this.levered) return this.of(shoe, this.toeZ, this.pushY);
    return shoe === 0 ? [this.strutZ, this.strutY] : [-Math.sqrt(this.midR ** 2 - this.leverY ** 2), this.leverY];
  }

  /** The cable's force there, N, for one given at the shoe's end as the core has it: the same moment about the pivot. */
  cableForce(shoe: Which, force: N): N {
    if (!this.levered) return force;
    return ((force * this.shoes.armM) / (this.shoes.pivotM + (shoe === 0 ? this.strutY : this.leverY))) as N;
  }

  /** Whether the drum's drag presses a shoe on: the leading one. Off is the trailing one. */
  drawnIn(shoe: Which, forward: boolean): boolean {
    if (this.plan.floats) return true;
    return this.plan.second === 'turn' ? forward : (shoe === 0) === forward;
  }

  /** The lining's integrals as the core takes them for this shoe: from its pivot, or from the pin it stands on. */
  lining(shoe: Which, forward: boolean): LiningTerms {
    return this.plan.floats && (shoe === 0) !== forward ? this.terms.anchor : this.terms.pivot;
  }

  cStar(shoe: Which, mu: number, forward: boolean): number {
    return drumShoeCStar(this.terms, mu, forward, shoe);
  }

  /** Middle of one of `count` equal patches of a lining, as an angle from the shoe's own pivot or link. */
  patchAngle(i: number, count: number): number {
    const { from, to } = this.terms.pivot;
    return from + ((i + 0.5) * (to - from)) / count;
  }

  /** Force with which the drum presses on one of `count` equal patches of a lining, N. */
  patchForce(shoe: Which, i: number, count: number, force: N, mu: number, forward: boolean): N {
    const { terms, shoes } = this;
    const lining = this.lining(shoe, forward);
    const at = this.patchAngle(i, count);
    // The pin is at the other end of the shoe, so the angle from it runs the other way.
    const seen = (lining === terms.pivot ? at : Math.PI - at) as Rad;
    const arc = ((terms.pivot.to - terms.pivot.from) * shoes.radiusM) / count;
    return (liningPressure(terms, lining, this.cStar(shoe, mu, forward), force, mu, seen) * shoes.widthM * arc) as N;
  }

  /** The link's force on the second shoe of floating shoes, N; 0 where the shoes stand on pivots. */
  linkForce(force: N, mu: number, forward: boolean): N {
    if (!this.plan.floats) return 0 as N;
    return (force * linkShare(this.shoes, this.cStar(forward ? 0 : 1, mu, forward))) as N;
  }

  /** Largest patch force of a leading shoe with a cold lining at the setup's full force: what the arrows are sized by. */
  referencePatch(count: number): N {
    let most = 0;
    const mu = COLD_MU[this.shoes.lining];
    for (let i = 0; i < count; i++) most = Math.max(most, this.patchForce(0, i, count, this.setup.fullForceN, mu, true));
    return most as N;
  }

  /** Friction of the same shoe, N. */
  referenceFriction(): N {
    return (this.cStar(0, COLD_MU[this.shoes.lining], true) * this.setup.fullForceN) as N;
  }
}

/** The share of a press in which the shoes travel; the rest of it presses. */
const TRAVEL_SHARE = 0.25;

/** One slider for a press from 0 to 1: the shoes first travel to the drum, then the force grows to the full one. */
export function pressAt(press: number, fullForceN: N): { travel: number; forceN: N } {
  const p = clamp(press, 0, 1);
  return { travel: Math.min(1, p / TRAVEL_SHARE), forceN: (Math.max(0, (p - TRAVEL_SHARE) / (1 - TRAVEL_SHARE)) * fullForceN) as N };
}
