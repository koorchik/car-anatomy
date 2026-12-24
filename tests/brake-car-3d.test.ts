// The brakes of the scene 'Between the axles' as drawn (src/scene/brakes/car-brake.ts, balance-model.ts): each axle has the
// brake of its car's record at its size, it stands inside its rim, and every part that can be tapped has a card.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { WheelBrake } from '../src/brakes/spec.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { BRAKE_PAGES } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { BODY_PARTS } from '../src/scene/car/parts.ts';
import { BalanceModel } from '../src/scene/brakes/balance-model.ts';
import { carBrakeShape } from '../src/scene/brakes/car-brake.ts';
import { MM } from '../src/scene/geometry.ts';
import { parseTyreSize } from '../src/vehicle/tyre-size.ts';
import { partIn } from '../src/scene/parts-registry.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

/** The largest distance of a vertex from the wheel's axis, and how far it reaches along it, mm. */
function reach(g: THREE.BufferGeometry): { radius: number; inward: number; outward: number } {
  const p = g.getAttribute('position');
  let [radius, inward, outward] = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    radius = Math.max(radius, Math.hypot(p.getX(i), p.getY(i)) / MM);
    inward = Math.min(inward, p.getZ(i) / MM);
    outward = Math.max(outward, p.getZ(i) / MM);
  }
  return { radius, inward, outward };
}

const axles = BRAKE_PAGES.flatMap(({ id, car }) => {
  const { tyre } = carBodyById(car)!;
  const { spec } = brakesOf(car)!;
  return (['front', 'rear'] as const).map((axle) => ({ id, axle, brake: spec[axle] as WheelBrake, rim: parseTyreSize(axle === 'rear' ? (tyre.sizeRear ?? tyre.size) : tyre.size).rimIn * 12.7 }));
});

describe('the brakes of the whole car', () => {
  it.each(axles)('$id, $axle: by the record’s size, inside the rim', ({ brake, rim }) => {
    const { turning, standing } = carBrakeShape(brake, rim);
    const [rotor, held] = [reach(turning), reach(standing)];
    const own = brake.kind === 'disc' ? brake.outerM * 500 : brake.radiusM * 1000;
    expect(rotor.radius).toBeGreaterThanOrEqual(own - 0.1);
    expect(rotor.radius).toBeLessThan(own + (brake.kind === 'disc' ? 0.5 : 20));
    expect(Math.max(rotor.radius, held.radius)).toBeLessThan(rim - 8);
    // A floating calliper has its cylinder on the car's side alone, a fixed one is the same on both.
    if (brake.kind === 'disc') {
      if (brake.calliper.kind === 'fixed') expect(-held.inward).toBeCloseTo(held.outward, 6);
      else expect(-held.inward).toBeGreaterThan(held.outward + 20);
    }
  });

  it.each(BRAKE_PAGES)('$id: builds its car, with a card for every part of it', ({ car }) => {
    const { spec } = brakesOf(car)!;
    const model = new BalanceModel(carBodyById(car)!, spec, { phone: true });
    const keys = new Set<string>();
    model.group.traverse((o) => {
      const { part } = o.userData;
      if (typeof part === 'string') keys.add(part);
    });
    for (const key of keys) expect(model.parts[key] ?? partIn(BODY_PARTS, key), key).toBeDefined();
    expect(keys.has('brk.drum')).toBe(spec.front.kind === 'drum');
    expect(keys.has('brk.disc')).toBe(spec.front.kind === 'disc');
    model.setView('xray');
    expect(drawCalls(model.group)).toBeLessThanOrEqual(250);
    model.dispose();
  });
});
