// What «How a car works» draws on each step (src/ui/how/places.ts), without WebGL: the place a step names is there and
// is a part of the car, what its card speaks of is lit, and every step keeps the budget of the overview
// (tests/car-detail.test.ts) on a desktop with shadows and on a phone without.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { HOW_CAR, HOW_STEPS } from '../src/ui/how/steps.ts';
import { partIn } from '../src/scene/parts-registry.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { drawCalls, drawn } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { HowLive, isLive } = await import('../src/ui/how/live.ts');
const { SoundLevel } = await import('../src/shell/sound-level.ts');
const { HowScene } = await import('../src/ui/how/scene.ts');
const { drawnTriangles, PHONE_TRIANGLES } = await import('../src/scene/car/phone-room.ts');
const { partsOf, showStep, stepBox } = await import('../src/ui/how/places.ts');
const { HOW_PARTS } = await import('../src/ui/how/part-words.ts');
const { partInfo } = await import('../src/scene/parts-registry.ts');
const { pickFrom } = await import('../src/scene/stage.ts');
await import('../src/scene/car/model-parts.ts');

const BUDGET = { meshes: 450, calls: 600 };

const model = new CarAssembly(carInputs(HOW_CAR));
model.setView('xray');
const whole = new THREE.Box3().setFromObject(model.group);
const count = (): { meshes: number; casters: number; lit: number } => {
  const n = { meshes: 0, casters: 0, lit: 0 };
  model.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !drawn(mesh)) return;
    n.meshes++;
    if (mesh.castShadow) n.casters++;
    if (mesh.renderOrder === 95) n.lit++;
  });
  return n;
};

describe.each(HOW_STEPS.map((step) => [step.id, step] as const))('step %s', (id, step) => {
  it('has a part of the car to fill the picture with, or the whole of it', () => {
    const box = stepBox(model, step);
    if (!step.system) return expect(box).toBeNull();
    expect(box!.isEmpty()).toBe(false);
    expect(whole.clone().expandByScalar(0.01).containsBox(box!)).toBe(true);
    const size = box!.getSize(new THREE.Vector3()).length();
    expect(size).toBeLessThan(0.7 * whole.getSize(new THREE.Vector3()).length());
    // One side of the car and the front cylinder where the step speaks of one of several.
    if (id === 'tyre' || id === 'spring' || id === 'brakes') expect(box!.min.x).toBeGreaterThan(0);
  });

  it('lights what its card speaks of and gives the light back', () => {
    const light = showStep(model, step, false);
    // The drop is seen in the cylinder itself, and the gearbox in focus is its own subject.
    if (id !== 'fuel' && id !== 'gears') expect(count().lit).toBeGreaterThan(0);
    light?.dispose();
    model.glowPower(false);
    expect(count().lit).toBe(0);
  });

  it('keeps the overview’s budget on a desktop and on a phone', () => {
    let light = showStep(model, step, false);
    const { meshes, casters } = count();
    expect(meshes).toBeLessThanOrEqual(BUDGET.meshes);
    expect(drawCalls(model.group) + casters).toBeLessThanOrEqual(BUDGET.calls);
    light?.dispose();
    light = showStep(model, step, true);
    expect(drawCalls(model.group)).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
    // Counted for the whole model: the renderer leaves out what is outside the picture and draws fewer.
    expect(PHONE_TRIANGLES).toBe(300_000);
    expect(drawnTriangles(model.group)).toBeLessThanOrEqual(PHONE_TRIANGLES);
    light?.dispose();
    model.glowPower(false);
  });
});

describe('another view chosen on a step', () => {
  // The overview's model lays its own focus on again after a change of view: the step's light and ghosts come back over it.
  const stage = new Proxy({ renderer: { domElement: { addEventListener: () => {} } }, extras: new THREE.Group() } as Record<string, unknown>, { get: (o, key: string) => o[key] ?? (() => {}) });
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const view = { mode: 'xray' as 'xray' | 'solid' | 'mechanism' };
  // The fire's code may come before the tests end: its cycles then wait for the page's idle time, which never comes here.
  const idle = { add: () => () => {} };
  const scene = new HowScene({ stage, view, idle } as unknown as ConstructorParameters<typeof HowScene>[0], new HowLive(new SoundLevel()));
  // The still car only: no sound here to put its drivetrain on the crank with.
  vi.spyOn(scene as unknown as { driveFor(): Promise<void> }, 'driveFor').mockResolvedValue();
  scene.layout(true, true);
  scene.enter(false);

  it('draws the clutch’s disc on its own step only, and the lift under the first six and the whole car', () => {
    const drawn = (id: string): boolean => {
      let on = false;
      scene.model.group.traverseVisible((o) => (on ||= o.userData.part === id));
      return on;
    };
    for (const step of HOW_STEPS) {
      scene.show(step, 0);
      expect(drawn('car.clutch-disc'), step.id).toBe(step.id === 'clutch');
      expect(stage.extras instanceof THREE.Group && stage.extras.children.some((o) => o.visible), step.id).toBe(isLive(step.id) || step.id === 'whole');
    }
  });

  it.each(HOW_STEPS.map((step) => [step.id, step] as const))('keeps the fuel’s line and the phone’s budget of step %s', (id, step) => {
    scene.show(step, 0);
    for (const view of ['mechanism', 'solid', 'xray'] as const) {
      scene.setView(view);
      expect(scene.model.fuelTank!.showingFlow, view).toBe(id === 'fuel');
      // With the lift's outline, which stands on the stage beside the car.
      expect(drawCalls(scene.model.group) + drawCalls(stage.extras as THREE.Group), view).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
      expect(drawnTriangles(scene.model.group), view).toBeLessThanOrEqual(PHONE_TRIANGLES);
    }
  });

  /** What a step speaks of besides what it lights. */
  const SUBJECT: Record<string, string[]> = { gears: ['gbx-gear-loose', 'gbx-gear-fixed'], clutch: ['flywheel', 'gbx-input', 'car.clutch-disc', 'car.clutch-plate'] };

  it.each(HOW_STEPS.map((step) => [step.id, step] as const))('answers a tap on what step %s speaks of with that part, in a short name', (id, step) => {
    scene.layout(false, false);
    scene.show(step, 0);
    scene.setView('xray');
    const car = scene.model;
    car.group.updateMatrixWorld(true);
    // The camera where the step has it.
    const { center, radius } = (stepBox(car, step) ?? new THREE.Box3().setFromObject(car.group)).getBoundingSphere(new THREE.Sphere());
    const camera = new THREE.PerspectiveCamera(28, 1.6, 0.1, 1000);
    camera.position.copy(center).addScaledVector(new THREE.Vector3(...step.from).normalize(), radius * 4.5);
    camera.lookAt(center);
    camera.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    const lit = (o: THREE.Object3D): boolean => !!car.standing(o)?.lit;
    const parts = partsOf(car, { keys: Object.keys(HOW_PARTS) }).filter(({ mesh }) => drawn(mesh) && (SUBJECT[id] ? SUBJECT[id].includes(mesh.userData.part as string) : lit(mesh)));
    expect(parts.length).toBeGreaterThan(0);
    const answered = new Set<string>();
    for (const { mesh, box } of parts) {
      const key = mesh.userData.part as string;
      expect(car.parts[key], key).toBe(partIn(HOW_PARTS, key));
      expect(car.parts[key]!.name.length, key).toBeLessThanOrEqual(20);
      const middle = box.getCenter(new THREE.Vector3()).project(camera);
      const corner = new THREE.Vector3();
      let reach = 0;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
        reach = Math.max(reach, Math.hypot(corner.x - middle.x, corner.y - middle.y));
      }
      // From the middle of the part outward, for one with a hole there (a tyre) or with another before it: the first
      // point where the part itself is in sight, with nothing solid and nothing lit before it, and for a glass one (a rim)
      // nothing solid and lit behind it either: that is what is seen there.
      for (let n = 0; n < 60; n++) {
        const r = (reach * Math.sqrt(n)) / Math.sqrt(60);
        ray.setFromCamera(new THREE.Vector2(middle.x + r * Math.cos(n * 2.4), middle.y + r * Math.sin(n * 2.4)), camera);
        // The part alone first: a ray through the whole car costs a hundred times as much.
        if (!ray.intersectObject(mesh, false).length) continue;
        const hits = ray.intersectObject(car.group, true).filter((h) => drawn(h.object) && h.object.userData.part);
        const at = hits.findIndex((h) => h.object === mesh);
        const solid = (h: THREE.Intersection): boolean => !((h.object as THREE.Mesh).material as THREE.Material).transparent;
        if (at < 0 || hits.slice(0, at).some((h) => solid(h) || lit(h.object)) || (!solid(hits[at]!) && (!lit(mesh) || hits.slice(at).some((h) => solid(h) && lit(h.object))))) continue;
        const picked = pickFrom(hits, (k) => car.parts[k] ?? partInfo(k), (h) => car.standing(h.object, h.instanceId));
        expect(picked?.key, `${key} at ${n}`).toBe(key);
        answered.add(key);
        break;
      }
    }
    // Every part the card names is in sight somewhere, but a shaft inside others.
    const subject: Record<string, string[]> = {
      fuel: ['gas'],
      piston: ['gas', 'piston'],
      crank: ['crank', 'rod'],
      clutch: ['flywheel', 'gbx-input', 'car.clutch-disc', 'car.clutch-plate'],
      gears: ['gbx-gear-loose', 'gbx-gear-fixed'],
      differential: ['gbx-axle-pinion', 'gbx-axle-crown', 'gbx-axle-spider', 'gbx-axle-side-gear', 'susp.rear.wheel', 'susp.rear.halfshaft'],
      tyre: ['susp.rear.tyre'],
      spring: ['susp.front.spring'],
      brakes: ['susp.front.caliper'],
      whole: ['crank', 'gbx-axle-prop-front', 'gbx-axle-prop-rear', 'susp.rear.wheel'],
    };
    expect([...answered]).toEqual(expect.arrayContaining(subject[id]!));
  });

  it('answers a tap on a ghost only where nothing of the step is under it', () => {
    scene.show(HOW_STEPS.find((s) => s.id === 'clutch')!, 0);
    const car = scene.model;
    const disc = partsOf(car, { keys: ['car.clutch-disc'] })[0]!;
    const at = disc.box.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, 0.93, 0));
    const ray = new THREE.Raycaster(at.clone().add(new THREE.Vector3(-30, 7, -18)), new THREE.Vector3(30, -7, 18).normalize());
    ray.camera = new THREE.PerspectiveCamera();
    const hits = ray.intersectObject(car.group, true);
    expect(hits[0]!.object.userData.part).toBe('car.body');
    const infoOf = (k: string) => car.parts[k] ?? partInfo(k);
    expect(pickFrom(hits, infoOf, (h) => car.standing(h.object, h.instanceId))!.info.name).toMatch(/^(Диск зчеплення|Натискний диск)$/);
    expect(pickFrom(hits.slice(0, 1), infoOf, (h) => car.standing(h.object, h.instanceId))!.key).toBe('car.body');
  });

  it('does not draw the push of the gas over an engine that is closed', () => {
    const { arrow } = scene as unknown as { arrow: { draws: number } };
    for (const mode of ['xray', 'mechanism', 'solid'] as const) {
      view.mode = mode;
      scene.setView(mode);
      scene.show(HOW_STEPS[1]!, 0);
      expect(arrow.draws > 0, mode).toBe(mode !== 'solid');
    }
  });
});
