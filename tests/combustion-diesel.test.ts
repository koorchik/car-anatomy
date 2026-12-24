// The diesel cycle of src/combustion/ against the pressures and burn rates of Fiat's F1A in the thesis of Politecnico di
// Torino (Polito in docs/research/in-cylinder.md), and against itself.

import { describe, expect, it } from 'vitest';
import { runCycle, type CycleRecord } from '../src/combustion/cycle.ts';
import type { Cylinder, Injection, Operating } from '../src/combustion/cylinder.ts';
import {
  AFTER_PILOT_S, BURNING_S, coldStart, firstBurnRate, ignitionDelay, LEAST_AIR_K, LEAST_RPM, peakBurnRate, Spray, steepestRise, VAPORISING_S,
} from '../src/combustion/diesel.ts';
import { AIR, enthalpy } from '../src/combustion/gas.ts';
import { DIESEL, F1A, F1A_PLAIN, F1A_POINTS, F1A_UNSEEN, FULL_THROTTLE, PEAK_POINTS, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { CrankRpm, CrankDegrees, KelvinAbsolute, Kilograms, MetresPerS, Pascals } from '../src/shared/units.ts';

const plain = (rest: Partial<Operating> = {}): Operating => ({ ...F1A_PLAIN, ...rest });
const injected = (rest: Partial<Injection>): Operating => plain({ injection: { ...F1A_PLAIN.injection!, ...rest } });
const squeezed = (compression: number): Cylinder => ({ ...F1A, compression });
const COMPRESSIONS = [12, 13.5, 15, 16.5, 18, 19.5, 21];
/** Sample at an angle from firing TDC. */
const at = (r: CycleRecord, angle: number): number => ((Math.round(angle / r.step) % r.samples) + r.samples) % r.samples;

describe('against the F1A (Politecnico di Torino)', () => {
  it.each(F1A_POINTS)('burns and peaks as measured at $name', ({ burnRate, peakAngle, operating }) => {
    const r = runCycle(F1A, operating);
    expect(Math.abs(peakBurnRate(r).rate / burnRate - 1)).toBeLessThan(0.3);
    expect(Math.abs(r.sums.peakAngle - peakAngle)).toBeLessThan(1.5);
  });

  it.each(F1A_UNSEEN)('and at $name, which nothing was fitted to', ({ burnRate, peakAngle, operating }) => {
    const r = runCycle(F1A, operating);
    expect(Math.abs(peakBurnRate(r).rate / burnRate - 1)).toBeLessThan(0.3);
    expect(Math.abs(r.sums.peakAngle - peakAngle)).toBeLessThan(1.5);
  });
});

describe('against two more engines, which nothing was fitted to', () => {
  it.each(PEAK_POINTS)('peaks as high as measured: $name', ({ peakBar, half, cylinder, operating }) => {
    const { sums } = runCycle(cylinder, operating);
    expect(Math.abs(sums.peakPressure / 1e5 / peakBar - 1)).toBeLessThan(0.07);
    if (half !== null) expect(Math.abs(sums.ca50! - half)).toBeLessThan(1.5);
  });
});

describe('a chamber beside the cylinder', () => {
  // A boosted four of two litres, as in SAE 851213: 18.5 : 1 with the injector in the cylinder, 22 : 1 beside it, each with its start.
  const four: Cylinder = { ...F1A, bore: 0.0865 as Cylinder['bore'], stroke: 0.085 as Cylinder['stroke'], rod: 0.135 as Cylinder['rod'] };
  const run = (speed: number, lambda: number, divided: boolean, compression = divided ? 22 : 18.5, start = divided ? -15 : -6, fire = true): CycleRecord =>
    runCycle({ ...four, compression }, {
      ...F1A_PLAIN, speed: CrankRpm(speed), intakePressure: Pascals(1.7e5), exhaustPressure: Pascals(1.7e5), lambda, divided, fire,
      injection: { start: CrankDegrees(start), duration: CrankDegrees((28 * 1.5) / lambda) },
    });
  const SPEEDS = [2000, 3000, 4000];

  it('turns 10 to 15 % less of its fuel into work at a high load, as measured', () => {
    const kept = SPEEDS.map((n) => run(n, 1.6, true).sums.efficiency / run(n, 1.6, false).sums.efficiency);
    const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
    expect(mean).toBeGreaterThan(0.85);
    expect(mean).toBeLessThan(0.9);
    for (const k of kept) expect(k).toBeLessThan(0.95);
  });

  it('burns longer, starts softer and heats the walls more at equal settings', () => {
    for (const n of SPEEDS) {
      const [beside, direct] = [true, false].map((d) => run(n, 1.6, d, 20, -10)) as [CycleRecord, CycleRecord];
      expect(beside.sums.ca90! - beside.sums.ca10!, `${n}`).toBeGreaterThan(1.3 * (direct.sums.ca90! - direct.sums.ca10!));
      expect(firstBurnRate(beside), `${n}`).toBeLessThan(0.6 * firstBurnRate(direct));
      expect(beside.sums.peakPressure, `${n}`).toBeLessThan(direct.sums.peakPressure);
      const [turned, turnedDirect] = [true, false].map((d) => run(n, 1.6, d, 20, -10, false).sums.wallLoss as number) as [number, number];
      expect(turned / turnedDirect, `${n}`).toBeGreaterThan(1.2);
      expect(beside.sums.efficiency, `${n}`).toBeLessThan(direct.sums.efficiency);
    }
  });
});

describe('the ignition delay', () => {
  it('is Hardenberg and Hase, with the pressure inside the exponent', () => {
    // Worked by hand at 900 K, 50 bar, 6 m/s and cetane 51: E_A 8142.6 J/mol, exponent 0.6145 + 0.6970.
    expect(ignitionDelay(51, MetresPerS(6), KelvinAbsolute(900), Pascals(50e5))).toBeCloseTo(1.68 * Math.exp(0.6145 + 0.697), 2);
    expect(ignitionDelay(51, MetresPerS(6), KelvinAbsolute(900), Pascals(12e5))).toBe(Infinity);
  });

  it('runs out where the inverse delays along the record add up to one', () => {
    const r = runCycle(F1A, plain({ step: CrankDegrees(0.1) }));
    const speed = MetresPerS((2 * F1A.stroke * F1A_PLAIN.speed) / 60);
    let sum = 0;
    let angle: number = F1A_PLAIN.injection!.start;
    while (sum < 1) {
      const i = at(r, angle);
      sum += r.step / ignitionDelay(DIESEL.cetane, speed, KelvinAbsolute(r.freshTemperature[i]!), Pascals(r.pressure[i]!));
      angle += r.step;
    }
    expect(Math.abs(angle - r.diesel!.ignition!)).toBeLessThan(0.15);
  });

  it('falls from about 0.96 to 0.46 ms as compression goes from 12 to 21, and the first burning softens', () => {
    const records = COMPRESSIONS.map((c) => runCycle(squeezed(c), F1A_PLAIN));
    const delays: number[] = records.map((r) => r.diesel!.delay!);
    // Fuel waits less, so less of it has vaporised when it lights.
    const first = records.map(firstBurnRate);
    for (let i = 1; i < records.length; i++) {
      expect(delays[i]!).toBeLessThan(delays[i - 1]!);
      expect(first[i]!).toBeLessThan(first[i - 1]!);
    }
    expect(Math.abs(delays[0]! - 0.96)).toBeLessThan(0.06);
    expect(Math.abs(delays.at(-1)! - 0.46)).toBeLessThan(0.03);
  });

  it('shortens with a higher cetane number, and with boost', () => {
    const delay = (o: Operating): number => runCycle(F1A, o).diesel!.delay!;
    expect(delay(plain({ fuel: { ...DIESEL, cetane: 60 } }))).toBeLessThan(delay(plain()));
    expect(delay(plain({ intakePressure: Pascals(2e5), exhaustPressure: Pascals(2.2e5) }))).toBeLessThan(delay(plain()));
  });

  it('is refused for a cold start, with the reason, and never answered with a number', () => {
    const slow = plain({ speed: CrankRpm(LEAST_RPM - 1) });
    const cold = plain({ intakeTemperature: KelvinAbsolute(LEAST_AIR_K - 1) });
    const trapped = plain({ trapped: { pressure: Pascals(1e5), temperature: KelvinAbsolute(270), residual: 0 } });
    expect([slow, cold, trapped, plain({ speed: CrankRpm(NaN) }), plain()].map(coldStart)).toEqual(['slow', 'cold', 'cold', 'slow', null]);
    expect(() => runCycle(F1A, slow)).toThrow(/cold start.*499 rpm/);
    expect(() => runCycle(F1A, cold)).toThrow(/cold start.*280 K/);
    // At the edge there is an answer; a petrol engine and a diesel turned without fuel have no delay to refuse.
    expect(runCycle(F1A, plain({ speed: CrankRpm(LEAST_RPM), intakeTemperature: KelvinAbsolute(LEAST_AIR_K) })).diesel!.ignition).not.toBeNull();
    expect(runCycle(F1A, { ...slow, fire: false }).sums.heatReleased).toBe(0);
    expect(coldStart({ ...FULL_THROTTLE, speed: CrankRpm(300) })).toBeNull();
  });

  it('is not asked for without fuel: at λ = ∞ the engine is only turned, however slowly', () => {
    const cut = runCycle(F1A, plain({ lambda: Infinity, speed: CrankRpm(300) }));
    expect(cut.pressure).toEqual(runCycle(F1A, plain({ fire: false, speed: CrankRpm(300) })).pressure);
    expect(cut.burnt.every((x) => x === 0)).toBe(true);
    expect([cut.sums.fuel, cut.sums.burnt, cut.sums.efficiency, cut.diesel!.ignition]).toEqual([0, 0, 0, null]);
  });

  it('leaves the fuel unburnt where the air is never hot enough', () => {
    const r = runCycle(squeezed(16.3), injected({ start: CrankDegrees(70), duration: CrankDegrees(10) }));
    expect(r.diesel!.ignition).toBeNull();
    expect(r.diesel!.delay).toBeNull();
    expect(r.sums.burnt).toBe(0);
    expect(r.sums.ca50).toBeNull();
    expect(r.sums.netWork).toBeLessThan(0);
    expect(r.diesel!.vaporised[at(r, 120)]! / r.sums.fuel).toBeCloseTo(1, 3);
  });
});

describe('the fuel on its way', () => {
  it('passes two lags, the second only from the ignition on', () => {
    // The closed form against the same equations in tiny steps, with a shut injector, an ignition and an end inside steps.
    const perDegree = 1 / (6 * 2000);
    const spray = new Spray({ start: CrankDegrees(-10.3), duration: CrankDegrees(8.4) }, 51, MetresPerS(6), perDegree, CrankDegrees(-140));
    spray.refill(Kilograms(1));
    for (let phi = -20; phi < 30; phi++) spray.advance(phi, 1, KelvinAbsolute(900), Pascals(60e5));
    const lit = spray.ignition!;
    expect(lit - spray.start).toBeCloseTo(ignitionDelay(51, MetresPerS(6), KelvinAbsolute(900), Pascals(60e5)), 6);
    let liquid = 0;
    let vapour = 0;
    let burnt = 0;
    const d = 1e-3;
    for (let phi = -10.3; phi < 30; phi += d) {
      const h = d * perDegree;
      const evaporates = (liquid * h) / VAPORISING_S;
      const burns = phi >= lit ? (vapour * h) / BURNING_S : 0;
      liquid += (phi < -1.9 ? h / (8.4 * perDegree) : 0) - evaporates;
      vapour += evaporates - burns;
      burnt += burns;
    }
    expect(spray.injected).toBeCloseTo(1, 9);
    expect(spray.vaporised).toBeCloseTo(1 - liquid, 3);
    expect(spray.burnt).toBeCloseTo(burnt, 3);
  });

  it('is on the record: injected before vaporised before burnt, nothing burnt before the ignition', () => {
    for (const o of [plain(), F1A_POINTS[0]!.operating]) {
      const r = runCycle(F1A, o);
      const { injected: i, vaporised: v, burnt: b, ignition } = r.diesel!;
      const first = o.injection!.pilot?.start ?? o.injection!.start;
      let last = [0, 0, 0];
      for (let angle = -140; angle <= 130; angle += r.step) {
        const k = at(r, angle);
        const now = [i[k]!, v[k]!, b[k]!];
        expect(now[0]!).toBeGreaterThanOrEqual(now[1]! - 1e-12);
        expect(now[1]!).toBeGreaterThanOrEqual(now[2]! - 1e-12);
        now.forEach((x, j) => expect(x).toBeGreaterThanOrEqual(last[j]! - 1e-15));
        if (angle <= first) expect(now[0]).toBe(0);
        if (angle <= ignition!) expect(now[2]).toBe(0);
        expect(r.burnt[k]).toBeCloseTo(b[k]! / r.sums.fuel, 12);
        last = now;
      }
      expect(b[at(r, ignition! + 2 * r.step)]).toBeGreaterThan(0);
      expect(last[0]! / r.sums.fuel).toBeCloseTo(1, 9);
      // While the valves are open it keeps the last value, and the next cycle starts with none.
      expect(b[at(r, 300)]! / r.sums.fuel).toBeGreaterThan(0.999);
      expect(b[at(r, o.injection!.start - 100)]).toBe(0);
      for (const a of [r.pressure, r.volume, r.freshTemperature, r.burntTemperature, r.burnt, r.mass, r.fresh, r.flameRadius, r.intakeFlow, r.exhaustFlow, i, v, b]) {
        expect(a.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it('burns the main injection 0.2 ms after its start once a pilot has lit, and rises softer for it', () => {
    const main = { start: CrankDegrees(-6) };
    const alone = runCycle(F1A, injected(main));
    const r = runCycle(F1A, injected({ ...main, pilot: { start: CrankDegrees(-18), duration: CrankDegrees(1.5), share: 0.05 } }));
    expect(r.diesel!.ignition!).toBeLessThan(-6);
    expect((r.diesel!.mainIgnition! + 6) / (6 * F1A_PLAIN.speed)).toBeCloseTo(AFTER_PILOT_S, 9);
    expect(alone.diesel!.mainIgnition).toBe(alone.diesel!.ignition);
    expect(alone.diesel!.delay!).toBeGreaterThan(0.4);
    expect(steepestRise(r)).toBeLessThan(0.8 * steepestRise(alone));
    // A main injection the exhaust valve comes before has lit nowhere, though its pilot has.
    const late = runCycle(F1A, injected({ start: CrankDegrees(140), pilot: { start: CrankDegrees(-10), duration: CrankDegrees(2), share: 0.5 } }));
    expect(late.diesel!.ignition).not.toBeNull();
    expect(late.diesel!.mainIgnition).toBeNull();
    expect(late.sums.burnt).toBeCloseTo(0.5, 6);
    // A pilot without fuel is no pilot.
    const none = runCycle(F1A, injected({ ...main, pilot: { start: CrankDegrees(-18), duration: CrankDegrees(1.5), share: 0 } }));
    expect(none.pressure).toEqual(alone.pressure);
  });
});

describe('the amount of fuel', () => {
  it('burns completely from λ 1.45 to 5, with a colder exhaust each time', () => {
    // The injector meters by its time: less fuel, a shorter injection.
    for (const duration of [(l: number) => 30 / l, () => 20]) {
      let last = Infinity;
      for (const lambda of [1.45, 2, 3, 4, 5]) {
        const { sums } = runCycle(F1A, { ...injected({ duration: CrankDegrees(duration(lambda)) }), lambda });
        expect(sums.burnt, `λ ${lambda}`).toBeGreaterThan(0.999);
        expect(sums.air / (sums.fuel * DIESEL.airPerFuel)).toBeCloseTo(lambda, 9);
        expect(sums.exhaustTemperature).toBeLessThan(last);
        last = sums.exhaustTemperature;
      }
    }
  });

  it('is not all burnt under the smoke limit: there the spray no longer finds the air that is left', () => {
    const per = (lambda: number): number => {
      const s = runCycle(F1A, plain({ lambda })).sums;
      return s.heatReleased / s.fuel;
    };
    // 1.4 % of the heat is in the carbon monoxide alone at λ 1.17 (Heywood, figure 4-22), and more at λ 1.
    expect(per(1.17) / per(1.6)).toBeLessThan(0.99);
    expect(per(1.17) / per(1.6)).toBeGreaterThan(0.94);
    expect(per(1.02)).toBeLessThan(per(1.17));
    expect(per(1.45) / per(2)).toBeGreaterThan(0.99);
  });

  it('changes the work, hardly the air: there is no throttle', () => {
    const [rich, lean] = [1.5, 3].map((lambda) => runCycle(F1A, plain({ lambda })).sums);
    expect(lean!.netWork / rich!.netWork).toBeGreaterThan(0.4);
    expect(lean!.netWork / rich!.netWork).toBeLessThan(0.6);
    expect(lean!.air / rich!.air).toBeCloseTo(1, 1);
  });

  it('keeps the books of mass: what leaves is the air and its fuel', () => {
    for (const lambda of [1.1, 1.5, 4]) {
      const r = runCycle(F1A, plain({ lambda }));
      let net = 0;
      for (let i = 0; i < r.samples; i++) net += r.exhaustFlow[i]! - r.intakeFlow[i]!;
      const kg = (net * r.step) / (6 * r.operating.speed);
      expect(Math.abs(kg - r.sums.fuel) / r.sums.charge, `λ ${lambda}`).toBeLessThan(2e-3);
      // At the end of the fire the gas is the charge and the fuel, a tenth of a percent of rounding apart.
      expect(r.mass[at(r, 130)]! / (r.sums.charge + r.sums.fuel)).toBeCloseTo(1, 3);
    }
  });
});

describe('the zones it shares with petrol', () => {
  const points: [string, Cylinder, Operating][] = [
    ['without a pilot', F1A, plain()],
    ['at compression 12', squeezed(12), plain()],
    ['at compression 21', squeezed(21), plain()],
    ['at λ 5', F1A, plain({ lambda: 5 })],
    ...[...F1A_POINTS, ...F1A_UNSEEN].map(({ name, operating }): [string, Cylinder, Operating] => [`at ${name}`, F1A, operating]),
  ];
  it.each(points)('close the first law within 1 %% at 1° and half that at 0.5° %s, wherever the ignition falls in a step', (_, c, o) => {
    for (const [step, most] of [[1, 0.01], [0.5, 0.005]] as const) {
      for (let i = 0; i < 8; i++) {
        const start = CrankDegrees(o.injection!.start + i * 0.17);
        const { sums } = runCycle(c, { ...o, step: CrankDegrees(step), injection: { ...o.injection!, start } });
        expect(Math.abs(sums.energyError), `from ${start}°, step ${step}°`).toBeLessThan(most);
      }
    }
  });

  it('do not depend on the step', () => {
    for (const o of [plain(), F1A_POINTS[1]!.operating]) {
      const fine = runCycle(F1A, { ...o, step: CrankDegrees(0.1) });
      for (const step of [1, 0.5]) {
        const { sums, diesel } = runCycle(F1A, { ...o, step: CrankDegrees(step) });
        expect(sums.netWork / fine.sums.netWork).toBeCloseTo(1, 2);
        expect(Math.abs(sums.peakPressure / fine.sums.peakPressure - 1)).toBeLessThan(0.01);
        expect(Math.abs(sums.ca50! - fine.sums.ca50!)).toBeLessThan(0.1);
        expect(Math.abs(diesel!.ignition! - fine.diesel!.ignition!)).toBeLessThan(0.05);
      }
    }
  });

  it('compress air with the enthalpy of its table', () => {
    // h(T) − h(298 K), kJ/kg, from the air tables of Keenan and Kaye.
    for (const [t, h] of [[500, 204.8], [700, 415.1], [900, 634.8], [1100, 862.9]] as const) {
      expect(Math.abs(enthalpy(AIR, t) / (1000 * h) - 1), `${t} K`).toBeLessThan(0.015);
    }
  });

  it('hand one record from a petrol cycle to a diesel and back without a trace', () => {
    const petrol = runCycle(SQUARE_HALF_LITRE, FULL_THROTTLE);
    const diesel = runCycle(F1A, plain());
    expect(petrol.diesel).toBeNull();
    const shared = runCycle(F1A, plain(), runCycle(SQUARE_HALF_LITRE, FULL_THROTTLE));
    expect(shared).toEqual(diesel);
    // Turned without fuel, it keeps no fuel of the cycle before.
    expect(runCycle(F1A, plain({ fire: false }), shared).diesel).toEqual(runCycle(F1A, plain({ fire: false })).diesel);
    expect(runCycle(SQUARE_HALF_LITRE, FULL_THROTTLE, shared)).toEqual(petrol);
  });

  it('ask for a fuel that can light by itself', () => {
    expect(() => runCycle(F1A, plain({ fuel: FULL_THROTTLE.fuel }))).toThrow(/cetane/);
  });

  it('compute a cycle in under 6 ms of processor time at 0.5°', () => {
    const each = (): number => {
      const start = process.cpuUsage().user;
      let cycles = 0;
      for (let i = 0; i < 25; i++) cycles += runCycle(F1A, plain({ speed: CrankRpm(1500 + 100 * i) })).sums.cycles;
      return (process.cpuUsage().user - start) / 1000 / cycles;
    };
    // The best of three: the first one compiles.
    expect(Math.min(each(), each(), each())).toBeLessThan(6 * (process.env.CI ? 3 : 1));
  });
});
