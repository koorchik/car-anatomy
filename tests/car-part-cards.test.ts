// A tap on the whole car: every part of the system in focus has a card of its own, on a visit that starts with the car
// too, and a ghost does not answer for what stands inside it.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { CAR_SYSTEMS } from '../src/vehicle/car-systems.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { BODY_PARTS, CAR_PARTS } = await import('../src/scene/car/parts.ts');
const { partInfo, registerParts } = await import('../src/scene/parts-registry.ts');
const { pickFrom } = await import('../src/scene/stage.ts');
registerParts(BODY_PARTS);
registerParts(CAR_PARTS);
await import('../src/scene/car/model-parts.ts');

describe.each(OVERVIEW_CARS.map((id) => [id]))('%s', (id) => {
  const car = new CarAssembly(carInputs(id));
  const infoOf = (key: string) => car.parts[key] ?? partInfo(key);

  it('has a card for every part of the system in focus', () => {
    const missing = new Set<string>();
    for (const system of CAR_SYSTEMS) {
      car.setCards({}, system);
      for (const [key, of] of car.partSystems) if (of === system && !infoOf(key)) missing.add(key);
    }
    expect([...missing]).toEqual([]);
  });

  it('says what a focus fades, and lights nothing by the pointer’s tint alone', () => {
    const find = (key: string): THREE.Object3D => {
      let found: THREE.Object3D | null = null;
      car.group.traverse((o) => (found ??= o.userData.part === key ? o : null));
      return found!;
    };
    const tyre = find('susp.front.tyre');
    car.focusSystem('engine');
    expect(car.standing(find('crank'))).toBeNull();
    expect(car.standing(tyre)).toEqual({ lit: false, faded: true });
    car.focusSystem('wheels');
    car.highlightSystem('wheels');
    expect(car.standing(tyre)).toEqual({ lit: true, faded: false });
    car.focusSystem(null);
    expect(car.standing(tyre)).toBeNull();
    car.highlightSystem(null);
  });

  it('answers with the crankshaft in focus from every side the ghosts stand on', () => {
    car.focusSystem('engine');
    car.setCards({}, 'engine');
    car.group.updateMatrixWorld(true);
    let crank: THREE.Mesh | null = null;
    car.group.traverse((o) => (crank ??= o.userData.part === 'crank' ? (o as THREE.Mesh) : null));
    const at = new THREE.Box3().setFromObject(crank! as THREE.Mesh).getCenter(new THREE.Vector3());
    for (const from of [[1, 0.2, 0.3], [-1, 0.2, 0.3], [1, 0.1, -0.3], [-1, 0.1, -0.3]] as const) {
      const away = new THREE.Vector3(...from).normalize();
      const ray = new THREE.Raycaster(at.clone().addScaledVector(away, 40), away.clone().negate());
      ray.camera = new THREE.PerspectiveCamera();
      const picked = pickFrom(ray.intersectObject(car.group, true), infoOf, (h) => car.standing(h.object, h.instanceId))!;
      expect(car.partSystems.get(picked.key), `${from.join(' ')}: ${picked.key}`).toBe('engine');
    }
    car.focusSystem(null);
  });
});
