// Detail levels of the whole car (stage C1c; the whole-car plan, performance budget), without WebGL. In the overview the
// gearbox, the axles and the engine leave out their focus-only parts, and a model comes back whole while a system with
// parts in it is in focus; only big bodies cast shadows; each axle draws its subframe and its towers as one mesh apiece.
// The draw calls of a frame are about the meshes drawn plus the shadow casters (one material a mesh), so the plan's
// budget is checked here on that count for every car of the overview; the browser check reads the renderer's own.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { hasLift, OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { CAR_SYSTEMS, type CarSystem } from '../src/vehicle/car-systems.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { bigBody, drawCalls, drawn, focusOnly, LEFT_OUT_LAYER } = await import('../src/scene/car/detail.ts');
const { roadFitsPhone, PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { drawnTriangles, PHONE_TRIANGLES } = await import('../src/scene/car/phone-room.ts');
const { LiftRig } = await import('../src/scene/car/lift-model.ts');
const { RoadModel } = await import('../src/scene/car/road-model.ts');
const { TrackModel } = await import('../src/scene/car/track-model.ts');
const { buildTrack, TEST_CIRCUIT } = await import('../src/vehicle/track.ts');

/** The plan's budget for the overview of a car in the X-ray: a desktop with shadows, a phone without. */
const BUDGET = { meshes: 450, callsWithShadows: 600, phoneCalls: 250 };
/** Calls the renderer makes beyond frameCount's on a phone, measured in the browser (see frameCount). */
const RENDERER_SLACK = 6;

const keyOf = (o: THREE.Object3D): string | undefined => (o.userData.part as string | undefined) ?? (o.userData.partOf as string[] | undefined)?.[0];

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
};

/**
 * What a frame draws: the meshes the camera sees and those of them that cast a shadow, and the draw calls they take
 * without shadows. three.js draws a transparent double-sided material in two passes (its back faces, then its front),
 * and lines take a call each, so the calls a phone makes are more than the meshes. The renderer still counted a few
 * more than this (stage C1d, 390 px wide: 245 calls on the 911 in the X-ray where this gives 240, 213 on the Civic
 * where it gives 210), so the phone's check keeps RENDERER_SLACK in hand.
 */
function frameCount(root: THREE.Object3D): { meshes: number; casters: number; calls: number } {
  let meshes = 0;
  let casters = 0;
  let calls = 0;
  root.traverse((o) => {
    if (!drawn(o)) return;
    if ((o as THREE.Line).isLine) calls++;
    if (!(o as THREE.Mesh).isMesh) return;
    const mesh = o as THREE.Mesh;
    meshes++;
    if (mesh.castShadow) casters++;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) calls += m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 2 : 1;
  });
  return { meshes, casters, calls };
}

describe('the road\'s phone rule', () => {
  it('keeps the same calls in hand as this check: the floor and the renderer\'s slack, of the same 250', () => {
    expect(PHONE_DRAWS.budget).toBe(BUDGET.phoneCalls);
    expect(PHONE_DRAWS.reserve).toBe(1 + RENDERER_SLACK);
  });
});

describe.each(OVERVIEW_CARS)('detail levels of %s', (id) => {
  const car = new CarAssembly(carInputs(id));
  const focusOnlyOf = (root: THREE.Object3D): THREE.Mesh[] => meshesUnder(root).filter((m) => focusOnly(keyOf(m) ?? ''));

  it('leaves the focus-only parts of the gearbox, the axles and the engine out of the overview', () => {
    for (const root of [car.gearboxModel.group, car.chassisModel.front.group, car.chassisModel.rear.group, car.engineModel.group]) {
      const parts = focusOnlyOf(root);
      expect(parts.length).toBeGreaterThan(0);
      for (const mesh of parts) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(false);
      expect(parts.every((mesh) => mesh.layers.isEnabled(LEFT_OUT_LAYER))).toBe(true);
    }
  });

  it('brings a model whole while a system with parts in it is in focus, and leaves it out again after', () => {
    const cases: Array<[CarSystem, THREE.Object3D[], THREE.Object3D[]]> = [
      ['gearbox', [car.gearboxModel.group], [car.chassisModel.front.group, car.engineModel.group]],
      // A transaxle's halfshafts start in the gearbox; behind a propshaft (the E30) they and the shaft are the axle's and
      // the rear corners'.
      car.axleModel
        ? ['halfshafts', [car.chassisModel.rear.group], [car.engineModel.group, car.gearboxModel.group]]
        : ['halfshafts', [car.gearboxModel.group], [car.engineModel.group]],
      ['front-suspension', [car.chassisModel.front.group], [car.chassisModel.rear.group, car.gearboxModel.group]],
      ['wheels', [car.chassisModel.front.group, car.chassisModel.rear.group], [car.gearboxModel.group, car.engineModel.group]],
      ['engine', [car.engineModel.group], [car.gearboxModel.group, car.chassisModel.rear.group]],
    ];
    for (const [system, whole, out] of cases) {
      car.focusSystem(system);
      for (const root of whole) for (const mesh of focusOnlyOf(root)) expect(mesh.layers.isEnabled(0), `${system}: ${keyOf(mesh)}`).toBe(true);
      for (const root of out) for (const mesh of focusOnlyOf(root)) expect(mesh.layers.isEnabled(0), `${system}: ${keyOf(mesh)}`).toBe(false);
      car.focusSystem(null);
      for (const root of whole) for (const mesh of focusOnlyOf(root)) expect(mesh.layers.isEnabled(0)).toBe(false);
    }
  });

  it('does not tint a part left out: the tint would draw it alone', () => {
    car.highlightSystem('gearbox');
    const tinted = meshesUnder(car.gearboxModel.group).filter((m) => m.children.some((c) => (c as THREE.Mesh).isMesh && c.renderOrder === 95));
    expect(tinted.length).toBeGreaterThan(0);
    for (const mesh of tinted) expect(focusOnly(keyOf(mesh) ?? ''), keyOf(mesh)).toBe(false);
    car.focusSystem('gearbox');
    car.highlightSystem('gearbox');
    expect(focusOnlyOf(car.gearboxModel.group).some((m) => m.children.some((c) => c.renderOrder === 95))).toBe(true);
    car.focusSystem(null);
    car.highlightSystem(null);
  });

  it('lets only big bodies cast shadows, in every view', () => {
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      car.setView(view);
      const casters = meshesUnder(car.group).filter((m) => m.castShadow);
      for (const mesh of casters) expect(bigBody(mesh), `${view}: ${keyOf(mesh)}`).toBe(true);
    }
    car.setView('xray');
  });

  it('draws each axle subframe and its towers as one mesh apiece', () => {
    for (const axle of [car.chassisModel.front, car.chassisModel.rear]) {
      for (const part of ['subframe', 'body']) {
        expect(meshesUnder(axle.group).filter((m) => keyOf(m) === `susp.${axle.which}.${part}`).length, `${axle.which} ${part}`).toBe(1);
      }
    }
  });

  it('stays within the draw calls of the plan in the overview, in every view', () => {
    for (const view of ['xray', 'solid'] as const) {
      car.setView(view);
      const { meshes, casters, calls } = frameCount(car.group);
      expect(meshes, view).toBeLessThanOrEqual(BUDGET.meshes);
      // The floor and the shadow pass on a desktop; a phone draws no shadow.
      expect(calls + casters + 1, view).toBeLessThanOrEqual(BUDGET.callsWithShadows);
      expect(calls + 1 + RENDERER_SLACK, view).toBeLessThanOrEqual(BUDGET.phoneCalls);
      expect(drawnTriangles(car.group), view).toBeLessThanOrEqual(PHONE_TRIANGLES);
    }
    car.setView('xray');
  });

  it('stays within them on a phone with any system in focus and tinted, the lift beside it, and keeps that system whole', () => {
    car.setPhone(true);
    for (const view of ['xray', 'solid', 'mechanism'] as const) {
      car.setView(view);
      for (const system of CAR_SYSTEMS.filter((s) => car.has(s))) {
        car.focusSystem(system);
        car.highlightSystem(system);
        const what = `${view}, ${system}`;
        expect(frameCount(car.group).calls + 5 + 1 + RENDERER_SLACK, what).toBeLessThanOrEqual(BUDGET.phoneCalls);
        expect(drawnTriangles(car.group), what).toBeLessThanOrEqual(PHONE_TRIANGLES);
        // What the system itself shows only in focus is there: the phone gives up what belongs to the others.
        for (const mesh of focusOnlyOf(car.group).filter((m) => car.partSystems.get(keyOf(m)!) === system)) expect(mesh.layers.isEnabled(0), `${what}: ${keyOf(mesh)}`).toBe(true);
        // The body and the wheels still say which car it is.
        expect(car.chassisModel.group.visible, what).toBe(true);
      }
    }
    // The whole car comes back with the end of the focus, and a desktop drops nothing.
    car.setView('xray');
    car.focusSystem(null);
    car.highlightSystem(null);
    const inner = [car.engineModel, car.gearboxModel, car.axleModel, car.awdModel].flatMap((m) => (m ? [m.group] : []));
    expect(inner.every((g) => g.visible)).toBe(true);
    car.setPhone(false);
    car.focusSystem('halfshafts');
    expect(inner.every((g) => g.visible)).toBe(true);
    // A window widened while a system is in focus shows what a desktop would have shown from the start.
    const shown = (): number => frameCount(car.group).calls;
    for (const system of CAR_SYSTEMS.filter((s) => car.has(s))) {
      car.focusSystem(system);
      car.highlightSystem(system);
      const desktop = shown();
      car.setPhone(true);
      car.setPhone(false);
      expect(shown(), system).toBe(desktop);
    }
    car.focusSystem(null);
    car.highlightSystem(null);
  });

  it.runIf(hasCarLap(id))('stays within them on the car\'s lap, with the circuit under the car (stage C3b), in every view', () => {
    const track = new TrackModel(buildTrack(TEST_CIRCUIT, 1));
    // The circuit is one mesh and casts no shadow: one call more.
    expect(track.meshCount).toBe(1);
    track.group.traverse((o) => expect((o as THREE.Mesh).castShadow ?? false).toBe(false));
    for (const view of ['xray', 'solid', 'mechanism'] as const) {
      car.setView(view);
      track.setView(view);
      const { calls, casters } = frameCount(car.group);
      // The road's own count of the car's calls (RoadRoom) is this test's.
      expect(drawCalls(car.group), view).toBe(calls);
      expect(calls + track.meshCount + casters + 1, view).toBeLessThanOrEqual(BUDGET.callsWithShadows);
      // A phone draws the road only where the car leaves it its call (roadFitsPhone), and stays within its calls.
      const road = roadFitsPhone(calls) ? track.meshCount : 0;
      expect(calls + road + 1 + RENDERER_SLACK, view).toBeLessThanOrEqual(BUDGET.phoneCalls);
      // Every car but the WRX STI in the X-ray (whose overview fills the phone's calls already) has the road there.
      if (!(id === 'subaru-wrx-sti-va' && view === 'xray')) expect(road, view).toBe(1);
    }
    car.setView('xray');
    track.dispose();
  });

  it.runIf(hasLift(id))('stays within them on the lift too, with the power\'s way glowing (stage C2), and on the drive\'s road (stages C6a, C6b)', () => {
    // The lift's five meshes and the glow's second draws come on top of the overview's car.
    const rig = new LiftRig(car.car);
    expect(rig.meshCount).toBe(5);
    car.setView('xray');
    car.glowPower(true);
    const desk = frameCount(car.group);
    expect(desk.meshes + rig.meshCount).toBeLessThanOrEqual(BUDGET.meshes);
    expect(desk.meshes + rig.meshCount + desk.casters + 1).toBeLessThanOrEqual(BUDGET.callsWithShadows);
    // On a phone the light glow comes only where the draws left over allow it (lift-mode.ts): none on the 911.
    car.glowPower(false);
    car.glowPower(true, true, BUDGET.phoneCalls - 17 - car.drawnMeshes() - rig.meshCount);
    expect(frameCount(car.group).meshes + rig.meshCount).toBeLessThanOrEqual(BUDGET.phoneCalls);
    // A separate rear axle has no meshPower: on a phone its crown wheel and pinion glow by the overlay, with the
    // propshaft, as the lift's caption says.
    if (car.axleModel) {
      const glowing = new Set<string>();
      car.axleModel.group.traverse((o) => {
        if (o.userData.noFit && o.parent) glowing.add(keyOf(o.parent) ?? '');
      });
      for (const key of ['gbx-axle-crown', 'gbx-axle-pinion', 'gbx-axle-prop-front', 'gbx-axle-prop-rear']) expect(glowing, key).toContain(key);
    }
    car.glowPower(false);
    rig.dispose();
    // The drive's road adds its one mesh (grass, asphalt and paint in it) to the overview's car and nothing else.
    const road = new RoadModel();
    expect(road.meshCount).toBe(1);
    expect(frameCount(car.group).meshes + road.meshCount).toBeLessThanOrEqual(BUDGET.phoneCalls);
    road.dispose();
    // So does the circuit of the drive's lap (stage C6b) and the car's lap (stage C3b).
    const track = new TrackModel(buildTrack(TEST_CIRCUIT, 1));
    expect(track.meshCount).toBe(1);
    expect(frameCount(car.group).meshes + track.meshCount).toBeLessThanOrEqual(BUDGET.phoneCalls);
    track.dispose();
  });
});

describe('a four-wheel-drive car’s centre unit and rear axle (stage C8b)', () => {
  const car = new CarAssembly(carInputs('subaru-wrx-sti-va'));
  const gears = (): THREE.Mesh[] => meshesUnder(car.awdModel!.group).filter((m) => focusOnly(keyOf(m) ?? ''));

  it('leaves their gears out of the overview, keeping the centre drum and both cases, and brings them in focus', () => {
    car.setView('xray');
    expect(gears().length).toBeGreaterThan(4);
    for (const mesh of gears()) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(false);
    for (const key of ['gbx-awd-centre', 'gbx-awd-diff-case', 'gbx-awd-rear-diff']) {
      expect(meshesUnder(car.awdModel!.group).some((m) => keyOf(m) === key && drawn(m)), key).toBe(true);
    }
    car.focusSystem('final-drive');
    for (const mesh of gears()) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(true);
    car.focusSystem(null);
    for (const mesh of gears()) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(false);
  });

  it('draws their gears in the mechanism view, where the cases are hidden, within the phone’s calls', () => {
    car.setView('mechanism');
    for (const mesh of gears().filter((m) => keyOf(m) !== 'gbx-awd-centre-lock')) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(true);
    const { calls } = frameCount(car.group);
    expect(calls + 1 + RENDERER_SLACK).toBeLessThanOrEqual(BUDGET.phoneCalls);
    car.setView('xray');
    for (const mesh of gears()) expect(mesh.layers.isEnabled(0), keyOf(mesh)).toBe(false);
  });
});
