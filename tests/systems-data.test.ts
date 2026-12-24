import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { CATALOGUE, ENGINES, engineById, pageChoices } from '../src/data/engines.ts';
import { catalogueDesign } from '../src/designer/catalogue.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design, type DesignPatch } from '../src/designer/design.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designFromSpec, editDesign, randomDesign } from '../src/designer/presets.ts';
import { SYSTEM_KEYS, fuelSystemsFor, systemsOfDesign } from '../src/designer/systems.ts';
import { designToSpec } from '../src/designer/to-spec.ts';
import { COOLINGS, FUEL_SYSTEMS, IGNITIONS, OIL_COOLERS, OIL_PUMP_DRIVES } from '../src/engine/systems-spec.ts';

const seeded = (seed: number): (() => number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

const base = (over: DesignPatch = {}): Design => resolveDesign({ ...DEFAULT_DESIGN, throws: [], ...over });

/** Anything a link could carry for the new fields, valid or not. */
const junk = (random: () => number): DesignPatch => {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const any = [null, 'nonsense', 3, true, false, undefined, {}];
  return {
    fuelSystem: pick([...FUEL_SYSTEMS, ...any]),
    railMaxBar: pick([350, -5, 1e9, Number.NaN, ...any]),
    cooling: pick([...COOLINGS, ...any]),
    oilCooler: pick([...OIL_COOLERS, ...any]),
    ignition: pick([...IGNITIONS, ...any]),
    oilPump: pick([...OIL_PUMP_DRIVES, ...any]),
    sparkPlugs: pick([1, 2, ...any]),
    pistonJets: pick(any),
    glowPlugs: pick(any),
    oilFilter: pick(any),
  } as unknown as DesignPatch;
};

describe('systems fields in a design', () => {
  it('resolve idempotently from anything a link may carry', () => {
    const random = seeded(17);
    for (let i = 0; i < 300; i++) {
      const once = resolveDesign({ ...randomDesign(random), ...junk(random) });
      expect(resolveDesign(once)).toEqual(once);
      for (const key of ['pistonJets', 'glowPlugs', 'oilFilter'] as const) expect([null, true, false]).toContain(once[key]);
      if (once.fuelSystem !== null) expect(fuelSystemsFor(once)).toContain(once.fuelSystem);
      if (once.railMaxBar !== null) {
        expect(once.railMaxBar).toBeGreaterThanOrEqual(100);
        expect(once.railMaxBar).toBeLessThanOrEqual(700);
        expect(['direct', 'dual']).toContain(systemsOfDesign(once).fuelSystem);
      }
      expect(once.cooling === null || COOLINGS.includes(once.cooling)).toBe(true);
      expect(once.sparkPlugs === null || once.sparkPlugs === 1 || once.sparkPlugs === 2).toBe(true);
    }
  });

  it('a fuel system that no longer fits falls back to derived, and never sets the injection', () => {
    const carb = base({ fuelSystem: 'carburettor' });
    expect(carb.fuelSystem).toBe('carburettor');
    const direct = resolveDesign({ ...carb, directInjection: true });
    expect(direct.fuelSystem).toBeNull();
    expect(systemsOfDesign(direct).fuelSystem).toBe('direct');
    const asked = base({ fuelSystem: 'direct', directInjection: false });
    expect(asked.directInjection).toBe(false);
    expect(asked.fuelSystem).toBeNull();
  });

  it('never changes the power model', () => {
    const random = seeded(5);
    for (let i = 0; i < 12; i++) {
      const d = randomDesign(random);
      const before = JSON.stringify(evaluate(d));
      const after = JSON.stringify(evaluate(resolveDesign({ ...d, ...junk(random) })));
      expect(after).toBe(before);
    }
  });

  it('survives a link', () => {
    const d = base({ layout: 'vee', cylinders: 12, veeAngle: 60, fuelSystem: 'carburettor', cooling: 'fan', pistonJets: false, oilFilter: false });
    expect(decodeDesign(encodeDesign(d))).toEqual(d);
    // The systems add nothing: only the spring, whose default changed since the first links, is written.
    expect(Object.keys(JSON.parse(atob(encodeDesign(base()))) as object)).toEqual(['springForce']);
  });
});

describe('derived systems', () => {
  it('follow the fuel, the injection and the charger', () => {
    expect(systemsOfDesign(base())).toMatchObject({ fuelSystem: 'port', cooling: 'liquid', ignition: 'coil-on-plug', sparkPlugs: 1, pistonJets: false, oilCooler: 'none' });
    expect(systemsOfDesign(base({ directInjection: true }))).toMatchObject({ fuelSystem: 'direct' });
    const diesel = systemsOfDesign(base({ fuel: 'diesel', lambda: 1.5, compression: 18, charger: 'turbo', directInjection: true }));
    expect(diesel).toMatchObject({ fuelSystem: 'common-rail', sparkPlugs: 0, ignition: null, glowPlugs: true, pistonJets: true, oilCooler: 'coolant' });
    expect(systemsOfDesign(base({ fuel: 'diesel', lambda: 1.5, compression: 21 })).fuelSystem).toBe('diesel-idi');
    expect(systemsOfDesign(base({ fuelSystem: 'carburettor' })).ignition).toBe('distributor');
    expect(systemsOfDesign(base({ cooling: 'fan' })).oilCooler).toBe('air');
    expect(systemsOfDesign(base({ charger: 'roots' }))).toMatchObject({ supercharger: 'roots', pistonJets: true });
  });

  it('a rotary keeps the hardware its construction fixes', () => {
    const r = systemsOfDesign(base({ layout: 'rotary', cylinders: 2, cooling: 'fan', pistonJets: true, sparkPlugs: 1, oilPump: 'crank' }));
    expect(r).toMatchObject({ cooling: 'liquid', pistonJets: false, oilPump: 'chain' });
    // Two plugs per chamber are the usual choice, not a law: Mercedes ran one.
    expect(r.sparkPlugs).toBe(1);
    expect(systemsOfDesign(base({ layout: 'rotary', cylinders: 2, sparkPlugs: null })).sparkPlugs).toBe(2);
  });

  it('carry the mixture and the ignition offset the power model uses', () => {
    const s = systemsOfDesign(base({ lambda: 0.82, ignitionOffset: -6 }));
    expect(s.lambda).toBe(0.82);
    expect(s.ignitionOffset).toBe(-6);
  });
});

describe('editDesign and the systems fields', () => {
  const catalogue = designFromSpec(engineById('v8-cross')!);

  it('a systems field keeps the factory figures', () => {
    for (const [key, value] of [['fuelSystem', 'carburettor'], ['cooling', 'fan'], ['pistonJets', true], ['oilFilter', false], ['oilPump', 'shaft']] as const) {
      expect(editDesign(catalogue, { [key]: value }).factory).not.toBeNull();
    }
  });

  it('an engineering change leaves the rail its pressure: a Z06 with other pistons keeps its 350 bar pump', () => {
    const z06 = editDesign(designFromSpec(engineById('v8-flat/corvette-z06-c8-lt6')!), { compression: 11 });
    expect(z06.factory).toBeNull();
    expect(systemsOfDesign(z06).railMaxBar).toBe(350);
    expect(decodeDesign(encodeDesign(z06))).toEqual(z06);
    expect(systemsOfDesign(editDesign(z06, { directInjection: false })).railMaxBar).toBeUndefined();
  });

  it('switching the injection resets the fuel system', () => {
    const carb = editDesign(base(), { fuelSystem: 'carburettor' });
    expect(editDesign(carb, { directInjection: true }).fuelSystem).toBeNull();
  });

  it('a new charger lets piston jets and the oil cooler follow it', () => {
    const plain = editDesign(base(), { pistonJets: false, oilCooler: 'none' });
    const turbo = editDesign(plain, { charger: 'turbo' });
    expect(turbo.pistonJets).toBeNull();
    expect(systemsOfDesign(turbo)).toMatchObject({ pistonJets: true, oilCooler: 'coolant' });
  });

  it('a new fuel system brings its own ignition', () => {
    const cop = editDesign(base(), { ignition: 'coil-on-plug' });
    expect(systemsOfDesign(editDesign(cop, { fuelSystem: 'carburettor' })).ignition).toBe('distributor');
  });
});

describe('catalogue systems', () => {
  const all = ENGINES.flatMap((page) => pageChoices(page.id).map((c) => engineById(c.id)!));

  it('every engine carries its systems', () => {
    for (const spec of all) expect(spec.systems, spec.id).toBeDefined();
  });

  it('a diesel has no spark', () => {
    for (const spec of all.filter((s) => s.fuel === 'diesel')) {
      expect(spec.systems!.sparkPlugs, spec.id).toBe(0);
      expect(spec.systems!.ignition, spec.id).toBeNull();
    }
  });

  it('carries each engine’s own hardware, and no variant inherits its page’s', () => {
    const expected: Record<string, Partial<Record<'cooling' | 'fuelSystem' | 'ignition' | 'sparkPlugs' | 'glowPlugs' | 'oilFilter', unknown>>> = {
      i1: { cooling: 'ram', fuelSystem: 'port' },
      'i1/ktm-690-duke': { cooling: 'liquid', sparkPlugs: 2 },
      'i1/vespa-gts-300-hpe': { cooling: 'liquid', sparkPlugs: 1 },
      'i1/honda-cg125': { cooling: 'ram', fuelSystem: 'carburettor', ignition: 'distributor' },
      b2: { cooling: 'fan', fuelSystem: 'carburettor', ignition: 'wasted-spark' },
      'b2/bmw-r1250': { cooling: 'liquid', fuelSystem: 'port', ignition: 'coil-on-plug' },
      'b4/beetle-1600': { cooling: 'fan', fuelSystem: 'carburettor', oilFilter: false },
      'b6/porsche-993-carrera': { cooling: 'fan', sparkPlugs: 2, ignition: 'distributor' },
      v2: { cooling: 'ram', sparkPlugs: 2 },
      'v2/ducati-1299-panigale': { cooling: 'liquid', sparkPlugs: 1 },
      'v2/hd-pan-america-revolution-max': { cooling: 'liquid' },
      f12: { fuelSystem: 'mechanical', ignition: 'distributor' },
      'f12/ferrari-f512m': { fuelSystem: 'port', ignition: 'coil-on-plug' },
      'f12/ferrari-512bb': { fuelSystem: 'carburettor' },
      i6d: { fuelSystem: 'diesel-pump', glowPlugs: false, sparkPlugs: 0, ignition: null },
      'i6d/bmw-530d-b57': { fuelSystem: 'common-rail', glowPlugs: true },
      'i6d/toyota-1hd-fte': { fuelSystem: 'diesel-pump' },
      i4d: { fuelSystem: 'unit-injector' },
      'i4d/mercedes-240d-om616': { fuelSystem: 'diesel-idi' },
      r2: { ignition: 'wasted-spark', sparkPlugs: 2 },
      'r2/rx8-renesis': { ignition: 'coil-on-plug' },
      'r2/cosmo-l10a': { fuelSystem: 'carburettor', ignition: 'distributor' },
      v8: { fuelSystem: 'port' },
    };
    for (const [id, facts] of Object.entries(expected)) {
      const spec = engineById(id === 'v8' ? 'v8-cross' : id)!;
      expect(spec, id).toBeDefined();
      for (const [key, value] of Object.entries(facts)) expect(spec.systems![key as keyof typeof facts], `${id} ${key}`).toEqual(value);
    }
  });

  it('names every systems field it could not check, in words the article knows', async () => {
    const { FIELD_NAMES } = await import('../src/ui/article.ts');
    for (const [page, { base, variants }] of Object.entries(ENGINE_VARIANTS)) {
      for (const facts of [base, ...variants]) {
        for (const name of facts.unverified.filter((n) => (SYSTEM_KEYS as readonly string[]).includes(n))) expect(FIELD_NAMES[name], `${page} ${name}`).toBeDefined();
      }
    }
  });

  it('a variant without facts of its own gets what its own design implies, not its page', () => {
    for (const entry of CATALOGUE) {
      for (const variant of ENGINE_VARIANTS[entry.id]?.variants ?? []) {
        if (variant.systems) continue;
        const own = catalogueDesign(entry, variant);
        const derived = resolveDesign({ ...own, ...Object.fromEntries(SYSTEM_KEYS.map((k) => [k, null])) });
        expect(systemsOfDesign(own), `${entry.id}/${variant.id}`).toEqual(systemsOfDesign(derived));
      }
    }
  });

  it('every design is the same through designToSpec as through the catalogue', () => {
    for (const spec of all) {
      const d = designFromSpec(spec);
      const { breathing, ...systems } = designToSpec({ ...d, factory: null }, evaluate({ ...d, factory: null })).systems!;
      // The model that has run brings its filling along.
      expect(breathing!.ve.length, spec.id).toBe(breathing!.rpm.length);
      expect(systems, spec.id).toEqual(spec.systems);
    }
  });
});

describe('words', () => {
  const walk = (dir: string): string[] =>
    !existsSync(dir) ? [] : readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : path.endsWith('.ts') ? [path] : [];
    });

  it('the site says «олива», never «масло»', () => {
    const files = [...walk('src/i18n'), ...walk('src/designer'), ...walk('src/ui'), ...walk('src/scene'), ...walk('src/systems')];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n').filter((line) => /масл/i.test(line));
      expect(lines, file).toEqual([]);
    }
  });
});
