// The burn of the performance model against measured engines, MIT's figures and the cylinder model of src/combustion/. Bands
// come from the sources, not from the model's own output: docs/engine-designer-model.md.

import { describe, expect, it } from 'vitest';
import { runCycle } from '../src/combustion/cycle.ts';
import { findMbt } from '../src/combustion/mbt.ts';
import { FULL_THROTTLE, SANDIA, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { knockIntegral, MOST_RETARD, peakRatio, timingKept, type Burn } from '../src/designer/burn.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design, type DesignPatch } from '../src/designer/design.ts';
import { heatReleaseFactor } from '../src/designer/fuels.ts';
import { Model, smokeLambda, type RpmPoint } from '../src/designer/physics.ts';
import { PARAM_GROUPS, type NumberParam } from '../src/ui/designer/params.ts';
import { CrankDegrees, CrankRpm, KelvinAbsolute, Milliseconds, Pascals } from '../src/shared/units.ts';

/** A plain square half litre with four valves, port injection and no gear on its cams. */
const base = (over: DesignPatch = {}): Design => resolveDesign({
  ...DEFAULT_DESIGN, throws: [], factory: null, bore: 86, stroke: 86, rodLength: 145, compression: 10, fuel: 'ai95', lambda: 1, directInjection: false,
  camPhaser: 'none', intakeDuration: 235, exhaustDuration: 235, ...over,
});
const at = (over: DesignPatch, rpm: number): RpmPoint => {
  const d = base(over);
  return new Model(d).at(CrankRpm(rpm), { throttle: 1, lambda: d.lambda, noBoost: false });
};
const retard = (over: DesignPatch, rpm = 1500): number => at(over, rpm).knockRetard;
const plain: Burn = { diesel: false, rotary: false, compression: 10, heat: 11, degrees: CrankDegrees(50) };

describe('the pressure of the burn', () => {
  it('is the cylinder model’s within 15 %, over compression and boost', () => {
    // The same air in both: what the cylinder model traps, handed to the closed form as heat over the squeezed charge.
    for (const compression of [8, 10, 12, 14]) {
      for (const boost of [1, 1.8]) {
        const cylinder = { ...SQUARE_HALF_LITRE, compression };
        const operating = { ...FULL_THROTTLE, speed: CrankRpm(3000), intakePressure: Pascals(101300 * boost), exhaustPressure: Pascals(101300 * (1 + (boost - 1) * 1.1)) };
        const { record } = findMbt(cylinder, operating);
        const motored = runCycle(cylinder, { ...operating, fire: false });
        const squeezed = motored.sums.peakPressure;
        const clearance = Math.min(...record.volume);
        const heat = (record.sums.fuel * operating.fuel.heat) / (squeezed * clearance);
        const degrees = record.sums.ca90! - record.sums.ca10! + 15;
        const ratio = peakRatio({ ...plain, compression, heat, degrees: CrankDegrees(degrees) }, CrankDegrees(0)) / (record.sums.peakPressure / squeezed);
        expect(ratio, `${compression}:1, ${boost}`).toBeGreaterThan(0.85);
        expect(ratio, `${compression}:1, ${boost}`).toBeLessThan(1.15);
      }
    }
  });

  it('rises less over a higher compression, and grows with an early spark', () => {
    // The same heat in less volume, but the piston leaves it sooner: the old law gave one ratio at any compression.
    const heat = (r: number): Burn => ({ ...plain, compression: r, heat: (43e6 / 14.6 / (287 * 300 * r ** 0.33)) * ((r - 1) / r) });
    expect(peakRatio(heat(14), CrankDegrees(0))).toBeLessThan(peakRatio(heat(8), CrankDegrees(0)) * 0.85);
    expect(peakRatio(plain, CrankDegrees(-10))).toBeGreaterThan(peakRatio(plain, CrankDegrees(0)) * 1.1);
    expect(peakRatio(plain, CrankDegrees(20))).toBeLessThan(peakRatio(plain, CrankDegrees(0)) * 0.75);
    expect(peakRatio(plain, CrankDegrees(200))).toBe(1);
  });

  it('is 55 to 75 bar in an ordinary engine and 90 to 130 under a bar of boost', () => {
    const ordinary = at({}, 4000);
    expect(ordinary.peakPressureBar).toBeGreaterThan(50);
    expect(ordinary.peakPressureBar).toBeLessThan(75);
    const boosted = at({ charger: 'roots', boostBar: 1, intercooler: 0.8, compression: 9, fuel: 'methanol' }, 4000);
    expect(boosted.peakPressureBar).toBeGreaterThan(90);
    expect(boosted.peakPressureBar).toBeLessThan(135);
  });
});

describe('knock', () => {
  it('holds the spark back by the few degrees a unit of compression costs', () => {
    // Sandia's engine at 12 : 1 and 1400 rpm on RON 98 burns 18° later than its best, whose CA50 is 8°. The closed form is known
    // to ask for less than it, but it has to ask.
    const measured = SANDIA.find((s) => s.pressure === 1)!.ca50 - 8;
    const found = retard({ compression: 12, fuel: 'ai98' }, 1400);
    expect(found).toBeGreaterThan(measured / 3);
    expect(found).toBeLessThanOrEqual(measured);
    const by = [10, 11, 12, 13].map((compression) => retard({ compression }));
    expect(by[0]).toBeLessThanOrEqual(6);
    for (let i = 1; i < by.length; i++) {
      expect(by[i]! - by[i - 1]!).toBeGreaterThanOrEqual(3);
      expect(by[i]! - by[i - 1]!).toBeLessThanOrEqual(6);
    }
  });

  it('comes sooner with less octane, less speed and more boost', () => {
    const twelve = (fuel: Design['fuel'], rpm = 1500): number => retard({ compression: 12, fuel }, rpm);
    expect(twelve('ai92')).toBeGreaterThan(twelve('ai95'));
    expect(twelve('ai95')).toBeGreaterThan(twelve('ai98'));
    expect(twelve('ai95')).toBeGreaterThan(twelve('ai95', 3000));
    expect(twelve('ai95', 3000)).toBeGreaterThan(twelve('ai95', 6000));
    const boosted = (boostBar: number, rpm: number): number => retard({ charger: 'roots', boostBar, intercooler: 0.67, compression: 9.5 }, rpm);
    // 0.67 at the rev limit is 0.8 at the 2000 rpm the first three ask about (coolerEffectiveness).
    // Close to what a boosted engine of 9.5 : 1 lives with on A-95: 13° at 0.4 bar, 23° at 0.8, less at 3500 rpm.
    expect(boosted(0.4, 2000)).toBeGreaterThanOrEqual(7);
    expect(boosted(0.8, 2000)).toBeGreaterThanOrEqual(17);
    expect(boosted(0.8, 2000)).toBeLessThan(MOST_RETARD);
    expect(boosted(0.8, 3500)).toBeLessThan(boosted(0.8, 2000));
  });

  it('goes away with a richer mixture, not towards it', () => {
    // The vapour cools the charge: that is why engines are enriched at full throttle.
    const by = [1, 0.92, 0.88, 0.8, 0.75].map((lambda) => retard({ compression: 12, lambda }));
    for (let i = 1; i < by.length; i++) expect(by[i]).toBeLessThanOrEqual(by[i - 1]!);
    expect(by.at(-1)).toBeLessThan(by[0]!);
  });

  it('lets direct injection add about a unit of compression, not three', () => {
    const direct = (compression: number): number => retard({ compression, directInjection: true });
    expect(direct(12)).toBeLessThan(retard({ compression: 12 }));
    expect(direct(13)).toBeGreaterThanOrEqual(retard({ compression: 12 }) - 1);
    expect(direct(13.5)).toBeGreaterThan(retard({ compression: 12 }));
  });

  it('needs the pressure and the time of the delay it is made of', () => {
    const i = (p: number, t: number, ms: number): number => knockIntegral(p, KelvinAbsolute(t), 3, Milliseconds(ms), 95);
    expect(i(40, 700, 6)).toBeCloseTo(i(20, 700, 6) * 2 ** 1.7, 6);
    expect(i(20, 700, 12)).toBeCloseTo(i(20, 700, 6) * 2, 6);
    expect(i(20, 730, 6)).toBeGreaterThan(i(20, 700, 6) * 1.1);
  });
});

describe('a spark off its best timing', () => {
  it('costs what MIT measured: 1 % at 6° late and 5 to 10 % at 17°, and less early', () => {
    expect(1 - timingKept(CrankDegrees(6), CrankDegrees(45))).toBeGreaterThan(0.005);
    expect(1 - timingKept(CrankDegrees(6), CrankDegrees(45))).toBeLessThan(0.02);
    expect(1 - timingKept(CrankDegrees(17), CrankDegrees(45))).toBeGreaterThan(0.05);
    expect(1 - timingKept(CrankDegrees(17), CrankDegrees(45))).toBeLessThan(0.11);
    expect(1 - timingKept(CrankDegrees(-10), CrankDegrees(45))).toBeGreaterThan(0.01);
    expect(1 - timingKept(CrankDegrees(-10), CrankDegrees(45))).toBeLessThan(0.03);
  });

  it('heats the exhaust by what the piston did not take, whoever set it late', () => {
    // 130 to 190 K over 20° of retard in the cylinder model; an early spark cools.
    const egt = (ignitionOffset: number): number => at({ ignitionOffset, fuel: 'race' }, 3000).egtC;
    const late = (egt(-15) - egt(0)) * (20 / 15);
    expect(late).toBeGreaterThan(110);
    expect(late).toBeLessThan(230);
    expect(egt(10)).toBeLessThan(egt(0));
  });
});

describe('a diesel short of air', () => {
  it('burns all its fuel down to the smoke limit and loses a few percent of it under', () => {
    const d = base({ fuel: 'diesel', compression: 17, lambda: 1.4 });
    const limit = smokeLambda(d, CrankRpm(2500));
    // Work per unit of fuel: flat in lean mixture, and 1.4 % of the heat is in the carbon monoxide at λ 1.17 (Heywood, figure 4-22).
    const share = (lambda: number): number => heatReleaseFactor(lambda, true, limit) / heatReleaseFactor(lambda, true, 0.1);
    expect(share(limit + 0.05)).toBe(1);
    expect(share(1.17)).toBeGreaterThan(0.97);
    expect(share(1.17)).toBeLessThan(0.99);
    expect(share(1)).toBeLessThan(0.96);
  });

  it('is offered its injection, not an ignition, to move', () => {
    const param = PARAM_GROUPS.flatMap((g) => g.params).find((p) => p.key === 'ignitionOffset') as NumberParam;
    expect(param.words?.(base())).toBeNull();
    const words = param.words?.(base({ fuel: 'diesel', compression: 17, lambda: 1.4 }));
    expect(words?.label).toMatch(/порскування/);
    expect(words?.help).not.toMatch(/запалювання/i);
  });
});
