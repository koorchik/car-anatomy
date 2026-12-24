// The model against published figures of real cars (suspensions plan, tests, suspension-cars; stage P12a: the skidpad;
// stage P12b: the braking).
// Each car runs on the skidpad of its own road test (Car and Driver's 300 ft circle) with the design of its suspension
// page and the tyre of the chassis, as the handling scene drives it.

import { describe, expect, it } from 'vitest';
import { pageCar, suspensionPage } from '../src/data/suspensions.ts';
import { rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { G } from '../src/suspension/forces.ts';
import { runSkidpad, SKIDPAD_RADIUS_M } from '../src/suspension/skidpad.ts';
import { brakingDistance } from '../src/suspension/brake-turn.ts';
import { TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { REAL_BRAKING, REAL_SKIDPADS } from './real-suspensions.ts';
import type { SuspensionCarId } from '../src/data/suspension-links.ts';

const skidpadG = (page: string, car: SuspensionCarId): number => {
  const p = suspensionPage(page)!;
  const c = pageCar(p, car)!;
  return runSkidpad(rollChassis(rollSpec(c.design, car))).result.limitAy / G;
};

const models = new Map(REAL_SKIDPADS.map((r) => [r.car, skidpadG(r.page, r.car)]));

describe('skidpad against road tests', () => {
  for (const real of REAL_SKIDPADS) {
    it(`${real.car}: the same circle`, () => {
      expect((real.diameterFt * 0.3048) / 2).toBeCloseTo(SKIDPAD_RADIUS_M, 6);
    });

    // The plan's band. The tyre's μ is what a whole car holds, so its peaks are raised until a typical car
    // holds it (src/vehicle/car-tyre.ts); before that the load transfer counted twice.
    it(`${real.car}: within 10 % of ${real.g} g`, () => {
      const g = models.get(real.car)!;
      expect(Math.abs(g / real.g - 1)).toBeLessThanOrEqual(0.1);
    });

    it(`${real.car}: below its tyre's μ by the drag of its tyres in the turn and the ramp, and not far below the road test`, () => {
      const g = models.get(real.car)!;
      expect(g).toBeLessThan(TYRE_MU[pageCar(suspensionPage(real.page)!, real.car)!.design.tyre]);
      expect(g / real.g).toBeGreaterThan(0.85);
    });
  }
});

describe('braking against road tests', () => {
  for (const real of REAL_BRAKING) {
    it(`${real.car}: within 15 % of ${real.distanceM.toFixed(1)} m`, () => {
      // Straight, every brake beyond the tyres and the anti-lock setting the deceleration (brake-turn.ts), the tyre of
      // the chassis; road tests count from the speed, as the model does, without the driver's reaction.
      const c = pageCar(suspensionPage(real.page)!, real.car)!;
      const d = brakingDistance(rollChassis(rollSpec(c.design, real.car)), real.fromMs)!;
      expect(Math.abs(d / real.distanceM - 1)).toBeLessThanOrEqual(0.15);
    });
  }
});
