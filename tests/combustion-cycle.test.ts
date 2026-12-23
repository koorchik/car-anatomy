// The petrol cycle of src/combustion/ against measurements and against itself. Sources by their codes in
// docs/research/in-cylinder.md: MIT-9 is lecture 9 of MIT 2.61, Conway his Leeds thesis of 2013.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chamberOf, RAY_COUNT, RAYS, volumeAt, wallDistances, pistonTravel } from '../src/combustion/chamber.ts';
import { gasTorque, pistonForce, runCycle, type CycleRecord } from '../src/combustion/cycle.ts';
import type { Cylinder, Operating } from '../src/combustion/cylinder.ts';
import { burntMakeup, newTiedHeat, tiedHeat } from '../src/combustion/dissociation.ts';
import { flameHolding, flameOf, newFlame, raySolidAngle } from '../src/combustion/flame.ts';
import { burntGas, enthalpy, freshMixture, heatCapacity } from '../src/combustion/gas.ts';
import { findMbt, mbtSearch } from '../src/combustion/mbt.ts';
import { AJ133, AJ133_FIRED, FULL_THROTTLE, PART_THROTTLE, PETROL, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { liftShare, orificeFlow } from '../src/combustion/valve-flow.ts';
import { engineById } from '../src/data/engines.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { airPerCylinder, chargedWith, cylinderOf } from '../src/engine/cylinder-of.ts';
import { buildEngine, liftWindow } from '../src/engine/kinematics.ts';
import {
  CrankRpm, CubicMetres, Degrees, Kelvin, Metres, PA_PER_BAR, Pascals, SquareMetres,
} from '../src/shared/units.ts';
import { reachable, ROOT } from './import-graph.ts';

const bar = (p: Pascals): number => p / PA_PER_BAR;
const at = (speed: number, rest: Partial<Operating> = {}): Operating => ({ ...FULL_THROTTLE, speed: CrankRpm(speed), ...rest });
const work = (o: Operating): number => runCycle(SQUARE_HALF_LITRE, o).sums.netWork;
const squeezed = (compression: number): Cylinder => ({ ...SQUARE_HALF_LITRE, compression });

describe('the gas', () => {
  it('has the enthalpy its heat capacity adds up to', () => {
    for (const gas of [freshMixture(1 / 14.6), burntGas(1), burntGas(0.8), burntGas(1.4)]) {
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
      const volume = volumeAt(ch, Degrees(angle));
      wallDistances(ch, pistonTravel(ch, Degrees(angle)), walls);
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

  it('finds the radius that holds a volume', () => {
    const ch = chamberOf(SQUARE_HALF_LITRE);
    const volume = volumeAt(ch, Degrees(20));
    wallDistances(ch, pistonTravel(ch, Degrees(20)), walls);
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
      expect(volumeAt(ch, Degrees(180)) / volumeAt(ch, Degrees(0))).toBeCloseTo(compression, 9);
    }
  });
});

describe('the valves', () => {
  it('lift as the engine model draws them', () => {
    const v = SQUARE_HALF_LITRE.intake;
    for (let a = 0; a < 720; a += 7) expect(liftShare(v, Degrees(a))).toBeCloseTo(liftWindow(a, v.opens, v.closes), 12);
  });

  it('choke at the critical pressure ratio and stop at equal pressures', () => {
    const flow = (p1: number): number => orificeFlow(SquareMetres(1e-4), 1e5, 300, 287, 1.4, p1);
    // A·p/√(RT)·√γ·(2/(γ+1))^((γ+1)/(2(γ−1))), the textbook choked flow.
    expect(flow(0.3e5)).toBeCloseTo((1e-4 * 1e5 * 0.6847) / Math.sqrt(287 * 300), 5);
    expect(flow(0.5e5)).toBe(flow(0.1e5));
    expect(flow(1e5)).toBe(0);
  });

  it('let out as much as they let in once the cycle has settled', () => {
    for (const o of [at(3000), PART_THROTTLE, at(6000, { spark: Degrees(-35) })]) {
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
    for (const o of [at(1000, { spark: Degrees(-12) }), at(3000), at(6000, { spark: Degrees(-36) }), PART_THROTTLE, at(3000, { lambda: 0.8 }), at(3000, { lambda: 1.25 })]) {
      expect(Math.abs(runCycle(SQUARE_HALF_LITRE, { ...o, step: Degrees(step) }).sums.energyError)).toBeLessThan(share);
    }
    expect(Math.abs(runCycle(AJ133, { ...AJ133_FIRED, step: Degrees(step) }).sums.energyError)).toBeLessThan(share);
  });

  it('does not depend on the step', () => {
    const of = (step: number): CycleRecord => runCycle(SQUARE_HALF_LITRE, at(3000, { step: Degrees(step) }));
    const fine = of(0.1).sums;
    expect(of(1).sums.netWork / fine.netWork).toBeCloseTo(1, 2);
    expect(of(0.5).sums.peakPressure / fine.peakPressure).toBeCloseTo(1, 2);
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
        const gas = (1 - residual) * freshMixture(1 / PETROL.airPerFuel).r + residual * burntGas(1).r;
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
    for (const off of [-3, 3]) expect(work(at(speed, { spark: Degrees(spark + off) }))).toBeLessThan(record.sums.netWork * 1.0001);
  });

  it('6° late loses 0.5 to 2 % of the work, 16° late 6 to 11 % at 1500 rpm (MIT-9: about 1 and 9 %)', () => {
    const { spark, record } = findMbt(SQUARE_HALF_LITRE, at(1500));
    const loss = (late: number): number => 1 - work(at(1500, { spark: Degrees(spark + late) })) / record.sums.netWork;
    expect(loss(6)).toBeGreaterThan(0.005);
    expect(loss(6)).toBeLessThan(0.02);
    expect(loss(16)).toBeGreaterThan(0.06);
    expect(loss(16)).toBeLessThan(0.11);
  });

  it('cools the exhaust when it comes early and heats it when it comes late', () => {
    const heat = [-46, -34, -22, -10].map((spark) => runCycle(SQUARE_HALF_LITRE, at(3000, { spark: Degrees(spark) })).sums.exhaustTemperature);
    for (let i = 1; i < heat.length; i++) expect(heat[i]!).toBeGreaterThan(heat[i - 1]!);
  });

  it('moves the work smoothly, wherever it falls inside a step', () => {
    const w = Array.from({ length: 21 }, (_, i) => work(at(3000, { spark: Degrees(-24 + i / 10), step: Degrees(1) })));
    for (let i = 1; i < w.length; i++) expect(Math.abs(w[i]! / w[i - 1]! - 1)).toBeLessThan(6e-4);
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
    const far = findMbt(SQUARE_HALF_LITRE, at(3000, { spark: Degrees(0) }));
    expect(Math.abs(far.spark - next.value.spark)).toBeLessThan(1.5);
  });
});

describe('the mixture', () => {
  const lambdas = [0.8, 0.85, 0.9, 0.92, 0.94, 0.95, 0.96, 0.98, 1, 1.05, 1.1, 1.2];
  const best = (speed: number): CycleRecord[] => lambdas.map((lambda) => findMbt(SQUARE_HALF_LITRE, at(speed, { lambda })).record);

  it.each([3000, 6000])('makes the most torque at λ 0.85 to 0.95 at %s rpm: dissociation costs the most at λ = 1', (speed) => {
    const w: number[] = best(speed).map((r) => r.sums.netWork);
    const top = lambdas[w.indexOf(Math.max(...w))]!;
    expect(top).toBeGreaterThanOrEqual(0.85);
    expect(top).toBeLessThanOrEqual(0.95);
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
      expect((point.fuelKgs / (point.rpm / 120) / 4) * 14.7 * design.lambda / air).toBeCloseTo(1, 2);
      const o = chargedWith(cylinder, at(point.rpm, { lambda: design.lambda, spark: Degrees(-30), intakeTemperature: Kelvin(312) }), air);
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
