import { describe, expect, it } from 'vitest';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { CATALOGUE } from '../src/data/engines.ts';
import { catalogueDesign, catalogueSpec, type EngineFacts } from '../src/designer/catalogue.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, exhaustGroups, type Design } from '../src/designer/design.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { EngineSpec } from '../src/engine/spec.ts';

// What the published sources and plain geometry say about the catalogue's engines, whatever the model makes of them.

interface Row { id: string; facts: EngineFacts; design: Design; spec: EngineSpec }

const ROWS: Row[] = CATALOGUE.flatMap((entry) => {
  const page = ENGINE_VARIANTS[entry.id]!;
  return [
    { id: entry.id, facts: page.base, design: catalogueDesign(entry, undefined, page.base), spec: catalogueSpec(entry) },
    ...page.variants.map((v) => ({ id: `${entry.id}/${v.id}`, facts: v as EngineFacts, design: catalogueDesign(entry, v), spec: catalogueSpec(entry, v) })),
  ];
});
const row = (id: string): Row => ROWS.find((r) => r.id === id)!;

describe('exhaust collectors by bank', () => {
  const banksOf = (spec: EngineSpec): number[][] => {
    const e = buildEngine(spec);
    return [0, 1].map((bank) => e.cylinders.filter((c) => c.bank === bank).map((c) => c.n).sort((a, b) => a - b));
  };

  it('join the cylinders of one bank, however the maker numbers them', () => {
    const banked = ROWS.filter((r) => ['vee', 'flatvee', 'boxer', 'w'].includes(r.design.layout) && r.design.collector === 'bybank' && !r.design.collectorOf);
    expect(banked.length).toBeGreaterThan(20);
    for (const r of banked) expect(exhaustGroups(r.design), r.id).toEqual(banksOf(r.spec));
  });

  it('do so for a V8 numbered along its banks', () => {
    const d = resolveDesign({ ...DEFAULT_DESIGN, layout: 'vee', cylinders: 8, veeAngle: 90, collector: 'bybank', numbering: 'sequential' });
    expect(exhaustGroups(d)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8]]);
  });
});
