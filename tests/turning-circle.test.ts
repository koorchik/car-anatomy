// The turning circle comes from both front wheels (src/suspension/turning-circle.ts), a real car's lock from its
// published circle, and its rack from its published ratio (src/suspension-designer/car-steering.ts).

import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { CHASSIS_CARS } from '../src/data/chassis.ts';
import { Degrees, Metres, RAD_PER_DEG, Radians } from '../src/shared/units.ts';
import { carChassis } from '../src/suspension/car-chassis.ts';
import { evaluateSteering, type SteeringPerformance } from '../src/suspension/evaluate-steering.ts';
import { ackermannInner } from '../src/suspension/steering.ts';
import { carTurn, turnCentreY, turningCircleM } from '../src/suspension/turning-circle.ts';
import { CHASSIS_CATALOGUE, catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import { decodeChassis, encodeChassis } from '../src/suspension-designer/codec.ts';
import { resolveChassis } from '../src/suspension-designer/constraints.ts';
import { publishedSteering } from '../src/suspension-designer/car-steering.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { chassisToSpec, lockShown } from '../src/suspension-designer/to-spec.ts';
import type { CarId } from '../src/data/ids.ts';

const L = 2.65;
const HT = 0.775;
const steeringOf = (id: string): SteeringPerformance => evaluateSteering(catalogueChassis(CHASSIS_CATALOGUE.find((e) => e.id === id)!.design))!;

describe('the turning circle', () => {
  it('with full Ackermann is the outer wheel\'s own: 2L / sin δ', () => {
    for (const outerDeg of [10, 25, 32]) {
      const outer = outerDeg * RAD_PER_DEG;
      expect(turningCircleM(ackermannInner(Radians(outer), Metres(L), Metres(2 * HT)), Radians(outer), Metres(L), Metres(HT))).toBeCloseTo((2 * L) / Math.sin(outer), 6);
    }
  });

  it('grows when either wheel turns less', () => {
    const at = (inner: number, outer: number): number => turningCircleM(Radians(inner * RAD_PER_DEG), Radians(outer * RAD_PER_DEG), Metres(L), Metres(HT));
    // The inner wheel counts too: anti-Ackermann arms cannot turn a car as if both wheels stood at the outer's angle.
    expect(at(30, 32)).toBeGreaterThan(at(38, 32) + 0.5);
    expect(at(28, 38)).toBeGreaterThan(at(38, 38) + 1);
    expect(at(38, 28)).toBeGreaterThan(at(38, 38) + 0.4);
    // Parallel wheels at the same angle turn about a point between their own two centres.
    const y = turnCentreY(Radians(38 * RAD_PER_DEG), Radians(38 * RAD_PER_DEG), Metres(L), Metres(HT));
    const mid = L / Math.tan(38 * RAD_PER_DEG);
    expect(y).toBeGreaterThan(mid - HT);
    expect(y).toBeLessThan(mid + HT);
  });

  it('is where the two front tyres\' scrub balances: equal slips the opposite way when the levers are equal', () => {
    const left = 20 * RAD_PER_DEG;
    const right = 24 * RAD_PER_DEG;
    const y = turnCentreY(Radians(left), Radians(right), Metres(L), Metres(HT));
    const slipL = left - Math.atan2(L, y - HT);
    const slipR = right - Math.atan2(L, y + HT);
    expect(slipL * slipR).toBeLessThan(0);
    const lever = (d: number, h: number): number => L * Math.cos(d) + h * Math.sin(d);
    expect(slipL * lever(left, HT) + slipR * lever(right, -HT)).toBeCloseTo(0, 9);
  });

  it('has no centre straight ahead or with the wheels in opposite toe', () => {
    expect(carTurn(Radians(0), Radians(0), Metres(L), Metres(HT))).toBeNull();
    expect(carTurn(Radians(0.01), Radians(-0.01), Metres(L), Metres(HT))).toBeNull();
  });
});

/** The makers' circles as the diameter the middle of the outer tyre runs on, m, and their steering figures. The sheets
 *  are named in src/data/chassis/<id>.ts. */
const MAKERS: Record<string, { circleM: number; centre?: number; lock?: number; turns?: number }> = {
  // 11.0 m between kerbs less the 225 mm tyre (the others' sheets: 245 mm); 19.6:1 and 3.50 turns.
  'bmw-m3-e30': { circleM: 11.0 - 0.225, centre: 19.6, turns: 3.5 },
  // Minimum turning radius 5.9 m; 2.11 turns.
  'civic-type-r-fk8': { circleM: 11.8, turns: 2.11 },
  // 37.5 ft; 17.06:1 to 13.15:1.
  'porsche-718-cayman-gt4': { circleM: 37.5 * 0.3048 - 0.245, centre: 17.06, lock: 13.15 },
  // 36.8 ft; no ratio given.
  'porsche-911-carrera-t-992': { circleM: 36.8 * 0.3048 - 0.245 },
  // 36.0 ft; 13.0:1 and 2.5 turns.
  'subaru-wrx-sti-va': { circleM: 36 * 0.3048 - 0.245, centre: 13, turns: 2.5 },
};

describe('a real car steers as its maker says', () => {
  it('every car with a published circle is here', () => {
    expect(Object.keys(MAKERS).sort()).toEqual(Object.keys(CHASSIS_CARS).sort());
  });

  for (const [id, maker] of Object.entries(MAKERS)) {
    it(`${id}: turning circle, ratio and turns`, () => {
      const s = steeringOf(id);
      expect(Math.abs(s.turningCircleM - maker.circleM)).toBeLessThan(0.03);
      if (maker.centre) expect(Math.abs(s.ratioCentre / maker.centre - 1)).toBeLessThan(0.005);
      if (maker.lock) expect(Math.abs(s.ratioLock / maker.lock - 1)).toBeLessThan(0.01);
      // Where the ratio is given the turns follow from the linkage and the lock: a check, not an input.
      if (maker.turns) expect(Math.abs(s.turnsLockToLock / maker.turns - 1)).toBeLessThan(maker.centre ? 0.06 : 0.005);
    });

    it(`${id}: the car overview and the steering scene turn its wheels to one lock`, () => {
      const lock = carChassis(CARS[id as CarId], CHASSIS_CARS[id as CarId]!, {}, { typicalJoints: true }).front.lock!;
      const s = steeringOf(id);
      expect(s.lock.left).toBeCloseTo(lock.innerRad, 5);
      expect(s.lock.right).toBeCloseTo(lock.outerRad, 5);
    });
  }
});

describe('the words beside a car\'s steering', () => {
  it('name as published only what a sheet gives', () => {
    expect(publishedSteering('bmw-m3-e30')).toBe('ratio');
    // Honda gives the turns, not the ratio; Porsche gives the 911 Carrera T neither.
    expect(publishedSteering('civic-type-r-fk8')).toBe('turns');
    expect(publishedSteering('porsche-911-carrera-t-992')).toBe('circle');
    expect(publishedSteering('volkswagen-golf-7')).toBeNull();
    expect(publishedSteering(null)).toBeNull();
  });
});

describe('the lock is the design\'s', () => {
  it('a smaller lock widens the circle; the typical one is a compact car\'s', () => {
    const circle = (lockDegF: number | null): number => evaluateSteering(chassisToSpec(editChassis(DEFAULT_CHASSIS, { lockDegF: lockDegF === null ? null : Degrees(lockDegF) })))!.turningCircleM;
    expect(circle(34)).toBeGreaterThan(circle(38) + 0.7);
    expect(circle(38)).toBeCloseTo(circle(null), 9);
    // Compact cars of a 2.65 m wheelbase turn in about 10.5–11.5 m.
    expect(circle(null)).toBeGreaterThan(10.4);
    expect(circle(null)).toBeLessThan(11.5);
  });

  it('is checked like the rest of a foreign link, and travels in one', () => {
    expect(resolveChassis({ ...DEFAULT_CHASSIS, lockDegF: 90 }).lockDegF).toBe(55);
    expect(resolveChassis({ ...DEFAULT_CHASSIS, lockDegF: 'far' }).lockDegF).toBeNull();
    const d = editChassis(DEFAULT_CHASSIS, { lockDegF: Degrees(41) });
    expect(decodeChassis(encodeChassis(d))!.lockDegF).toBe(41);
    expect(lockShown(d)).toBe(41);
    expect(lockShown(DEFAULT_CHASSIS)).toBe(38);
  });
});
