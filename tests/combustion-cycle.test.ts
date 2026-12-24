// The petrol cycle of src/combustion/ against measurements and against itself. Sources by their codes in
// docs/research/in-cylinder.md: MIT-9 is lecture 9 of MIT 2.61, Conway his Leeds thesis of 2013.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chamberOf, RAY_COUNT, RAYS, volumeAt, wallDistances, pistonTravel } from '../src/combustion/chamber.ts';
import { gasTorque, pistonForce, runCycle, type CycleRecord } from '../src/combustion/cycle.ts';
import type { Cylinder, Operating } from '../src/combustion/cylinder.ts';
import { burntMakeup, newTiedHeat, tiedHeat } from '../src/combustion/dissociation.ts';
import { LEANEST, RICHEST } from '../src/combustion/burn.ts';
import { flameHolding, flameOf, newFlame, raySolidAngle } from '../src/combustion/flame.ts';
import { burntGas, enthalpy, freshMixture, heatCapacity } from '../src/combustion/gas.ts';
import { knockIntegral } from '../src/combustion/knock.ts';
import { findMbt, knockLimit, mbtSearch } from '../src/combustion/mbt.ts';
import { AJ133, AJ133_FIRED, FULL_THROTTLE, PART_THROTTLE, PETROL, SANDIA, sandiaAt, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { liftShare, openArea, orificeFlow } from '../src/combustion/valve-flow.ts';
import { engineById } from '../src/data/engines.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { airPerCylinder, chargedWith, cylinderOf } from '../src/engine/cylinder-of.ts';
import { buildEngine, liftWindow } from '../src/engine/kinematics.ts';
import {
  CrankDegrees, CrankRpm, CubicMetres, Degrees, KelvinAbsolute, Metres, PA_PER_BAR, Pascals, SquareMetres,
} from '../src/shared/units.ts';
import { reachable, ROOT } from './import-graph.ts';

const bar = (p: Pascals): number => p / PA_PER_BAR;
const at = (speed: number, rest: Partial<Operating> = {}): Operating => ({ ...FULL_THROTTLE, speed: CrankRpm(speed), ...rest });
const work = (o: Operating): number => runCycle(SQUARE_HALF_LITRE, o).sums.netWork;
const squeezed = (compression: number): Cylinder => ({ ...SQUARE_HALF_LITRE, compression });

describe('the gas', () => {
  it('holds the heat NIST-JANAF gives burnt petrol of a fixed make-up: CO2, water and nitrogen at λ = 1', () => {
    // H(T) − H(298 K), kJ/mol, at 1500, 2000 and 2500 K. CH1.87 burns to CO2 + 0.935 H2O and leaves 5.537 N2.
    const table = { 1500: [61.705, 48.151, 38.405], 2000: [91.439, 72.79, 56.137], 2500: [121.917, 99.108, 74.296] };
    const kg = 0.04401 + 0.935 * 0.018015 + 5.537 * 0.02816;
    for (const [t, [co2, h2o, n2]] of Object.entries(table) as [string, [number, number, number]][]) {
      const real = (1000 * (co2 + 0.935 * h2o + 5.537 * n2)) / kg;
      expect(Math.abs(enthalpy(burntGas(1), Number(t)) / real - 1), `${t} K`).toBeLessThan(0.015);
    }
  });

  it('has the enthalpy its heat capacity adds up to', () => {
    for (const gas of [freshMixture(1 / 14.6, 77), burntGas(1), burntGas(0.8), burntGas(1.4)]) {
      let sum = 0;
      for (let t = 298.5; t < 2500; t++) sum += heatCapacity(gas, t);
      expect(enthalpy(gas, 2500) / sum).toBeCloseTo(1, 5);
    }
  });

  it('ties up the most heat at λ = 1, less when squeezed and when cooler', () => {
    const tied = (lambda: number, t: number, p: number): number =>
      tiedHeat(burntMakeup(lambda, 1 / (14.6 * lambda), burntGas(lambda).r), t, p, newTiedHeat()).heat;
    const heats = [0.8, 0.9, 1, 1.1, 1.25].map((l) => tied(l, 2500, 5e6));
    expect(Math.max(...heats)).toBe(heats[2]);
    expect(tied(1, 2500, 1e7)).toBeLessThan(tied(1, 2500, 5e6));
    expect(tied(1, 2000, 5e6)).toBeLessThan(0.3 * tied(1, 2500, 5e6));
  });

  it('gives the slopes of the tied heat the step solves with', () => {
    for (const lambda of [0.85, 1, 1.2]) {
      const m = burntMakeup(lambda, 1 / (14.6 * lambda), burntGas(lambda).r);
      const heat = (t: number, p: number): number => tiedHeat(m, t, p, newTiedHeat()).heat;
      const here = tiedHeat(m, 2400, 4e6, newTiedHeat());
      expect(here.perKelvin / ((heat(2401, 4e6) - heat(2399, 4e6)) / 2)).toBeCloseTo(1, 3);
      expect(here.perPascal / ((heat(2400, 4.01e6) - heat(2400, 3.99e6)) / 2e4)).toBeCloseTo(1, 3);
    }
  });
});

describe('the flame in its chamber', () => {
  const walls = new Float64Array(RAY_COUNT);
  const chambers = [
    ['the square cylinder', SQUARE_HALF_LITRE],
    ['the AJ133', AJ133],
    ['a tight one', squeezed(14)],
    ['one with the plug aside', { ...SQUARE_HALF_LITRE, roof: Degrees(10), plugOffset: Metres(0.013) }],
  ] as const;

  it.each(chambers)('fills %s and grows without steps', (_, cylinder) => {
    const ch = chamberOf(cylinder);
    const f = newFlame();
    for (const angle of [0, 15, 30, 60, 120]) {
      const volume = volumeAt(ch, CrankDegrees(angle));
      wallDistances(ch, pistonTravel(ch, CrankDegrees(angle)), walls);
      const share = raySolidAngle(walls, volume);
      // The rays alone, each with its 1/240 of the sphere, already measure the chamber; the rest is their coarseness.
      expect(Math.abs(share / ((4 * Math.PI) / RAY_COUNT) - 1), `rays at ${angle}°`).toBeLessThan(0.05);
      const far = Math.max(...walls);
      expect(Math.abs(flameOf(walls, share, Metres(far), f).volume / volume - 1)).toBeLessThan(0.005);
      let last = 0;
      const step = far / 400;
      for (let r = step; r <= far; r += step) {
        const { volume: v } = flameOf(walls, share, Metres(r), f);
        expect(v).toBeGreaterThan(last);
        // Never more than a free sphere would add.
        expect(v - last).toBeLessThan(1.02 * share * RAY_COUNT * r * r * step);
        last = v;
      }
    }
  });

  it.each(chambers)('holds what a sphere cut by the walls of %s holds, at every radius', (_, cylinder) => {
    // The same volume counted another way: columns of the chamber cut into cells, without the rays and their share.
    const ch = chamberOf(cylinder);
    const f = newFlame();
    const cells = 48;
    for (const angle of [0, 20]) {
      const travel = pistonTravel(ch, CrankDegrees(angle));
      const volume = volumeAt(ch, CrankDegrees(angle));
      wallDistances(ch, travel, walls);
      const share = raySolidAngle(walls, volume);
      const far = Math.max(...walls);
      for (const part of [0.2, 0.4, 0.6, 0.8]) {
        let held = 0;
        let all = 0;
        for (let i = 0; i < cells; i++) {
          for (let j = 0; j < cells; j++) {
            const x = ch.radius * ((2 * i + 1) / cells - 1);
            const y = ch.radius * ((2 * j + 1) / cells - 1);
            if (x * x + y * y > ch.radius ** 2) continue;
            const height = ch.ridge * (1 - Math.abs(y) / ch.radius) + ch.gap + travel;
            for (let k = 0; k < cells; k++) {
              const z = ((k + 0.5) / cells) * height - ch.gap - travel;
              all += height;
              if (Math.hypot(x - ch.plugOffset, y, z - ch.plugHeight) < part * far) held += height;
            }
          }
        }
        const rays = flameOf(walls, share, Metres(part * far), f).volume / volume;
        expect(Math.abs(rays - held / all), `${angle}°, ${part} of the way`).toBeLessThan(0.02);
      }
    }
  });

  it('finds the radius that holds a volume', () => {
    const ch = chamberOf(SQUARE_HALF_LITRE);
    const volume = volumeAt(ch, CrankDegrees(20));
    wallDistances(ch, pistonTravel(ch, CrankDegrees(20)), walls);
    const share = raySolidAngle(walls, volume);
    const f = newFlame();
    for (const part of [1e-4, 0.01, 0.2, 0.5, 0.9, 0.999, 1]) {
      flameHolding(walls, share, CubicMetres(part * volume), Metres(1e-3), f);
      expect(f.volume / (part * volume)).toBeCloseTo(1, 3);
    }
  });

  it('keeps the clearance volume whatever the roof', () => {
    expect(RAYS.x.length).toBe(RAY_COUNT);
    for (const compression of [8, 10, 12, 15, 20]) {
      const ch = chamberOf(squeezed(compression));
      const roof = (1 - 4 / (3 * Math.PI)) * ch.ridge * ch.area;
      expect((roof + ch.gap * ch.area) / ch.clearance).toBeCloseTo(1, 9);
      expect(volumeAt(ch, CrankDegrees(180)) / volumeAt(ch, CrankDegrees(0))).toBeCloseTo(compression, 9);
    }
  });
});

describe('the valves', () => {
  it('lift as the engine model draws them', () => {
    const v = SQUARE_HALF_LITRE.intake;
    for (let a = 0; a < 720; a += 7) expect(liftShare(v, CrankDegrees(a))).toBeCloseTo(liftWindow(CrankDegrees(a), v.opens, v.closes), 12);
  });

  it('choke at the critical pressure ratio and stop at equal pressures', () => {
    const flow = (p1: number): number => orificeFlow(SquareMetres(1e-4), 1e5, 300, 287, 1.4, p1);
    // A·p/√(RT)·√γ·(2/(γ+1))^((γ+1)/(2(γ−1))), the textbook choked flow.
    expect(flow(0.3e5)).toBeCloseTo((1e-4 * 1e5 * 0.6847) / Math.sqrt(287 * 300), 5);
    expect(flow(0.5e5)).toBe(flow(0.1e5));
    expect(flow(1e5)).toBe(0);
  });

  it('pass what a steady-flow bench finds: about 0.6 of their heads’ area when open, the curtain when just off the seat', () => {
    const v = { ...SQUARE_HALF_LITRE.intake, lift: Metres(SQUARE_HALF_LITRE.intake.diameter * 0.3) };
    const heads = (v.count * Math.PI * v.diameter ** 2) / 4;
    expect(openArea(v, 1) / heads).toBeGreaterThan(0.55);
    expect(openArea(v, 1) / heads).toBeLessThan(0.7);
    // At a tenth of the diameter the coefficient belongs to the curtain, π·D·L, and is 0.65 to 0.75.
    const curtain = v.count * Math.PI * v.diameter ** 2 * 0.1;
    expect(openArea(v, 1 / 3) / curtain).toBeGreaterThanOrEqual(0.65);
    expect(openArea(v, 1 / 3) / curtain).toBeLessThanOrEqual(0.75);
  });

  it('let out as much as they let in once the cycle has settled', () => {
    for (const o of [at(3000), PART_THROTTLE, at(6000, { spark: CrankDegrees(-35) })]) {
      const r = runCycle(SQUARE_HALF_LITRE, o);
      let net = 0;
      for (let i = 0; i < r.samples; i++) net += r.intakeFlow[i]! - r.exhaustFlow[i]!;
      const kg = (net * r.step) / (6 * o.speed);
      expect(Math.abs(kg / r.sums.charge)).toBeLessThan(2e-3);
    }
  });
});

describe('the first law', () => {
  it.each([
    [1, 0.01],
    [0.5, 0.006],
  ])('closes at a step of %s° within %s of the heat', (step, share) => {
    for (const o of [at(1000, { spark: CrankDegrees(-12) }), at(3000), at(6000, { spark: CrankDegrees(-36) }), PART_THROTTLE, at(3000, { lambda: 0.8 }), at(3000, { lambda: 1.25 })]) {
      expect(Math.abs(runCycle(SQUARE_HALF_LITRE, { ...o, step: CrankDegrees(step) }).sums.energyError)).toBeLessThan(share);
    }
    expect(Math.abs(runCycle(AJ133, { ...AJ133_FIRED, step: CrankDegrees(step) }).sums.energyError)).toBeLessThan(share);
  });

  it.each([[1000, -12], [3000, -28], [6000, -38]])('does not depend on the step at %s rpm, nor does the flame', (speed, spark) => {
    const of = (step: number): CycleRecord => runCycle(SQUARE_HALF_LITRE, at(speed, { spark: CrankDegrees(spark), step: CrankDegrees(step) }));
    const fine = of(0.1).sums;
    for (const step of [1, 0.5]) {
      const { sums } = of(step);
      expect(sums.netWork / fine.netWork).toBeCloseTo(1, 3);
      expect(Math.abs(sums.peakPressure / fine.peakPressure - 1)).toBeLessThan(0.01);
      // The search for the best spark runs at 1°: a flame that lags by the step would find it too early.
      expect(Math.abs(sums.ca50! - fine.ca50!)).toBeLessThan(0.25);
      expect(Math.abs(sums.ca90! - fine.ca90!)).toBeLessThan(0.25);
    }
  });
});

describe('against the AJ133 (Conway, table 3.6 and figure 4.25: 1500 rpm, φ 1.25, 1.0 bar and 309 K at inlet closing)', () => {
  it('peaks at 23.5 ± 1 bar without fire', () => {
    const { sums } = runCycle(AJ133, { ...AJ133_FIRED, fire: false });
    expect(Math.abs(bar(sums.peakPressure) - 23.5)).toBeLessThan(1);
    expect(sums.heatReleased).toBe(0);
    expect(sums.ca50).toBeNull();
  });

  it('peaks at 45.75 ± 5 bar and 27 ± 5° with the spark 7° before TDC', () => {
    const { sums } = runCycle(AJ133, AJ133_FIRED);
    expect(Math.abs(bar(sums.peakPressure) - 45.75)).toBeLessThan(5);
    expect(Math.abs(sums.peakAngle - 27)).toBeLessThan(5);
  });
});

describe('how the charge burns', () => {
  it('takes 15, 25 and 35 ± 4° to a tenth, a half and nine tenths at 1500 rpm and part load (MIT-9)', () => {
    const { spark, record } = findMbt(SQUARE_HALF_LITRE, PART_THROTTLE);
    const { ca10, ca50, ca90 } = record.sums;
    expect(Math.abs(ca10! - spark - 15)).toBeLessThan(4);
    expect(Math.abs(ca50! - spark - 25)).toBeLessThan(4);
    expect(Math.abs(ca90! - spark - 35)).toBeLessThan(4);
  });

  it('fills 0.45, 0.65, 0.80 and 0.91 ± 0.04 of the volume when 20, 40, 60 and 80 % have burnt (MIT-9)', () => {
    const { record: r } = findMbt(SQUARE_HALF_LITRE, PART_THROTTLE);
    const shares = [0.2, 0.4, 0.6, 0.8].map((x) => {
      let i = r.samples - 120;
      while (r.burnt[(i + 1) % r.samples]! < x) i++;
      // Between the two samples around x. The burnt zone's volume is what the fresh one leaves.
      const volume = (k: number): number => {
        const j = k % r.samples;
        const fresh = (1 - r.burnt[j]!) * r.mass[j]!;
        const residual = r.sums.residual;
        const gas = (1 - residual) * freshMixture(1 / PETROL.airPerFuel, PETROL.vapourR!).r + residual * burntGas(1).r;
        return 1 - (fresh * gas * r.freshTemperature[j]!) / (r.pressure[j]! * r.volume[j]!);
      };
      const x0 = r.burnt[i % r.samples]!;
      const x1 = r.burnt[(i + 1) % r.samples]!;
      return volume(i) + ((x - x0) / (x1 - x0)) * (volume(i + 1) - volume(i));
    });
    [0.45, 0.65, 0.8, 0.91].forEach((share, i) => expect(Math.abs(shares[i]! - share), `${share}`).toBeLessThan(0.04));
  });

  it('slows with speed much less than the crank turns faster (MIT-9: about rpm^0.2)', () => {
    const last = (speed: number): number => {
      const { spark, record } = findMbt(SQUARE_HALF_LITRE, at(speed));
      return record.sums.ca90! - spark;
    };
    const grows = last(6000) / last(1500);
    expect(grows).toBeGreaterThan(1.2);
    expect(grows).toBeLessThan(1.6);
  });
});

describe('the spark', () => {
  it.each([1000, 2000, 3000, 4500, 6000])('at its best puts the peak 12 to 18° after TDC at %s rpm (MBT patents: about 15°)', (speed) => {
    const { spark, record } = findMbt(SQUARE_HALF_LITRE, at(speed));
    expect(record.sums.peakAngle).toBeGreaterThan(12);
    expect(record.sums.peakAngle).toBeLessThan(18);
    // And it is the best one.
    for (const off of [-3, 3]) expect(work(at(speed, { spark: CrankDegrees(spark + off) }))).toBeLessThan(record.sums.netWork);
  });

  /** Share of the work lost by a spark this much later than the best one. */
  const loss = (speed: number, late: number): number => {
    const { spark, record } = findMbt(SQUARE_HALF_LITRE, at(speed));
    return 1 - work(at(speed, { spark: CrankDegrees(spark + late) })) / record.sums.netWork;
  };

  it.each([1000, 1500, 2000, 3000, 4500])('6° late loses 0.5 to 2 %% of the work at %s rpm (MIT-9: about 1 %%)', (speed) => {
    expect(loss(speed, 6)).toBeGreaterThan(0.005);
    expect(loss(speed, 6)).toBeLessThan(0.02);
  });

  const sixteenLate = (speed: number): void => {
    expect(loss(speed, 16)).toBeGreaterThan(0.06);
    expect(loss(speed, 16)).toBeLessThan(0.11);
  };
  it.each([1000, 1500, 2000])('16° late loses 6 to 11 %% of the work at %s rpm (MIT-9: about 9 %%)', sixteenLate);
  // Known gap (docs/in-cylinder-model.md): a late spark costs too little at speed. Once this passes, make it a plain test.
  it.fails.each([3000, 6000])('16° late loses 6 to 11 %% of the work at %s rpm too', sixteenLate);

  it('cools the exhaust when it comes early and heats it when it comes late', () => {
    const heat = [-46, -34, -22, -10].map((spark) => runCycle(SQUARE_HALF_LITRE, at(3000, { spark: CrankDegrees(spark) })).sums.exhaustTemperature);
    for (let i = 1; i < heat.length; i++) expect(heat[i]!).toBeGreaterThan(heat[i - 1]!);
  });

  it('moves the work smoothly, wherever it falls inside a step', () => {
    const w = Array.from({ length: 21 }, (_, i) => work(at(3000, { spark: CrankDegrees(-24 + i / 10), step: CrankDegrees(1) })));
    // How far each lies off the line between its neighbours: a spark that only counted by whole steps would jump by 1e-3.
    for (let i = 1; i < w.length - 1; i++) expect(Math.abs((w[i - 1]! + w[i + 1]!) / 2 / w[i]! - 1)).toBeLessThan(4e-4);
  });

  it('is searched a cycle at a time, with the same answer', () => {
    const search = mbtSearch(SQUARE_HALF_LITRE, at(3000));
    let cycles = 0;
    let next = search.next();
    while (!next.done) {
      cycles++;
      next = search.next();
    }
    expect(cycles).toBeLessThan(16);
    expect(next.value.spark).toBe(findMbt(SQUARE_HALF_LITRE, at(3000)).spark);
    const far = findMbt(SQUARE_HALF_LITRE, at(3000, { spark: CrankDegrees(0) }));
    expect(Math.abs(far.spark - next.value.spark)).toBeLessThan(1.5);
  });
});

describe('the mixture', () => {
  const lambdas = [0.8, 0.85, 0.9, 0.92, 0.93, 0.94, 0.95, 0.96, 0.97, 0.98, 1, 1.05, 1.1, 1.2];
  const best = (speed: number): CycleRecord[] => lambdas.map((lambda) => findMbt(SQUARE_HALF_LITRE, at(speed, { lambda })).record);

  const richest = (speed: number): void => {
    const w: number[] = best(speed).map((r) => r.sums.netWork);
    const top = lambdas[w.indexOf(Math.max(...w))]!;
    expect(top).toBeGreaterThanOrEqual(0.85);
    expect(top).toBeLessThanOrEqual(0.95);
  };
  it.each([2000, 3000, 6000])('makes the most torque at λ 0.85 to 0.95 at %s rpm: dissociation costs the most at λ = 1', richest);
  // Known gap (docs/in-cylinder-model.md): 0.98 at the lowest speed. Once this passes, make it a plain test.
  it.fails('makes the most torque at λ 0.85 to 0.95 at 1000 rpm too', () => richest(1000));

  it('is refused where no spark lights it, with the reason, and called unsteady before that', () => {
    const tried = (lambda: number): CycleRecord => runCycle(SQUARE_HALF_LITRE, at(3000, { lambda }));
    for (const lambda of [LEANEST + 0.05, 2, 3, Infinity]) expect(() => tried(lambda), String(lambda)).toThrow(/too lean/);
    expect(() => tried(RICHEST - 0.05)).toThrow(/too rich/);
    // Turned without a spark there is nothing to light.
    expect(runCycle(SQUARE_HALF_LITRE, at(3000, { lambda: 3, fire: false })).sums.steady).toBe(true);
    for (const lambda of [0.8, 0.9, 1, 1.1, 1.2]) expect(findMbt(SQUARE_HALF_LITRE, at(3000, { lambda })).record.sums.steady, String(lambda)).toBe(true);
    expect(findMbt(SQUARE_HALF_LITRE, at(3000, { lambda: LEANEST })).record.sums.steady).toBe(false);
  });

  it('leaves room for the air by how heavy its fuel’s vapour is', () => {
    // The vapour's share of the volume, F·R_v/(R_a + F·R_v): 1.8 % for petrol and 12 % for methanol at λ 1.
    const pushed = (fuelPerAir: number, vapourR: number): number => 1 - 287 / (freshMixture(fuelPerAir, vapourR).r * (1 + fuelPerAir));
    expect(pushed(1 / 14.6, 77)).toBeCloseTo(0.018, 3);
    expect(pushed(1 / 6.43, 260)).toBeCloseTo(0.1235, 3);
    const air = (fuel: typeof PETROL): number => runCycle(SQUARE_HALF_LITRE, at(3000, { fuel })).sums.air;
    const methanol = { ...PETROL, airPerFuel: 6.43, heat: 20e6 as typeof PETROL.heat };
    expect(air({ ...methanol, vapourR: 260 }) / air({ ...methanol, vapourR: 77 })).toBeLessThan(0.96);
  });

  it('leaves the hottest exhaust within λ 0.95 to 1.05', () => {
    const t: number[] = best(3000).map((r) => r.sums.exhaustTemperature);
    const hottest = lambdas[t.indexOf(Math.max(...t))]!;
    expect(hottest).toBeGreaterThanOrEqual(0.95);
    expect(hottest).toBeLessThanOrEqual(1.05);
  });
});

describe('the record', () => {
  it('is one cycle by crank angle in the axes of kinematics.ts', () => {
    const r = runCycle(SQUARE_HALF_LITRE, at(3000));
    expect(r.samples).toBe(1440);
    const i = (angle: number): number => angle / r.step;
    // The volume is least at both TDCs and largest at both BDCs.
    expect(r.volume[0]).toBeCloseTo(r.volume[i(360)]!, 12);
    expect(r.volume[i(180)]! / r.volume[0]!).toBeCloseTo(10, 9);
    // Compression ends the arrays, the flame begins there with the spark at 698° and burns on past 0.
    expect(r.burnt[i(690)]).toBe(0);
    expect(r.burnt[i(710)]).toBeGreaterThan(0);
    expect(r.flameRadius[i(10)]).toBeGreaterThan(r.flameRadius[i(710)]!);
    expect(r.burntTemperature[i(10)]).toBeGreaterThan(2000);
    // The exhaust opens on burnt gas and the intake brings fresh charge.
    expect(r.fresh[i(200)]).toBeLessThan(0.01);
    expect(r.fresh[i(570)]).toBeGreaterThan(0.9);
    expect(r.exhaustFlow[i(180)]).toBeGreaterThan(0);
    expect(r.intakeFlow[i(450)]).toBeGreaterThan(0);
    for (const a of [r.pressure, r.volume, r.freshTemperature, r.burntTemperature, r.burnt, r.mass, r.fresh, r.flameRadius, r.intakeFlow, r.exhaustFlow]) {
      expect(a.every(Number.isFinite)).toBe(true);
    }
  });

  it('gives a flame radius that holds the burnt gas, and the whole cylinder once all has burnt', () => {
    const r = runCycle(SQUARE_HALF_LITRE, at(3000));
    const ch = chamberOf(SQUARE_HALF_LITRE);
    const walls = new Float64Array(RAY_COUNT);
    const flame = newFlame();
    const gas = (1 - r.sums.residual) * freshMixture(1 / PETROL.airPerFuel, PETROL.vapourR!).r + r.sums.residual * burntGas(1).r;
    let last = 0;
    for (let k = -40; k < 200; k++) {
      const i = (k + r.samples) % r.samples;
      if (r.burnt[i] === 0) continue;
      const angle = CrankDegrees(i * r.step);
      wallDistances(ch, pistonTravel(ch, angle), walls);
      const holds = flameOf(walls, raySolidAngle(walls, CubicMetres(r.volume[i]!)), Metres(r.flameRadius[i]!), flame).volume / r.volume[i]!;
      const fresh = (1 - r.burnt[i]!) * r.mass[i]! * gas * r.freshTemperature[i]! / (r.pressure[i]! * r.volume[i]!);
      // The flame also holds what its front has swallowed and not burnt yet.
      expect(holds, `${angle}°`).toBeGreaterThan(1 - fresh - 1e-3);
      if (r.burnt[i] === 1) expect(holds).toBeCloseTo(1, 6);
      expect(r.flameRadius[i]!).toBeGreaterThanOrEqual(last);
      last = r.flameRadius[i]!;
    }
    expect(r.burnt[200]).toBe(1);
  });

  it('sums up its own arrays, and its torque is its work', () => {
    const r = runCycle(SQUARE_HALF_LITRE, at(3000));
    const n = r.samples;
    let area = 0;
    let turned = 0;
    for (let k = 0; k < n; k++) {
      area += ((r.pressure[k]! + r.pressure[(k + 1) % n]!) / 2) * (r.volume[(k + 1) % n]! - r.volume[k]!);
      turned += gasTorque(r, k, Pascals(1e5)) * r.step * (Math.PI / 180);
    }
    expect(area / r.sums.netWork).toBeCloseTo(1, 3);
    expect(turned / r.sums.netWork).toBeCloseTo(1, 3);
    expect(r.sums.grossPressure - r.sums.pumpingPressure).toBeCloseTo(r.sums.netPressure, 3);
    expect(pistonForce(r, 0, Pascals(1e5))).toBeCloseTo((r.pressure[0]! - 1e5) * Math.PI * 0.043 ** 2, 6);
  });

  it('writes over the record it is given and gives the same numbers', () => {
    const first = runCycle(SQUARE_HALF_LITRE, at(3000));
    const reused = runCycle(SQUARE_HALF_LITRE, at(3000), runCycle(AJ133, AJ133_FIRED));
    expect(reused.pressure).toEqual(first.pressure);
    expect(reused.sums).toEqual(first.sums);
    const out = first.pressure;
    expect(runCycle(SQUARE_HALF_LITRE, at(4000), first).pressure).toBe(out);
  });

  it('starts nearer from the last charge', () => {
    const cold = runCycle(SQUARE_HALF_LITRE, at(3000));
    const warm = runCycle(SQUARE_HALF_LITRE, at(3000), null, cold.sums.next);
    expect(warm.sums.cycles).toBeLessThan(cold.sums.cycles);
    expect(warm.sums.netWork / cold.sums.netWork).toBeCloseTo(1, 3);
  });

  it('pumps against the throttle about the difference of the pressures', () => {
    const { sums } = runCycle(SQUARE_HALF_LITRE, PART_THROTTLE);
    expect(bar(sums.pumpingPressure)).toBeGreaterThan(0.85 * 0.65);
    expect(bar(sums.pumpingPressure)).toBeLessThan(1.15 * 0.65);
  });
});

describe('knock', () => {
  it('lets the measured engine burn within 6° of where it did on RON 98 at 12 : 1 (Sandia)', () => {
    let last = 0;
    for (const { pressure, ca50 } of SANDIA) {
      const { cylinder, operating } = sandiaAt(pressure);
      const found = knockLimit(cylinder, operating, 98)!.record.sums.ca50!;
      expect(Math.abs(found - ca50), `${pressure} bar`).toBeLessThan(6);
      expect(found).toBeGreaterThan(last);
      last = found;
    }
  });

  it('spends less of the end gas’s delay with more octane, at speed and with a later spark', () => {
    const { cylinder, operating } = sandiaAt(1);
    const spent = (o: Partial<Operating>, octane = 98): number => knockIntegral(runCycle(cylinder, { ...operating, spark: CrankDegrees(-12), ...o }), octane);
    const plain = spent({});
    expect(spent({}, 92) / plain).toBeCloseTo((98 / 92) ** 3.402, 6);
    expect(spent({ speed: CrankRpm(4000) })).toBeLessThan(plain * 0.7);
    expect(spent({ spark: CrankDegrees(-2) })).toBeLessThan(plain);
    expect(spent({ intakePressure: Pascals(1.6e5) })).toBeGreaterThan(plain * 1.5);
  });
});

describe('a cylinder of the catalogue', () => {
  const spec = engineById('i4/bmw-m3-e30-s14')!;
  const engine = buildEngine(spec);
  const cylinder = cylinderOf(engine);

  it('has the engine’s dimensions and events', () => {
    expect(cylinder.bore).toBeCloseTo(spec.bore / 1000, 9);
    expect(cylinder.stroke).toBeCloseTo(spec.stroke / 1000, 9);
    expect(cylinder.intake.closes).toBe(engine.timing.intakeClose);
    const ch = chamberOf(cylinder);
    expect((ch.swept * 1e6 * 4) / engine.displacementCc).toBeCloseTo(1, 3);
  });

  it('traps the air the performance model gives it', () => {
    const design = designFromSpec(spec);
    for (const point of evaluate(design).points.filter((p) => p.rpm > 1500).filter((_, i) => i % 4 === 0)) {
      const air = airPerCylinder(engine, point.fillRatio);
      // The same air as the model's own fuel flow asks for.
      expect((point.fuelKgs / (point.rpm / 120) / 4) * 14.6 * design.lambda / air).toBeCloseTo(1, 2);
      const o = chargedWith(cylinder, at(point.rpm, { lambda: design.lambda, spark: CrankDegrees(-30), intakeTemperature: KelvinAbsolute(312) }), air);
      const { sums } = runCycle(cylinder, o);
      expect(Math.abs(sums.air / air - 1)).toBeLessThan(0.005);
      expect(bar(o.intakePressure)).toBeGreaterThan(0.8);
      expect(bar(o.intakePressure)).toBeLessThan(1.4);
    }
  });

  it('is refused where there are rotors', () => {
    expect(() => cylinderOf(buildEngine(engineById('r2')!))).toThrow(/rotors/);
  });
});

describe('the core', () => {
  it('imports only itself and the shared units', () => {
    for (const name of readdirSync(join(ROOT, 'src/combustion'))) {
      const strangers = [...reachable(`src/combustion/${name}`, true).keys()].filter((f) => !f.startsWith('src/combustion/') && !f.startsWith('src/shared/'));
      expect(strangers, name).toEqual([]);
    }
  });

  it('computes a cycle in under 6 ms of processor time at 0.5°', () => {
    const cpu = (): number => process.cpuUsage().user / 1000;
    const each = (): number => {
      const start = cpu();
      let cycles = 0;
      for (let i = 0; i < 25; i++) cycles += runCycle(SQUARE_HALF_LITRE, at(2000 + 100 * i)).sums.cycles;
      return (cpu() - start) / cycles;
    };
    // The best of three: the first one compiles.
    expect(Math.min(each(), each(), each())).toBeLessThan(6 * (process.env.CI ? 3 : 1));
  });
});
