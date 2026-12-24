// The anti-roll bar the 3D draws (axle-model.ts) is the car's own: its diameter is the design's (or the chassis record's
// on the car overview), an axle without a bar has none, and whatever its thickness it clears the spring, the damper, the
// links, the halfshaft, the rack (or the steering linkage ahead of the wheels), the subframe and the wheel over the
// travel, in roll and at the lock.

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CARS } from '../src/data/cars.ts';
import { CHASSIS_CARS } from '../src/data/chassis.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { axleFrame, IndependentAxleModel, type AxleFrame } from '../src/scene/suspension/axle-model.ts';
import type { RelayGear } from '../src/scene/suspension/relay-linkage.ts';
import { SolidAxleModel } from '../src/scene/suspension/solid-axle-model.ts';
import { ChassisModel } from '../src/scene/suspension/chassis-model.ts';
import { catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { axleOf } from '../src/suspension-designer/design.ts';
import { pageDesign } from '../src/suspension-designer/from-setup.ts';
import { THICK_BAR_MM } from '../src/suspension-designer/roll-cars.ts';
import { carChassis } from '../src/suspension/car-chassis.ts';
import { sceneAxles } from '../src/ui/suspensions/roll-scene.ts';
import type { CarId } from '../src/data/ids.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
vi.setConfig({ testTimeout: 120_000 });

const partOf = (o: THREE.Object3D): string => String(o.userData.part ?? '');

/** Every independent axle of the suspension pages' cars that has a bar, each once. */
const AXLES = (() => {
  const out = new Map<string, { which: 'front' | 'rear'; corner: ConstructorParameters<typeof IndependentAxleModel>[0]['corner']; barMm: number; relay?: RelayGear | null }>();
  for (const page of SUSPENSION_PAGES)
    for (const car of page.cars) {
      const design = pageDesign(page, car);
      for (const [k, axle] of sceneAxles(design, car.link.car).entries()) {
        const name = `${car.link.car} ${axle.which}`;
        if (!('corner' in axle) || out.has(name)) continue;
        expect(axle.barMm, name).toBe(axleOf(design, k === 0 ? 'F' : 'R').barMm);
        if (axle.barMm > 0) out.set(name, axle);
        // The Corvair has no bar, but the roll scene lets the visitor give it one, beside a linkage ahead of its wheels.
        else if (axle.relay) out.set(name, { ...axle, barMm: THICK_BAR_MM });
      }
    }
  return out;
})();

/** Outside diameter of the torsion section drawn, mm: its extent square to its axis (which runs across the car). */
function drawnMm(root: THREE.Object3D, part: string): number | null {
  let mm: number | null = null;
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || partOf(o) !== part || o.rotation.x !== 0 || o.parent!.scale.x < 0) return;
    const g = o.geometry as THREE.BufferGeometry;
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    // The section, not an arm: it spans both sides of the centre line.
    if (g.boundingBox!.min.x < -1 && g.boundingBox!.max.x > 1) mm = Math.max(size.y, size.z) * 100;
  });
  return mm;
}

const POSES: ReadonlyArray<[number, number, number]> = [
  [0, 0, 0],
  [0.05, -0.05, 0],
  [-0.05, 0.05, 0],
  [0.05, 0.05, 0],
  [0, 0, 0.05],
  [0, 0, -0.05],
];

/** The bar's axis on the left half: the torsion section to the centre line, and the arm up to near its link. */
function barAxis(model: IndependentAxleModel): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  model.group.traverse((o) => {
    // The left side's group holds the arm and the link; the arm stands at its bend, the link at the arm's end.
    if (partOf(o) !== `susp.${model.which}.bar-link` || o.parent!.scale.x < 0) return;
    const arm = o.parent!.children.find((c) => partOf(c).endsWith('anti-roll-bar'))!;
    const to = o.parent!.matrixWorld;
    for (let i = 0; i <= 12; i++) points.push(arm.position.clone().lerp(o.position, (i / 12) * 0.85).applyMatrix4(to));
    for (let i = 0; i <= 16; i++) points.push(new THREE.Vector3((arm.position.x * i) / 16, arm.position.y, arm.position.z).applyMatrix4(to));
  });
  return points;
}

/** Fails where a point of a bar of radius `r` lies in a drawn part, but those `beside` names. */
function expectClear(root: THREE.Object3D, points: THREE.Vector3[], r: number, at: string, beside: RegExp): void {
  const q = new THREE.Vector3();
  const tri = new THREE.Triangle();
  const box = new THREE.Box3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.visible || beside.test(partOf(o))) return;
    box.setFromObject(o).expandByScalar(r);
    const near = points.filter((p) => box.containsPoint(p));
    if (!near.length) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
    const index = geometry.index as THREE.BufferAttribute | null;
    const n = index ? index.count : pos.count;
    for (let t = 0; t < n; t += 3) {
      for (const [v, corner] of [tri.a, tri.b, tri.c].entries()) corner.fromBufferAttribute(pos, index ? index.getX(t + v) : t + v).applyMatrix4(o.matrixWorld);
      for (const p of near) {
        tri.closestPointToPoint(p, q);
        if (q.distanceTo(p) < r) expect.fail(`${at}: the bar is ${((r - q.distanceTo(p)) * 100).toFixed(0)} mm into ${partOf(o)}`);
      }
    }
  });
}

/** Every solid axle of the suspension pages, a page's typical one too, as the roll scene draws it. */
const SOLIDS = SUSPENSION_PAGES.flatMap((page) =>
  [null, ...page.cars].flatMap((car) => {
    const design = pageDesign(page, car);
    return sceneAxles(design, car?.link.car ?? null).flatMap((axle, k) =>
      'solid' in axle ? [{ name: `${page.id}/${car?.link.car ?? '-'} ${axle.which}`, axle, barMm: axleOf(design, k === 0 ? 'F' : 'R').barMm }] : [],
    );
  }),
);

describe('the anti-roll bar in 3D', () => {
  it('has the diameter of the design on every car of the pages', () => {
    expect(AXLES.size).toBeGreaterThan(20);
    for (const [name, axle] of AXLES) {
      const model = new IndependentAxleModel(axle);
      expect(drawnMm(model.group, `susp.${axle.which}.anti-roll-bar`), name).toBeCloseTo(axle.barMm, 0);
      model.dispose();
    }
  });

  it('has the diameter of the chassis record on the overview’s cars, the same as in the design', () => {
    const seen = new Set<number>();
    for (const [id, chassis] of Object.entries(CHASSIS_CARS)) {
      const spec = carChassis(CARS[id as CarId]!, chassis, DRIVE_CARS[id as CarId]?.driveline.diffOutputs ?? {}, { typicalJoints: true });
      const model = new ChassisModel(spec);
      for (const which of ['front', 'rear'] as const) {
        const mm = drawnMm(model.group, `susp.${which}.anti-roll-bar`);
        expect(mm, `${id} ${which}`).toBeCloseTo(spec[which].barMm, 0);
        expect(spec[which].barMm, `${id} ${which}`).toBe(axleOf(catalogueEntry(id)!.design, which === 'front' ? 'F' : 'R').barMm);
        seen.add(spec[which].barMm);
      }
      model.dispose();
    }
    // Not one size for all.
    expect(seen.size).toBeGreaterThan(4);
  });

  it('is not drawn where the car has none, and has no card there', () => {
    const [axle] = AXLES.values();
    const model = new IndependentAxleModel({ ...axle!, barMm: 0 });
    model.group.traverse((o) => expect(partOf(o)).not.toMatch(/anti-roll-bar|bar-link/));
    expect(Object.keys(model.parts).filter((k) => /anti-roll-bar|bar-link/.test(k))).toEqual([]);
    model.dispose();
  });

  it('clears the rest of the axle over the travel, in roll and at the lock', () => {
    for (const [name, axle] of AXLES) {
      const model = new IndependentAxleModel(axle);
      const r = axle.barMm / 200;
      for (const [left, right, rack] of POSES) {
        const f: AxleFrame = axleFrame();
        f.travel[0] = left;
        f.travel[1] = right;
        if (axle.which === 'front') f.rack = rack;
        model.update(f);
        model.group.updateMatrixWorld(true);
        const points = barAxis(model);
        expect(points.length, name).toBeGreaterThan(20);
        expectClear(model.group, points, r, `${name} at ${left}/${right}, rack ${rack}`, /anti-roll-bar|bar-link/);
      }
      model.dispose();
    }
  });

  it('stands on a solid axle with the design’s diameter, and not on one without a bar', () => {
    expect(SOLIDS.filter((x) => x.barMm > 0).length).toBeGreaterThan(4);
    for (const { name, axle, barMm } of SOLIDS) {
      const model = new SolidAxleModel({ ...axle.solid, which: axle.which });
      if (barMm > 0) expect(drawnMm(model.group, 'susp.anti-roll-bar'), name).toBeCloseTo(barMm, 0);
      else expect(drawnMm(model.group, 'susp.anti-roll-bar'), name).toBeNull();
      expect('susp.anti-roll-bar' in model.parts, name).toBe(barMm > 0);
      model.dispose();
    }
  });

  it('on a solid axle keeps its links whole and clears the rest of it, over the travel and in roll', () => {
    for (const { name, axle, barMm } of SOLIDS) {
      // The thick bar the roll scene offers, or the car's own over it.
      const mm = Math.max(THICK_BAR_MM, barMm);
      const model = new SolidAxleModel({ ...axle.solid, which: axle.which, bar: { diameterMm: mm, armM: axle.solid.bar!.armM } });
      const arms: THREE.Mesh[] = [];
      const links: THREE.Mesh[] = [];
      model.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        if (partOf(o) === 'susp.bar-link') links.push(o as THREE.Mesh);
        if (partOf(o) === 'susp.anti-roll-bar' && o.position.x !== 0) arms.push(o as THREE.Mesh);
      });
      expect(arms, name).toHaveLength(2);
      expect(links, name).toHaveLength(2);
      const tops: THREE.Vector3[] = [];
      for (const [left, right] of [[0, 0], [0.05, -0.05], [-0.05, 0.05], [0.06, 0.06], [-0.06, -0.06]] as const) {
        const f = axleFrame();
        f.travel[0] = left;
        f.travel[1] = right;
        model.update(f);
        model.group.updateMatrixWorld(true);
        const armM = axle.solid.bar!.armM * 10;
        const points: THREE.Vector3[] = [];
        arms.forEach((arm, i) => {
          const joint = new THREE.Vector3(0, 0, armM).applyMatrix4(arm.matrixWorld);
          expect(joint.distanceTo(links[i]!.position), `${name}: the link stands on its arm`).toBeLessThan(1e-6);
          const top = new THREE.Vector3(0, 1.5, 0).applyMatrix4(links[i]!.matrixWorld);
          // The joint on the body stays where it was at rest.
          tops[i] ??= top;
          expect(top.distanceTo(tops[i]!), `${name}: the link's joint on the body at ${left}/${right}`).toBeLessThan(1e-6);
          for (let k = 0; k <= 12; k++) points.push(new THREE.Vector3(0, 0, (armM * k) / 12).applyMatrix4(arm.matrixWorld));
        });
        const [l, r] = arms.map((arm) => new THREE.Vector3().applyMatrix4(arm.matrixWorld));
        for (let k = 0; k <= 32; k++) points.push(l!.clone().lerp(r!, k / 32));
        // Its own brackets and the axle they stand on are one part: the tube is checked by its mesh below.
        const housing = new Set<THREE.Object3D>();
        model.group.traverse((o) => {
          if (/axle-housing|de-dion-tube/.test(partOf(o))) housing.add(o);
        });
        expectClear(model.group, points, mm / 200, `${name} at ${left}/${right}`, /anti-roll-bar|bar-link|axle-housing|de-dion-tube/);
        // The links, short of their joints on the body, whose hangers are the body's; 8 mm is their rod's radius.
        const stems = links.flatMap((o) => Array.from({ length: 13 }, (_, k) => new THREE.Vector3(0, (1.2 * k) / 12, 0).applyMatrix4(o.matrixWorld)));
        expectClear(model.group, stems, 0.08, `${name}, a link at ${left}/${right}`, /anti-roll-bar|bar-link|susp\.body/);
        const tube = [...housing][0]!;
        expectClear(tube, points, mm / 200, `${name} at ${left}/${right}`, /nothing/);
      }
      model.dispose();
    }
  });
});
