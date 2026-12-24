// The dual-clutch boxes of the dct page (stage K13): drivetrain-topology 1 (ratios from teeth) and 9 (shared gears)
// for the Porsche PDK of the 911 Carrera T, VW's DQ250 and the 718 Cayman GT4's PDK, the pre-selection, which clutch
// carries reverse, and descriptions that cannot be built.

import { describe, expect, it } from 'vitest';
import { DCT, DCT_CARS } from '../src/data/gearboxes/dct.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { centreDistance, shiftSumForCentre } from '../src/drivetrain/gear-geometry.ts';
import {
  clutchOf, dctFinalRatio, dctRatios, dctReverseRatio, dctSpec, dctSpeedRatio, EVEN, gearElements, inputGearId, K1, K2, ODD, preselected, REVERSE_IN, reverseSide,
  sideOf, type DctDesc,
} from '../src/drivetrain/layouts/dct.ts';
import { analyseState, buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { Degrees, Millimetres } from '../src/shared/units.ts';

const records = [DCT.base, ...DCT.variants];
const descOf = (id: string): DctDesc => {
  const r = records.find((x) => x.id === id)!;
  if (r.layout.kind !== 'dct') throw new Error(`${id} is not a dual-clutch box`);
  return r.layout.desc;
};
const boxes = records.map((r) => [r.id, r, buildGearbox(gearboxSpec(r)), descOf(r.id)] as const);
const fixed = (v: number, digits = 2) => v.toFixed(digits);

describe('1. ratios from teeth', () => {
  it.each(boxes)('%s: every published speed and reverse to its published digit', (_id, record, box, desc) => {
    const ratios = dctRatios(desc);
    expect(ratios.map((r) => fixed(r))).toEqual(record.published.ratios.map((r) => fixed(r)));
    if (record.published.reverse !== null) expect(fixed(dctReverseRatio(desc))).toBe(fixed(record.published.reverse));
    // The derivation agrees with the teeth: each state's own ratio is its pair's, its overall one times its shaft's final drive.
    desc.speeds.forEach((p, i) => {
      const s = stateByName(box, String(i + 1));
      expect(s.kind).toBe('gear');
      expect(dctSpeedRatio(box, desc, s, i + 1)!).toBeCloseTo(-ratios[i]!, 9);
      expect(s.ratio!).toBeCloseTo(ratios[i]! * dctFinalRatio(desc, p.output), 9);
    });
    const r = stateByName(box, 'R');
    expect(r.ratio!).toBeCloseTo(-dctReverseRatio(desc) * dctFinalRatio(desc, desc.reverse.output), 9);
  });

  it('911 Carrera T: the constant pair 23/25 gives 0.92 and the crown wheel 18/61 gives 3.39, as Porsche publishes them', () => {
    const f = descOf('dct').final;
    if (f.kind !== 'bevel' || !f.transfer) throw new Error('the PDK has a crown wheel behind a constant pair');
    expect(fixed(f.transfer.teeth[1] / f.transfer.teeth[0])).toBe('0.92');
    expect(fixed(f.teeth[1] / f.teeth[0])).toBe('3.39');
  });

  it('DQ250: the two final drives 4.12 for 1–4 and 3.04 for 5, 6 and reverse share one ring gear', () => {
    const d = descOf('dct/vw-dq250-golf-gtd');
    expect(fixed(dctFinalRatio(d, 0))).toBe('4.12');
    expect(fixed(dctFinalRatio(d, 1))).toBe('3.04');
    expect(d.speeds.slice(0, 4).every((p) => p.output === 0)).toBe(true);
    expect(d.speeds.slice(4).every((p) => p.output === 1)).toBe(true);
    expect(d.reverse.output).toBe(1);
  });

  it('718 Cayman GT4: the overall final drive 3.62 and the short seventh 0.71', () => {
    const d = descOf('dct/porsche-718-cayman-gt4');
    expect(fixed(dctFinalRatio(d, 0))).toBe('3.62');
    expect(fixed(dctRatios(d)[6]!)).toBe('0.71');
  });
});

describe('state kinds and pre-selection', () => {
  it.each(boxes)('%s: neutral floats, each gear is its clutch and its sleeve and leaves one motion', (_id, _r, box, desc) => {
    expect(stateByName(box, 'N').dof).toBeGreaterThan(1);
    desc.speeds.forEach((_, i) => {
      const s = stateByName(box, String(i + 1));
      expect(s.closed).toEqual([clutchOf(sideOf(i + 1)), `sync-${i + 1}`]);
    });
  });

  it.each(boxes)('%s: with the next gear pre-selected the box still drives in the old one, and the free shaft turns at the new speed', (_id, _r, box, desc) => {
    const ratios = dctRatios(desc);
    for (let g = 1; g < desc.speeds.length; g++) {
      const s = analyseState(box, preselected(desc, g, g + 1));
      expect(s.kind, `${g} with ${g + 1}`).toBe('gear');
      expect(s.dof).toBe(1);
      expect(s.ratio!).toBeCloseTo(stateByName(box, String(g)).ratio!, 9);
      // The waiting shaft turns at the next gear's speed: ω_waiting = ω_out·i_next = ω_in·i_next/i_now.
      const waiting = sideOf(g + 1) === 0 ? ODD : EVEN;
      const now = ratios[g - 1]! * dctFinalRatio(desc, desc.speeds[g - 1]!.output);
      const next = ratios[g]! * dctFinalRatio(desc, desc.speeds[g]!.output);
      expect(s.speeds![box.members.indexOf(waiting)]!).toBeCloseTo(next / now, 9);
      // Its clutch open, the waiting gear carries nothing.
      expect(s.elementTorques[`sync-${g + 1}`]!).toBeCloseTo(0, 9);
    }
  });

  it.each(boxes)('%s: both clutches closed with two gears engaged jam the box; two sleeves on one side with its clutch jam it too', (_id, _r, box) => {
    expect(analyseState(box, [K1, K2, 'sync-1', 'sync-2']).kind).toBe('locked');
    expect(analyseState(box, [K1, 'sync-1', 'sync-3']).kind).toBe('locked');
  });

  it('a gear cannot wait behind another on the same input shaft', () => {
    expect(() => preselected(descOf('dct'), 2, 4)).toThrow(/one input shaft/);
  });
});

describe('reverse on the right side', () => {
  it.each(boxes)('%s: reverse sits behind the clutch the maker names, and runs through the reverse shaft', (id, _r, box, desc) => {
    const side = reverseSide(desc);
    expect(side).toBe(DCT_CARS[id]!.reverseSide);
    expect(gearElements(desc, 'R')[0]).toBe(clutchOf(side));
    const r = stateByName(box, 'R');
    expect(r.ratio!).toBeLessThan(0);
    const loaded = r.loaded.map((j) => `${box.meshes[j]!.a}/${box.meshes[j]!.b}`);
    expect(loaded).toContain(`${inputGearId(desc.reverse.shares)}/${REVERSE_IN}`);
  });
});

describe('power path', () => {
  it.each(boxes)('%s: a speed loads its pair and the final drive; reverse its two meshes through the reverse shaft before it', (_id, _r, box, desc) => {
    const finalMeshes = box.meshes.filter((m) => m.a.startsWith('final') || m.a.startsWith('constant')).length;
    const transfer = desc.final.kind === 'bevel' && desc.final.transfer ? 1 : 0;
    // One pinion's (and one constant gear's) mesh carries the torque: the one on the speed's output shaft.
    const perSpeed = 1 + 1 + transfer;
    expect(finalMeshes).toBeGreaterThan(0);
    for (let i = 1; i <= desc.speeds.length; i++) expect(stateByName(box, String(i)).loaded, String(i)).toHaveLength(perSpeed);
    expect(stateByName(box, 'R').loaded).toHaveLength(1 + perSpeed);
  });
});

describe('9. shared gears', () => {
  it.each(boxes)('%s: a gear with two meshes has one module and one helix in both, and both centres meet the axes with shifts within ±0.5', (_id, _r, box) => {
    const gears = box.spec.gears;
    let shared = 0;
    for (const g of gears) {
      const meshes = box.meshes.filter((m) => !m.bevel && (m.a === g.id || m.b === g.id));
      if (meshes.length < 2) continue;
      shared++;
      for (const mesh of meshes) {
        const other = gears.find((x) => x.id === (mesh.a === g.id ? mesh.b : mesh.a))!;
        expect(other.module, `${g.id}/${other.id}`).toBe(g.module);
        expect(Math.abs(other.helix)).toBeCloseTo(Math.abs(g.helix), 12);
        expect(Math.abs(g.shift)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(other.shift)).toBeLessThanOrEqual(0.5);
        const sum = g.shift + other.shift;
        expect(centreDistance(g.module, g.teeth, other.teeth, Degrees(Math.abs(g.helix)), g.pressureAngle, sum)).toBeCloseTo(mesh.axisDistance, 9);
        expect(shiftSumForCentre(mesh.axisDistance, g.module, g.teeth, other.teeth, Degrees(Math.abs(g.helix)), g.pressureAngle)).toBeCloseTo(sum, 9);
      }
    }
    expect(shared).toBeGreaterThan(0);
  });

  it('DQ250 shares 1/R (first gear and the reverse shaft) and 4/6 (two output shafts) as VW describes it', () => {
    const [, , box] = boxes.find(([id]) => id === 'dct/vw-dq250-golf-gtd')!;
    const partners = (id: string) => box.meshes.filter((m) => m.a === id || m.b === id).map((m) => (m.a === id ? m.b : m.a)).sort();
    expect(partners('in-1')).toEqual(['out-1', REVERSE_IN].sort());
    expect(partners('in-4')).toEqual(['out-4', 'out-6']);
    // 6th reaches the second output shaft through the shift of its loose gear.
    expect(Math.abs(box.spec.gears.find((g) => g.id === 'out-6')!.shift)).toBeGreaterThan(0);
  });
});

describe('descriptions that cannot be built are refused', () => {
  const d = descOf('dct/vw-dq250-golf-gtd');
  it('a shared gear whose second shaft is too far for a shift of 0.5', () => {
    expect(() => dctSpec({ ...d, outputs: [d.outputs[0]!, { ...d.outputs[1]!, centreMm: Millimetres(80) }] })).toThrow(/shift/);
  });
  it('a speed sharing a gear of the other input shaft', () => {
    expect(() => dctSpec({ ...d, speeds: d.speeds.map((p, i) => (i === 4 ? { ...p, teeth: [41, 37] as [number, number], module: Millimetres(1.75), shares: 4 } : p)) })).toThrow(/other input shaft/);
  });
  it('a sleeve on the wrong output shaft, and a sleeve named like a speed', () => {
    expect(() => dctSpec({ ...d, sleeves: d.sleeves.map((s) => (s.id === '5-N' ? { ...s, output: 0 } : s)) })).toThrow(/sleeve/);
    expect(() => dctSpec({ ...d, sleeves: d.sleeves.map((s) => (s.id === '5-N' ? { ...s, id: 'R' } : s)) })).toThrow(/reads as a speed/);
  });
  it('a sleeve that cannot reach its gear past another', () => {
    expect(() => dctSpec({ ...d, stack: [2, 4, '2-4', '6-R', 'R', 1, '1-3', 3, 5, '5-N'] })).toThrow(/sleeve 2-4/);
  });
  it('gears of one plane that would collide', () => {
    expect(() => dctSpec({ ...d, outputs: [{ ...d.outputs[0]!, deg: Degrees(170) }, d.outputs[1]!] })).toThrow();
  });
});
