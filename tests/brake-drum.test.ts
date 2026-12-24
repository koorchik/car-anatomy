// The drum: its lining-pressure integral against the table of docs/research/brakes.md, 3, the behaviour of each layout
// in both directions, and the equilibrium of the shoes worked out again from the pressure itself.
import { describe, expect, it } from 'vitest';
import {
  C_STAR_MAX, COLD_MU, discCStar, drumCStar, drumShoeCStar, liningPressure, lockMu, parkingTorque, selfLocks, shoeCStar, shoesTorque, shoeTerms,
} from '../src/brakes/friction.ts';
import type { ShoeLayout, Shoes } from '../src/brakes/spec.ts';
import { Deg, M, N, Rad } from '../src/brakes/units.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { G } from '../src/shared/units.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const shoes = (layout: ShoeLayout): Shoes => ({
  radiusM: M(0.115), widthM: M(0.04), layout, arcDeg: [Deg(20), Deg(140)], pivotM: M(0.095), armM: M(0.19), lining: 'lining',
});
const simplex = shoeTerms(shoes('simplex'));
const duplex = shoeTerms(shoes('duplex'));
const servo = shoeTerms(shoes('duo-servo'));

describe('the brake factor of a drum', () => {
  it.each([
    [0.3, 1.16, 0.5, 1.67, 2.33, 1.01, 0.6],
    [0.35, 1.52, 0.56, 2.08, 3.04, 1.12, 0.7],
    [0.4, 1.98, 0.61, 2.6, 3.96, 1.23, 0.8],
  ])('at μ %f is the one of the research table', (mu, leading, trailing, single, twin, twinBack, disc) => {
    const near = (value: number, table: number): void => expect(Math.abs(value - table)).toBeLessThan(0.03);
    near(shoeCStar(simplex.pivot, mu, true), leading);
    near(shoeCStar(simplex.pivot, mu, false), trailing);
    near(drumCStar(simplex, mu, true), single);
    near(drumCStar(duplex, mu, true), twin);
    near(drumCStar(duplex, mu, false), twinBack);
    near(discCStar(mu), disc);
  });

  it('is the same both ways for a simplex and a duo-servo, and not for a duplex', () => {
    for (const mu of [0.2, 0.35, 0.5]) {
      expect(drumCStar(simplex, mu, false)).toBeCloseTo(drumCStar(simplex, mu, true), 12);
      expect(drumCStar(servo, mu, false)).toBeCloseTo(drumCStar(servo, mu, true), 12);
      // Both shoes lead one way and trail the other, so the ratio is that of one shoe's moments.
      const { normal, friction } = duplex.pivot;
      const ratio = drumCStar(duplex, mu, true) / drumCStar(duplex, mu, false);
      expect(ratio).toBeCloseTo((normal + mu * friction) / (normal - mu * friction), 9);
      expect(ratio).toBeGreaterThan(1.5);
    }
  });

  it('changes the working shoe with the direction', () => {
    expect(drumShoeCStar(simplex, 0.35, true, 0)).toBe(drumShoeCStar(simplex, 0.35, false, 1));
    expect(drumShoeCStar(simplex, 0.35, true, 0)).toBeGreaterThan(2 * drumShoeCStar(simplex, 0.35, true, 1));
    expect(drumShoeCStar(servo, 0.35, true, 1)).toBeGreaterThan(2 * drumShoeCStar(servo, 0.35, true, 0));
  });

  it('answers a change of friction more than a disc does, the duo-servo most of all', () => {
    const gain = (factor: (mu: number) => number): number => factor(0.4) / factor(0.35);
    const disc = gain(discCStar);
    expect(disc).toBeCloseTo(0.4 / 0.35, 12);
    expect(gain((mu) => drumCStar(simplex, mu, true))).toBeGreaterThan(1.2);
    expect(gain((mu) => drumCStar(duplex, mu, true))).toBeGreaterThan(1.28);
    expect(gain((mu) => drumCStar(servo, mu, true))).toBeGreaterThan(gain((mu) => drumCStar(duplex, mu, true)));
    // In absolute terms as well, and at every friction a lining has.
    for (let mu = 0.2; mu < 0.5; mu += 0.05) {
      for (const terms of [simplex, duplex, servo]) expect(drumCStar(terms, mu + 0.01, true) - drumCStar(terms, mu, true)).toBeGreaterThan(0.02);
    }
  });
});

describe('a shoe that locks itself', () => {
  const at = lockMu(simplex.pivot);

  it('does so where the friction outweighs the pressure about the pivot', () => {
    expect(at).toBeGreaterThan(0.6);
    expect(at).toBeLessThan(0.9);
    expect(selfLocks(simplex, at - 0.01, true)).toBe(false);
    expect(selfLocks(simplex, at + 0.01, true)).toBe(true);
    // A duplex has no leading shoe backwards.
    expect(selfLocks(duplex, at + 0.01, true)).toBe(true);
    expect(selfLocks(duplex, at + 0.01, false)).toBe(false);
  });

  it('keeps a finite figure, reached without a jump, and gives nothing without a force', () => {
    let last = 0;
    for (let mu = 0.1; mu < 1.2; mu += 0.001) {
      const factor = shoeCStar(simplex.pivot, mu, true);
      expect(factor).toBeGreaterThanOrEqual(last);
      expect(factor).toBeLessThanOrEqual(C_STAR_MAX);
      last = factor;
    }
    expect(last).toBe(C_STAR_MAX);
    expect(shoesTorque(simplex, N(0), 1.1, true)).toBe(0);
    expect(drumCStar(servo, 1.1, true)).toBeLessThanOrEqual(2 * C_STAR_MAX);
  });
});

/** Forces of a lining on its shoe, summed up from the pressure. Frame: y from the pivot to the cylinder, x outwards. */
function sums(terms: typeof simplex, anchor: boolean, cStar: number, force: number, mu: number, leading: boolean): { x: number; about: number; torque: number } {
  const lining = anchor ? terms.anchor : terms.pivot;
  const { radiusM: r, widthM: w, pivotM, armM } = terms.shoes;
  const down = anchor ? armM - pivotM : pivotM;
  const steps = 4000;
  const d = (lining.to - lining.from) / steps;
  const out = { x: 0, about: 0, torque: 0 };
  for (let i = 0; i < steps; i++) {
    const th = lining.from + (i + 0.5) * d;
    const dn = liningPressure(terms, lining, cStar, N(force), mu, Rad(th)) * w * r * d;
    // The place on the drum, the drum's push back on the shoe and its drag along the drum.
    const x = r * Math.sin(th);
    const y = -r * Math.cos(th);
    const drag = (leading ? -1 : 1) * mu * dn;
    const fx = -dn * Math.sin(th) + drag * Math.cos(th);
    const fy = dn * Math.cos(th) + drag * Math.sin(th);
    out.x += fx;
    out.about += x * fy - (y + down) * fx;
    out.torque += r * mu * dn;
  }
  return out;
}

describe('the lining pressure the scene draws', () => {
  it.each([[0.3], [0.4]])('holds the shoe on its pivot and sums to the torque at μ %f', (mu) => {
    for (const leading of [true, false]) {
      const c = shoeCStar(simplex.pivot, mu, leading);
      const s = sums(simplex, false, c, 1000, mu, leading);
      expect(s.torque / (c * 1000 * 0.115)).toBeCloseTo(1, 5);
      // The cylinder pushes the shoe out at its arm; the moments about the pivot cancel.
      expect(s.about / (1000 * 0.19)).toBeCloseTo(1, 5);
    }
  });

  it('gives the link of a duo-servo the force that holds the first shoe and presses the second', () => {
    const mu = 0.35;
    const first = drumShoeCStar(servo, mu, true, 0);
    const s = sums(servo, false, first, 1000, mu, true);
    // Across the car the first shoe has the cylinder, the drum and the link, and they add up to nothing.
    const link = -(1000 + s.x);
    const second = drumShoeCStar(servo, mu, true, 1);
    const t = sums(servo, true, second, 1000, mu, true);
    expect(link).toBeGreaterThan(1000);
    expect(t.about / (link * 0.19)).toBeCloseTo(1, 4);
  });

  it('is nothing past the lining', () => {
    expect(liningPressure(simplex, simplex.pivot, 1, N(100), 0.35, Rad(0.1))).toBe(0);
  });
});

describe('the parking brake', () => {
  /** FMVSS 135, S7.12: the car stands on 20 % either way with no more than 400 N on the lever. */
  const grade = Math.sin(Math.atan(0.2));
  it.each([
    ['bmw-m3-e30', 1275, 0.295],
    ['luaz-969m', 1035, 0.31],
    ['porsche-718-cayman-gt4', 1525, 0.34],
    ['tesla-model-3-lr-awd', 1975, 0.33],
  ])('of %s holds the car on a slope of 20 %% both ways', (car, massKg, radiusM) => {
    const { spec } = brakesOf(car as BodyCarId)!;
    const mu = spec.rear.kind === 'disc' && spec.parking.kind === 'calliper' ? COLD_MU[spec.rear.pad] : COLD_MU.lining;
    for (const forward of [true, false]) {
      expect(2 * parkingTorque(spec.parking, spec.rear, mu, forward)).toBeGreaterThan(massKg * G * grade * radiusM);
    }
  });

  it('follows the hand', () => {
    const { spec } = brakesOf('luaz-969m')!;
    const full = parkingTorque(spec.parking, spec.rear, 0.35, true);
    expect(parkingTorque(spec.parking, spec.rear, 0.35, true, N(200))).toBeCloseTo(full / 2, 9);
    // The cable works the drum's own shoes: 400 N, six times larger on each shoe, by the C* and the radius.
    expect(full).toBeCloseTo(400 * 6 * drumCStar(simplex, 0.35, true) * 0.115, 6);
  });
});
