// What leaving a page must give back (without WebGL: the renderer hears of it through 'dispose'). An instanced mesh has a
// vertex array and its matrices in the renderer apart from its geometry's, and the gears' geometry is a cache's, never
// disposed while it is there: so each instanced mesh has to be let go of itself, or every visit leaves some behind.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { PlanetaryModel } from '../src/scene/gearbox/planetary-model.ts';
import { PowerSplitModel } from '../src/scene/gearbox/power-split-model.ts';
import { disposeTree } from '../src/scene/model-types.ts';
import { KeptCars } from '../src/ui/car/kept-cars.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const instancedIn = (root: THREE.Object3D): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  root.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && out.push(o as THREE.InstancedMesh)));
  return out;
};
/** Counts the 'dispose' events of what the renderer listens to. */
const heard = (targets: ReadonlyArray<THREE.EventDispatcher<{ dispose: unknown }>>): Set<unknown> => {
  const freed = new Set<unknown>();
  for (const target of targets) target.addEventListener('dispose', () => freed.add(target));
  return freed;
};
const heardOf = (meshes: readonly THREE.InstancedMesh[]): Set<unknown> => heard(meshes as unknown as ReadonlyArray<THREE.EventDispatcher<{ dispose: unknown }>>);

describe('a model off the stage', () => {
  const boxOf = (id: string) => buildGearbox(gearboxSpec(gearboxById(id)!));

  it.each([
    ['automatic', () => new PlanetaryModel(boxOf('automatic'))],
    ['power-split', () => new PowerSplitModel(boxOf('power-split'))],
  ] as const)('of the page %s lets go of its planets, whose gears stay in the cache', (_, make) => {
    const model = make();
    const meshes = instancedIn(model.group);
    const cached = meshes.filter((m) => m.geometry.userData.cached);
    expect(cached.length).toBeGreaterThan(0);
    const freed = heardOf(meshes);
    const gears = heard(cached.map((m) => m.geometry));
    model.dispose();
    expect(freed.size).toBe(meshes.length);
    expect(gears.size).toBe(0);
  });

  it('that owns its geometry lets go of its instances too', () => {
    const root = new THREE.Group();
    root.add(new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3));
    const freed = heardOf(instancedIn(root));
    disposeTree(root);
    expect(freed.size).toBe(1);
  });
});

describe('the cars kept built', () => {
  const make = (name: string) => ({ name, freed: 0, model: { dispose: () => void 0 } });
  const visit = (phone: boolean) => {
    const cars = new KeptCars<ReturnType<typeof make>>();
    const all: Array<ReturnType<typeof make>> = [];
    const show = (key: string, build = key.includes('|')) => {
      const car = cars.take(key, build, () => {
        const made = make(key);
        made.model.dispose = () => void made.freed++;
        all.push(made);
        return made;
      });
      cars.trim(phone);
      expect(car.freed, `${key} is on the stage`).toBe(0);
      return car;
    };
    return { cars, show, alive: () => all.filter((c) => !c.freed).map((c) => c.name), all };
  };

  it('do not grow with the builds a visitor tries: the site’s cars and the last build', () => {
    const { show, alive, all, cars } = visit(false);
    show('civic');
    for (let i = 0; i < 6; i++) {
      show(`civic|${i}`);
      // On the way through the builder the car itself shows for a moment.
      show('civic');
      expect(alive()).toEqual(['civic', `civic|${i}`]);
    }
    for (const id of ['911', 'gt4', 'e30', 'sti']) show(id);
    expect(alive()).toEqual(['civic', 'civic|5', '911', 'gt4', 'e30', 'sti']);
    expect(cars.size).toBe(6);
    expect(Math.max(...all.map((c) => c.freed))).toBe(1);
    // Coming back is instant: the same car, not another.
    const again = show('civic|5');
    expect(again).toBe(all.find((c) => c.name === 'civic|5'));
  });

  it('are the one shown and the one before it on a phone', () => {
    const { show, alive } = visit(true);
    for (const id of ['civic', '911', 'gt4']) show(id);
    expect(alive()).toEqual(['911', 'gt4']);
    show('911');
    show('civic|1');
    expect(alive()).toEqual(['911', 'civic|1']);
    // A build in place of a build takes its place only, not the car's before them.
    show('civic|2');
    expect(alive()).toEqual(['911', 'civic|2']);
  });
});
