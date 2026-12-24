// The road whose sides differ by its place (src/brakes/runs/split-road.ts): the line lies where the car started, so a
// wheel that crosses it changes surface. What it does to a car with hands and without (stage B5e).

import { describe, expect, it } from 'vitest';
import { surfacesUnder } from '../src/brakes/runs/split-road.ts';
import { DEFAULT_HANDS } from '../src/brakes/runs/mu-split.ts';
import { newStopMoment, sampleStop, stopDuration, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { USUAL_SPLIT_CONTROL } from '../src/brakes/split.ts';
import { Kmh, M, Rad, S } from '../src/brakes/units.ts';
import { patchWidthM, stopRunOf, type StopRequest } from '../src/data/brake-stops.ts';
import { RAD_PER_DEG } from '../src/shared/units.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const E30 = 'bmw-m3-e30';
const GT4 = 'porsche-718-cayman-gt4';
const ICE_LEFT: StopRequest['surface'] = ['ice', 'dry', 'ice', 'dry'];

const split = (car: BodyCarId, more: Partial<StopRequest>): StopRecord =>
  stopRunOf({ car, fromKmh: Kmh(80), reactionS: S(0.4), surface: ICE_LEFT, onRoad: true, sides: USUAL_SPLIT_CONTROL, ...more }).finish();
const endY = (r: StopRecord): number => sampleStop(r, stopDuration(r), newStopMoment()).y;

describe('what lies under a wheel', () => {
  const places = { x: [1.2, 1.2, -1.3, -1.3], y: [0.75, -0.75, 0.75, -0.75] };
  const road = { left: 0.1, right: 1, patchM: M(0.2) };
  const under = (y: number, yaw = 0): number[] => {
    const out = [0, 0, 0, 0];
    surfacesUnder(road, places, M(y), Rad(yaw), out);
    return out;
  };

  it('goes by its place on the road, not by its side of the car', () => {
    expect(under(0)).toEqual([0.1, 1, 0.1, 1]);
    expect(under(-1)).toEqual([1, 1, 1, 1]);
    expect(under(1)).toEqual([0.1, 0.1, 0.1, 0.1]);
    // Turned right by a quarter, the front of the car is on the right.
    expect(under(0, -Math.PI / 2)).toEqual([1, 1, 0.1, 0.1]);
    expect(under(0, Math.PI)).toEqual([1, 0.1, 1, 0.1]);
  });

  it('on the line is both, by how much of the patch lies on each', () => {
    expect(under(-0.75)[0]).toBeCloseTo(0.55, 9);
    expect(under(-0.8)[0]).toBeCloseTo(0.775, 9);
    expect(under(-0.7)[0]).toBeCloseTo(0.325, 9);
  });
});

describe('a stop on it', () => {
  it('is the one with the surfaces under the wheels while no wheel has crossed', () => {
    const [there, along] = [split(E30, { hands: DEFAULT_HANDS }), split(E30, { hands: DEFAULT_HANDS, onRoad: undefined })];
    const [a, b] = [newStopMoment(), newStopMoment()];
    for (let t = 0; t < 2; t += 0.05) {
      sampleStop(there, t, a);
      sampleStop(along, t, b);
      expect(a.yaw).toBe(b.yaw);
      expect(a.fx).toEqual(b.fx);
    }
    expect(patchWidthM(E30)).toBeGreaterThan(0.15);
  });

  it.each([E30, GT4] as const)('%s: hands keep the car in its lane; without them it turns and leaves for the dry side', (car) => {
    const [held, let_go] = [split(car, { hands: DEFAULT_HANDS }), split(car, {})];
    expect(held.result.end).toBe('stopped');
    expect(held.result.maxYaw).toBeLessThan(10 * RAD_PER_DEG);
    expect(Math.abs(endY(held))).toBeLessThan(0.8);
    expect(let_go.result.maxYaw).toBeGreaterThan(12 * RAD_PER_DEG);
    expect(endY(let_go)).toBeLessThan(-4);
    // It stops sooner, but only because all of it has left the ice.
    expect(let_go.result.brakingM).toBeLessThan(held.result.brakingM);
  }, 60_000);

  it('gives slower hands the time they need when the pressure grows slowly', () => {
    const late = { ...DEFAULT_HANDS, delayS: S(0.5) };
    const at = (yawDelayS: number): StopRecord => split(GT4, { tyre: 'semi', hands: late, sides: { selectLow: true, yawDelayS: S(yawDelayS) } });
    expect(at(0).result.maxYaw).toBeGreaterThan(45 * RAD_PER_DEG);
    expect(at(1).result.maxYaw).toBeLessThan(15 * RAD_PER_DEG);
  }, 60_000);
});
