// The dual-clutch boxes in 3D (stage K13): the drawn teeth of every pair, the crown wheel and pinion too, mesh without
// overlapping (gear-geometry 1 on the drawn geometry), the odd side is tinted blue and the even amber, every part has
// a card, the budget holds, and a pose from the lab's run lights the gear each clutch carries.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DCT } from '../src/data/gearboxes/dct.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import type { DctDesc } from '../src/drivetrain/layouts/dct.ts';
import { buildGearbox, type Gearbox } from '../src/drivetrain/topology.ts';
import { bevelPenetration, type BevelMeshSpec } from '../src/scene/gearbox/bevel-mesh.ts';
import { DCT_PARTS } from '../src/scene/gearbox/dct-parts.ts';
import { DctModel, type DctFrame } from '../src/scene/gearbox/dct-model.ts';
import type { GearLayer } from '../src/scene/gearbox/gear-mesh.ts';
import { GEARBOX_PARTS } from '../src/scene/gearbox/parts.ts';
import { SCENE_PER_MM } from '../src/shared/units.ts';
import { partIn } from '../src/scene/parts-registry.ts';

// The cast aluminium's bump map is drawn on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const records = [DCT.base, ...DCT.variants];

function slice(mesh: THREE.Mesh, worldZ: number): THREE.Vector2[] {
  const geometry = mesh.geometry;
  const layers = geometry.userData.layers as GearLayer[];
  const inverse = mesh.matrixWorld.clone().invert();
  const localZ = new THREE.Vector3(0, 0, worldZ).applyMatrix4(inverse).z;
  let k = 0;
  while (k + 2 < layers.length && layers[k + 1]!.z > localZ) k++;
  const A = layers[k]!;
  const B = layers[k + 1]!;
  const t = Math.min(1, Math.max(0, (A.z - localZ) / (A.z - B.z)));
  const pos = geometry.getAttribute('position');
  const out: THREE.Vector2[] = [];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < A.count; i++) {
    p.fromBufferAttribute(pos, A.start + i);
    q.fromBufferAttribute(pos, B.start + i);
    p.lerp(q, t).applyMatrix4(mesh.matrixWorld);
    out.push(new THREE.Vector2(p.x, p.y));
  }
  return out;
}

function inside(polygon: THREE.Vector2[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function overlaps(model: DctModel, gearA: string, gearB: string): number {
  const ma = model.gearMesh(gearA)!;
  const mb = model.gearMesh(gearB)!;
  model.group.updateMatrixWorld(true);
  const layers = (m: THREE.Mesh) => (m.geometry.userData.layers as GearLayer[]).map((l) => new THREE.Vector3(0, 0, l.z).applyMatrix4(m.matrixWorld).z);
  // Only where both faces are: a shared gear is wider than one of its mates, and past a face its outline stops.
  const la = layers(ma);
  const lb = layers(mb);
  const zMin = Math.max(Math.min(...la), Math.min(...lb));
  const zMax = Math.min(Math.max(...la), Math.max(...lb));
  const depths = [...la, ...lb].filter((z) => z >= zMin - 1e-9 && z <= zMax + 1e-9);
  for (let i = 1; i < 6; i++) depths.push(zMin + ((zMax - zMin) * i) / 6);
  let count = 0;
  for (const z of depths) {
    const sa = slice(ma, z);
    const sb = slice(mb, z);
    for (const p of sa) if (inside(sb, p.x, p.y)) count++;
    for (const p of sb) if (inside(sa, p.x, p.y)) count++;
  }
  return count;
}

/** A pose with no element closed that turns gear `id` by `turn`: one base coordinate that moves its member turns. */
function turnGear(box: Gearbox, id: string, turn: number): DctFrame {
  const row = box.P[box.members.indexOf(box.spec.gears.find((g) => g.id === id)!.member)]!;
  const k = row.findIndex((v) => Math.abs(v) > 1e-12);
  const phi = row.map((_, j) => (j === k ? turn / row[k]! : 0));
  const angles = box.P.map((r) => r.reduce((s, v, j) => s + v * phi[j]!, 0));
  return { angles, sleeves: {}, meshPower: box.meshes.map(() => 0), clutch: [0, 0] };
}

function bevelOverlaps(model: DctModel, box: Gearbox): number {
  model.group.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let count = 0;
  const shape = (id: string): BevelMeshSpec => {
    const g = box.spec.gears.find((x) => x.id === id)!;
    return { teeth: g.teeth, module: g.module, pressureAngle: g.pressureAngle, shift: g.shift, faceWidth: g.faceWidth, cone: g.cone!, boreRadius: 0 };
  };
  for (const [a, b] of [['final-pinion-1', 'final-ring'], ['final-ring', 'final-pinion-1']] as const) {
    const ma = model.gearMesh(a)!;
    const mb = model.gearMesh(b)!;
    const toB = mb.matrixWorld.clone().invert().multiply(ma.matrixWorld);
    const pos = ma.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(toB);
      if (bevelPenetration(shape(b), v.x / SCENE_PER_MM, v.y / SCENE_PER_MM, v.z / SCENE_PER_MM, 0) > 1e-3) count++;
    }
  }
  return count;
}

describe.each(records.map((r) => ({ id: r.id, record: r })))('$id', ({ record }) => {
  const box = buildGearbox(gearboxSpec(record));
  const desc = (record.layout as { desc: DctDesc }).desc;
  const model = new DctModel(box, desc, { quality: 'low' });
  const cylindrical = box.meshes.filter((m) => !m.bevel);

  it.each(cylindrical.map((m) => [`${m.a}/${m.b}`, m.a, m.b] as const))('%s: drawn teeth do not overlap in 6 positions, half a pitch off they do', (_name, a, b) => {
    const pitch = (2 * Math.PI) / box.spec.gears.find((g) => g.id === a)!.teeth;
    for (let k = 0; k < 6; k++) {
      model.update(turnGear(box, a, (k / 6) * pitch));
      expect(overlaps(model, a, b), `position ${k}`).toBe(0);
    }
    model.update(turnGear(box, a, 0));
    const mb = model.gearMesh(b)!;
    const half = Math.PI / box.spec.gears.find((g) => g.id === b)!.teeth;
    mb.rotation.z -= half;
    expect(overlaps(model, a, b)).toBeGreaterThan(10);
    mb.rotation.z += half;
  });

  it('the crown wheel and its pinion, when the box has them, mesh without overlap as the core turns them', () => {
    if (!box.meshes.some((m) => m.bevel)) return;
    const pinion = box.spec.gears.find((g) => g.id === 'final-pinion-1')!;
    const pitch = (2 * Math.PI) / pinion.teeth;
    for (let k = 0; k < 6; k++) {
      model.update(turnGear(box, 'final-pinion-1', (k / 6) * pitch));
      expect(bevelOverlaps(model, box), `position ${k}`).toBe(0);
    }
  });

  it('tints the odd side blue and the even amber', () => {
    const color = (id: string) => (model.gearMesh(id)!.material as THREE.MeshStandardMaterial).color;
    expect(color('out-1').b).toBeGreaterThan(color('out-1').r);
    expect(color('out-2').r).toBeGreaterThan(color('out-2').b);
    expect(color('in-3').b).toBeGreaterThan(color('in-3').r);
  });

  it('lights the gears a clutch carries, by its share', () => {
    const lit = (frame: DctFrame) => {
      model.update(frame);
      return box.spec.gears.filter((g) => (model.gearMesh(g.id)!.material as THREE.MeshStandardMaterial).emissive.r > 0.05).map((g) => g.id);
    };
    const pose = turnGear(box, 'in-1', 0);
    expect(lit(pose)).toEqual([]);
    const j = box.meshes.findIndex((m) => m.a === 'in-2' || m.b === 'in-2');
    const power = box.meshes.map((_, k) => (k === j ? 1 : 0));
    expect(lit({ ...pose, meshPower: power })).toEqual(expect.arrayContaining(['in-2', 'out-2']));
  });

  it('stays in the draw budget: at most 70 meshes in every view, 150 thousand triangles on phones', () => {
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setView(view);
      expect(model.drawStats().draws, view).toBeLessThanOrEqual(70);
      expect(model.drawStats().triangles, view).toBeLessThanOrEqual(150_000);
    }
    model.setView('xray');
  });

  it('tags every part with a key that has a card', () => {
    const keys = new Set<string>();
    model.group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      expect(o.userData.part, o.type).toBeDefined();
      keys.add(o.userData.part as string);
    });
    for (const key of keys) expect(partIn(GEARBOX_PARTS, key) ?? partIn(DCT_PARTS, key), key).toBeDefined();
    for (const key of ['gbx-dct-k1', 'gbx-dct-k2', 'gbx-dct-basket', 'gbx-dct-odd-shaft', 'gbx-dct-even-shaft', 'gbx-dct-reverse-shaft', 'gbx-final-drive']) expect(keys.has(key), key).toBe(true);
  });

  it('views, explode, failure and dispose work without a renderer', () => {
    const m = new DctModel(box, desc, { quality: 'low' });
    for (const view of ['solid', 'xray', 'mechanism'] as const) m.setView(view);
    m.setExplode(1);
    m.setFailure('in-1');
    expect((m.gearMesh('in-1')!.material as THREE.MeshStandardMaterial).emissive.r).toBeGreaterThan(0.9);
    m.setFailure(null);
    m.dispose();
  });
});
