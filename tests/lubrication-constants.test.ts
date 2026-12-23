// Two of the oil model's figures that stand on a law: docs/lubrication-model.md.

import { describe, expect, it } from 'vitest';
import { PICKUP_LOSS_K, REFERENCE_PERIOD_S, TUBE_FRICTION } from '../src/lubrication/constants.ts';
import { sloshOmega } from '../src/lubrication/slosh.ts';
import { inletPressure } from '../src/lubrication/supply.ts';
import { G, LitresPerS, Metres } from '../src/shared/units.ts';

describe('the constants of the oil model', () => {
  it('the period of the reference pan is the first slosh of 0.30 m with 50 mm of oil', () => {
    expect((2 * Math.PI) / sloshOmega(Metres(0.3), Metres(0.05), G)).toBeCloseTo(REFERENCE_PERIOD_S, 3);
  });

  it('the pump’s inlet loses the lift, and the square of the flow', () => {
    const [d, l] = [Metres(0.02), Metres(0.4)];
    const still = inletPressure(Metres(0), LitresPerS(0), d, l);
    expect(still).toBeCloseTo(1.013, 9);
    // 0.1 m of oil at 800 kg/m³ is 785 Pa.
    expect(still - inletPressure(Metres(0.1), LitresPerS(0), d, l)).toBeCloseTo(0.00785, 4);
    const lost = (q: number): number => still - inletPressure(Metres(0), LitresPerS(q), d, l);
    expect(lost(1) / lost(0.5)).toBeCloseTo(4, 6);
    // 0.5 L/s through 20 mm runs at 1.59 m/s.
    expect(lost(0.5)).toBeCloseTo((0.5 * 800 * 1.5915 ** 2 * (PICKUP_LOSS_K + (TUBE_FRICTION * 0.4) / 0.02)) / 1e5, 5);
  });
});
