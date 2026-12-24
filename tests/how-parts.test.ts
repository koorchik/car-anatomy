// Every part of a car on «How a car works» answers a tap in the words of the route (src/ui/how/part-words.ts): a card
// written for the engine pages or the suspensions speaks of what the visitor has not been told. On the three cars of the
// last step, which stand for every step: the route's own is the first of them.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { HOW_PARTS } from '../src/ui/how/part-words.ts';
import { WHOLE_CARS } from '../src/ui/how/whole.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');

describe('the words of the parts', () => {
  it.each(WHOLE_CARS.map(({ id }) => id))('are there for every part of %s', (id) => {
    const keys = new Set<string>();
    new CarAssembly(carInputs(id)).group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && typeof o.userData.part === 'string') keys.add(o.userData.part);
    });
    expect(keys.size).toBeGreaterThan(80);
    expect([...keys].filter((key) => !(key in HOW_PARTS))).toEqual([]);
  }, 30_000);

  it('are one or two short sentences without the terms of the other pages', () => {
    for (const [key, { text }] of Object.entries(HOW_PARTS)) {
      expect(text.length, key).toBeLessThan(125);
      expect(text, key).not.toMatch(/момент|крутн|ШРУС|сайлентблок|розвал|сходження|сателіт|самоблок|такт|кулач|інерц|картер|моторн/i);
    }
  });
});
