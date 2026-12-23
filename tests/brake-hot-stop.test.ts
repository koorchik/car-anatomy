// A stop on brakes that ten stops have heated (src/brakes/runs/hot-stop.ts): one pair of brakes goes through both, and
// while the foot has force left the heat costs force and not metres (docs/superpowers/plans/2026-12-23-brakes.md,
// tests 8 and 9).

import { describe, expect, it, vi } from 'vitest';
import { PEDAL_MAX } from '../src/brakes/runs/quasi.ts';
import type { StopRecord } from '../src/brakes/runs/stop-record.ts';
import { Kmh } from '../src/brakes/units.ts';
import { easyTop, stopsFrom } from '../src/data/brake-heat.ts';
import { hotStopRunOf, type HotStopRequest } from '../src/data/brake-hot-stops.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';

// Whole runs, four cars of them in one test: seconds of a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const GT4 = 'porsche-718-cayman-gt4';
const LUAZ = 'luaz-969m';
const made = new Map<string, StopRecord>();
const once = (key: string, run: () => StopRecord): StopRecord => {
  if (!made.has(key)) made.set(key, run());
  return made.get(key)!;
};
const hot = (r: HotStopRequest): StopRecord => once(`hot ${JSON.stringify(r)}`, () => hotStopRunOf(r).finish());
const cold = (r: HotStopRequest): StopRecord => once(`cold ${JSON.stringify(r)}`, () => stopRunOf(r).finish());

describe('a stop after ten others', () => {
  it('starts with hot rings, the front ones hotter, and says from what speed they were heated', () => {
    for (const { car } of BRAKE_RECORDS) {
      const { warm, result } = hot({ car, fromKmh: Kmh(100) });
      expect(warm!.stops, car).toBe(10);
      expect(warm!.from, car).toBe(stopsFrom(car));
      expect(warm!.bulk[0], car).toBeGreaterThan(250);
      expect(warm!.bulk[0], car).toBeGreaterThan(warm!.bulk[1]);
      expect(result.end, car).toBe('stopped');
      // The whole of the car's energy goes somewhere.
      expect((result.brakeJ + result.tyreJ + result.roadLoadJ) / result.kineticJ, car).toBeCloseTo(1, 2);
      expect(cold({ car, fromKmh: Kmh(100) }).warm, car).toBeUndefined();
    }
  });

  it('takes a car no faster than it goes: the LuAZ heats its brakes from 80 km/h', () => {
    expect(easyTop(LUAZ) * 3.6).toBeCloseTo(80, 6);
    expect(stopsFrom(LUAZ) * 3.6).toBeCloseTo(80, 6);
    expect(stopsFrom(GT4) * 3.6).toBeCloseTo(100, 6);
  });

  it('needs no more road while the pedal has force left', () => {
    const request: HotStopRequest = { car: GT4, tyre: 'semi', fromKmh: Kmh(100) };
    const { warm, result } = hot(request);
    expect(warm!.pedalN).toBeLessThan(PEDAL_MAX / 2);
    expect(Math.abs(result.brakingM / cold(request).result.brakingM - 1)).toBeLessThan(0.02);
  });

  it('shows no difference between iron and ceramic on a stop from 100 km/h, cold or hot', () => {
    const iron: HotStopRequest = { car: GT4, tyre: 'semi', option: 'iron', fromKmh: Kmh(100) };
    const ceramic: HotStopRequest = { car: GT4, tyre: 'semi', fromKmh: Kmh(100) };
    for (const run of [cold, hot]) expect(Math.abs(run(iron).result.brakingM / run(ceramic).result.brakingM - 1)).toBeLessThan(0.03);
  });

  it('gives the same bits in portions as in one go, and nothing before it is done', () => {
    const request: HotStopRequest = { car: GT4, fromKmh: Kmh(60) };
    const run = hotStopRunOf(request);
    expect(run.record()).toBeNull();
    while (!run.advance(5));
    const { data, samples, result, warm } = run.record()!;
    const whole = hot(request);
    expect(samples).toBe(whole.samples);
    expect(result.brakingM).toBe(whole.result.brakingM);
    expect(warm).toEqual(whole.warm);
    expect(Buffer.from(data.buffer, data.byteOffset, data.byteLength).equals(Buffer.from(whole.data.buffer, whole.data.byteOffset, whole.data.byteLength))).toBe(true);
  });
});
