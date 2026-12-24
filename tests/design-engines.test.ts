// The engines of real cars that the engine designer stands for (src/data/design-engines.ts): the code a car record
// holds is the design written beside it, the model lands on the published figures, and what the site stores is current.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { carEngineSpec } from '../src/data/car-engine.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { DESIGN_ENGINE_PREFIX, DESIGN_ENGINES, engineHref, MEMZ_969A } from '../src/data/design-engines.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { axisAngle } from '../src/designer/crank.ts';
import { DEFAULT_DESIGN, displacementL, type Design } from '../src/designer/design.ts';
import { diagnose } from '../src/designer/diagnostics.ts';
import { LOUDNESS_TARGET_DB, measureTrim } from '../src/designer/loudness.ts';
import { evaluate } from '../src/designer/physics.ts';
import { BalanceForces, massesOf } from '../src/engine/balance-forces.ts';
import { blockCamMm, buildEngine } from '../src/engine/kinematics.ts';
import { mapValue, peakTorque } from '../src/engine/torque-map.ts';
import { DESIGN_ENGINE, engineSource } from '../src/gearbox-designer/engine-source.ts';
import { CrankDegrees, CrankRpm, HP_PER_KW } from '../src/shared/units.ts';
import { reachable } from './import-graph.ts';

const codeOf = (id: string): string => id.slice(DESIGN_ENGINE_PREFIX.length);

/** The readable design with its crank: even firing in the order written, each pin where its cylinder's axis asks. */
function designOf({ design, firing }: (typeof DESIGN_ENGINES)[number]): Design {
  const d = { ...DEFAULT_DESIGN, ...design, throws: firing.map(() => ({ pin: 0, turn: 0 })) } as Design;
  firing.forEach((n, i) => {
    const fire = (i * 720) / firing.length;
    d.throws[n - 1] = { pin: CrankDegrees((((axisAngle(d, n) - fire) % 360) + 360) % 360), turn: fire >= 360 ? 1 : 0 };
  });
  return resolveDesign(d);
}

describe.each(DESIGN_ENGINES.map((e) => [e.facts.engineCode, e] as const))('%s', (_code, own) => {
  const design = decodeDesign(codeOf(own.id))!;
  const spec = carEngineSpec(own.id)!;

  it('is the design written beside its code, in the reach of every id reader', () => {
    expect(encodeDesign(designOf(own))).toBe(codeOf(own.id));
    expect(DESIGN_ENGINE).toBe(DESIGN_ENGINE_PREFIX);
    expect(spec.firingOrder).toEqual(own.firing);
    expect(engineSource(own.id)).not.toBeNull();
  });

  it('runs without a fatal diagnosis and keeps the measured trim of its sound', () => {
    expect(diagnose(design, evaluate(design)).filter((d) => d.severity === 'fatal')).toEqual([]);
    expect(spec.tuning?.trim).toBe(own.trim);
    expect(Math.abs(measureTrim(spec, LOUDNESS_TARGET_DB) / own.trim - 1)).toBeLessThan(0.02);
  });

  it('has its facts from the list, and a page of no catalogue', () => {
    expect(engineFacts(own.id)).toBe(own.facts);
    expect(engineById(own.id)).toBeUndefined();
    expect(CAR_LIST.some((car) => car.engine === own.id)).toBe(true);
    expect(engineHref(own.id)).toBe(`#/designer/${codeOf(own.id)}`);
  });
});

describe('MeMZ-969A against the plant\'s figures', () => {
  const { map } = engineSource(MEMZ_969A.id)!;
  const nm = (rpm: number) => mapValue(map, map.wotNm, CrankRpm(rpm));
  const hp = (rpm: number) => ((nm(rpm) * rpm * Math.PI) / 30000) * HP_PER_KW;

  it('is a 90° V4 of 76 × 66 mm, 1198 cm³', () => {
    const d = decodeDesign(codeOf(MEMZ_969A.id))!;
    expect(d).toMatchObject({ layout: 'vee', cylinders: 4, veeAngle: 90, bore: 76, stroke: 66 });
    expect(displacementL(d) * 1000).toBeCloseTo(1198, 0);
  });

  it('breathes by its valves of 34 and 32 mm and its timing of 20/60 and 60/20', () => {
    const d = decodeDesign(codeOf(MEMZ_969A.id))!;
    expect(d).toMatchObject({ intakeValve: 34, exhaustValve: 32, intakeDuration: 20 + 180 + 60, exhaustDuration: 60 + 180 + 20 });
    // The lobes stand 110° either side of top centre: half of 180 + 60 − 20.
    expect(d.lobeSeparation).toBe((180 + 60 - 20) / 2);
  });

  it('has the balance shaft of the repair manual: in the hollow camshaft, against the crank, a weight at each end', () => {
    const own = carEngineSpec(MEMZ_969A.id)!;
    const e = buildEngine(own);
    const { shafts } = new BalanceForces(e, massesOf(own));
    expect(shafts.map((s) => [s.order, s.sense, s.weights.length])).toEqual([[1, -1, 2]]);
    const [shaft] = shafts;
    expect({ x: shaft!.x, y: shaft!.y }).toEqual(blockCamMm(e));
    const [a, b] = shaft!.weights;
    expect(a!.z).toBeCloseTo(-b!.z, 6);
    // It takes out the couple the counterweights leave, which is what the manual has it for.
    const bare = new BalanceForces(e, { ...massesOf(own), shafts: 0 });
    expect(bare.residual().couple1 / bare.primary).toBeGreaterThan(0.05);
    expect(new BalanceForces(e, massesOf(own)).residual().couple1 / bare.primary).toBeLessThan(1e-6);
  });

  it('gives the 42 hp gross at 4200 rpm and the 74.5 N·m gross at 2700–2900 rpm within 2 %, the nominal 40 within 10 %', () => {
    expect(Math.abs(hp(4200) / 42 - 1)).toBeLessThan(0.02);
    for (const rpm of [2700, 2800, 2900]) expect(Math.abs(nm(rpm) / 74.5 - 1), `${rpm} rpm`).toBeLessThan(0.02);
    for (const rpm of [4200, 4300, 4400]) expect(Math.abs(hp(rpm) / 40 - 1), `${rpm} rpm`).toBeLessThan(0.1);
    // The peaks stand where the maker has them, within 10 % in speed too.
    const powers = map.rpm.map(hp);
    expect(Math.abs(map.rpm[powers.indexOf(Math.max(...powers))]! / 4200 - 1)).toBeLessThan(0.1);
    expect(Math.abs(peakTorque(map).rpm / 2800 - 1)).toBeLessThan(0.1);
  });
});

describe('in English', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('the link opens the designer on the same design under its Latin name', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    // As the site loads it: behind a chunk, before which the shell's words are registered.
    const { withDictionaries } = await import('../src/i18n/dictionaries.ts');
    const en = await withDictionaries([], () => import('../src/data/design-engines.ts'));
    const href = en.engineHref(MEMZ_969A.id);
    const d = decodeDesign(href.slice('#/designer/'.length))!;
    expect(d.name).toBe('MeMZ-969A');
    expect({ ...d, name: '' }).toEqual({ ...decodeDesign(codeOf(MEMZ_969A.id))!, name: '' });
  });
});

it('the list is light: neither the catalogue nor the model comes with it', () => {
  const files = [...reachable('src/data/design-engines.ts')];
  for (const heavy of ['src/data/engines.ts', 'src/designer/physics.ts', 'src/designer/constraints.ts']) expect(files).not.toContain(heavy);
});
