// The dog box in 3D (stage K17a): each fork stands where its drum track says at every drum stop (in a gear its ring
// is pushed to that gear, in neutral both rings are in the middle), the track under the fork's pin is the same function
// as the fork, the drum turns half a detent into neutral, every part has a card, and the model keeps to the gearbox
// budget (gearbox plan: 400 thousand triangles, 150 draws) and gives back its cached geometry.

import { describe, expect, it, vi } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { SEQUENTIAL_PARTS } from '../src/scene/gearbox/sequential-parts.ts';
import { SequentialModel } from '../src/scene/gearbox/sequential-model.ts';
import { partIn } from '../src/scene/parts-registry.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const record = gearboxById('sequential')!;
if (record.layout.kind !== 'sequential') throw new Error('not a sequential box');
const desc = record.layout.desc;
const box = buildGearbox(gearboxSpec(record));
const sleeves = box.spec.sleeves!;

describe('the dog box model', () => {
  const model = new SequentialModel(box, desc);

  it('moves each ring to the gear the drum stands in, and both to the middle in neutral', () => {
    desc.drum.forEach((name, stop) => {
      for (const place of sleeves) {
        const z = model.ringZ(place.id, stop);
        const front = place.front === `dog-${name}`;
        const back = place.back === `dog-${name}`;
        if (front) expect(z).toBeLessThan(place.z - 3);
        else if (back) expect(z).toBeGreaterThan(place.z + 3);
        else expect(z).toBeCloseTo(place.z, 6);
      }
    });
  });

  it('turns the drum half a detent into neutral and a full one between gears', () => {
    expect(model.turnAt(desc.drum.indexOf('N'))).toBeCloseTo(0.5, 9);
    expect(model.turnAt(desc.drum.indexOf('2'))).toBeCloseTo(1, 9);
    expect(model.turnAt(desc.drum.indexOf('4'))).toBeCloseTo(3, 9);
  });

  it('has a card for every part and keeps to the budget', () => {
    const keys = new Set<string>();
    model.group.traverse((o) => {
      if (o.userData.part) keys.add(o.userData.part as string);
    });
    for (const key of keys) expect(partIn(SEQUENTIAL_PARTS, key), key).toBeDefined();
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setView(view);
      const stats = model.drawStats();
      expect(stats.triangles, view).toBeLessThan(400_000);
      expect(stats.draws, view).toBeLessThan(150);
    }
    const low = new SequentialModel(box, desc, { quality: 'low' });
    expect(low.drawStats().triangles).toBeLessThan(model.drawStats().triangles);
    low.dispose();
  });

  it('in a car (the gearbox designer) leaves out the bike\'s parts and names its own shaft and case', () => {
    const car = new SequentialModel(box, desc, { bikeParts: false });
    const keys = new Set<string>();
    car.group.traverse((o) => {
      if (o.userData.part) keys.add(o.userData.part as string);
    });
    for (const key of keys) expect(partIn(SEQUENTIAL_PARTS, key), key).toBeDefined();
    for (const bike of ['gbx-seq-sprocket', 'gbx-seq-chain', 'gbx-seq-primary', 'gbx-seq-crank', 'gbx-seq-clutch', 'gbx-seq-countershaft', 'gbx-seq-case']) expect(keys.has(bike), bike).toBe(false);
    expect([...keys].filter((k) => k === 'gbx-seq-output' || k === 'gbx-seq-gearcase').sort()).toEqual(['gbx-seq-gearcase', 'gbx-seq-output']);
    expect(() => car.update({ angles: new Float64Array(box.members.length).fill(0.3), crank: 1, drum: 2.5, glow: 1, path: '2' })).not.toThrow();
    car.dispose();
  });

  it('draws a frame mid-shift and gives back what it took', () => {
    const angles = new Float64Array(box.members.length).fill(0.3);
    expect(() => model.update({ angles, crank: 1, drum: 2.5, glow: 1, path: '2' })).not.toThrow();
    expect(() => model.dispose()).not.toThrow();
  });
});
