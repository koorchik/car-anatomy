import { describe, expect, it, vi } from 'vitest';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { engineById, ENGINES } from '../src/data/engines.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { cylinderChoices, idealRotaryCompression, minRodLength, paramRange, resolveDesign, safeCounterweight, type NumericKey } from '../src/designer/constraints.ts';
import { axisAngle, balancedOrder, crankForPreset, firingFromCrank } from '../src/designer/crank.ts';
import { DEFAULT_DESIGN, type Design, type DesignLayout, type DesignPatch, displacementL } from '../src/designer/design.ts';
import { evaluate } from '../src/designer/physics.ts';
import { onePipeLength, pipeTables } from '../src/designer/pipes.ts';
import { designFromSpec, editDesign, ODD_PRESETS, randomDesign, withLayout } from '../src/designer/presets.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { balance, buildEngine, cyclePhase, mod, pistonPin } from '../src/engine/kinematics.ts';
import { CrankDegrees, Degrees, Millimetres } from '../src/shared/units.ts';
import { PARAM_GROUPS } from '../src/ui/designer/params.ts';

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const base = (over: DesignPatch = {}): Design => resolveDesign({ ...DEFAULT_DESIGN, throws: [], ...over });
const toEngine = (d: Design) => buildEngine(designToSpec(d, evaluate(d)));

const LAYOUTS: DesignLayout[] = ['inline', 'vee', 'boxer', 'flatvee', 'vr', 'w', 'rotary'];

describe('any design resolves to something buildable', () => {
  it.each(LAYOUTS.flatMap((l) => cylinderChoices(l).map((n) => [l, n] as const)))('%s with %d cylinders', (layout, cylinders) => {
    const d = base({ layout, cylinders });
    const engine = toEngine(d);
    expect(engine.cylinders.length).toBe(layout === 'rotary' ? cylinders * 3 : cylinders);
    expect(engine.intervals.reduce((a, b) => a + b, 0)).toBeCloseTo(engine.cycle);
    if (layout !== 'rotary') {
      for (const c of engine.cylinders) {
        expect(pistonPin(engine, c, c.fire)).toBeCloseTo(engine.r + engine.l, 6);
        expect(cyclePhase(engine, c, c.fire)).toBeCloseTo(0);
      }
    }
  });

  it('survives hostile input', () => {
    const hostile = {
      ...DEFAULT_DESIGN,
      layout: 'rotary-v' as DesignLayout,
      cylinders: 999,
      bore: Number.NaN,
      stroke: -5,
      rodLength: 1,
      compression: Infinity,
      lift: 500,
      valvesPerCyl: 9 as Design['valvesPerCyl'],
      rpmLimit: 1e9,
      throws: [{ pin: 1e6, turn: 7 as 0 }],
      crankPreset: 'custom' as const,
    };
    const d = resolveDesign(hostile);
    expect(() => toEngine(d)).not.toThrow();
    expect(cylinderChoices(d.layout)).toContain(d.cylinders);
  });

  it('is idempotent', () => {
    const random = seeded(11);
    for (let i = 0; i < 60; i++) {
      const once = randomDesign(random);
      const twice = resolveDesign(once);
      expect(twice).toEqual(once);
    }
  });

  it('settles the collectors before the pans that follow their number', () => {
    // An inline engine has no banks to give a collector each, whatever a link says.
    const once = resolveDesign({ ...DEFAULT_DESIGN, layout: 'inline', collector: 'bybank', pans: [-0.5, 0.5] });
    expect(once.collector).toBe('single');
    expect(once.pans).toBeNull();
    expect(resolveDesign(once)).toEqual(once);
  });

  it('every random design is geometrically valid in every respect', () => {
    const random = seeded(4242);
    for (let i = 0; i < 300; i++) {
      const d = randomDesign(random);
      for (const key of ['bore', 'stroke', 'rodLength', 'veeAngle', 'intakeValve', 'exhaustValve', 'lift', 'compression', 'rotorE'] as NumericKey[]) {
        const range = paramRange(d, key);
        expect(d[key] as number).toBeGreaterThanOrEqual(range.min - 1e-9);
        expect(d[key] as number).toBeLessThanOrEqual(range.max + 1e-9);
      }
      expect(() => toEngine(d)).not.toThrow();
      expect(d.throws).toHaveLength(d.cylinders);
    }
  });
});

describe('dependent limits', () => {
  it('a longer stroke pulls the rod along', () => {
    const d = base({ stroke: 90, rodLength: 150 });
    const longer = resolveDesign({ ...d, stroke: 200 });
    expect(longer.rodLength).toBeGreaterThanOrEqual(minRodLength(longer.bore, Millimetres(200)));
    expect(longer.rodLength).toBeGreaterThan(150);
  });

  it('the piston skirt always clears the counterweight at bottom dead centre', () => {
    const random = seeded(77);
    for (let i = 0; i < 300; i++) {
      const d = randomDesign(random);
      if (d.layout === 'rotary') continue;
      const cw = safeCounterweight(d.bore, d.stroke, d.rodLength);
      const skirtBottom = d.rodLength - d.stroke / 2 - 0.34 * d.bore;
      expect(skirtBottom).toBeGreaterThan(cw);
    }
  });

  it('a smaller bore shrinks the valves with it', () => {
    const d = base({ bore: 100, intakeValve: 42, exhaustValve: 36 });
    const small = resolveDesign({ ...d, bore: 50 });
    expect(small.intakeValve).toBeLessThanOrEqual(50 * 0.42);
    expect(small.exhaustValve).toBeLessThanOrEqual(50 * 0.38);
    expect(small.lift).toBeLessThanOrEqual(small.intakeValve * 0.55 + 0.5);
  });

  it('valves on one cylinder fit together', () => {
    for (const valvesPerCyl of [2, 3, 4, 5] as const) {
      const d = base({ valvesPerCyl, valvetrain: 'dohc', bore: 86, intakeValve: 200, exhaustValve: 200 });
      expect(d.intakeValve).toBeLessThan(86);
      expect(d.exhaustValve).toBeLessThan(86);
      expect(d.intakeValve + d.exhaustValve).toBeLessThan(86 * 1.05);
    }
  });

  it('a big bore on a short engine forbids a narrow V, and says why', () => {
    const narrow = paramRange(base({ layout: 'vee', bore: 60, stroke: 80 }), 'veeAngle');
    const wide = paramRange(base({ layout: 'vee', bore: 160, stroke: 40 }), 'veeAngle');
    expect(wide.min).toBeGreaterThan(narrow.min);
    expect(wide.minWhy).toBeTruthy();
  });

  it('a rotor keeps a workable R/e', () => {
    const d = base({ layout: 'rotary', cylinders: 2, rotorR: 105, rotorE: 40 });
    expect(d.rotorR / d.rotorE).toBeGreaterThanOrEqual(6.2);
  });

  // The flank that follows the housing at every shaft angle, worked out by sweeping the housing over the rotor.
  it.each([6.5, 7, 9])('a rotary cannot be compressed past what its housing leaves, R/e = %s', (k) => {
    const housing = (a: number): [number, number] => [Math.cos(3 * a) + k * Math.cos(a), Math.sin(3 * a) + k * Math.sin(a)];
    // Distance from the rotor's centre to the housing along a ray fixed in the rotor, with the rotor turned by `turn`.
    const reach = (turn: number, ray: number): number => {
      const cx = Math.cos(3 * turn);
      const cy = Math.sin(3 * turn);
      const dir = turn + ray;
      let lo = dir - 0.6;
      let hi = dir + 0.6;
      const side = (a: number): number => {
        const [x, y] = housing(a);
        return (y - cy) * Math.cos(dir) - (x - cx) * Math.sin(dir);
      };
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (side(mid) < 0) lo = mid;
        else hi = mid;
      }
      const [x, y] = housing(lo);
      return Math.hypot(x - cx, y - cy);
    };
    // The apex sits at ray 0, the next at 120 degrees; the chamber between them is smallest with the flank facing the waist.
    const rays = 240;
    let least = 0;
    for (let i = 0; i < rays; i++) {
      const ray = ((i + 0.5) / rays) * ((2 * Math.PI) / 3);
      let flank = Infinity;
      for (let j = 0; j < 720; j++) flank = Math.min(flank, reach((j / 720) * 2 * Math.PI, ray));
      const wall = reach(Math.PI / 6, ray);
      least += ((wall * wall - flank * flank) / 2) * ((2 * Math.PI) / 3 / rays);
    }
    const ideal = 1 + (3 * Math.sqrt(3) * k) / least;
    expect(idealRotaryCompression(Millimetres(k * 15), Millimetres(15)) / ideal).toBeCloseTo(1, 1.5);
    const d = base({ layout: 'rotary', cylinders: 2, rotorR: k * 15, rotorE: 15, compression: 26 });
    expect(d.compression).toBeLessThan(ideal);
    expect(d.compression).toBeGreaterThan(10);
    expect(paramRange(d, 'compression').maxWhy).toBeTruthy();
  });

  it('a link with a wide rotary and a high compression settles in one pass', () => {
    const once = base({ layout: 'rotary', cylinders: 2, rotorR: 105, rotorE: 400, compression: 26 });
    expect(resolveDesign(once)).toEqual(once);
  });

  it('takes the two-valve heads GM really made: 55.0 mm in the LS3, 55.9 in the LS7', () => {
    for (const [bore, intakeValve, exhaustValve] of [[103.25, 55, 40.4], [104.8, 55.9, 40.9]] as const) {
      const d = base({ layout: 'vee', cylinders: 8, valvetrain: 'ohv', valvesPerCyl: 2, bore, stroke: 92, rodLength: 154, intakeValve, exhaustValve });
      expect(Math.abs(d.intakeValve - intakeValve)).toBeLessThanOrEqual(0.4);
      expect(d.exhaustValve).toBe(exhaustValve);
    }
    expect(designFromSpec(ENGINES.find((e) => e.id === 'v8-cross')!).intakeValve).toBe(55);
  });

  it('switching layouts keeps the other parameters', () => {
    const d = base({ bore: 92, compression: 11.5 });
    const rotary = resolveDesign({ ...d, layout: 'rotary', cylinders: 2 });
    const back = resolveDesign({ ...rotary, layout: 'inline', cylinders: 4 });
    expect(back.bore).toBe(92);
    expect(back.compression).toBe(11.5);
  });
});

describe('crank table', () => {
  it('derives firing from pins, including simultaneous firings', () => {
    const d = base({ cylinders: 2 });
    const plan = firingFromCrank(d, [{ pin: CrankDegrees(0), turn: 0 }, { pin: CrankDegrees(0), turn: 0 }]);
    expect(plan.intervals).toEqual([0, 720]);
    expect(plan.intervals.reduce((a, b) => a + b, 0)).toBe(720);
  });

  it('custom pins give exactly that crank, whatever they are', () => {
    const random = seeded(99);
    for (let i = 0; i < 40; i++) {
      const throws = Array.from({ length: 6 }, () => ({ pin: Math.round(random() * 355), turn: (random() < 0.5 ? 0 : 1) as 0 | 1 }));
      const d = base({ cylinders: 6, crankPreset: 'custom', throws });
      const engine = toEngine(d);
      expect(d.throws).toEqual(throws);
      // Relative pin angles survive the trip through the spec.
      const offset = mod(engine.cylinders.find((c) => c.n === 1)!.pin - throws[0]!.pin, 360);
      for (const c of engine.cylinders) {
        const diff = mod(c.pin - throws[c.n - 1]!.pin - offset, 360);
        expect(Math.min(diff, 360 - diff)).toBeLessThan(1e-6);
      }
    }
  });

  it('even preset fires evenly on every layout', () => {
    for (const layout of LAYOUTS.filter((l) => l !== 'rotary')) {
      for (const cylinders of cylinderChoices(layout)) {
        const d = base({ layout, cylinders });
        const plan = firingFromCrank(d, d.throws);
        // Two pistons of a V180 on one pin reach the top half a turn apart, which only divides 720 evenly by fours.
        if (layout === 'flatvee' && cylinders % 4 !== 0) continue;
        for (const gap of plan.intervals) expect(gap, `${layout} ${cylinders}`).toBeCloseTo(720 / cylinders, 6);
      }
    }
  });

  it('the optimiser finds firing orders as balanced as the textbook ones', () => {
    const shake = (over: DesignPatch) => {
      const b = balance(toEngine(base(over)));
      return b.force1 + b.force2 + b.couple1 + b.couple2;
    };
    expect(shake({ cylinders: 6 })).toBeLessThan(0.02); // inline six: zero
    expect(shake({ layout: 'vee', cylinders: 12, veeAngle: 60 })).toBeLessThan(0.05);
    const i4 = balance(toEngine(base({ cylinders: 4 })));
    expect(i4.force1).toBeLessThan(0.01);
    expect(i4.couple1).toBeLessThan(0.01);
  });

  // A V180's one difference from a boxer: opposed rods share a pin, so opposed pistons move the same way.
  it.each(cylinderChoices('flatvee').map((n) => [n] as const))('a V180 of %s cylinders has one crankpin for every opposed pair', (cylinders) => {
    const d = base({ layout: 'flatvee', cylinders });
    const engine = toEngine(d);
    expect(engine.throws).toHaveLength(cylinders / 2);
    for (const t of engine.throws) expect(t.cylinders).toHaveLength(2);
    // Cylinder 1 rises as the one opposite falls: both pistons go left together.
    const [a, b] = engine.throws[0]!.cylinders.map((n) => engine.cylinders.find((c) => c.n === n)!);
    const deadCentresApart = mod(a!.alpha - a!.pin - (b!.alpha - b!.pin), 360);
    expect(deadCentresApart).toBeCloseTo(180, 6);
    const gaps = firingFromCrank(d, d.throws).intervals;
    expect(gaps.reduce((x, y) => x + y, 0)).toBeCloseTo(720, 6);
    expect(Math.min(...gaps)).toBeGreaterThan((720 / cylinders) * 0.45);
  });

  it('a V180 twelve is as balanced as the Ferrari and Porsche ones of the catalogue', () => {
    const b = balance(toEngine(base({ layout: 'flatvee', cylinders: 12 })));
    for (const v of Object.values(b)) expect(v).toBeLessThan(0.01);
  });

  it('rods share a pin where that costs no balance: 6 throws in a 60° V12, 8 in a 45° V16, 4 in a 90° V8', () => {
    for (const [cylinders, veeAngle] of [[12, 60], [16, 45], [8, 90]] as const) {
      const engine = toEngine(base({ layout: 'vee', cylinders, veeAngle }));
      expect(engine.throws, `V${cylinders}`).toHaveLength(cylinders / 2);
      for (const v of Object.values(balance(engine))) expect(v, `V${cylinders}`).toBeLessThan(0.01);
    }
  });

  it('the angle set a moment before changes nothing: a slider that passes 61 degrees still gives a 60 degree V12 its six pins', () => {
    const at = (cylinders: number, veeAngle: number) => base({ layout: 'vee', cylinders, veeAngle });
    at(12, 61);
    expect(toEngine(at(12, 60)).throws).toHaveLength(6);
    // And back: pins shared at 45 degrees would fire a degree unevenly at 46.
    at(16, 45);
    const off = at(16, 46);
    for (const gap of firingFromCrank(off, off.throws).intervals) expect(gap).toBeCloseTo(45, 6);
  });

  // The search keeps its answers, so each of these is asked in a fresh copy of the module, as after a reload.
  it('a link opens with the crank its author saw, whatever sliders were moved on the way to it', async () => {
    const fresh = async () => {
      vi.resetModules();
      const { resolveDesign: resolve } = await import('../src/designer/constraints.ts');
      return (over: DesignPatch): Design => resolve({ ...DEFAULT_DESIGN, throws: [], crankPreset: 'even', layout: 'vee', ...over });
    };
    for (const cylinders of [6, 10, 12]) {
      const paths: Array<Array<DesignPatch>> = [
        [{ veeAngle: 88 }, { veeAngle: 90 }, { veeAngle: 92 }],
        [{ veeAngle: 58 }, { veeAngle: 62 }],
        [{ veeAngle: 90 }, { veeAngle: 90, stroke: 98 }],
        [{ veeAngle: 60, bore: 70 }, { veeAngle: 60, rodLength: 190, stroke: 70 }],
      ];
      for (const path of paths) {
        const session = await fresh();
        const seen = path.map((over) => session({ cylinders, ...over })).at(-1)!;
        const link = (await fresh())({ cylinders, ...path.at(-1)! });
        expect(link.throws, `V${cylinders} ${JSON.stringify(path)}`).toEqual(seen.throws);
      }
    }
  });

  it('up to eight cylinders no firing order shakes less than the preset, even where a climb by swaps gets stuck', () => {
    // A V8 at 120 degrees: the climb stopped at twice this couple.
    const b = balance(toEngine(base({ layout: 'vee', cylinders: 8, veeAngle: 120 })));
    expect(b.force1 + b.force2 + b.couple1 + b.couple2).toBeLessThan(0.45);
  });

  it('a step that does not divide the circle leaves no pair of cylinders firing together', () => {
    const d = base({ layout: 'vee', cylinders: 14, veeAngle: 51.43 });
    for (const gap of firingFromCrank(d, d.throws).intervals) expect(gap).toBeCloseTo(720 / 14, 6);
  });

  it('flat crank pins are 0 and 180 only; cross crank uses four quadrants', () => {
    const flat = crankForPreset(base({ layout: 'vee', cylinders: 8 }), 'flat');
    expect(new Set(flat.map((t) => t.pin))).toEqual(new Set([0, 180]));
    const cross = crankForPreset(base({ layout: 'vee', cylinders: 8 }), 'cross');
    expect(new Set(cross.map((t) => t.pin))).toEqual(new Set([0, 90, 180, 270]));
  });

  it('big-bang fires in clumps', () => {
    const d = base({ layout: 'vee', cylinders: 4, crankPreset: 'bigbang' });
    const plan = firingFromCrank(d, d.throws);
    expect(Math.max(...plan.intervals)).toBeGreaterThan(Math.min(...plan.intervals) * 2.5);
  });

  it('axis angle agrees with the geometry the spec builds', () => {
    const random = seeded(5);
    for (let i = 0; i < 60; i++) {
      const d = randomDesign(random);
      if (d.layout === 'rotary') continue;
      const engine = toEngine(d);
      for (const c of engine.cylinders) expect(c.alpha).toBeCloseTo(axisAngle(d, c.n), 6);
    }
  });

  it('is deterministic and fast', () => {
    const d = base({ layout: 'w', cylinders: 16 });
    const start = performance.now();
    const order = balancedOrder({ ...d, wAngle: Degrees(91) });
    expect(performance.now() - start).toBeLessThan(400);
    expect(balancedOrder({ ...d, wAngle: Degrees(91) })).toEqual(order);
  });
});

describe('pipes and covers the panel starts from', () => {
  const spec = (d: Design) => designToSpec(d, evaluate(d));

  it('setting each pipe by hand starts from the pipes the engine has', () => {
    const boxer = withLayout(base({ cylinders: 4 }), 'boxer');
    expect(boxer.headerSpread, 'the unequal pipes of a boxer four').toBeGreaterThan(0);
    const catalogue = ENGINES.map((e) => designFromSpec(e)).filter((d) => d.layout !== 'rotary');
    for (const d of [boxer, base({ cylinders: 6 }), withLayout(boxer, 'vr'), withLayout(boxer, 'w'), ...catalogue]) {
      const before = spec(d).exhaust;
      const after = spec(editDesign(d, pipeTables(d))).exhaust;
      expect(after.groups, d.name).toEqual(before.groups);
      const lengths = Array.isArray(before.headerM) ? before.headerM : Array(d.cylinders).fill(before.headerM as number);
      // To the millimetre the panel shows.
      (after.headerM as number[]).forEach((m, i) => expect(Math.abs(m - lengths[i]!), `${d.name}, pipe ${i + 1}`).toBeLessThan(0.000501));
    }
  });

  it('ticking separate pipes and unticking them again gives back the one length and its pipes, however often', () => {
    for (const layout of ['boxer', 'vr', 'w'] as const) {
      const d = withLayout(base({ cylinders: 4 }), layout);
      let back = d;
      for (let i = 0; i < 5; i++) back = editDesign(editDesign(back, pipeTables(back)), onePipeLength(editDesign(back, pipeTables(back))));
      expect(back.headerLengths, layout).toBeNull();
      expect(Math.abs(back.headerLength - d.headerLength), layout).toBeLessThanOrEqual(1);
    }
  });

  it('the colour control shows the covers the 3D draws', () => {
    const covers = PARAM_GROUPS.flatMap((g) => g.params).find((p) => p.kind === 'color')!;
    for (const layout of LAYOUTS) {
      const d = base({ layout });
      expect(covers.kind === 'color' && covers.shown(d), layout).toBe(spec(d).coverColor);
    }
  });
});

describe('catalogue engines open in the designer', () => {
  it.each(ENGINES.map((e) => [e.id, e] as const))('%s keeps its identity', (_id, spec) => {
    const d = designFromSpec(spec);
    const original = buildEngine(spec);
    const engine = toEngine(d);
    expect(d.cylinders).toBe(spec.cylinders);
    expect(engine.displacementCc / original.displacementCc).toBeGreaterThan(0.99);
    expect(engine.displacementCc / original.displacementCc).toBeLessThan(1.01);
  });

  it('a boxer six keeps the same firing gaps', () => {
    const spec = ENGINES.find((e) => e.id === 'b6')!;
    const engine = toEngine(designFromSpec(spec));
    expect(engine.intervals.every((v) => Math.abs(v - 120) < 1e-6)).toBe(true);
  });

  it('a crossplane V8 stays crossplane', () => {
    const engine = toEngine(designFromSpec(ENGINES.find((e) => e.id === 'v8-cross')!));
    expect(engine.throws).toHaveLength(4);
    const first = engine.throws[0]!.angle;
    expect(new Set(engine.throws.map((t) => Math.round(mod(t.angle - first, 360))))).toEqual(new Set([0, 90, 180, 270]));
  });
});

describe('odd presets', () => {
  it.each(ODD_PRESETS.map((p) => [p.id, p] as const))('%s builds and runs', (_id, preset) => {
    const d = preset.design();
    expect(() => toEngine(d)).not.toThrow();
    expect(evaluate(d).peakPower.powerKw).toBeGreaterThan(0);
  });

  it('displacement formula is right for pistons and rotors', () => {
    expect(displacementL(base({ bore: 86, stroke: 86, cylinders: 4 }))).toBeCloseTo(1.998, 2);
    expect(displacementL(base({ layout: 'rotary', cylinders: 1, rotorR: 105, rotorE: 15, rotorWidth: 80 }))).toBeCloseTo(0.6546, 3);
  });
});

describe('links', () => {
  it('round-trips a design', () => {
    const random = seeded(31);
    for (let i = 0; i < 30; i++) {
      const d = randomDesign(random);
      expect(decodeDesign(encodeDesign(d))).toEqual(d);
    }
  });

  it('round-trips a custom crank', () => {
    const throws = Array.from({ length: 4 }, (_, i) => ({ pin: i * 37, turn: (i % 2) as 0 | 1 }));
    const d = base({ crankPreset: 'custom', throws });
    expect(decodeDesign(encodeDesign(d))).toEqual(d);
  });

  it('keeps Cyrillic names', () => {
    const d = base({ name: 'Мій дивний V7 ©' });
    expect(decodeDesign(encodeDesign(d))?.name).toBe('Мій дивний V7 ©');
  });

  it('a link cannot smuggle in values the model does not know', () => {
    const d = decodeDesign(btoa(JSON.stringify({ fuel: 'nitro', muffler: 'x', layout: 'radial', charger: 7, valvesPerCyl: 99, name: 'x'.repeat(500), balanceShafts: 9 })));
    expect(d).not.toBeNull();
    expect(d!.fuel).toBe(DEFAULT_DESIGN.fuel);
    expect(d!.muffler).toBe(DEFAULT_DESIGN.muffler);
    expect(d!.layout).toBe(DEFAULT_DESIGN.layout);
    expect(d!.name.length).toBeLessThanOrEqual(80);
    expect(() => evaluate(d!)).not.toThrow();
    expect(Number.isFinite(evaluate(d!).peakPower.powerKw)).toBe(true);
  });

  it('a link cannot push the pops outside their range', () => {
    const decode = (pops: unknown): number | null | undefined => decodeDesign(btoa(JSON.stringify({ pops })))?.pops;
    expect(decode(50)).toBe(1);
    expect(decode(-3)).toBe(0);
    expect(decode(0.4)).toBe(0.4);
    expect(decode(null)).toBeNull();
  });

  it('rejects garbage without throwing', () => {
    expect(decodeDesign('@@@not base64')).toBeNull();
    expect(decodeDesign('')).toBeNull();
    expect(decodeDesign(btoa('[1,2,3'))).toBeNull();
    const hostile = btoa(JSON.stringify({ bore: 'wide', cylinders: 'x', __proto__: { y: 1 }, nope: 1, throws: [[1], 'a'] }));
    expect(() => decodeDesign(hostile)).not.toThrow();
    expect(decodeDesign(hostile)?.bore).toBe(DEFAULT_DESIGN.bore);
  });

  it('a link made before a default changed still opens the same engine', () => {
    // Links leave out what equals the base they are written against, and the spring was 700 N there until it became 400.
    const old = btoa(JSON.stringify({ bore: 90, rpmLimit: 9000 }));
    expect(decodeDesign(old)?.springForce).toBe(700);
    expect(decodeDesign('e30')?.springForce).toBe(700);
    expect(decodeDesign(encodeDesign(base()))).toEqual(base());
    expect(base().springForce).toBe(400);
  });

  it('a default design makes a short link', () => {
    expect(encodeDesign(base()).length).toBeLessThan(40);
  });
});

describe('the name of a changed engine', () => {
  const real = Object.entries(ENGINE_VARIANTS).flatMap(([page, { variants }]) => variants.map((v) => engineById(`${page}/${v.id}`)!));
  it.each([...ENGINES, ...real].map((e) => [e.id, designFromSpec(e)] as const))('%s: a changed engine says so, whichever change came first', (_id, made) => {
    const changed = `Мій ${made.name}, змінений`;
    expect(editDesign(made, { ignitionOffset: made.ignitionOffset - 2 }).name).toBe(changed);
    expect(editDesign(made, { layout: made.layout === 'inline' ? 'vee' : 'inline' }).name).toBe(changed);
  });

  it('is written once, and never over the visitor\'s own', () => {
    const made = designFromSpec(ENGINES[0]!);
    const once = editDesign(made, { boostBar: 0.4 });
    expect(editDesign(once, { boostBar: 0.6 }).name).toBe(once.name);
    const mine = editDesign(made, { name: 'Блискавка' });
    expect(mine.factory).toEqual(made.factory);
    expect(editDesign(mine, { boostBar: 0.6 }).name).toBe('Блискавка');
    expect(editDesign(mine, { layout: 'boxer' }).name).toBe('Блискавка');
  });

  it('a colour or the oil\'s fill leaves the engine the car\'s own', () => {
    const made = designFromSpec(ENGINES[0]!);
    expect(editDesign(made, { coverColor: '#112233' }).name).toBe(made.name);
    expect(editDesign(made, { oilL: 5 }).name).toBe(made.name);
  });
});
