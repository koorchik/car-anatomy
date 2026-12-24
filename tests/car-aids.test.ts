// What the drive shows of the stability and the traction control (brakes plan, stage BE4): the words of the line under the
// switch for every state of them, the light on the very wheel they brake, and its draws on a phone.

import * as THREE from 'three';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { AidsFrame } from '../src/brakes/aids.ts';
import type { S } from '../src/brakes/units.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS, roadColours, RoadRoom } = await import('../src/scene/car/road-look.ts');
const { WheelLights } = await import('../src/scene/car/wheel-lights.ts');
const { aidsText, works } = await import('../src/ui/car/drive-aids.ts');

const frame = (change: Partial<AidsFrame>, wheel?: number): AidsFrame => {
  const braked = new Float64Array(4).fill(Infinity);
  if (wheel !== undefined) braked[wheel] = 0.05;
  return { on: true, asleep: false, braked, cut: Infinity as S, count: 0, ...change };
};

describe('the line and the lamp', () => {
  it('say what they do now, how often they did, and why they do not', () => {
    expect(aidsText(frame({}))).toBe('Проста ESP моделі напоготові');
    expect(aidsText(frame({ on: false }, FL))).toBe('ESP вимкнено');
    expect(aidsText(frame({ asleep: true }))).toBe('ESP не втручається в заїзд');
    expect(aidsText(frame({}, FR))).toBe('ESP гальмує переднє праве');
    expect(aidsText(frame({ cut: 0 as S }, RL))).toBe('ESP стримує заднє ліве і двигун');
    expect(aidsText(frame({ cut: 0.1 as S }))).toBe('ESP стримує двигун');
    expect([1, 3, 7].map((count) => aidsText(frame({ count, cut: 5 as S })))).toEqual(['ESP спрацювала 1 раз', 'ESP спрацювала 3 рази', 'ESP спрацювала 7 разів']);
    expect(works(frame({ count: 2, cut: 5 as S }))).toBe(false);
    expect(works(frame({}, RR))).toBe(true);
    // Switched off, it stands still at once, whatever they did a moment ago.
    expect(works(frame({ on: false }, RR))).toBe(false);
  });
});

describe('the light on the wheel', () => {
  const car = new CarAssembly(carInputs('porsche-718-cayman-gt4'));
  const lights = new WheelLights(car.chassisModel);
  afterAll(() => lights.dispose());
  const only = (w: number): boolean[] => [FL, FR, RL, RR].map((i) => i === w);
  const lit = (): THREE.Mesh[] => {
    const found: THREE.Mesh[] = [];
    car.group.updateMatrixWorld(true);
    car.group.traverse((o) => {
      if (o.userData.noFit && o.visible && (o as THREE.Mesh).isMesh && String(o.parent?.userData.part ?? '').endsWith('wheel')) found.push(o as THREE.Mesh);
    });
    return found;
  };

  it.each([[FL, 1, 1], [FR, -1, 1], [RL, 1, -1], [RR, -1, -1]] as const)('is on wheel %i where that wheel stands', (w, left, ahead) => {
    lights.show(only(w));
    expect(lights.shown).toEqual(only(w));
    const [rim, ...more] = lit();
    expect(more).toEqual([]);
    const at = rim!.getWorldPosition(new THREE.Vector3());
    // Scene frame: +X the car's left, the front axle at the origin and the rear one a wheelbase behind it.
    expect(Math.sign(at.x)).toBe(left);
    expect(at.z > -12).toBe(ahead > 0);
    lights.show(only(-1));
    expect(lit()).toEqual([]);
  });

  it('takes a phone one draw a wheel, and none where the car has left none', () => {
    for (const view of ['xray', 'solid', 'mechanism'] as const) {
      car.setView(view);
      const room = new RoadRoom();
      const before = drawCalls(car.group);
      expect(room.check(car.group, view, false)).toBe(true);
      expect(room.spare).toBe(PHONE_DRAWS.budget - PHONE_DRAWS.reserve - 1 - before);
      lights.show([true, false, true, false], room.spare);
      expect(drawCalls(car.group) - before).toBeLessThanOrEqual(2);
      expect(drawCalls(car.group) + 1 + PHONE_DRAWS.reserve).toBeLessThanOrEqual(PHONE_DRAWS.budget);
      lights.show(only(-1), room.spare);
    }
    lights.show(only(FL), 0);
    expect(lights.shown).toEqual(only(-1));
    // A desktop has no such count.
    const desktop = new RoadRoom();
    desktop.check(car.group, 'xray', true);
    expect(desktop.spare).toBe(Infinity);
  });
});

it('every road of the drive looks its own', () => {
  expect(new Set(ROAD_SURFACE_IDS.map((s) => roadColours(s).asphalt)).size).toBe(ROAD_SURFACE_IDS.length);
});
