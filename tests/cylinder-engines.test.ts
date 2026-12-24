// The ways to the page «Inside the cylinder» and the engines it takes: every piston engine of the site and any design of
// the engine designer. Its cycle is held against the performance model the rest of the site speaks from: both have the
// same air, so what the gas gives the piston in the cylinder has to be what evaluate() gets out of the engine and loses in it.

import { describe, expect, it, vi } from 'vitest';
import { CYLINDER_ENGINES } from '../src/data/cylinder-engines.ts';
import { ENGINES, engineById, pageChoices } from '../src/data/engines.ts';
import { encodeDesign } from '../src/designer/codec.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design } from '../src/designer/design.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees } from '../src/shared/units.ts';
import { parseRoute } from '../src/shell/routes.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { articleHtml } = await import('../src/ui/article.ts');
const { cylinderChoice, DEFAULT_CYLINDER } = await import('../src/ui/cylinder/choice.ts');
const { KINDS, kindOf } = await import('../src/ui/cylinder/kinds.ts');
const { atRevs, CylinderRun, finish } = await import('../src/ui/cylinder/run.ts');

const ALL = ENGINES.flatMap((e) => pageChoices(e.id).map((c) => c.id));
const isPiston = (id: string): boolean => engineById(id)!.layout.kind !== 'wankel';
const PISTON = ALL.filter(isPiston);

const open = (address: string) => {
  const choice = cylinderChoice(parseRoute(address));
  const kind = KINDS[kindOf(choice.spec)];
  const run = kind.run(buildEngine(choice.spec), choice.design);
  finish(run.prepare());
  return { choice, kind, run };
};
const designed = (over: Partial<Design>): Design => resolveDesign({ ...DEFAULT_DESIGN, throws: [], factory: null, ...over });

/** Mean pressure the performance model has the gas press with over the two strokes with the valves shut, bar, at some revs. */
function pressedByModel(design: Design, rpm: number): { gross: number; retard: number } {
  const points = evaluate(design).points.map((p) => {
    // The energy's friction has the accessories in it, as shares of the same fuel.
    const friction = (p.energy.friction / p.energy.brake) * p.bmepBar;
    return { rpm: p.rpm, gross: p.bmepBar + friction + p.pumpingBar, retard: p.knockRetard };
  });
  return { gross: atRevs(points, rpm, 'gross'), retard: atRevs(points, rpm, 'retard') };
}

/**
 * Engines whose cylinder parts from the performance model by more than 15 %, with the range each is in. The petrol ones are
 * held back by knock: the two models have one formula for it over two charges, and the cylinder's end gas is squeezed by a
 * flame of its own, so its limit falls elsewhere.
 */
const APART: Record<string, { from: number; to: number; why: 'waits longer' | 'loses less' | 'as every diesel' }> = {
  // The spark waits 12 to 28° longer than the performance model's; at that one's spark the two agree.
  'v8-cross/camaro-ss-lt1': { from: 0.75, to: 0.85, why: 'waits longer' },
  i3: { from: 0.79, to: 0.85, why: 'waits longer' },
  'i3/bmw-i8-15': { from: 0.79, to: 0.85, why: 'waits longer' },
  // Both hold it back by about 25°, which the performance model charges a fifth of the work for and the cylinder an eighth.
  'v8-flat/mclaren-720s-m840t': { from: 1.15, to: 1.25, why: 'loses less' },
  // The cylinder is 8 to 15 % above for every diesel: this one is a hair past the line, with nothing of its own behind it.
  'i6d/mercedes-s400d-om656': { from: 1.15, to: 1.18, why: 'as every diesel' },
};

describe('the engines of the cylinder page', () => {
  it('are all of the site\'s with pistons: each cycle is finite and gives what evaluate has from the same air', () => {
    const seen: string[] = [];
    const diesels: number[] = [];
    const late: Array<{ id: string; ratio: number }> = [];
    for (const id of PISTON) {
      const { choice, kind, run } = open(`#/cylinder/${id}`);
      expect(choice.id).toBe(id);
      expect(choice.refused, id).toBeNull();
      const { record } = run.shown!;
      for (const list of [record.pressure, record.volume, record.freshTemperature, record.burntTemperature]) expect(list.every((v) => Number.isFinite(v) && v > 0), id).toBe(true);
      expect(run.share(run.shown), id).toBe(1);
      for (const { text } of kind.result(run, false, false)) expect(text, id).not.toMatch(/NaN|undefined|null|\{/);
      // What the page says of the engine is the engine's own, whatever the sliders offer.
      expect(Math.abs(run.factory.compression - choice.spec.compression), id).toBeLessThan(0.051);

      const model = pressedByModel(choice.design, run.setup.rpm);
      const ratio = record.sums.grossPressure / 1e5 / model.gross;
      const apart = APART[id];
      if (choice.spec.fuel === 'diesel' && !apart) diesels.push(ratio);
      if (!apart) {
        expect(Math.abs(ratio - 1), `${id} ${ratio.toFixed(2)}`).toBeLessThan(0.15);
        continue;
      }
      seen.push(id);
      expect(ratio, id).toBeGreaterThan(apart.from);
      expect(ratio, id).toBeLessThan(apart.to);
      // The reason given is the reason.
      if (apart.why === 'as every diesel') {
        late.push({ id, ratio });
        continue;
      }
      const petrol = new CylinderRun(run.engine, choice.design);
      finish(petrol.prepare());
      const { most, best } = petrol.sparks!;
      const grossAt = (spark: number): number => {
        finish(petrol.change({ ...petrol.factory, spark: spark as CrankDegrees }, false));
        return petrol.shown!.record.sums.grossPressure / 1e5;
      };
      if (apart.why === 'waits longer') {
        expect(best - most, id).toBeGreaterThan(model.retard + 10);
        expect(Math.abs(grossAt(most + model.retard) / model.gross - 1), id).toBeLessThan(0.1);
      } else {
        expect(Math.abs(best - most - model.retard), id).toBeLessThan(5);
        expect(grossAt(most + model.retard) / grossAt(most), id).toBeGreaterThan(0.85);
      }
    }
    expect(new Set(seen)).toEqual(new Set(Object.keys(APART)));
    // One bias of the two models, not a dozen: all diesels lie in a narrow band above, and the exception next to its top.
    expect(Math.min(...diesels)).toBeGreaterThan(1.05);
    for (const { id, ratio } of late) expect(ratio - Math.max(...diesels), id).toBeLessThan(0.02);
  }, 240_000);

  it('leave the list with the kinds the plan asks for, the page\'s own first', () => {
    expect(new Set(CYLINDER_ENGINES).size).toBe(CYLINDER_ENGINES.length);
    expect(CYLINDER_ENGINES[0]).toBe(DEFAULT_CYLINDER);
    const specs = CYLINDER_ENGINES.map((id) => engineById(id)!);
    expect(specs.some((s) => s.cylinders === 4 && s.fuel === 'petrol' && s.aspiration === 'turbo')).toBe(true);
    expect(specs.some((s) => s.cylinders === 2 && s.fuel === 'petrol')).toBe(true);
    expect(specs.some((s) => s.cylinders === 8)).toBe(true);
    const diesels = PISTON.map((id) => engineById(id)!).filter((s) => s.fuel === 'diesel');
    const long = Math.max(...diesels.map((s) => s.stroke / s.bore));
    expect(specs.some((s) => s.fuel === 'diesel' && s.stroke / s.bore === long)).toBe(true);
  });

  it('open from every article, and a rotary\'s article has no way there', () => {
    for (const id of ALL) {
      const links = [...articleHtml(buildEngine(engineById(id)!)).matchAll(/href="(#\/cylinder[^"]*)"/g)].map((m) => m[1]!);
      expect(links, id).toEqual(isPiston(id) ? [`#/cylinder/${id}`] : []);
      if (links[0]) expect(cylinderChoice(parseRoute(links[0])), id).toMatchObject({ id, refused: null });
    }
  });
});

describe('a design of the engine designer on the cylinder page', () => {
  it('has the design\'s own cylinder, air and name', () => {
    const design = designed({ name: 'Мій', bore: 90, stroke: 70, compression: 12, fuel: 'ai98', charger: 'turbo', boostBar: 0.8 });
    const code = encodeDesign(design);
    const { choice, run } = open(`#/cylinder/design/${code}`);
    expect(choice).toMatchObject({ id: `design/${code}`, name: 'Мій', refused: null });
    expect(run.own.bore).toBeCloseTo(0.09, 9);
    expect(run.own.stroke).toBeCloseTo(0.07, 9);
    expect(run.factory).toMatchObject({ compression: 12, fuel: 'ai98', lambda: design.lambda });
    const { gross } = pressedByModel(design, run.setup.rpm);
    expect(Math.abs(run.shown!.record.sums.grossPressure / 1e5 / gross - 1)).toBeLessThan(0.25);
  });

  it('is the catalogue\'s engine while nothing in it was changed', () => {
    for (const id of [DEFAULT_CYLINDER, 'i4d']) {
      const own = open(`#/cylinder/${id}`).run;
      const { choice, run } = open(`#/cylinder/design/${encodeDesign(designFromSpec(engineById(id)!))}`);
      expect(run.factory, id).toEqual(own.factory);
      expect(run.shown!.record.sums.netWork / own.shown!.record.sums.netWork, choice.name).toBeCloseTo(1, 6);
    }
  });

  it('opens however odd it is, and says its work in joules where it does not work', () => {
    const odd: Partial<Design>[] = [
      { compression: 4 }, { compression: 26 }, { exhaustValve: 10 }, { exhaustDuration: 340 }, { lambda: 0.65 }, { lambda: 1.5 }, { bore: 220, stroke: 20 }, { rpmLimit: 1500 },
      // Squeezed too little to light, once with a turbo whose pressure alone still turns it, and with more fuel than air.
      { fuel: 'diesel', compression: 10.5 }, { fuel: 'diesel', compression: 4, charger: 'turbo', boostBar: 1 }, { fuel: 'diesel', compression: 26, lambda: 0.65 },
    ];
    for (const over of odd) {
      const { kind, run } = open(`#/cylinder/design/${encodeDesign(designed(over))}`);
      const what = JSON.stringify(over);
      expect(Number.isFinite(run.factoryWork), what).toBe(true);
      expect(run.factory.compression, what).toBeCloseTo(designed(over).compression, 1);
      expect(Math.abs(run.factory.lambda - designed(over).lambda), what).toBeLessThan(0.026);
      for (const short of [true, false]) {
        const said = kind.result(run, short, false).map(({ text }) => text).join(' ');
        expect(said, what).not.toMatch(/NaN|undefined|null|\{/);
        expect(/Робота -?[\d\s]+ Дж/.test(said), `${what} ${said}`).toBe(run.shown!.record.sums.efficiency < 0.05);
      }
    }
  });

  it('gives way to the page\'s own engine where it has rotors or its code cannot be read', () => {
    const shown = (address: string) => {
      const { id, refused } = cylinderChoice(parseRoute(address));
      return [id, refused];
    };
    expect(shown(`#/cylinder/design/${encodeDesign(designed({ layout: 'rotary', cylinders: 2 }))}`)).toEqual([DEFAULT_CYLINDER, 'rotary']);
    expect(shown('#/cylinder/design/not-a-code')).toEqual([DEFAULT_CYLINDER, 'unread']);
    expect(shown('#/cylinder/design')).toEqual([DEFAULT_CYLINDER, 'unread']);
  });
});
