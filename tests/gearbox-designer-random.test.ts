// The gearbox designer's «Випадкова» (U6, the actions every designer shares): a random box always builds, on a real
// car's body, and survives its link.
import { describe, expect, it } from 'vitest';
import { decodeGearboxDesign, encodeGearboxDesign } from '../src/gearbox-designer/codec.ts';
import { resolveGearboxDesign } from '../src/gearbox-designer/constraints.ts';
import { GEAR_COUNTS } from '../src/gearbox-designer/design.ts';
import { evaluateGearbox } from '../src/gearbox-designer/evaluate.ts';
import { designTableRecord } from '../src/gearbox-designer/from-table.ts';
import { catalogueGearboxPresets } from '../src/gearbox-designer/presets.ts';
import { randomGearboxDesign } from '../src/gearbox-designer/random.ts';
import { designTableLayout } from '../src/ui/gearbox-designer/table-layout.ts';

/** mulberry32, so a failing seed can be replayed. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

const bodies = catalogueGearboxPresets().map((p) => p.design);

describe('a random gearbox', () => {
  const designs = Array.from({ length: 24 }, (_, i) => randomGearboxDesign(bodies, seeded(i + 1)));

  it('is resolved, rides on one of the bodies and is the visitor\'s own', () => {
    for (const d of designs) {
      expect(resolveGearboxDesign(d)).toEqual(d);
      expect(bodies.some((b) => b.car === d.car && b.engine === d.engine)).toBe(true);
      expect(d.factory).toBeNull();
      expect(d.gears).toBeGreaterThanOrEqual(GEAR_COUNTS[d.type].min);
      expect(d.gears).toBeLessThanOrEqual(GEAR_COUNTS[d.type].max);
    }
  });

  it('comes in every type the designer has', () => {
    expect(new Set(designs.map((d) => d.type))).toEqual(new Set(['layshaft', 'transaxle', 'dct', 'dog']));
  });

  it('builds: the model gives its figures and the table its record', () => {
    for (const d of designs) {
      const perf = evaluateGearbox(d);
      expect(perf.gears).toHaveLength(d.gears);
      expect(perf.vmaxKmh).toBeGreaterThan(0);
      const layout = designTableLayout(d, designTableRecord(d));
      const box = layout.build(layout.factory);
      // Every forward gear on the table, so the dash's lever has one position for each.
      const forward = box.states.filter((s) => s.kind === 'gear' && s.name !== 'R').map((s) => s.name);
      expect(forward).toEqual(Array.from({ length: d.gears }, (_, i) => String(i + 1)));
    }
  });

  it('has numbers as a visitor would type them, without a float\'s tail', () => {
    // The box's own numbers, which the random design picks; the car's come with its body.
    const own = ['firstRatio', 'topRatio', 'progression', 'reverseRatio', 'finalDrive', 'module', 'lowModule', 'coneAngle', 'shiftForceN', 'clampN', 'lockDrive', 'lockCoast', 'preloadNm', 'tbr'] as const;
    for (const d of designs) for (const key of own) expect(String(d[key]), key).toMatch(/^-?\d+(\.\d{1,4})?$/);
  });

  it('gives the same design back from its link', () => {
    for (const d of designs.slice(0, 6)) expect(decodeGearboxDesign(encodeGearboxDesign(d))).toEqual(d);
  });
});
