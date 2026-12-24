import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { CATALOGUE, ENGINES } from '../src/data/engines.ts';
import { catalogueDesign } from '../src/designer/catalogue.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design, type DesignPatch } from '../src/designer/design.ts';
import { diagnose } from '../src/designer/diagnostics.ts';
import { FUELS } from '../src/designer/fuels.ts';
import { CRUISE_KW, PISTON_SPEED_LIMIT, brakeEfficiency, chargerEfficiency, compressorOutletK, coolerEffectiveness, dieselHaste, evaluate, smokeLambda, turbineInletPressure } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { assessReliability } from '../src/designer/reliability.ts';
import { GramsPerKwh, KelvinAbsolute, MegajoulesPerKg, MetresPerS, Pascals, Radians } from '../src/shared/units.ts';
import { roadLoadCoeffs, roadLoadN } from '../src/vehicle/road-load.ts';
import { REAL_FIGURES } from './real-engines.ts';

const REAL = REAL_FIGURES;

const designOf = (id: string): Design => designFromSpec(ENGINES.find((e) => e.id === id)!);

describe('the model lands near real engines with one set of constants', () => {
  it.each(Object.entries(REAL))('%s', (id, real) => {
    const perf = evaluate(designOf(id));
    expect(perf.peakPower.powerHp / real.hp).toBeGreaterThan(0.68);
    expect(perf.peakPower.powerHp / real.hp).toBeLessThan(1.32);
    expect(perf.peakTorque.torqueNm / real.nm).toBeGreaterThan(0.68);
    expect(perf.peakTorque.torqueNm / real.nm).toBeLessThan(1.32);
  });

  it('has no large bias across the catalogue', () => {
    const ratios = Object.entries(REAL).map(([id, real]) => evaluate(designOf(id)).peakPower.powerHp / real.hp);
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    expect(mean).toBeGreaterThan(0.9);
    expect(mean).toBeLessThan(1.1);
  });

  it('gives best specific consumption in a realistic range', () => {
    const petrol = evaluate(designOf('v8-cross')).bestBsfc.bsfc;
    const diesel = evaluate(designOf('i4d')).bestBsfc.bsfc;
    expect(petrol).toBeGreaterThan(230);
    expect(petrol).toBeLessThan(330);
    expect(diesel).toBeGreaterThan(190);
    expect(diesel).toBeLessThan(260);
    expect(diesel).toBeLessThan(petrol);
  });

  it('brake efficiency matches the energy balance and stays physical', () => {
    for (const id of Object.keys(REAL)) {
      const perf = evaluate(designOf(id));
      const fuel = FUELS[designOf(id).fuel];
      const best = brakeEfficiency(perf.bestBsfc.bsfc, fuel.lhv);
      expect(best).toBeGreaterThan(0.15);
      expect(best).toBeLessThan(0.5);
      expect(brakeEfficiency(perf.peakPower.bsfc, fuel.lhv)).toBeCloseTo(perf.peakPower.energy.brake, 2);
    }
    expect(brakeEfficiency(GramsPerKwh(250), MegajoulesPerKg(43))).toBeCloseTo(0.335, 2);
  });

  it('gives a cruise fuel burn in a realistic range', () => {
    const lh = (id: string): number => evaluate(designOf(id)).cruise.fuelLh;
    // At 100 km/h a two-litre car takes 6-8 litres and a diesel one 4.5-6.
    expect(lh('i4')).toBeGreaterThan(5.5);
    expect(lh('i4')).toBeLessThan(8.5);
    expect(lh('i4d')).toBeGreaterThan(4);
    expect(lh('i4d')).toBeLessThan(6);
    expect(lh('i4d')).toBeLessThan(lh('i4'));
    expect(lh('v8-cross')).toBeGreaterThan(lh('i4'));
  });
});

const base = (over: DesignPatch = {}): Design => resolveDesign({ ...DEFAULT_DESIGN, throws: [], ...over });
const peak = (over: DesignPatch = {}) => evaluate(base(over)).peakPower;
const near = <P extends { rpm: number }>(points: P[], rpm: number): P => points.reduce((a, b) => (Math.abs(b.rpm - rpm) < Math.abs(a.rpm - rpm) ? b : a));

describe('each choice pushes the result the way engineering says it should', () => {
  it('more displacement, more torque', () => {
    expect(evaluate(base({ bore: 96 })).peakTorque.torqueNm).toBeGreaterThan(evaluate(base({ bore: 80 })).peakTorque.torqueNm * 1.2);
  });

  it('higher compression gives more torque and better consumption, until knock', () => {
    const low = evaluate(base({ compression: 8, fuel: 'race' }));
    const mid = evaluate(base({ compression: 11, fuel: 'race' }));
    expect(mid.peakTorque.torqueNm).toBeGreaterThan(low.peakTorque.torqueNm);
    expect(mid.bestBsfc.bsfc).toBeLessThan(low.bestBsfc.bsfc);
  });

  it('too much compression on poor fuel retards ignition and costs torque', () => {
    const fine = evaluate(base({ compression: 10, fuel: 'ai92' }));
    const hot = evaluate(base({ compression: 15, fuel: 'ai92' }));
    expect(Math.max(...hot.points.map((p) => p.knockRetard))).toBeGreaterThan(Math.max(...fine.points.map((p) => p.knockRetard)));
  });

  it('better fuel removes knock', () => {
    const over: DesignPatch = { compression: 12.5, charger: 'turbo', boostBar: 1, turboSizeHp: 300 };
    const worst = (d: Design) => Math.max(...evaluate(d).points.map((p) => p.knockRetard));
    expect(worst(base({ ...over, fuel: 'e85' }))).toBeLessThan(worst(base({ ...over, fuel: 'ai92' })));
  });

  it('boost raises power, and more boost raises it further', () => {
    const na = peak().powerKw;
    const small = peak({ charger: 'turbo', boostBar: 0.5, turboSizeHp: 350 }).powerKw;
    const big = peak({ charger: 'turbo', boostBar: 1.2, turboSizeHp: 450, fuel: 'ai98', compression: 8.5 }).powerKw;
    expect(small).toBeGreaterThan(na * 1.2);
    expect(big).toBeGreaterThan(small);
  });

  it('a small turbo spools early, a big one late but makes more on top', () => {
    const small = evaluate(base({ charger: 'turbo', boostBar: 1.2, turboSizeHp: 180, compression: 9, fuel: 'ai98' }));
    const large = evaluate(base({ charger: 'turbo', boostBar: 1.2, turboSizeHp: 700, compression: 9, fuel: 'ai98' }));
    const spool = (p: typeof small): number => p.points.find((x) => x.boostBar > 0.9)?.rpm ?? Infinity;
    expect(spool(small)).toBeLessThan(spool(large));
    const backAtLimit = (p: typeof small): number => p.points[p.points.length - 1]!.backpressureBar;
    expect(backAtLimit(small)).toBeGreaterThan(backAtLimit(large));
  });

  it('a supercharger gives boost down low but takes power from the crank', () => {
    const turbo = evaluate(base({ charger: 'turbo', boostBar: 0.8, turboSizeHp: 300, compression: 9 }));
    const roots = evaluate(base({ charger: 'roots', boostBar: 0.8, compression: 9 }));
    const at = (p: typeof turbo, rpm: number) => p.points.reduce((a, b) => (Math.abs(b.rpm - rpm) < Math.abs(a.rpm - rpm) ? b : a));
    expect(at(roots, 1800).boostBar).toBeGreaterThan(at(turbo, 1800).boostBar);
  });

  it('an intercooler adds power', () => {
    const over: DesignPatch = { charger: 'turbo', boostBar: 1, turboSizeHp: 300, compression: 8.5, fuel: 'ai98' };
    expect(peak({ ...over, intercooler: 0.85 }).powerKw).toBeGreaterThan(peak({ ...over, intercooler: 0 }).powerKw);
  });

  it('small valves choke the top end', () => {
    const big = evaluate(base({ rpmLimit: 8500, springForce: 1400 }));
    const tiny = evaluate(base({ rpmLimit: 8500, springForce: 1400, intakeValve: 22, exhaustValve: 20, lift: 6 }));
    expect(tiny.peakPower.rpm).toBeLessThan(big.peakPower.rpm);
    expect(tiny.peakPower.powerKw).toBeLessThan(big.peakPower.powerKw * 0.85);
    expect(tiny.peakPower.machIndex).toBeGreaterThan(big.peakPower.machIndex);
  });

  it('a long cam moves torque up the rev range and costs bottom end', () => {
    const mild = evaluate(base({ intakeDuration: 225, exhaustDuration: 225, rpmLimit: 8000, springForce: 1200 }));
    const wild = evaluate(base({ intakeDuration: 300, exhaustDuration: 300, rpmLimit: 8000, springForce: 1200, compression: 9 }));
    expect(wild.peakTorque.rpm).toBeGreaterThan(mild.peakTorque.rpm);
    expect(wild.points[3]!.torqueNm).toBeLessThan(mild.points[3]!.torqueNm);
  });

  it('runner length moves the intake tune: shorter means higher rpm', () => {
    expect(evaluate(base({ runnerLength: 180 })).intakeTuneRpm).toBeGreaterThan(evaluate(base({ runnerLength: 500 })).intakeTuneRpm);
  });

  it('header length moves the exhaust tune as in Bell: 53 in tunes near 4200 rpm at 82 deg EVO', () => {
    const d = base({ headerLength: 1346 });
    const events = evaluate(d).events;
    const ed = 180 + events.evoBbdc;
    expect(evaluate(d).exhaustTuneRpm).toBeCloseTo((850 * ed) / (1346 / 25.4 + 3), 3);
  });

  it('a road muffler on a thin pipe costs power, an open pipe frees it', () => {
    const tight = peak({ muffler: 'road', pipeDia: 35 }).powerKw;
    const free = peak({ muffler: 'open', pipeDia: 75, catalyst: false }).powerKw;
    expect(free).toBeGreaterThan(tight * 1.1);
  });

  it('power peaks rich of stoichiometric and consumption is best slightly lean', () => {
    const power = (lambda: number) => peak({ lambda }).powerKw;
    expect(power(0.88)).toBeGreaterThan(power(1.1));
    const bsfc = (lambda: number) => evaluate(base({ lambda, compression: 10 })).bestBsfc.bsfc;
    expect(bsfc(1.05)).toBeLessThan(bsfc(0.8));
  });

  it('wrong ignition timing costs power both ways', () => {
    const best = peak({ fuel: 'race', compression: 9.5 }).powerKw;
    expect(peak({ fuel: 'race', compression: 9.5, ignitionOffset: -20 }).powerKw).toBeLessThan(best * 0.95);
    expect(peak({ fuel: 'race', compression: 9.5, ignitionOffset: 15 }).powerKw).toBeLessThan(best);
  });

  it('a heavier flywheel slows the revs', () => {
    expect(evaluate(base({ flywheelKg: 30 })).revTimeS).toBeGreaterThan(evaluate(base({ flywheelKg: 3 })).revTimeS * 1.3);
  });

  it('methanol burns far more fuel per horsepower', () => {
    const e = base({ fuel: 'methanol', compression: 12, lambda: 0.88 });
    expect(evaluate(e).bestBsfc.bsfc).toBeGreaterThan(evaluate(base({ fuel: 'ai98', lambda: 0.88 })).bestBsfc.bsfc * 1.7);
  });
});

const has = (over: DesignPatch, id: string): boolean => {
  const d = base(over);
  return diagnose(d, evaluate(d)).some((x) => x.id === id);
};

describe('the intercooler', () => {
  it('an intercooler takes more of the heat at less flow, and what the design says at full flow', () => {
    for (const rated of [0.5, 0.7, 0.9]) {
      expect(coolerEffectiveness(rated, 1)).toBeCloseTo(rated, 12);
      const shares = [1, 0.7, 0.4, 0.2].map((flow) => coolerEffectiveness(rated, flow));
      for (let i = 1; i < shares.length; i++) expect(shares[i]!).toBeGreaterThan(shares[i - 1]!);
      expect(shares.at(-1)!).toBeLessThan(1);
      // Never more than a cold side that does not follow the engine would give: NTU as 1/flow.
      for (const flow of [0.2, 0.4, 0.7]) expect(coolerEffectiveness(rated, flow)).toBeLessThan(1 - (1 - rated) ** (1 / flow));
    }
    expect(coolerEffectiveness(0, 0.5)).toBe(0);
  });
});

describe('limits are explained, not hidden', () => {
  it('reports rod failure when over-revved', () => {
    expect(has({ rpmLimit: 21000, stroke: 110, rodLength: 200 }, 'rod-failure')).toBe(true);
    expect(has({ rpmLimit: 6500 }, 'rod-failure')).toBe(false);
  });

  it('titanium rods and a shorter stroke raise the failure speed', () => {
    const steel = evaluate(base());
    expect(evaluate(base({ rodMaterial: 'titanium' })).failureRpm).toBeGreaterThan(steel.failureRpm);
    expect(evaluate(base({ stroke: 60 })).failureRpm).toBeGreaterThan(steel.failureRpm);
  });

  it('an ordinary cast-piston engine gives up not far above its red line, by the weakest of rod and piston', () => {
    const d = base();
    const perf = evaluate(d);
    expect(perf.failureRpm / d.rpmLimit).toBeGreaterThan(1.15);
    // No road engine survives the 34 m/s it used to be given; Formula 1 V8s ran at about 24.
    expect((2 * d.stroke * perf.failureRpm) / 60000).toBeLessThanOrEqual(PISTON_SPEED_LIMIT);
    expect(perf.failureRpm).toBeLessThan(10500);
    expect(perf.failureRpm).toBeLessThan(evaluate(base({ pistonMaterial: 'forged' })).rodFailureRpm);
    expect(perf.floatRpm / d.rpmLimit).toBeLessThan(1.5);
    // Strong rods in a long stroke: the piston goes first, and the page says that speed, not the rod's.
    const long = evaluate(base({ stroke: 110, rodLength: 190, pistonMaterial: 'forged', rodMaterial: 'titanium' }));
    expect(long.failureRpm).toBeCloseTo((PISTON_SPEED_LIMIT * 30000) / 110, 0);
    expect(long.failureRpm).toBeLessThan(long.rodFailureRpm);
  });

  it('every engine page has valves that follow the cam to its limit, with springs no stiffer than that needs', () => {
    for (const e of CATALOGUE) {
      const d = catalogueDesign(e);
      const perf = evaluate(d);
      if (!Number.isFinite(perf.floatRpm)) continue;
      expect(perf.floatRpm / d.rpmLimit, e.id).toBeGreaterThan(1.1);
      // Slow old engines carry springs far beyond their speed; the fast ones have no room for it.
      if (d.rpmLimit > 6500) expect(perf.floatRpm / d.rpmLimit, e.id).toBeLessThan(1.55);
      expect(perf.failureRpm / d.rpmLimit, e.id).toBeGreaterThan(1.05);
    }
  });

  it('reports valve float with soft springs and drops the torque past it', () => {
    const d = base({ springForce: 220, rpmLimit: 9000, lift: 12 });
    const perf = evaluate(d);
    expect(has({ springForce: 220, rpmLimit: 9000, lift: 12 }, 'valve-float')).toBe(true);
    expect(perf.floatRpm).toBeLessThan(9000);
    expect(perf.points[perf.points.length - 1]!.torqueNm).toBeLessThan(perf.peakTorque.torqueNm * 0.3);
  });

  it('reports a valve hitting the piston with a wild cam on high compression, not with a mild one', () => {
    const wild: DesignPatch = { compression: 14, intakeDuration: 330, exhaustDuration: 330, lobeSeparation: 98, lift: 15, intakeValve: 36 };
    expect(has(wild, 'valve-hit')).toBe(true);
    expect(has({}, 'valve-hit')).toBe(false);
  });

  it('a diesel below self-ignition compression does not start', () => {
    const d = base({ fuel: 'diesel', lambda: 1.5, compression: 9 });
    expect(evaluate(d).catches).toBe(false);
    expect(has({ fuel: 'diesel', lambda: 1.5, compression: 9 }, 'no-ignition')).toBe(true);
    expect(evaluate(base({ fuel: 'diesel', lambda: 1.5, compression: 18 })).catches).toBe(true);
  });

  it('reports hard knock on a boosted high-compression engine with poor fuel', () => {
    expect(has({ charger: 'turbo', boostBar: 2.5, turboSizeHp: 300, compression: 13, fuel: 'ai92', intercooler: 0 }, 'knock')).toBe(true);
    expect(has({ compression: 9.5, fuel: 'ai95' }, 'knock')).toBe(false);
  });

  it('reports destructive cylinder pressure on extreme boost, not on factory engines', () => {
    // Little compression, so that the boost may fill the cylinder and methanol still burns at its best timing: held back for
    // knock, a burn never reaches such a pressure.
    expect(has({ charger: 'twinturbo', boostBar: 4, turboSizeHp: 320, pipeDia: 100, compression: 8, fuel: 'methanol', directInjection: true, lambda: 0.85, intercooler: 0.9 }, 'cylinder-pressure')).toBe(true);
    for (const id of Object.keys(REAL)) {
      const d = designOf(id);
      expect(diagnose(d, evaluate(d)).some((x) => x.id === 'cylinder-pressure')).toBe(false);
    }
  });

  it('a small turbo engine can use boost to cruise', () => {
    const d = base({ cylinders: 3, bore: 74, stroke: 77, charger: 'turbo', boostBar: 1, turboSizeHp: 150, compression: 9.5 });
    expect(evaluate(d).cruise.reachable).toBe(true);
    const na = base({ cylinders: 2, bore: 60, stroke: 60, rpmLimit: 6000 });
    expect(evaluate(na).cruise.reachable).toBe(false);
  });

  it('an engine that cannot make the cruise power is not said to cruise, and least of all cheaply', () => {
    const diesel = { fuel: 'diesel', charger: 'turbo', boostBar: 1.3, compression: 16.5, lambda: 1.35, rpmLimit: 4800 } as const;
    // Tiny valves: it peaks near 1600 rpm with less power than the cruise takes, and has none left where the search ends.
    const strangled = evaluate(base({ ...diesel, intakeValve: 12.5 }));
    expect(strangled.peakPower.powerKw).toBeLessThan(1.05 * CRUISE_KW);
    expect(strangled.cruise.reachable).toBe(false);
    expect(strangled.cruise.rpm).toBe(2500);
    // Whatever cruises delivers the power: what it burns an hour, over what a kilowatt hour takes.
    const DIESEL_KG_PER_L = 0.84;
    for (const intakeValve of [13, 14, 16, 20, 28]) {
      const { cruise } = evaluate(base({ ...diesel, intakeValve }));
      if (cruise.reachable) expect((cruise.fuelLh * DIESEL_KG_PER_L * 1000) / cruise.bsfc, `${intakeValve} mm`).toBeCloseTo(CRUISE_KW, 1);
    }
  });

  it('the cruise is what an ordinary car needs, at the speed the engine makes it', () => {
    // Engine power at a steady 100 km/h by the road load of the site's own cars: the middle of them is the figure used here.
    const needs = Object.values(CARS).filter((c) => roadLoadCoeffs(c)).map((c) => (roadLoadN(roadLoadCoeffs(c)!, MetresPerS(100 / 3.6), Radians(0)) * (100 / 3.6)) / 1000 / 0.92).sort((a, b) => a - b);
    expect(needs.length).toBeGreaterThan(5);
    expect(needs[Math.floor(needs.length / 2)]! / CRUISE_KW).toBeGreaterThan(0.75);
    expect(needs[Math.floor(needs.length / 2)]! / CRUISE_KW).toBeLessThan(1.33);
    // Real engines hold it, small ones at higher revs; only those of cars and bikes that barely reach 100 km/h do not.
    const weak: string[] = [];
    for (const e of CATALOGUE) for (const v of [undefined, ...(ENGINE_VARIANTS[e.id]?.variants ?? [])]) if (!evaluate(catalogueDesign(e, v)).cruise.reachable) weak.push(v ? v.id : e.id);
    expect(weak.sort()).toEqual(['fiat-126-594', 'fiat-500-f', 'honda-cg125', 'tatra-11']);
    const small = evaluate(base({ cylinders: 2, bore: 80, stroke: 70, rpmLimit: 8000 })).cruise;
    expect(small.reachable).toBe(true);
    expect(small.rpm).toBeGreaterThan(2500);
    expect(evaluate(base()).cruise.rpm).toBe(2500);
  });

  it('turbo engines pull where their makers say, not hundreds of rpm later', () => {
    // Share of the peak torque at the speed the maker gives for it, over every turbo engine with a published figure.
    const shares: number[] = [];
    for (const e of CATALOGUE) {
      for (const v of ENGINE_VARIANTS[e.id]?.variants ?? []) {
        const d = catalogueDesign(e, v);
        if (d.charger !== 'turbo' || !v.torqueRpm) continue;
        const perf = evaluate(d);
        shares.push(near(perf.points, v.torqueRpm).torqueNm / perf.peakTorque.torqueNm);
      }
    }
    expect(shares.length).toBeGreaterThan(15);
    expect(shares.reduce((a, b) => a + b, 0) / shares.length).toBeGreaterThan(0.93);
    expect(shares.filter((x) => x < 0.9).length).toBeLessThanOrEqual(3);
    expect(Math.min(...shares)).toBeGreaterThan(0.75);
  });

  it('names the blower when the pressure is beyond it', () => {
    const methanol: DesignPatch = { fuel: 'methanol', lambda: 0.85, compression: 9, intercooler: 0.8 };
    expect(has({ ...methanol, charger: 'roots', boostBar: 3 }, 'blower-ratio')).toBe(true);
    expect(has({ charger: 'roots', boostBar: 0.6 }, 'blower-ratio')).toBe(false);
    // Three bars from a Roots cost far more than from a wheel, and one wheel at five times the pressure is past its limit.
    const hp = (over: DesignPatch) => evaluate(base({ ...methanol, ...over })).peakPower.powerHp;
    expect(hp({ charger: 'roots', boostBar: 3 })).toBeLessThan(0.93 * hp({ charger: 'centrifugal', boostBar: 3 }));
    const wheel = base({ ...methanol, charger: 'centrifugal', boostBar: 4 });
    expect(assessReliability(wheel, evaluate(wheel)).items.find((i) => i.id === 'turbo')!.load).toBeGreaterThan(1);
  });

  it('reports smoke on a rich diesel', () => {
    expect(has({ fuel: 'diesel', compression: 18, lambda: 1 }, 'smoke')).toBe(true);
  });

  it('reports a badly undersized turbo', () => {
    expect(has({ charger: 'turbo', boostBar: 1.5, turboSizeHp: 60, compression: 8.5, bore: 100, stroke: 100, fuel: 'ai98' }, 'turbo-small')).toBe(true);
  });

  it('praises a balanced inline six and warns about a flat-crank single-bank shake', () => {
    expect(has({ cylinders: 6 }, 'balanced')).toBe(true);
    expect(has({ cylinders: 2, crankPreset: 'flat' }, 'balanced')).toBe(false);
  });
});

describe('the model never produces nonsense', () => {
  const finite = (d: Design): void => {
    const perf = evaluate(d);
    for (const p of perf.points) {
      for (const v of [p.torqueNm, p.powerKw, p.boostBar, p.backpressureBar, p.egtC, p.peakPressureBar, p.fillRatio]) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
    expect(Number.isFinite(perf.revTimeS)).toBe(true);
    expect(Number.isFinite(perf.massKg)).toBe(true);
    expect(perf.idleRpm).toBeGreaterThan(0);
    expect(perf.topRpm).toBeGreaterThan(perf.idleRpm);
    expect(perf.torqueTable).toHaveLength(25);
  };

  it('stays finite at the corners of the parameter space', () => {
    for (const over of [
      { bore: 30, stroke: 280, rpmLimit: 1500 },
      { bore: 220, stroke: 20, rpmLimit: 22000 },
      { bore: 220, stroke: 280, cylinders: 12, charger: 'quadturbo', boostBar: 4, turboSizeHp: 40 },
      { bore: 30, stroke: 20, cylinders: 1, compression: 4, rpmLimit: 22000 },
      { compression: 26, lambda: 0.65, ignitionOffset: 15, fuel: 'ai92' },
      { fuel: 'diesel', compression: 4, lambda: 3 },
      { layout: 'rotary', cylinders: 4, rotorR: 160, rotorE: 16, rotorWidth: 130, rpmLimit: 22000 },
      { layout: 'rotary', cylinders: 1, rotorR: 60, rotorE: 6, rotorWidth: 30, charger: 'roots', boostBar: 4 },
      { pipeDia: 25, headerDia: 15, muffler: 'road', runnerDia: 14, runnerLength: 900, intakeValve: 12, exhaustValve: 10, lift: 3 },
    ] as Array<DesignPatch>) {
      finite(base(over));
    }
  });

  it('computes fast enough to follow a slider', () => {
    const d = base({ cylinders: 12, layout: 'vee', charger: 'quadturbo' });
    const start = performance.now();
    for (let i = 0; i < 20; i++) evaluate(d);
    expect((performance.now() - start) / 20).toBeLessThan(15);
  });
});

describe('defects found by review stay fixed', () => {
  const turbo: DesignPatch = { charger: 'turbo', boostBar: 1, compression: 9.5, fuel: 'ai98', directInjection: true, springForce: 1500 };

  it('the boost loop settles: no chatter along the rev range at any turbo size', () => {
    for (const fuelSet of [{}, { fuel: 'diesel', compression: 18, lambda: 1.5, directInjection: true }] as Array<DesignPatch>) {
      for (const turboSizeHp of [50, 80, 100, 120, 150, 220, 400]) {
        const { points } = evaluate(base({ ...turbo, ...fuelSet, turboSizeHp, rpmLimit: 6800 }));
        // A hopeless turbine's pressure climbs steeply, and it may bend where the target is lost. It must not zigzag.
        let reversals = 0;
        for (let i = 2; i < points.length; i++) {
          const before = points[i - 1]!.backpressureBar - points[i - 2]!.backpressureBar;
          const now = points[i]!.backpressureBar - points[i - 1]!.backpressureBar;
          if (before * now < 0 && Math.abs(before) > 0.02 && Math.abs(now) > 0.02) reversals++;
        }
        expect(reversals, `back pressure reversals, size ${turboSizeHp}`).toBeLessThanOrEqual(1);
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1]!;
          const b = points[i]!;
          const size = Math.max(Math.abs(a.torqueNm), 20);
          // A small turbine coming on boost between two points is a real step up, not chatter: boost and torque
          // both rise there and the boost keeps rising or holds after it. Main measured 0.19 for this step.
          const next = points[i + 1];
          const spooling = b.boostBar - a.boostBar > 0.2 && b.torqueNm > a.torqueNm && (!next || next.boostBar >= b.boostBar - 1e-6);
          expect(Math.abs(b.torqueNm - a.torqueNm) / size, `torque jump at ${b.rpm} rpm, size ${turboSizeHp}`).toBeLessThan(spooling ? 0.25 : 0.2);
        }
      }
    }
  });

  it('a mixture richer than best power cools the exhaust, and a lean one past stoichiometric does too', () => {
    const egt = (lambda: number) => evaluate(base({ lambda })).peakPower.egtC;
    expect(egt(0.7)).toBeLessThan(egt(0.9));
    expect(egt(1.5)).toBeLessThan(egt(1));
  });

  it('a diesel runs out of time to burn: revs past about 5000 bring a car diesel nothing', () => {
    // Production car diesels are rated at 3500-5000 rpm; the audit's 2-litre made 335 hp at 10 000.
    const diesel: DesignPatch = { fuel: 'diesel', compression: 17, lambda: 1.3, charger: 'turbo', boostBar: 1.5, turboSizeHp: 300, bore: 86, stroke: 70, pipeDia: 90, springForce: 1500 };
    const slow = evaluate(base({ ...diesel, rpmLimit: 5000 }));
    const fast = evaluate(base({ ...diesel, rpmLimit: 10000 }));
    expect(fast.peakPower.rpm).toBeLessThan(8000);
    const end = fast.points[fast.points.length - 1]!;
    expect(end.powerHp).toBeLessThan(fast.peakPower.powerHp);
    expect(end.bsfc).toBeGreaterThan(1.4 * slow.peakPower.bsfc);
    expect(end.egtC).toBeGreaterThan(slow.peakPower.egtC + 100);
    expect(has({ ...diesel, rpmLimit: 10000 }, 'diesel-late')).toBe(true);
    // Real diesels at their own limits burn in time, big slow truck engines included.
    const diesels = CATALOGUE.flatMap((e) => [undefined, ...(ENGINE_VARIANTS[e.id]?.variants ?? [])].map((v) => catalogueDesign(e, v))).filter((d) => FUELS[d.fuel].diesel);
    expect(diesels.length).toBeGreaterThan(10);
    for (const d of diesels) {
      expect(dieselHaste(d, d.rpmLimit)).toBeLessThan(0.1);
      expect(smokeLambda(d, d.rpmLimit)).toBeLessThan(1.3);
    }
  });

  it('an exhaust valve that opens early throws the end of the expansion away, mostly at low speed', () => {
    const torque = (exhaustDuration: number, rpm: number) => near(evaluate(base({ exhaustDuration, lobeSeparation: 110, rpmLimit: 8000 })).points, rpm).torqueNm;
    // 330 against 248 degrees: the valve opens near 100 instead of 60 degrees before bottom dead centre.
    const low = torque(330, 1300) / torque(248, 1300);
    const high = torque(330, 6500) / torque(248, 6500);
    expect(low).toBeLessThan(0.93);
    expect(high).toBeGreaterThan(low + 0.04);
  });

  it('a narrow runner helps low down and chokes at the top, as its help says', () => {
    const at = (runnerDia: number, rpm: number) => near(evaluate(base({ runnerDia, rpmLimit: 7500 })).points, rpm).torqueNm;
    expect(at(28, 1500)).toBeGreaterThan(at(54, 1500) * 1.007);
    expect(at(28, 7000)).toBeLessThan(at(54, 7000) * 0.93);
  });

  it('methanol gives a tenth more than petrol, not a quarter', () => {
    // The heat per kg of air is 7 % higher and the evaporation cools the charge, but the vapour takes the room of air.
    const nm = (fuel: Design['fuel']) => evaluate(base({ fuel, lambda: 0.88 })).peakTorque.torqueNm;
    expect(nm('methanol') / nm('race')).toBeGreaterThan(1.07);
    expect(nm('methanol') / nm('race')).toBeLessThan(1.15);
    expect(nm('e85') / nm('race')).toBeLessThan(1.09);
  });

  it('exhaust is hottest at the exact mixture: enriching for power already cools it', () => {
    const egt = (lambda: number) => evaluate(base({ lambda, fuel: 'race' })).peakPower.egtC;
    expect(egt(0.85)).toBeLessThan(egt(1) - 20);
    expect(egt(0.92)).toBeLessThan(egt(1));
    expect(egt(1.2)).toBeLessThan(egt(1));
  });

  it('late ignition heats the exhaust and early ignition does not', () => {
    const egt = (ignitionOffset: number) => evaluate(base({ ignitionOffset, fuel: 'race' })).peakPower.egtC;
    expect(egt(10)).toBeLessThanOrEqual(egt(0));
    expect(egt(-10)).toBeGreaterThan(egt(0) + 25);
  });

  it('exhaust gets hotter with speed, because the gas has less time to warm the walls', () => {
    for (const over of [{}, { cylinders: 1 }, { layout: 'rotary', cylinders: 2 }] as Array<DesignPatch>) {
      const { points, peakPower } = evaluate(base({ ...over, fuel: 'race' }));
      expect(peakPower.egtC).toBeGreaterThan(near(points, 1200).egtC + 80);
    }
  });

  it('every unit of fuel energy goes somewhere, and none twice', () => {
    for (const over of [{}, { ignitionOffset: -10 }, { lambda: 0.75 }, { fuel: 'diesel', compression: 18, lambda: 1.5 }] as Array<DesignPatch>) {
      const e = evaluate(base(over)).peakPower.energy;
      for (const share of Object.values(e)) expect(share).toBeGreaterThanOrEqual(0);
      expect(Object.values(e).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
      expect(e.coolant).toBeGreaterThan(0.1);
      expect(e.coolant).toBeLessThan(0.4);
    }
  });

  it('a blower heats the air by the work it takes, and one stage cannot do everything', () => {
    // Measured Roots blowers give 55-60 % near 0.5 bar and about 45 % near 2 bar; a turbo compressor keeps 70-75 % to a ratio of 3.
    expect(chargerEfficiency('roots', 1.5)).toBeCloseTo(0.6, 1);
    expect(chargerEfficiency('roots', 3)).toBeLessThan(0.48);
    expect(chargerEfficiency('turbo', 3)).toBeGreaterThan(0.7);
    expect(chargerEfficiency('centrifugal', 5)).toBeLessThan(0.7 * chargerEfficiency('centrifugal', 2));
    expect(compressorOutletK(2, chargerEfficiency('roots', 2))).toBeGreaterThan(compressorOutletK(2, chargerEfficiency('turbo', 2)) + 20);
    // The hotter charge knocks sooner.
    const retard = (charger: Design['charger']) => Math.max(...evaluate(base({ charger, boostBar: 0.5, compression: 9.5, intercooler: 0 })).points.filter((p) => p.boostBar > 0.45).map((p) => p.knockRetard));
    expect(retard('roots')).toBeGreaterThan(retard('centrifugal'));
  });

  it('the open wastegate passes gas the turbine does not work on, so the rest needs more pressure', () => {
    // Boost 1 bar from a well-sized turbine: 0.3-0.7 bar more ahead of it than when all the gas worked, as solved by hand from the ellipse law.
    const d = base({ ...turbo, turboSizeHp: 320, rpmLimit: 6800 });
    const p = near(evaluate(d).points, 5000);
    const t3 = p.egtC + 273;
    const airKgs = p.fuelKgs * 14.6 * d.lambda;
    const p4 = 101300 + p.pipeBackBar * 1e5;
    const p3 = 101300 + p.backpressureBar * 1e5;
    // What the ellipse law lets through the wheel at this pressure cannot be more than the engine gives, and is well under it with the gate open.
    const through = Math.sqrt((p3 ** 2 - p4 ** 2) / (t3 / 1150)) / (101300 * 1.96) * 320 * 0.0005;
    expect(through).toBeLessThan(airKgs + p.fuelKgs);
    // The pulses add up to 80 % where the pressure ratio is near one, and nothing from two up.
    const pulses = 1 + 0.8 * Math.min(1, Math.max(0, 2 - p3 / p4));
    const turbineW = 0.96 * through * 1150 * t3 * 0.7 * pulses * (1 - (p4 / p3) ** 0.248);
    const compressorW = (airKgs * 1005 * 298 * ((1 + p.boostBar / 1.013) ** 0.286 - 1)) / 0.74;
    expect(turbineW / compressorW).toBeGreaterThan(0.9);
    expect(turbineW / compressorW).toBeLessThan(1.25);
  });

  it('turbine back pressure follows the ellipse law, with temperature', () => {
    const p4 = 101300;
    const p = (flow: number, t3: number) => turbineInletPressure(Pascals(p4), flow, KelvinAbsolute(t3));
    expect(p(0, 1100)).toBeCloseTo(p4, 3);
    const k = (flow: number, t3: number) => (p(flow, t3) ** 2 - p4 ** 2) / (flow * flow * t3);
    expect(k(1, 1100) / k(2, 900)).toBeCloseTo(1, 6);
    // The term scales with the reference pressure, not with what the pipe adds.
    const clogged = turbineInletPressure(Pascals(4 * p4), 1, KelvinAbsolute(1150));
    expect(clogged).toBeLessThan(4 * p4 * 1.2);
  });

  it('a diesel at 14:1 starts, as real low-compression diesels do, and well below that it does not', () => {
    expect(evaluate(base({ fuel: 'diesel', lambda: 1.5, compression: 14 })).catches).toBe(true);
    expect(evaluate(base({ fuel: 'diesel', lambda: 1.5, compression: 10 })).catches).toBe(false);
  });

  it('calls out tiny valves and tiny runners, and spares the catalogue', () => {
    expect(has({ intakeValve: 16 }, 'valve-choke')).toBe(true);
    expect(has({ runnerDia: 16 }, 'runner-choke')).toBe(true);
    for (const id of Object.keys(REAL)) {
      const d = designOf(id);
      const ids = diagnose(d, evaluate(d)).map((x) => x.id);
      expect(ids, id).not.toContain('valve-choke');
      expect(ids, id).not.toContain('runner-choke');
      expect(ids, id).not.toContain('exhaust-choke');
      expect(ids, id).not.toContain('turbo-small');
    }
  });

  it('a supercharger does not know where the rev limit is set', () => {
    for (const charger of ['roots', 'centrifugal'] as const) {
      const common: DesignPatch = { charger, boostBar: 0.8, compression: 9, fuel: 'ai98', springForce: 1500 };
      const low = near(evaluate(base({ ...common, rpmLimit: 5000 })).points, 3000) as ReturnType<typeof evaluate>['points'][number];
      const high = near(evaluate(base({ ...common, rpmLimit: 10000 })).points, 3000) as ReturnType<typeof evaluate>['points'][number];
      expect(Math.abs(low.boostBar - high.boostBar)).toBeLessThan(0.03);
    }
  });

  it('a tiny exhaust valve strangles the engine', () => {
    const fine = peak({ exhaustValve: 29 }).powerKw;
    expect(peak({ exhaustValve: 10 }).powerKw).toBeLessThan(fine * 0.9);
    expect(peak({ exhaustValve: 22 }).powerKw).toBeLessThan(fine);
  });

  it('narrow primaries help at low speed and hurt at high speed', () => {
    const at = (headerDia: number, rpm: number) => (near(evaluate(base({ headerDia })).points, rpm) as ReturnType<typeof evaluate>['points'][number]).torqueNm;
    expect(at(28, 2000)).toBeGreaterThan(at(52, 2000));
    expect(at(28, 6800)).toBeLessThan(at(52, 6800));
  });

  it('blames the pipe, not the turbine, when the pipe is what chokes', () => {
    const over: DesignPatch = { ...turbo, pipeDia: 25, turboSizeHp: 1500 };
    expect(has(over, 'turbo-small')).toBe(false);
    expect(has(over, 'exhaust-choke')).toBe(true);
  });

  it('names the speed where the ignition really retards most', () => {
    const d = base({ ...turbo, boostBar: 1.6, compression: 13, turboSizeHp: 200 });
    const perf = evaluate(d);
    const knock = diagnose(d, perf).find((x) => x.id === 'knock' || x.id === 'knock-limited')!;
    const worst = perf.points.reduce((a, b) => (b.knockRetard > a.knockRetard ? b : a), perf.points[0]!);
    expect(worst.knockRetard).toBeGreaterThan(0);
    const worstHard = perf.points.reduce((a, b) => (b.knockSeverity > a.knockSeverity ? b : a), perf.points[0]!);
    const named = knock.id === 'knock' && worstHard.knockSeverity > 1.1 ? worstHard.rpm : worst.rpm;
    expect(knock.title).toContain((Math.round(named / 100) * 100).toLocaleString('uk-UA'));
  });

  it('energy shares add up at every speed, even where the engine makes no power', () => {
    for (const over of [{}, { springForce: 220, rpmLimit: 9000, lift: 12 }, turbo, { fuel: 'diesel', compression: 18, lambda: 1.5 }, { layout: 'rotary', cylinders: 2 }] as Array<DesignPatch>) {
      for (const p of evaluate(base(over)).points) {
        const e = p.energy;
        const sum = e.brake + e.friction + e.pumping + e.coolant + e.exhaust + e.unburned;
        expect(sum).toBeCloseTo(1, 3);
        for (const share of Object.values(e)) expect(share).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
