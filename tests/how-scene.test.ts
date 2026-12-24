// What «How a car works» draws on each step (src/ui/how/places.ts), without WebGL: the place a step names is there and
// is a part of the car, what its card speaks of is lit, and every step keeps the budget of the overview
// (tests/car-detail.test.ts) on a desktop with shadows and on a phone without.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { partInfo } from '../src/scene/parts-registry.ts';
import { HOW_CAR, HOW_STEPS } from '../src/ui/how/steps.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { drawCalls, drawn } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { HowLive, isLive } = await import('../src/ui/how/live.ts');
const { SoundLevel } = await import('../src/shell/sound-level.ts');
const { HowScene } = await import('../src/ui/how/scene.ts');
const { drawnTriangles, PHONE_TRIANGLES, showStep, stepBox } = await import('../src/ui/how/places.ts');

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
  // The computed fire of the first two steps may load meanwhile; its cycles are the business of how-fire.
  const idle = { add: () => () => {} };
  const scene = new HowScene({ stage, view, idle } as unknown as ConstructorParameters<typeof HowScene>[0], new HowLive(new SoundLevel()));
  scene.layout(true);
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

  it('names every part of a step in focus once the route has brought their cards', async () => {
    const known = (step: (typeof HOW_STEPS)[number]): string[] => {
      scene.show(step, 0);
      const nameless = new Set<string>();
      scene.model.group.traverse((o) => {
        const keys = [o.userData.part as string | undefined, ...((o.userData.partOf ?? o.userData.instanceParts ?? []) as string[])];
        for (const key of keys) if (key && !scene.model.parts[key] && !partInfo(key)) nameless.add(key);
      });
      return [...nameless];
    };
    expect(known(HOW_STEPS[1]!)).toContain('piston');
    await import('../src/ui/how/part-cards.ts');
    for (const step of HOW_STEPS) expect(known(step), step.id).toEqual([]);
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
