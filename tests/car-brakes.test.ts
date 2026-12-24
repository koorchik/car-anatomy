// The brakes of a car of the overview (stage B7c), without WebGL. A car with a record of its brakes draws them: the
// disc's diameter, thickness and vanes and the kind of calliper are the record's, measured on the drawn geometry; the
// calliper stays inside the rim and off the spokes, and the knuckle's castings stay out of the disc. The cards give the
// record's figures and call an estimate and an option what they are. A car without a record keeps the typical brake.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { DiscBrake } from '../src/brakes/spec.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { carById } from '../src/data/cars.ts';
import { SCENE_PER_MM } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import type { CarId, BodyCarId } from '../src/data/ids.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { discCorner } = await import('../src/scene/brakes/layout.ts');
const { carCornerLayout } = await import('../src/scene/brakes/car-corner.ts');
const { fixedBody, floatingBody, carrier } = await import('../src/scene/brakes/calliper.ts');
const { chassisFrame } = await import('../src/scene/suspension/chassis-model.ts');
const { DRAWING } = await import('../src/scene/suspension/drawing.ts');
const { systemCards } = await import('../src/ui/car/cards.ts');
const { evaluateBuild } = await import('../src/car-designer/evaluate.ts');
const { resolveBuild } = await import('../src/car-designer/resolve.ts');
const { assemblyInputs } = await import('../src/car-designer/assembly-inputs.ts');

const WITH = OVERVIEW_CARS.filter((id) => brakesOf(id));
const WITHOUT = OVERVIEW_CARS.filter((id) => !brakesOf(id));
const built = new Map(OVERVIEW_CARS.map((id) => [id, new CarAssembly(carInputs(id))]));

type Axle = 'front' | 'rear';
const discOf = (id: BodyCarId, at: Axle): DiscBrake => brakesOf(id)!.spec[at] as DiscBrake;
const axles = WITH.flatMap((id) => (['front', 'rear'] as const).map((at) => [id, at] as const));

interface Corner {
  hub: THREE.Matrix4;
  meshes: Map<string, THREE.Mesh[]>;
}

/** The meshes of the left corner by their part, and the way into its hub's frame. */
function corner(id: CarId, at: Axle): Corner {
  const model = built.get(id)!.chassisModel[at] as unknown as { left: { group: THREE.Group; hubFrame: THREE.Object3D } };
  built.get(id)!.group.updateMatrixWorld(true);
  const meshes = new Map<string, THREE.Mesh[]>();
  model.left.group.traverse((o) => {
    const part = o.userData.part as string | undefined;
    if (!(o as THREE.Mesh).isMesh || (o as THREE.InstancedMesh).isInstancedMesh || !part) return;
    const key = part.replace(`susp.${at}.`, '');
    meshes.set(key, [...(meshes.get(key) ?? []), o as THREE.Mesh]);
  });
  return { hub: model.left.hubFrame.matrixWorld.clone().invert(), meshes };
}

type Point = { x: number; r: number; a: number };

/** Triangles of a mesh in the hub's frame. */
function* triangles(c: Corner, mesh: THREE.Mesh): Generator<[THREE.Vector3, THREE.Vector3, THREE.Vector3]> {
  const to = new THREE.Matrix4().multiplyMatrices(c.hub, mesh.matrixWorld);
  const pos = mesh.geometry.attributes.position!;
  const index = mesh.geometry.index;
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
    yield [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(to)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  }
}

/**
 * Points spread over the triangles, `steps` to an edge, so that a long one is not judged by its corners alone; a
 * triangle wholly inboard of the plane `inboard` is left out.
 */
function* points(c: Corner, mesh: THREE.Mesh, steps = 6, inboard = -Infinity): Generator<Point> {
  const p = new THREE.Vector3();
  for (const [A, B, C] of triangles(c, mesh)) {
    if (Math.max(A.x, B.x, C.x) < inboard) continue;
    for (let i = 0; i <= steps; i++) for (let k = 0; i + k <= steps; k++) {
      p.set(0, 0, 0).addScaledVector(A, i / steps).addScaledVector(B, k / steps).addScaledVector(C, (steps - i - k) / steps);
      yield { x: p.x, r: Math.hypot(p.y, p.z), a: Math.atan2(p.y, p.z) };
    }
  }
}

describe('the corners of a car with a record of its brakes', () => {
  it('are the GT4’s and the E30’s', () => {
    expect(WITH).toEqual(['porsche-718-cayman-gt4', 'bmw-m3-e30']);
  });

  it.each(axles)('%s, %s: draws the disc in the record’s size, with its vanes', (id, at) => {
    const c = corner(id, at);
    const brake = discOf(id, at);
    const [disc] = c.meshes.get('brake-disc')!;
    const l = carCornerLayout(discCorner(brakesOf(id)!.spec, at)!);
    let reach = 0;
    let [x0, x1] = [Infinity, -Infinity];
    for (const p of points(c, disc!, 1)) reach = Math.max(reach, p.r);
    for (const p of points(c, disc!, 1)) if (p.r > reach - 0.5 * SCENE_PER_MM) [x0, x1] = [Math.min(x0, p.x), Math.max(x1, p.x)];
    // A 64-sided circle, so its corners are on the radius.
    expect(2 * reach * 100).toBeCloseTo(brake.outerM * 1000, 1);
    expect((x1 - x0) * 100).toBeCloseTo(brake.thicknessM * 1000, 1);
    // What crosses the middle plane of the ring between its edges is a vane, each at its own place round it.
    const middle = (x0 + x1) / 2;
    const places = new Set<number>();
    for (const t of triangles(c, disc!)) {
      const m = t.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(3);
      const r = Math.hypot(m.y, m.z);
      if (r < l.innerR + 3 * SCENE_PER_MM || r > l.outerR - 5 * SCENE_PER_MM || Math.min(...t.map((v) => v.x)) > middle || Math.max(...t.map((v) => v.x)) < middle) continue;
      if (brake.vanes > 0) places.add(((Math.round((Math.atan2(m.y, m.z) / (2 * Math.PI)) * brake.vanes) % brake.vanes) + brake.vanes) % brake.vanes);
    }
    expect(places.size).toBe(brake.vanes);
  });

  it.each(axles)('%s, %s: draws the record’s kind of calliper, inside the rim and clear of the spokes', (id, at) => {
    const c = corner(id, at);
    const brake = discOf(id, at);
    const l = carCornerLayout(discCorner(brakesOf(id)!.spec, at)!);
    const [calliper] = c.meshes.get('caliper')!;
    // How far the calliper reaches outboard at each radius, and how far out at all. Pistons on both sides of a fixed one
    // make it as deep outboard of the disc as inboard; a floating one has only its paw there.
    const out = new Map<number, number>();
    let reach = 0;
    let [inboard, outboard] = [0, 0];
    const bin = (r: number): number => Math.floor(r / (2 * SCENE_PER_MM));
    for (const p of points(c, calliper!, 8)) {
      reach = Math.max(reach, p.r);
      inboard = Math.max(inboard, l.ringIn - p.x);
      outboard = Math.max(outboard, p.x - l.ringOut);
      for (const b of [bin(p.r) - 1, bin(p.r), bin(p.r) + 1]) out.set(b, Math.max(out.get(b) ?? -Infinity, p.x));
    }
    if (brake.calliper.kind === 'fixed') expect(outboard / inboard).toBeCloseTo(1, 2);
    else expect(outboard / inboard).toBeLessThan(0.6);
    expect(reach).toBeGreaterThan(l.outerR);
    // Within the calliper's reach a wheel has only its spokes and its centre, and they stand outboard of it.
    let gap = Infinity;
    for (const mesh of c.meshes.get('wheel')!) for (const p of points(c, mesh)) if (p.r <= reach + 2 * SCENE_PER_MM) gap = Math.min(gap, p.x - (out.get(bin(p.r)) ?? -Infinity));
    expect(gap / SCENE_PER_MM, 'mm between the calliper and the spokes').toBeGreaterThan(0);
    expect(gap).toBeLessThan(Infinity);
  });

  it.each(axles)('%s, %s: keeps the knuckle and the links’ joints out of the turning disc', (id, at) => {
    const c = corner(id, at);
    const l = carCornerLayout(discCorner(brakesOf(id)!.spec, at)!);
    let seen = 0;
    for (const [part, meshes] of c.meshes) {
      if (['brake-disc', 'caliper', 'wheel', 'tyre', 'hub'].includes(part)) continue;
      let into = -Infinity;
      for (const mesh of meshes) for (const p of points(c, mesh, 4)) into = Math.max(into, Math.min(p.x - l.ringIn, l.ringOut - p.x, p.r - l.innerR, l.outerR - p.r));
      seen += meshes.length;
      // The joint of a link may touch the ring's face: the hardpoints are typical, the ring is the car's.
      expect(into / SCENE_PER_MM, `${part}, mm into the ring`).toBeLessThan(part === 'knuckle' ? 0 : 1);
    }
    expect(seen).toBeGreaterThan(5);
  });

  it.each(axles)('%s, %s: no link reaches the disc or the calliper over the travel and the whole lock', (id, at) => {
    const { chassisModel } = built.get(id)!;
    const { lock } = chassisModel.chassis[at];
    const input = discCorner(brakesOf(id)!.spec, at)!;
    const l = carCornerLayout(input);
    const blocks = input.brake.calliper.kind === 'fixed' ? fixedBody(l) : [...floatingBody(l), ...carrier(l)];
    const from = Math.min(l.ringIn, ...blocks.map((b) => b.x0));
    let deepest = { mm: -Infinity, where: '' };
    // From droop on a lift to the bump the wheel arches leave room for.
    for (const travel of [-0.06, 0, 0.06]) for (const share of lock ? [-1, 0, 1] : [0]) {
      const frame = chassisFrame();
      frame[at].travel = [travel, travel];
      frame[at].rack = share * (lock?.rackM ?? 0);
      chassisModel.update(frame);
      const c = corner(id, at);
      for (const [part, meshes] of c.meshes) {
        if (['brake-disc', 'caliper', 'wheel', 'tyre', 'hub', 'knuckle'].includes(part)) continue;
        for (const mesh of meshes) for (const p of points(c, mesh, 3, from)) {
          const a = p.a < 0 ? p.a + 2 * Math.PI : p.a;
          const into = Math.max(
            Math.min(p.x - l.ringIn, l.ringOut - p.x, p.r - l.innerR, l.outerR - p.r),
            ...blocks.map((b) => Math.min(p.x - b.x0, b.x1 - p.x, p.r - b.r0, b.r1 - p.r, (a - b.a0) * p.r, (b.a1 - a) * p.r)),
          );
          if (into / SCENE_PER_MM > deepest.mm) deepest = { mm: into / SCENE_PER_MM, where: `${part}, travel ${travel} m, rack ${share}` };
        }
      }
    }
    chassisModel.update(chassisFrame());
    expect(deepest.mm, deepest.where).toBeLessThan(1);
  });

  it.each(axles)('%s, %s: keeps to a few thousand triangles, for a phone draws four of them with the whole car', (id, at) => {
    const c = corner(id, at);
    const triangles = ['brake-disc', 'caliper'].reduce((sum, part) => sum + c.meshes.get(part)!.reduce((n, { geometry: g }) => n + (g.index?.count ?? g.attributes.position!.count) / 3, 0), 0);
    expect(triangles).toBeLessThan(9000);
  });

  it.each(axles)('%s, %s: costs no more meshes than the typical brake', (id, at) => {
    const c = corner(id, at);
    const typical = corner(WITHOUT[0]!, 'front');
    for (const part of ['brake-disc', 'caliper']) expect(c.meshes.get(part)!.length, part).toBe(typical.meshes.get(part)!.length);
  });
});

describe('a car put on other wheels in the car builder', () => {
  const discRadius = (model: InstanceType<typeof CarAssembly>, at: Axle): number => {
    let reach = 0;
    model.chassisModel[at].group.traverse((o) => {
      if (o.userData.part !== `susp.${at}.brake-disc`) return;
      const p = (o as THREE.Mesh).geometry.attributes.position!;
      for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getY(i), p.getZ(i)));
    });
    return reach / 10;
  };
  const onTyres = (size: string) => new CarAssembly(assemblyInputs(evaluateBuild(resolveBuild({ donor: 'porsche-718-cayman-gt4', tyre: { id: 'street', size } })))!);

  it('stands on the typical brakes when its own do not go into the rims, and its card says so', () => {
    const small = onTyres('195/65 R15');
    for (const at of ['front', 'rear'] as const) expect(discRadius(small, at)).toBeCloseTo(DRAWING.discOuterM, 4);
    const card = systemCards(small.car, small).brakes;
    expect(card.rows).toEqual([]);
    expect(card.note).toContain('не вміщаються');
  });

  it('keeps its own in a wheel they go into', () => {
    const smaller = onTyres('235/40 ZR19');
    expect(discRadius(smaller, 'rear')).toBeCloseTo(discOf('porsche-718-cayman-gt4', 'rear').outerM / 2, 4);
    expect(systemCards(smaller.car, smaller).brakes.rows).toHaveLength(4);
  });
});

describe('a car without a record', () => {
  it.each(WITHOUT)('%s: keeps the suspension’s typical brake, and its card alone', (id) => {
    for (const at of ['front', 'rear'] as const) {
      const c = corner(id, at);
      let reach = 0;
      for (const p of points(c, c.meshes.get('brake-disc')![0]!, 1)) reach = Math.max(reach, p.r);
      expect(reach / 10).toBeCloseTo(DRAWING.discOuterM, 4);
    }
    const card = systemCards(carById(id)!, built.get(id)!).brakes;
    expect(card.rows).toEqual([]);
    expect(card.text).toContain('типові');
    expect(card.note).toContain('ще немає');
  });
});

describe('the words about a car’s brakes', () => {
  const cardOf = (id: CarId) => systemCards(carById(id)!, built.get(id)!).brakes;
  const texts = (id: CarId, at: Axle): [disc: string, calliper: string] => {
    const car = built.get(id)!;
    car.setCards({}, 'brakes');
    return [car.parts[`susp.${at}.brake-disc`]!.text, car.parts[`susp.${at}.caliper`]!.text];
  };

  it('give the GT4 its published sizes, and say that the ceramic discs are an option', () => {
    const card = cardOf('porsche-718-cayman-gt4');
    expect(card.rows).toEqual([['Передні диски', '410 × 36 мм, вентильовані'], ['Передня скоба', 'нерухома, 6 поршнів'], ['Задні диски', '390 × 32 мм, вентильовані'], ['Задня скоба', 'нерухома, 4 поршні']]);
    expect(card.note).toContain('опція');
    expect(card.note).toContain('380 × 34 мм');
    const [disc, calliper] = texts('porsche-718-cayman-gt4', 'front');
    expect(disc).toContain('410 × 36 мм.');
    expect(disc).toContain('72 лопатки (оцінка)');
    expect(disc).toContain('опція: стандартні диски чавунні, 380 × 34 мм');
    expect(calliper).toContain('6 поршнів');
  });

  it('give the E30’s sizes and bores as its homologation form has them', () => {
    const card = cardOf('bmw-m3-e30');
    expect(card.rows[0]).toEqual(['Передні диски', '280 × 25 мм, вентильовані']);
    expect(card.rows[2]).toEqual(['Задні диски', '282 × 12 мм, суцільні']);
    expect(card.note).toBeNull();
    const [disc, calliper] = texts('bmw-m3-e30', 'rear');
    expect(disc).toContain('282 × 12 мм');
    expect(disc).toContain('суцільний');
    expect(disc).toContain('стоянкового гальма');
    expect(calliper).toContain('1 поршень 38 мм');
  });
});
