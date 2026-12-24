// The brake designer's model: a design that comes from anywhere resolves to brakes that can be built, the records are
// designs field for field, the quick figures agree with the heat runs and with the stop on the free car, and every
// control has something to show.

import { describe, expect, it } from 'vitest';
import { axleOf, axleKeyOf, DESIGN_KEYS, ENDS, sameDesign, type BrakeDesign, type DesignKey } from '../src/brake-designer/design.ts';
import { choicesOf, isNumericKey, paramRange, resolveBrakes, resolveNoted } from '../src/brake-designer/constraints.ts';
import { BRAKE_CONTROLS, controlsFor, controlTries } from '../src/brake-designer/controls.ts';
import { changesOf, decodeBrakes, encodeBrakes } from '../src/brake-designer/codec.ts';
import { DEFAULT_DONOR, donorIds, factoryBrakes, rimMm } from '../src/brake-designer/defaults.ts';
import { diagnoseBrakes, LAW, wayFrom100 } from '../src/brake-designer/diagnostics.ts';
import { donorOf } from '../src/brake-designer/donor.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import { evaluateBrakes, evaluateSteps, trackSteps, type BrakePerformance } from '../src/brake-designer/evaluate.ts';
import { brakePresets, optionBrakes, shareOf } from '../src/brake-designer/presets.ts';
import { brakeMetrics, causesPass, controlSteps, METRIC_IDS, sensitivityPass } from '../src/brake-designer/sensitivity.ts';
import { ColdStatics } from '../src/brake-designer/statics.ts';
import { airflowOf, brakesToSpec, sidesOf } from '../src/brake-designer/to-spec.ts';
import { criticalDecelG } from '../src/brakes/balance.ts';
import { descentRun } from '../src/brakes/runs/descent.ts';
import { PEDAL_MAX } from '../src/brakes/runs/quasi.ts';
import { STAND_MAX } from '../src/brakes/runs/heat-run.ts';
import { stopsRun } from '../src/brakes/runs/ten-stops.ts';
import { specProblems } from '../src/brakes/spec.ts';
import { DUCT_FACTOR } from '../src/brakes/thermal.ts';
import { Kmh, M, N } from '../src/brakes/units.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { replanOf } from '../src/data/brake-heat.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';
import { G } from '../src/vehicle/constants.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { reachable } from './import-graph.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const GT4 = 'porsche-718-cayman-gt4';
const LUAZ = 'luaz-969m';
const E30 = 'bmw-m3-e30';
const FACTORY = BRAKE_RECORDS.map(({ car }) => car);

const drain = <T>(g: Generator<void, T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};

const figures = new Map<BrakeDesign, BrakePerformance>();
const figuresOf = (d: BrakeDesign): BrakePerformance => {
  let made = figures.get(d);
  if (!made) figures.set(d, (made = evaluateBrakes(d, donorOf(d.car))));
  return made;
};
const presetOf = (id: string): BrakeDesign => brakePresets().find((p) => p.id === id)!.design;

/** A repeatable stream of numbers 0…1 (mulberry32). */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** A design as a stranger's link may carry it: any value of the right kind, now and then one of a wrong kind. */
function randomDesign(random: () => number): Record<string, unknown> {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const car = pick(donorIds());
  const base = factoryBrakes(car);
  const out: Record<string, unknown> = { car };
  for (const key of DESIGN_KEYS) {
    if (key === 'car' || random() < 0.15) continue;
    if (random() < 0.05) out[key] = pick([null, 'x', NaN, -1, Infinity, {}, [], '12', true, 1e9]);
    else if (typeof base[key] === 'boolean') out[key] = random() < 0.5;
    else if (isNumericKey(key)) {
      const { min, max } = paramRange(base, key);
      out[key] = min - 0.3 * (max - min) + 1.6 * random() * (max - min);
    } else out[key] = pick([...choicesOf(base, key), base[key], 'disc', 'drum', 'carbon-ceramic', 'floating', 'two-piece']);
  }
  return out;
}

describe('resolveBrakes', () => {
  it('makes brakes that can be built out of 500 random designs, and changes nothing the second time', { timeout: 60_000 }, () => {
    const random = randomOf(20261223);
    for (let i = 0; i < 500; i++) {
      const raw = randomDesign(random);
      const once = resolveBrakes(raw);
      expect(specProblems(brakesToSpec(once)), JSON.stringify(raw)).toEqual([]);
      const twice = resolveNoted(once);
      expect(twice.notes, JSON.stringify(raw)).toEqual([]);
      expect(twice.design).toEqual(once);
      for (const end of ENDS) {
        const a = axleOf(once, end);
        const rim = rimMm(once.car, end);
        // The disc and the drum inside the rim, the pads on the ring, the pistons behind the pad.
        expect(a.outerMm).toBeLessThan(rim - 90);
        expect(2 * a.drumMm).toBeLessThan(rim);
        expect(a.padCm2 * 100).toBeLessThan((Math.PI / 4) * (a.outerMm ** 2 - a.innerMm ** 2) / 3);
        expect((a.pistons * Math.PI * a.boreMm ** 2) / 4).toBeLessThan(a.padCm2 * 100);
        if (a.vanes > 0) expect(2 * a.cheekMm).toBeLessThan(a.thicknessMm);
      }
    }
  });

  it('takes anything, and reads only what a design itself carries', () => {
    const plain = factoryBrakes(DEFAULT_DONOR);
    for (const junk of [null, undefined, 7, 'x', [], {}, { car: 'no-such-car' }, { car: 3, outerMmF: 'big', __proto__: { abs: false } }]) expect(resolveBrakes(junk)).toEqual(plain);
    expect(Object.isFrozen(resolveBrakes({}))).toBe(true);
    expect(Object.keys(resolveBrakes({ nothing: 1 })).sort()).toEqual([...DESIGN_KEYS].sort());
  });

  it('says with a code what stood in the way', () => {
    const why = (patch: Partial<BrakeDesign>, car = GT4): Record<string, unknown> =>
      Object.fromEntries(resolveNoted({ ...factoryBrakes(car as BodyCarId), ...patch }).notes.map((n) => [n.key, n.why]));
    expect(why({ outerMmF: 440 })).toMatchObject({ outerMmF: 'rim' });
    expect(why({ innerMmF: 390 })).toMatchObject({ innerMmF: 'ring' });
    expect(why({ padCm2F: 400 })).toMatchObject({ padCm2F: 'ring' });
    expect(why({ boreMmF: 70 })).toMatchObject({ boreMmF: 'pad' });
    expect(why({ cheekMmF: 19 })).toMatchObject({ cheekMmF: 'channel' });
    expect(why({ calliperF: 'floating' })).toMatchObject({ pistonsF: 'floating' });
    expect(why({ hatF: 'one-piece' })).toMatchObject({ hatF: 'ceramic' });
    expect(why({ parking: 'cable-drum' })).toMatchObject({ parking: 'rear-brake' });
    expect(why({ parkDrumMm: 180 })).toMatchObject({ parkDrumMm: 'hat' });
    expect(why({ pullBy: 'hand', pullN: 900 })).toMatchObject({ pullN: 'hand' });
    expect(why({ regen: true })).toEqual({ regen: 'motors' });
    expect(why({ abs: false, esp: true })).toMatchObject({ esp: 'abs' });
    expect(why({ drumMmF: 190 }, LUAZ)).toMatchObject({ drumMmF: 'rim' });
  });

  it('starts every donor from brakes that stand as they are', { timeout: 60_000 }, () => {
    expect(donorIds()).toEqual(expect.arrayContaining(FACTORY));
    for (const car of donorIds()) {
      expect(resolveNoted(factoryBrakes(car)).notes, car).toEqual([]);
      const donor = donorOf(car);
      expect(donor.tyreG, car).toBeGreaterThan(0.8);
      const { first, descent } = figuresOf(factoryBrakes(car));
      expect(first.metres, car).toBeGreaterThan(donor.from ** 2 / (2 * G * 1.3));
      expect([first.metres, descent.margin].every(Number.isFinite), car).toBe(true);
    }
  });
});

describe('the records as designs', { timeout: 60_000 }, () => {
  it('come back field for field, options too', () => {
    for (const { car, spec, options } of BRAKE_RECORDS) {
      expect(brakesToSpec(factoryBrakes(car)), car).toEqual(spec);
      expect(brakesToSpec(resolveBrakes(factoryBrakes(car))), car).toEqual(spec);
      for (const o of options) expect(brakesToSpec(optionBrakes(car, o.id)), `${car} ${o.id}`).toEqual(o.spec);
    }
  });

  it('carry no fatal diagnosis', () => {
    for (const { id, kind, car, design } of brakePresets()) {
      if (kind !== 'factory') continue;
      expect(diagnoseBrakes(design, figuresOf(design)).filter((x) => x.severity === 'fatal'), id).toEqual([]);
      expect(wayFrom100(Math.min(figuresOf(design).footG, donorOf(car).tyreG)), id).toBeLessThan(LAW.stopM);
    }
  });
});

describe('the link', () => {
  it('brings every design back, and carries only what was changed', () => {
    const random = randomOf(7);
    for (let i = 0; i < 100; i++) {
      const d = resolveBrakes(randomDesign(random));
      expect(decodeBrakes(encodeBrakes(d))).toEqual(d);
    }
    for (const { design } of brakePresets()) expect(decodeBrakes(encodeBrakes(design))).toEqual(design);
    expect(changesOf(factoryBrakes(GT4))).toEqual({});
    expect(changesOf(editBrakes(factoryBrakes(GT4), { abs: false, esp: false }))).toMatchObject({ abs: false });
    expect(encodeBrakes(factoryBrakes(GT4)).length).toBeLessThan(60);
  });

  it('gives null for a text that is no design', () => {
    for (const text of ['', '%%%', 'abc', btoa('[1]'), btoa('7'), btoa('null')]) expect(decodeBrakes(text), text).toBeNull();
  });
});

describe('editBrakes', { timeout: 60_000 }, () => {
  const gt4 = factoryBrakes(GT4);

  it('leaves what nobody touched, and never gives what cannot be built', () => {
    expect(editBrakes(gt4, {})).toEqual(gt4);
    for (const { design } of brakePresets()) {
      for (const control of controlsFor(design)) {
        for (const { value } of controlTries(design, control)) {
          const out = editBrakes(design, { [control.key]: value });
          expect(sameDesign(resolveBrakes(out), out), control.key).toBe(true);
          expect(out[control.key], `${design.car} ${control.key}`).toBe(value);
        }
      }
    }
  });

  it('takes the ring and the pads along with the disc, and the shoes with the drum', () => {
    const smaller = editBrakes(gt4, { outerMmF: 390 });
    expect([smaller.innerMmF, smaller.radiusMmF]).toEqual([gt4.innerMmF - 20, gt4.radiusMmF - 10]);
    const thinner = editBrakes(gt4, { thicknessMmF: 18 });
    expect(thinner.cheekMmF).toBe(gt4.cheekMmF / 2);
    const drum = editBrakes(factoryBrakes(LUAZ), { drumMmF: 92 });
    expect(drum.pivotMmF).toBeCloseTo(factoryBrakes(LUAZ).pivotMmF * (92 / 115), 9);
    // A size past what fits takes them only as far as it goes itself.
    const max = paramRange(factoryBrakes(LUAZ), 'drumMmF').max;
    expect(editBrakes(factoryBrakes(LUAZ), { drumMmF: 500 })).toEqual(editBrakes(factoryBrakes(LUAZ), { drumMmF: max }));
    expect(editBrakes(gt4, { outerMmF: 900 })).toEqual(gt4);
    const hat = editBrakes(gt4, { parkDrumMm: 500 });
    expect(hat.parkPivotMm / hat.parkDrumMm).toBeCloseTo(gt4.parkPivotMm / gt4.parkDrumMm, 9);
    // The patch itself wins over what follows from it.
    expect(editBrakes(gt4, { outerMmF: 390, innerMmF: 270 }).innerMmF).toBe(270);
  });

  it('brings what a new kind of brake, booster or electronics needs, and drops what an old one had', () => {
    const drums = editBrakes(gt4, { brakeR: 'drum' });
    expect(drums.parking).toBe('cable-drum');
    expect(editBrakes(drums, { brakeR: 'disc' }).parking).not.toBe('cable-drum');
    expect(editBrakes(gt4, { booster: 'line-vacuum' }).boosterGain).toBeLessThan(gt4.boosterGain);
    const off = editBrakes(editBrakes(gt4, { yawDelay: true }), { abs: false });
    expect([off.yawDelay, off.selectLow, off.esp]).toEqual([false, false, false]);
    const on = editBrakes(off, { selectLow: true });
    expect([on.abs, sidesOf(on).selectLow]).toEqual([true, true]);
    expect(editBrakes(resolveBrakes({ ...gt4, waterPct: 3 }), { fluid: 'DOT 5.1' }).waterPct).toBe(0);
    expect(airflowOf(editBrakes(gt4, { ducts: true }))).toBe(DUCT_FACTOR);
    expect(airflowOf(gt4)).toBe(1);
  });

  it('gives back what the car came with when its own kind returns', () => {
    for (const car of FACTORY) {
      const own = factoryBrakes(car);
      const booster = editBrakes(editBrakes(own, { booster: 'by-wire' }), { booster: own.booster });
      expect([booster.boosterGain, booster.kneeN, booster.kneeBar, booster.assistN], car).toEqual([own.boosterGain, own.kneeN, own.kneeBar, own.assistN]);
      const rear = editBrakes(editBrakes(own, { brakeR: own.brakeR === 'disc' ? 'drum' : 'disc' }), { brakeR: own.brakeR });
      expect([rear.parking, rear.pullBy, rear.pullN, rear.pullRatio], car).toEqual([own.parking, own.pullBy, own.pullN, own.pullRatio]);
    }
  });

  it('sets a new limiter by the rear lines, which a servo in the front one leaves at a lower pressure', () => {
    // The LuAZ without the spring that holds its rear brakes back.
    const luaz = editBrakes(factoryBrakes(LUAZ), { limiter: false });
    const limited = editBrakes(luaz, { limiter: true });
    expect(figuresOf(limited).criticalG!).toBeGreaterThan(figuresOf(luaz).criticalG! + 0.03);
  });

  it('puts the knee of a new limiter where it keeps the rear axle behind the front one', () => {
    const e30 = factoryBrakes(E30);
    const limited = editBrakes(e30, { limiter: true });
    const before = figuresOf(e30).criticalG!;
    const after = figuresOf(limited).criticalG;
    expect(before).toBeLessThan(0.7);
    expect(after === null || after > before + 0.2).toBe(true);
  });

  it('gives another donor its own brakes, or fits the changed ones to its rims', () => {
    expect(editBrakes(gt4, { car: E30 })).toEqual(factoryBrakes(E30));
    const moved = editBrakes(editBrakes(gt4, { padF: 'race' }), { car: E30 });
    expect([moved.car, moved.padF, moved.materialF]).toEqual([E30, 'race', 'carbon-ceramic']);
    expect(moved.outerMmF).toBeLessThan(gt4.outerMmF);
    expect(moved.innerMmF / moved.outerMmF).toBeCloseTo(gt4.innerMmF / gt4.outerMmF, 6);
    // Shoes in a hat that became too small for them keep their proportions.
    const small = editBrakes(editBrakes(gt4, { padF: 'race' }), { car: LUAZ });
    expect(small.parkDrumMm).toBeLessThan(gt4.parkDrumMm);
    expect(small.parkPivotMm / small.parkDrumMm).toBeCloseTo(gt4.parkPivotMm / gt4.parkDrumMm, 9);
    expect(editBrakes(gt4, { car: 'no-such-car' as BodyCarId })).toEqual(gt4);
  });
});

describe('the figures', { timeout: 60_000 }, () => {
  /** Within a share of another figure, or within so many units where that is wider. */
  const near = (got: number, want: number, share: number, units: number, what: string): void =>
    expect(Math.abs(got - want), `${what}: ${got} for ${want}`).toBeLessThanOrEqual(Math.max(share * Math.abs(want), units));

  it.each(brakePresets().map((p) => [p.id, p] as const))('agree with the heat runs to 5 %%: %s', { timeout: 60_000 }, (_, { design, car }) => {
    const donor = donorOf(car);
    const spec = brakesToSpec(design);
    const quick = figuresOf(design);
    const { result: { stops } } = stopsRun(donor.heat, spec, { from: donor.from }, { airflow: airflowOf(design) }).finish();
    const [first, tenth] = [stops[0]!, stops.at(-1)!];
    near(quick.first.metres, first.metres, 0.05, 0, 'first stop');
    near(quick.tenth.metres, tenth.metres, 0.05, 0, 'tenth stop');
    near(quick.first.pedalN, first.pedalN, 0.05, 0, 'first pedal');
    near(quick.tenth.pedalN, tenth.pedalN, 0.05, 0, 'tenth pedal');
    for (const k of [0, 1] as const) {
      near(quick.stops.ring[k], tenth.after[k], 0.05, 0, 'ring');
      near(quick.stops.face[k], Math.max(...stops.map((s) => s.face[k])), 0.05, 0, 'face');
    }
    const run = descentRun(donor.heat, spec, {}, { airflow: airflowOf(design), stand: STAND_MAX });
    run.finish();
    near(quick.descent.fluid, run.result.fluidMax, 0.05, 1, 'fluid');
    for (const k of [0, 1] as const) near(quick.descent.ring[k], run.watch.hottest[k], 0.05, 0, 'ring of the descent');
    expect(quick.descent.lostAt === null).toBe(run.result.lostAt === null);
  });

  it('agree with the stop on the free car to 5 %', () => {
    for (const [car, tyre] of [[GT4, 'street'], [GT4, 'semi'], [E30, 'classic'], [E30, 'street'], ['tesla-model-3-lr-awd', 'street']] as const satisfies readonly (readonly [string, TyreId])[]) {
      const quick = evaluateBrakes(factoryBrakes(car), donorOf(car, tyre));
      near(quick.first.metres, stopRunOf({ car, tyre, fromKmh: Kmh(100) }).finish().result.brakingM, 0.05, 0, `${car} on ${tyre}`);
    }
  });

  it('agree with it on a car without an anti-lock at the hardest pedal that locks nothing', () => {
    const donor = donorOf(LUAZ);
    const quick = evaluateBrakes(factoryBrakes(LUAZ), donor);
    // The driver of the heat run works at that pedal; the free car's is held, so the best held one is looked for.
    const ways = [0.96, 0.98, 1, 1.02].map((share) => stopRunOf({ car: LUAZ, fromKmh: Kmh(donor.from * 3.6), pedal: N(quick.first.pedalN * share) }).finish().result);
    const best = Math.min(...ways.filter((r) => r.end === 'stopped').map((r) => r.brakingM));
    near(quick.first.metres, best, 0.06, 0, 'LuAZ');
  });

  it('count the margin to boiling at the axle whose fluid is the hottest', () => {
    // Small front drums leave the descent to the rear discs, and a piston on a pad heats its fluid more than a shoe does.
    const rearHot = editBrakes(factoryBrakes(GT4), { brakeF: 'drum', cylinderMmF: 14 });
    const run = descentRun(donorOf(GT4).heat, brakesToSpec(rearHot), {}, { stand: STAND_MAX });
    let [front, rear] = [0, 0];
    while (!run.advance(0)) {
      front = Math.max(front, run.system.heat[0]!.fluid);
      rear = Math.max(rear, run.system.heat[2]!.fluid);
    }
    expect(rear).toBeGreaterThan(front + 20);
    near(figuresOf(rearHot).descent.fluid, rear, 0.05, 1, 'rear fluid');
  });

  it('find the crossing of the axles where the core has it', () => {
    for (const car of [GT4, E30, 'tesla-model-3-lr-awd'] as const) {
      const design = factoryBrakes(car);
      const donor = donorOf(car);
      expect(figuresOf(design).criticalG, car).toBeCloseTo(criticalDecelG(donor.body, shareOf(design))!, 2);
    }
    // More of the force at the rear brings it nearer, little of it there puts it past what the tyres hold.
    expect(figuresOf(editBrakes(factoryBrakes(GT4), { boreMmR: 38 })).criticalG!).toBeLessThan(figuresOf(factoryBrakes(GT4)).criticalG! - 0.1);
    expect(figuresOf(editBrakes(factoryBrakes(GT4), { boreMmR: 20 })).criticalG!).toBeGreaterThan(donorOf(GT4).tyreG);
  });

  it('are those of a foot and of a hand that the spec has', () => {
    for (const { design, car } of brakePresets()) {
      const perf = figuresOf(design);
      const { front, rear } = tyreRadiiM(carBodyById(car)!);
      const statics = new ColdStatics(brakesToSpec(design), donorOf(car).body, { front: M(front), rear: M(rear) });
      // The LuAZ alone does not get to 1 g with all that a foot has.
      expect(perf.pedal1g === null, car).toBe(perf.footG < 1);
      if (perf.pedal1g) expect(statics.press(perf.pedal1g.forceN)).toBeCloseTo(1, 6);
      expect(statics.press(PEDAL_MAX)).toBe(perf.footG);
      expect(perf.noBoosterG).toBeLessThanOrEqual(perf.tyreG);
      for (const g of perf.brokenG) expect(g).toBeLessThan(perf.tyreG);
      expect(perf.descent.margin).toBeCloseTo(perf.descent.boils - perf.descent.fluid, 6);
    }
    // Ceramic is about half of the iron.
    const [ceramic, iron] = [figuresOf(factoryBrakes(GT4)), figuresOf(optionBrakes(GT4, 'iron'))];
    expect(ceramic.discKg[0] / iron.discKg[0]).toBeLessThan(0.55);
  });

  it('come in portions, the same bits as at once', () => {
    const design = factoryBrakes(E30);
    const steps = evaluateSteps(design, donorOf(E30));
    let portions = 1;
    for (;;) {
      const { done, value } = steps.next();
      if (done) {
        expect(value).toEqual(figuresOf(design));
        break;
      }
      portions++;
    }
    expect(portions).toBeGreaterThan(2);
  });

  it('take no more than 30 ms of an idle machine', { timeout: 60_000 }, () => {
    // A machine with other work gives a thread half of a core, and no clock tells. So a fixed piece of arithmetic is timed
    // in turn with the model, and the model is counted in what that piece takes on the idle machine of the budget.
    const YARD_IDLE_MS = 2;
    const spent = (work: () => void): number => {
      const from = process.cpuUsage();
      work();
      return process.cpuUsage(from).user / 1000;
    };
    const cells = new Float64Array(64);
    const yard = (): void => {
      for (let i = 1; i < 1.5e6; i++) cells[i & 63] = Math.sqrt(cells[(i * 7) & 63]! + i) / (1 + cells[i & 31]!);
    };
    const quartile = (all: number[]): number => all.sort((x, y) => x - y)[Math.floor(all.length / 4)]!;
    for (const car of FACTORY) {
      const design = factoryBrakes(car);
      const donor = donorOf(car);
      const model: number[] = [];
      const yards: number[] = [];
      for (let i = 0; i < 24; i++) {
        model.push(spent(() => void evaluateBrakes(design, donor)));
        yards.push(spent(yard));
      }
      expect((quartile(model) / quartile(yards)) * YARD_IDLE_MS, car).toBeLessThan(30);
    }
  });
});

describe('the donor', { timeout: 60_000 }, () => {
  it('stops from a speed that it reaches again on its road', () => {
    // The E30 and the LuAZ on their own tyres pull too little on ice for the speed they stop from on a dry road.
    expect(donorOf(E30).from * 3.6).toBeCloseTo(100, 6);
    expect(donorOf(LUAZ).from * 3.6).toBeCloseTo(80, 6);
    for (const car of donorIds()) {
      const donor = donorOf(car, undefined, 'ice');
      expect(donor.from, car).toBeLessThanOrEqual(donorOf(car).from + 1e-9);
      expect(evaluateBrakes(factoryBrakes(car), donor).first.metres, car).toBeGreaterThan(100);
    }
    expect(donorOf(E30, undefined, 'ice').from).toBeLessThan(donorOf(E30).from - 1);
  });
});

describe('the diagnoses', { timeout: 60_000 }, () => {
  const ids = (d: BrakeDesign, perf = figuresOf(d)): string[] => diagnoseBrakes(d, perf).map((x) => `${x.severity} ${x.id}`);
  const edited = (car: BodyCarId, patch: Partial<BrakeDesign>): BrakeDesign => editBrakes(factoryBrakes(car), patch);

  it('name what is wrong, and nothing else does it', () => {
    expect(ids(factoryBrakes(LUAZ))).toContain('warning rear-first');
    expect(ids(factoryBrakes(GT4))).toContain('note rear-first');
    expect(ids(edited(GT4, { boreMmR: 20 })).some((x) => x.endsWith('rear-first'))).toBe(false);
    expect(ids(edited(LUAZ, { pivotMmF: 46, armMmF: 92, arcFromDegF: 60, arcToDegF: 180 }))).toContain('fatal self-lock');
    expect(ids(edited(GT4, { pullN: 80 }))).toContain('warning parking');
    // No servo, a short pedal and a large master cylinder: the leg cannot do it.
    expect(ids(edited(GT4, { booster: 'none', pedalRatio: 2.5, masterMm: 30 }))).toContain('fatal weak');
    expect(ids(presetOf('gt4-drums'))).toContain('warning fade');
    expect(ids(edited(E30, { thicknessMmF: 12, cheekMmF: 3 }))).toContain('warning disc-hot');
    expect(ids(edited('tesla-model-3-lr-awd', { fluid: 'DOT 3', waterPct: 8 }))).toContain('warning fluid-boils');
  });

  it('see an axle whose brakes are short of its tyres, however strong the other is', () => {
    // Front calipers of a bicycle's force on the GT4: the rear alone does not stop it within the law's way.
    const poor = edited(GT4, { boreMmF: paramRange(factoryBrakes(GT4), 'boreMmF').min });
    const { held, tyreG, footG } = figuresOf(poor);
    expect(footG).toBeGreaterThan(held.g);
    expect(held.g).toBeLessThan(tyreG);
    expect(held.weak).toBe(0);
    expect(ids(poor).some((x) => /weak|heavy/.test(x))).toBe(true);
    // Every wheel at its own limit by the weights and the forces alone.
    const donor = donorOf(GT4);
    const statics = new ColdStatics(brakesToSpec(poor), donor.body, donor.radii);
    statics.press(PEDAL_MAX);
    const shift = (held.g * donor.body.cgHeightM) / donor.body.wheelbaseM;
    const front = 0.5 * (donor.body.frontShare + shift);
    const rear = 0.5 * (1 - donor.body.frontShare - shift);
    const weight = donor.body.massKg * G;
    const sum = [front, front, rear, rear].reduce((s, load, w) => s + Math.min(statics.forceN[w]! / weight, tyreG * load), 0);
    expect(sum).toBeCloseTo(held.g, 2);
    expect(figuresOf(factoryBrakes(GT4)).held.g).toBeCloseTo(tyreG, 3);
  });

  it('blame no brake for a slippery road', () => {
    for (const car of FACTORY) {
      const design = factoryBrakes(car);
      const dry = new Set(ids(design).map((x) => x.split(' ')[1]));
      for (const surface of ['wet', 'snow', 'ice'] as const) {
        const found = ids(design, evaluateBrakes(design, donorOf(car, undefined, surface))).map((x) => x.split(' ')[1]!);
        for (const id of ['weak', 'pedal-heavy', 'axle-weak', 'no-booster', 'one-circuit']) if (found.includes(id)) expect(dry, `${car} ${surface} ${id}`).toContain(id);
      }
    }
  });

  it('tell the lock of an axle on ice from fluid that boils', () => {
    const ice = donorOf(E30, undefined, 'ice');
    const slides = edited(E30, { abs: false, boreMmF: 20, boreMmR: paramRange(factoryBrakes(E30), 'boreMmR').max });
    const perf = evaluateBrakes(slides, ice);
    expect(perf.bestG).toBeLessThan(0.08);
    expect(diagnoseBrakes(slides, perf).find((x) => x.id === 'descent-lost')?.values.locks).toBe(1);
  });

  it('come worst first', () => {
    const rank = { fatal: 0, warning: 1, note: 2 };
    const design = edited(GT4, { booster: 'none', pedalRatio: 2.5, masterMm: 30, pullN: 80 });
    const ranks = diagnoseBrakes(design, figuresOf(design)).map((x) => rank[x.severity]);
    expect(ranks.length).toBeGreaterThan(1);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('see the iron of a track, and no paint on a ceramic disc', () => {
    const lap = replanOf(GT4);
    const donor = donorOf(GT4);
    const iron = optionBrakes(GT4, 'iron');
    const track = drain(trackSteps(iron, donor, lap));
    expect(track.ring[0]).toBeGreaterThan(610);
    expect(diagnoseBrakes(iron, figuresOf(iron), track).map((x) => x.id)).toContain('track-hot');
    expect(diagnoseBrakes(factoryBrakes(GT4), figuresOf(factoryBrakes(GT4)), track).map((x) => x.id)).not.toContain('track-hot');
    const ducts = drain(trackSteps(editBrakes(iron, { ducts: true }), donor, lap));
    expect(ducts.ring[0]).toBeLessThan(track.ring[0] - 30);
  });
});

describe('the presets', { timeout: 60_000 }, () => {
  it('stand as they are, and their ids differ', () => {
    const presets = brakePresets();
    expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
    expect(presets.filter((p) => p.kind === 'factory' && p.option === null).map((p) => p.car)).toEqual(FACTORY);
    for (const { id, design, car } of presets) {
      expect(resolveNoted(design).notes, id).toEqual([]);
      expect(design.car, id).toBe(car);
    }
  });

  it('show what each of the three ideas is for', () => {
    // Drums stop the first time as well as anything, and the tenth time they do not.
    const drums = figuresOf(presetOf('gt4-drums'));
    const own = figuresOf(factoryBrakes(GT4));
    expect(drums.first.metres).toBeCloseTo(own.first.metres, 1);
    expect(drums.tenth.metres).toBeGreaterThan(1.4 * own.tenth.metres);
    // Ceramic discs on the LuAZ do away with the fade, and shorten no first stop.
    const luaz = figuresOf(factoryBrakes(LUAZ));
    const ceramic = figuresOf(presetOf('luaz-ceramic'));
    expect(luaz.fade.metres).toBeGreaterThan(1.1);
    expect(ceramic.fade.metres).toBeLessThan(1.05);
    expect(ceramic.first.metres).toBeGreaterThan(0.95 * luaz.first.metres);
    // The GT3's split is ideal at 1.25 g on its own axles; on the GT4 the rear locks first from 1.05 g.
    expect(shareOf(presetOf('gt4-gt3-split'))).toBeCloseTo(0.629, 2);
    expect(Math.abs(figuresOf(presetOf('gt4-gt3-split')).criticalG! - 1.05)).toBeLessThan(0.02);
  });
});

describe('what a change does', () => {
  /** The records and the ideas, and the choices that none of them has. */
  const designs = (): readonly BrakeDesign[] => [
    ...brakePresets().map((p) => p.design),
    editBrakes(factoryBrakes(GT4), { booster: 'by-wire' }),
    editBrakes(factoryBrakes(E30), { limiter: true }),
  ];

  it('no control is dead', { timeout: 300_000 }, () => {
    const alive = new Set<DesignKey>();
    for (const design of designs()) {
      const donor = donorOf(design.car);
      const before = brakeMetrics(figuresOf(design));
      for (const control of controlsFor(design)) {
        if (control.only || alive.has(control.key)) continue;
        if (drain(controlSteps(design, donor, control, before, undefined, true)).some((x) => x.effects.length > 0)) alive.add(control.key);
      }
    }
    expect(BRAKE_CONTROLS.filter((c) => !c.only && !alive.has(c.key)).map((c) => c.key)).toEqual([]);
  });

  it('covers every key of a design but the donor', () => {
    expect(BRAKE_CONTROLS.map((c) => c.key).sort()).toEqual(DESIGN_KEYS.filter((key) => key !== 'car').sort());
    for (const key of DESIGN_KEYS) {
      const kinds = [isNumericKey(key), typeof factoryBrakes(GT4)[key] === 'boolean', choicesOf(factoryBrakes(LUAZ), key).length > 0, key === 'car'];
      expect(kinds.filter(Boolean).length, key).toBe(1);
    }
    expect(axleKeyOf('outerMmF')).toEqual(['outerMm', 'F']);
    expect(axleKeyOf('waterPct')).toBeNull();
  });

  it('names the figures that moved in the words of the page', { timeout: 60_000 }, () => {
    const design = factoryBrakes(E30);
    const words = { name: (id: string) => `<${id}>`, unit: (u: string) => `[${u}]` };
    const pass = drain(sensitivityPass(design, donorOf(E30), words));
    expect(pass.length).toBeGreaterThan(20);
    const disc = pass.find((x) => x.key === 'outerMmF')!;
    expect(disc.label).toBe('more');
    expect(disc.effects.find((e) => e.id === 'stopsF')?.name).toBe('<stopsF>');
    expect(disc.effects.find((e) => e.id === 'massF')?.text).toContain('[kg]');
    expect(METRIC_IDS).toContain('margin');
  });

  it('finds what moves one figure the most', { timeout: 60_000 }, () => {
    const causes = drain(causesPass(factoryBrakes(GT4), donorOf(GT4), 'critical'));
    expect(causes.length).toBeGreaterThan(0);
    expect(causes.length).toBeLessThanOrEqual(5);
    expect(causes.map((c) => axleKeyOf(c.key)?.[1])).toContain('R');
  });
});

it('the model reaches no page: no DOM, no Three.js, no t()', () => {
  for (const file of ['design', 'constraints', 'to-spec', 'edit', 'controls', 'diagnostics', 'evaluate', 'sensitivity', 'codec', 'presets', 'donor', 'defaults', 'statics']) {
    const from = [...reachable(`src/brake-designer/${file}.ts`).keys()];
    expect(from.filter((f) => f === 'three' || /^src\/(scene|ui|shell|home)\//.test(f)), file).toEqual([]);
  }
});
