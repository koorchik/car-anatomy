// The oil an engine holds: what a source says, what the formula fills in, and that a page tells the two apart.

import { describe, expect, it } from 'vitest';
import { ENGINES, engineById, engineFacts, pageChoices } from '../src/data/engines.ts';
import { assumedSystems, oilMark, statedSystems } from '../src/data/stated-systems.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { systemsOf } from '../src/engine/systems-spec.ts';
import { derivedOilL } from '../src/systems/oil-capacity.ts';
import { fourStrokeLitres } from '../src/systems/size.ts';
import { articleHtml } from '../src/ui/article.ts';

const ids = ENGINES.flatMap((page) => pageChoices(page.id).map((c) => c.id));

describe('the oil capacity', () => {
  it('is the published fill where a document gives one', () => {
    // Owner's and workshop manuals with the filter, litres (the entries' sources).
    const published: Record<string, number> = {
      'v10/bmw-m5-e60-s85': 9.3,
      'v8-cross': 5.2,
      'v8-cross/mustang-gt-coyote-50': 9.5,
      'b4/beetle-1600': 2.5,
      'i4/corolla-18-2zr-fe': 4.2,
      'i5/volvo-850-t5': 5.3,
    };
    for (const [id, litres] of Object.entries(published)) {
      const spec = engineById(id);
      if (!spec) throw new Error(`no engine ${id}`);
      expect(systemsOf(spec).oilL, id).toBe(litres);
    }
  });

  it('follows the sourced engines where nothing is published: no bias, and a scatter of about a fifth', () => {
    const off: number[] = [];
    for (const id of ids) {
      if (oilMark(id) !== 'sourced') continue;
      const engine = buildEngine(engineById(id)!);
      const s = systemsOf(engine.spec);
      if (engine.isRotary) continue;
      off.push(Math.log(derivedOilL(fourStrokeLitres(engine), s.sump, engine.spec.fuel === 'diesel') / s.oilL));
    }
    expect(off.length).toBeGreaterThan(25);
    const sorted = [...off].sort((a, b) => a - b);
    expect(Math.abs(sorted[Math.floor(sorted.length / 2)]!)).toBeLessThan(0.1);
    expect(Math.sqrt(off.reduce((sum, x) => sum + x * x, 0) / off.length)).toBeLessThan(0.27);
  });

  it('gives a truck’s diesel its own scale: 11.4 L in a 5.9 Cummins, 39 L in a 12.8 Mercedes', () => {
    expect(derivedOilL(5.9, 'wet', true) / 11.4).toBeCloseTo(1, 0);
    expect(derivedOilL(12.8, 'wet', true) / 39).toBeGreaterThan(0.9);
    expect(derivedOilL(12.8, 'wet', true) / 39).toBeLessThan(1.1);
    expect(derivedOilL(2, 'wet', true)).toBeLessThan(1.3 * derivedOilL(2, 'wet'));
  });

  it('is marked wherever it came from the formula, without anybody listing it', () => {
    let estimates = 0;
    for (const id of ids) {
      const spec = engineById(id)!;
      const mark = oilMark(id);
      const own = designFromSpec(spec).oilL;
      expect(mark === 'estimate', id).toBe(own === null);
      if (mark !== 'estimate') continue;
      estimates++;
      // Nothing to confirm in a figure that is not there.
      expect(engineFacts(id)?.unverified ?? [], id).not.toContain('oilL');
    }
    expect(estimates).toBeGreaterThan(0);
  });

  it('says so in the article', () => {
    const pick = (mark: string): string => ids.find((id) => oilMark(id) === mark && !buildEngine(engineById(id)!).isRotary)!;
    const text = (id: string): string => articleHtml(buildEngine(engineById(id)!));
    expect(text(pick('estimate'))).toContain('л оливи (оцінка за об’ємом двигуна)');
    expect(text(pick('unverified'))).toContain('л оливи (не звірено)');
    expect(text(pick('sourced'))).toMatch(/л оливи(?! \()/);
  });
});

describe('hardware nobody gave a source for', () => {
  it('is named in the article as assumed, and never twice', () => {
    let named = 0;
    for (const id of ids) {
      const spec = engineById(id)!;
      const assumed = assumedSystems(spec);
      const stated = statedSystems(id) ?? {};
      for (const key of assumed) {
        expect(stated[key] ?? null, `${id} ${key}`).toBeNull();
        expect(engineFacts(id)!.unverified, `${id} ${key}`).not.toContain(key);
      }
      named += assumed.length;
      if (spec.fuel === 'diesel') expect(assumed, id).not.toContain('ignition');
    }
    expect(named).toBeGreaterThan(0);
  });
});
