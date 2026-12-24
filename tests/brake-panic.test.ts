// The event 'Flat out' of the scene 'Between the axles' (stage B5d): the page's car with the panel's split and no
// electronics on the free car. Which axle locks and how far the car comes round are read off the record the scene plays.

import { describe, expect, it } from 'vitest';
import { panicStory, SPIN_RAD } from '../src/brakes/runs/panic.ts';
import { STOP_STRIDE, stopCarAt, stopWheelAt, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { Kmh, RadS } from '../src/brakes/units.ts';
import { stopRunOf, type StopRequest } from '../src/data/brake-stops.ts';
import { RAD_PER_DEG } from '../src/shared/units.ts';
import type { BodyCarId } from '../src/data/ids.ts';

type Panel = NonNullable<StopRequest['panel']>;
const request = (car: BodyCarId, frontShare: number, kmh: number, panel: Partial<Panel> = {}, more: Partial<StopRequest> = {}): StopRequest => ({
  car, fromKmh: Kmh(kmh), yawRate: RadS(0.03), ...more,
  panel: { split: { frontShare, valve: { kind: 'none' } }, decelG: 1.8, foot: 'to-lock', ...panel },
});
const made = new Map<string, StopRecord>();
const run = (r: StopRequest): StopRecord => {
  const key = JSON.stringify(r);
  if (!made.has(key)) made.set(key, stopRunOf(r).finish());
  return made.get(key)!;
};

const E30 = 'bmw-m3-e30';

describe('a stop at the first lock, without electronics', () => {
  it('swings the E30 round from 160 km/h with its own split: the rear locks and nothing holds it back', () => {
    const story = panicStory(run(request(E30, 0.669, 160)));
    expect(story.kind).toBe('spin');
    expect(story.rearAtS!).toBeLessThan(story.frontAtS ?? Infinity);
    expect(story.turned / RAD_PER_DEG).toBeGreaterThan(30);
    expect(story.turned / RAD_PER_DEG).toBeLessThan(90);
  });

  it('keeps the first axle standing and the car coming round further the faster it goes', () => {
    const turned = [100, 130, 160, 180].map((kmh) => {
      const r = run(request(E30, 0.669, kmh));
      const story = panicStory(r);
      expect(story.rearAtS, `${kmh} km/h`).not.toBeNull();
      // The caption says the rear wheels stand, so they do, down to a walking pace.
      const [u, slip] = [stopCarAt('u'), stopWheelAt('slip', 2)];
      for (let i = Math.ceil(story.rearAtS! / r.sampleS); i < r.samples && r.data[i * STOP_STRIDE + u]! > 4; i++)
        for (const w of [0, 1]) expect(r.data[i * STOP_STRIDE + slip + w]!, `${kmh} km/h`).toBeLessThan(-0.9);
      return story.turned;
    });
    expect([...turned].sort((a, b) => a - b)).toEqual(turned);
    // Slow, it stands before it has come round.
    expect(turned[0]! / RAD_PER_DEG).toBeLessThan(5);
  }, 60_000);

  it('comes round further the more of the force is behind', () => {
    const own = panicStory(run(request(E30, 0.669, 160)));
    const rear = panicStory(run(request(E30, 0.6, 160)));
    expect(rear.turned).toBeGreaterThan(own.turned);
  });

  it('goes straight with only the front locked', () => {
    const story = panicStory(run(request(E30, 0.85, 160)));
    expect(story.kind).toBe('front');
    expect(story.rearAtS).toBeNull();
    expect(story.turned / RAD_PER_DEG).toBeLessThan(2);
  });

  it('goes nearly straight with the pedal at the floor: the front locks at once with the rear', () => {
    const story = panicStory(run(request(E30, 0.669, 160, { foot: 'floor' })));
    expect(story.kind).toBe('straight');
    expect(Math.abs(story.frontAtS! - story.rearAtS!)).toBeLessThan(0.3);
    expect(story.turned).toBeLessThan(SPIN_RAD);
  });

  it('minds the valve and the load of the panel', () => {
    // EBD keeps the rear behind the front, so the front goes first and the car straight.
    const ebd = panicStory(run(request(E30, 0.669, 100, { split: { frontShare: 0.669, valve: { kind: 'ebd' } } })));
    expect(ebd.kind).not.toBe('spin');
    const loaded = run(request(E30, 0.669, 100, { loadKg: 200 }));
    expect(loaded.result.kineticJ).toBeGreaterThan(1.1 * run(request(E30, 0.669, 100)).result.kineticJ);
  });

  it('has no electronics whatever the request says, and gives the same record in any portions', () => {
    const r = request(E30, 0.669, 60, {}, { electronics: true });
    const whole = run(r);
    expect(whole.result.releasedAtS).toBeNull();
    const parts = stopRunOf(r);
    while (!parts.advance(1));
    expect(parts.record()!.data).toEqual(whole.data);
  });
});

describe('every page has the event', () => {
  it.each([
    ['porsche-718-cayman-gt4', 'semi', 0.629, 180], ['luaz-969m', 'classic', 0.755, 90], ['tesla-model-3-lr-awd', 'street', 0.6, 160],
  ] as const)('%s swings round with too much of the force behind', (car, tyre, share, kmh) => {
    expect(panicStory(run(request(car, share, kmh, {}, { tyre }))).kind).toBe('spin');
  });
});
