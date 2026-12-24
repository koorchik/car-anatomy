// Two of the oil model's figures that stand on a law: docs/lubrication-model.md.

import { describe, expect, it } from 'vitest';
import { PICKUP_LOSS_K, REFERENCE_PERIOD_S, SUMP_KIND_CONSTANTS, TUBE_FRICTION } from '../src/lubrication/constants.ts';
import { sloshOmega } from '../src/lubrication/slosh.ts';
import { inletPressure } from '../src/lubrication/supply.ts';
import { AMBIENT_C, airStep, newAirState } from '../src/systems/air.ts';
import { CrankDegrees, CrankRpm, G, LitresPerS, Metres } from '../src/shared/units.ts';

describe('the constants of the oil model', () => {
  it('the period of the reference pan is the first slosh of 0.30 m with 50 mm of oil', () => {
    expect((2 * Math.PI) / sloshOmega(Metres(0.3), Metres(0.05), G)).toBeCloseTo(REFERENCE_PERIOD_S, 3);
  });

  it('a factory well and a pan with baffles refill in the times of the Formula SAE pan', () => {
    // SAE 2024-36-0074: 0.50 s as it came, 0.03 s with a hinged baffle. Back to all but a twentieth by then.
    const back = (seconds: number, periods: number): number => 1 - Math.exp(-seconds / (periods * REFERENCE_PERIOD_S));
    expect(back(0.5, SUMP_KIND_CONSTANTS.wet.kIn)).toBeCloseTo(0.95, 2);
    expect(back(0.03, SUMP_KIND_CONSTANTS.baffled.kIn)).toBeCloseTo(0.95, 2);
  });

  it('the outside air weighs 1.18 kg a cubic metre', () => {
    // Dry air at 25 °C: 101 325 Pa · 28.97 g/mol / (8.314 J/(mol·K) · 298.15 K). Filled with one litre a turn at 60 rpm.
    const out = newAirState();
    const p = { litresPerRev: 1, diesel: false, turbo: false, supercharger: null, boostBar: 0, intercooler: 0, limitRpm: 6000, strokeM: 0.08, afr: 14.6, lhvMJ: 43, lambda: 1, breathing: { rpm: [CrankRpm(0), CrankRpm(6000)], ve: [1, 1], retard: [CrankDegrees(0), CrankDegrees(0)] } };
    airStep(p, { rpm: 60, load: 1, boost: 0, fuelCut: false }, out);
    expect(AMBIENT_C).toBe(25);
    expect(out.airGs).toBeCloseTo((101325 * 0.02897) / (8.314 * 298.15), 2);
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
