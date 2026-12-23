// The page «Inside the cylinder» (src/ui/cylinder/, src/scene/cylinder/): what the 3D shows is the computed cycle. The
// dot on the charts, the arrow on the piston, the flame's surface and the piston itself are each held against the record.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { chamberOf, pistonTravel, RAY_COUNT, volumeAt, wallDistances } from '../src/combustion/chamber.ts';
import type { CycleRecord } from '../src/combustion/cycle.ts';
import { flameOf, newFlame, raySolidAngle } from '../src/combustion/flame.ts';
import { burntGas } from '../src/combustion/gas.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { Degrees } from '../src/shared/units.ts';
import { parseRoute } from '../src/shell/routes.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { arrowLength, CylinderModel } = await import('../src/scene/cylinder/cylinder-model.ts');
const { enclosedVolume, FlameShape, flameTriangles } = await import('../src/scene/cylinder/flame-shape.ts');
const { CRANKCASE, momentAt, newMoment, signedAngle, wrapCycle } = await import('../src/scene/cylinder/moment.ts');
const { CylinderRun } = await import('../src/ui/cylinder/run.ts');
const { CYLINDER_WALK, cylinderChoice, cylinderWalk, DEFAULT_CYLINDER } = await import('../src/ui/cylinder/choice.ts');
const { axisStep, pressureTop } = await import('../src/ui/cylinder/charts.ts');

const S14 = 'i4/bmw-m3-e30-s14';
const ready = (id: string) => {
  const run = new CylinderRun(buildEngine(engineById(id)!));
  for (const _ of run.prepare());
  return run;
};
/** The page's own engine, and four more: tall and shallow chambers, two valves and a plug aside, boost. */
const RUNS = new Map([S14, 'i8', 'v8-cross', 'i5', 'b6'].map((id) => [id, ready(id)]));
const s14 = RUNS.get(S14)!;
const degrees = (from: number, to: number, step: number): Degrees[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => (from + i * step) as Degrees);

describe('the cylinder page', () => {
  it('reads the record between its samples, and exactly at them', () => {
    const r = s14.shown!;
    const m = newMoment();
    for (const a of [0, 10, 20.5, 359.5, 540, 719.5]) {
      const i = Math.round(a / r.step);
      momentAt(r, a, m);
      expect(m.pressure, `${a}`).toBe(r.pressure[i]);
      expect(m.volume, `${a}`).toBe(r.volume[i]);
    }
    expect(momentAt(r, 10.25, m).pressure).toBeCloseTo((r.pressure[20]! + r.pressure[21]!) / 2, 3);
    // The last sample meets the first, and an angle before TDC is the end of the cycle.
    expect(momentAt(r, 719.75, m).pressure).toBeCloseTo((r.pressure[r.samples - 1]! + r.pressure[0]!) / 2, 3);
    expect(momentAt(r, -20, m).pressure).toBe(r.pressure[r.samples - 40]);
    expect(wrapCycle(-20)).toBe(700);
    expect(signedAngle(700)).toBe(-20);
  });

  it('draws the arrow of the force the dot\'s pressure makes over the bore', () => {
    const r = s14.shown!;
    const model = new CylinderModel(r.cylinder, 'iron');
    const m = newMoment();
    const area = Math.PI * (r.cylinder.bore / 2) ** 2;
    let longest = 0;
    for (const a of degrees(-360, 360, 7)) {
      model.update({ moment: momentAt(r, a, m), spark: s14.spark });
      expect(m.force / area + CRANKCASE, `${a}`).toBeCloseTo(m.pressure, 3);
      expect(model.arrowLength).toBe(arrowLength(m.force, r.cylinder));
      if (m.pressure > CRANKCASE) expect(model.arrowLength / m.force).toBeCloseTo(arrowLength(1e4, r.cylinder) / 1e4, 10);
      longest = Math.max(longest, model.arrowLength);
    }
    // At the peak the arrow is long enough to read and shorter than the bore.
    expect(longest).toBeGreaterThan(0.4 * r.cylinder.bore * 10);
    expect(longest).toBeLessThan(r.cylinder.bore * 10);
    model.dispose();
  });

  it('draws the flame with the volume of the record\'s burnt gas, within 2 %, and inside the walls', () => {
    for (const [id, run] of RUNS) {
      const r = run.shown!;
      const model = new CylinderModel(r.cylinder, 'aluminium');
      const ch = chamberOf(r.cylinder);
      const m = newMoment();
      let checked = 0;
      for (const a of degrees(-40, 120, 2.5)) {
        momentAt(r, a, m);
        if (m.flameRadius === 0) continue;
        model.update({ moment: m, spark: run.spark });
        if (!model.flame.visible) continue;
        const position = model.flame.geometry.getAttribute('position');
        // Cubic scene units are litres.
        const drawn = enclosedVolume(position.array, flameTriangles()) / 1000;
        // The record's flame: a ball of its radius cut off by the walls, whose volume the core counts over the same rays.
        const i = Math.round(m.angle / r.step);
        const walls = wallDistances(ch, pistonTravel(ch, a), new Float64Array(RAY_COUNT));
        const held = flameOf(walls, raySolidAngle(walls, m.volume), m.flameRadius, newFlame()).volume;
        expect(Math.abs(drawn / held - 1), `${id} ${a}`).toBeLessThan(0.02);
        // It holds the burnt gas and what the front has swallowed and not yet burnt; all of the cylinder in the end.
        const burnt = (r.burnt[i]! * r.mass[i]! * burntGas(r.operating.lambda).r * r.burntTemperature[i]!) / r.pressure[i]!;
        expect(drawn, `${id} ${a}`).toBeGreaterThan(0.98 * burnt);
        expect(drawn, `${id} ${a}`).toBeLessThan(1.001 * m.volume);
        const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
        const past = 0.012 * ch.radius * 10 + 1e-3;
        expect(Math.max(box.max.x, -box.min.x), `${id} ${a}`).toBeLessThan(ch.radius * 10 + past);
        expect(box.min.y + ch.plugHeight * 10, `${id} ${a}`).toBeGreaterThan(-(ch.gap + pistonTravel(ch, a)) * 10 - past);
        checked++;
      }
      expect(checked, id).toBeGreaterThan(10);
      model.dispose();
    }
  });

  it('is the ball between the walls, counted point by point as well', () => {
    const r = s14.shown!;
    const ch = chamberOf(r.cylinder);
    const shape = new FlameShape();
    const m = newMoment();
    for (const a of [-15, -5, 5, 15] as Degrees[]) {
      momentAt(r, a, m);
      const travel = pistonTravel(ch, a);
      shape.set(ch, travel, m.flameRadius, m.volume);
      const step = 0.0008;
      let inside = 0;
      for (let x = -ch.radius; x < ch.radius; x += step) for (let y = -ch.radius; y < ch.radius; y += step) {
        if (Math.hypot(x, y) > ch.radius) continue;
        const top = ch.ridge * (1 - Math.abs(y) / ch.radius);
        const high = Math.sqrt(Math.max(0, m.flameRadius ** 2 - (x - ch.plugOffset) ** 2 - y * y));
        inside += Math.max(0, Math.min(top, ch.plugHeight + high) - Math.max(-(ch.gap + travel), ch.plugHeight - high));
      }
      expect(Math.abs(enclosedVolume(shape.points, flameTriangles()) / (inside * step * step) - 1), `${a}`).toBeLessThan(0.05);
    }
  });

  it('closes the flame\'s surface: every edge has a triangle on each side', () => {
    const faces = flameTriangles();
    expect(faces.length / 3).toBe(476);
    const edges = new Set<string>();
    for (let k = 0; k < faces.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) edges.add(`${faces[k + a]} ${faces[k + b]}`);
    expect(edges.size).toBe(faces.length);
    for (const edge of edges) expect(edges.has(edge.split(' ').reverse().join(' '))).toBe(true);
  });

  it('stands the piston where the volume says, with the rod between it and the crank', () => {
    for (const [id, run] of RUNS) {
      const r = run.shown!;
      const ch = chamberOf(r.cylinder);
      const model = new CylinderModel(r.cylinder, 'iron');
      const body = model.piston.children[0] as THREE.Mesh;
      body.geometry.computeBoundingBox();
      const crown = body.geometry.boundingBox!.max.y;
      const m = newMoment();
      for (const a of degrees(-360, 350, 10)) {
        momentAt(r, a, m);
        model.update({ moment: m, spark: run.spark });
        const top = model.piston.position.y + crown;
        // The volume over a flat crown at that height: what is over the deck at TDC, and the bore's area down to it.
        const travel = (model.deckY - top) / 10 - ch.gap;
        expect(ch.clearance + ch.area * travel, `${id} ${a}`).toBeCloseTo(m.volume, 8);
        expect(volumeAt(ch, a)).toBeCloseTo(m.volume, 8);
        const rod = model.group.children.find((o) => o.userData.part === 'rod')!;
        const end = new THREE.Vector3(0, r.cylinder.rod * 10, 0).applyEuler(rod.rotation).add(rod.position);
        expect(end.x, `${id} ${a}`).toBeCloseTo(0, 6);
        expect(end.y, `${id} ${a}`).toBeCloseTo(model.piston.position.y, 6);
      }
      model.dispose();
    }
  });

  it('keeps the valves inside the bore, off each other and off the piston', () => {
    for (const [id, run] of RUNS) {
      const { cylinder, shown } = run;
      const model = new CylinderModel(cylinder, 'aluminium');
      const m = newMoment();
      const matrix = new THREE.Matrix4();
      const at = new THREE.Vector3();
      for (const a of degrees(-360, 350, 5)) {
        momentAt(shown!, a, m);
        model.update({ moment: m, spark: run.spark });
        const crown = model.piston.position.y + (model.deckY - (chamberOf(cylinder).gap + pistonTravel(chamberOf(cylinder), a)) * 10 - model.piston.position.y);
        for (const mesh of model.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && /^valve/.test(o.userData.part ?? ''))) {
          for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            at.setFromMatrixPosition(matrix);
            expect(Math.hypot(at.x, at.z), `${id} ${a}`).toBeLessThan(cylinder.bore * 5);
            expect(at.y, `${id} ${a}`).toBeGreaterThan(crown);
          }
        }
      }
      model.dispose();
    }
  });

  it('stays within the budget of draw calls and triangles', () => {
    const model = new CylinderModel(s14.cylinder, 'iron');
    model.update({ moment: momentAt(s14.shown!, 10, newMoment()), spark: s14.spark });
    let calls = 0;
    let triangles = 0;
    model.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const n = (mesh.geometry.index ?? mesh.geometry.getAttribute('position')).count / 3;
      calls += (Array.isArray(mesh.material) ? mesh.geometry.groups.length : 1) + (mesh.castShadow ? 1 : 0);
      triangles += n * ((mesh as THREE.InstancedMesh).count ?? 1) * (mesh.castShadow ? 2 : 1);
    });
    expect(calls).toBeLessThanOrEqual(60);
    expect(triangles).toBeLessThanOrEqual(80_000);
    model.dispose();
  });

  it('makes nothing in a frame of the flame', () => {
    const shape = new FlameShape();
    const ch = chamberOf(s14.cylinder);
    const m = momentAt(s14.shown!, 5, newMoment());
    const { points, free } = shape;
    shape.set(ch, pistonTravel(ch, 5 as Degrees), m.flameRadius, m.volume);
    expect(shape.points).toBe(points);
    expect(shape.free).toBe(free);
    // Some of the front has met a wall by then, some has not.
    expect(new Set(free)).toEqual(new Set([0, 1]));
  });
});

describe('the cylinder\'s run', () => {
  it('opens on the best spark, whose work no other whole degree beats', () => {
    for (const [id, run] of RUNS) {
      expect(run.spark, id).toBe(run.best!.spark);
      expect(run.workShare, id).toBeCloseTo(1, 6);
      expect(run.before, id).toBeNull();
    }
    const run = ready(S14);
    for (const by of [-6, 6]) {
      run.setSpark((run.best!.spark + by) as Degrees, true);
      expect(run.workShare!, `${by}`).toBeLessThan(1.0005);
    }
  });

  it('keeps the cycle from before a move of the slider, however many runs the move takes', () => {
    const run = ready(S14);
    const best = Float64Array.from(run.shown!.pressure);
    run.setSpark(-20 as Degrees, true);
    run.setSpark(-10 as Degrees, false);
    run.setSpark(0 as Degrees, false);
    const same = (r: CycleRecord, p: Float64Array) => expect(Array.from(r.pressure)).toEqual(Array.from(p));
    same(run.before!, best);
    expect(run.shown!.operating.spark).toBe(0);
    const late = Float64Array.from(run.shown!.pressure);
    run.setSpark(-50 as Degrees, true);
    same(run.before!, late);
    expect(run.shown!.operating.spark).toBe(-50);
    expect(run.shown).not.toBe(run.before);
  });

  it('presses harder and sooner with an early spark, leaves the exhaust hotter with a late one', () => {
    const run = ready(S14);
    run.setSpark(-50 as Degrees, true);
    const early = { ...run.shown!.sums };
    run.setSpark(-5 as Degrees, true);
    const late = { ...run.shown!.sums };
    expect(early.peakPressure).toBeGreaterThan(1.4 * late.peakPressure);
    expect(early.peakAngle).toBeLessThan(late.peakAngle);
    expect(late.exhaustTemperature).toBeGreaterThan(early.exhaustTemperature + 50);
    expect(run.workShare!).toBeLessThan(0.95);
  });

  it('opens the engine its address names, and the M3’s where the model has no cylinder for it', () => {
    const shown = (hash: string) => {
      const { id, refused } = cylinderChoice(parseRoute(hash));
      return [id, refused];
    };
    expect(shown('#/cylinder')).toEqual([DEFAULT_CYLINDER, null]);
    expect(shown('#/cylinder/v8-flat')).toEqual(['v8-flat', null]);
    expect(shown('#/cylinder/i4/civic-type-r-k20c1')).toEqual(['i4/civic-type-r-k20c1', null]);
    expect(shown('#/cylinder/r2')).toEqual([DEFAULT_CYLINDER, 'rotary']);
    expect(shown('#/cylinder/i6d')).toEqual([DEFAULT_CYLINDER, 'diesel']);
    expect(shown('#/cylinder/nothing')).toEqual([DEFAULT_CYLINDER, 'unknown']);
  });

  it('walks every layout it can show in a ring, from a variant as from its layout', () => {
    let id = CYLINDER_WALK[0]!.id;
    const seen = new Set<string>();
    for (let i = 0; i < CYLINDER_WALK.length; i++) {
      seen.add(id);
      expect(cylinderChoice(parseRoute(`#/cylinder/${id}`)).refused, id).toBeNull();
      const next = cylinderChoice(parseRoute(cylinderWalk(id).next.href)).id;
      expect(cylinderChoice(parseRoute(cylinderWalk(next).prev.href)).id).toBe(id);
      id = next;
    }
    expect(seen.size).toBe(CYLINDER_WALK.length);
    expect(id).toBe(CYLINDER_WALK[0]!.id);
    expect(cylinderWalk(DEFAULT_CYLINDER)).toEqual(cylinderWalk('i4'));
  });

  it('keeps both cycles inside the charts', () => {
    const { shown, before } = s14;
    const top = pressureTop({ shown: shown!, before });
    for (const r of [shown, before]) if (r) expect(top * 1e5).toBeGreaterThan(r.sums.peakPressure);
    expect(axisStep(600)).toBe(200);
    expect(axisStep(1350)).toBe(500);
  });
});
