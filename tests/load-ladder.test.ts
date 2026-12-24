// The ladder for weak devices (load-ladder.ts; whole-car plan, the real-time budget; stage C6c): under a synthetic load
// the audio thread gives up the fine step, then the gears' full voice, then asks for the drive without sound, in that
// order; a passing spike or the compile's first window does not climb it; with time to spare it comes back down.

import { describe, expect, it } from 'vitest';
import { GearVoice } from '../src/audio/gear-voice.ts';
import { applyRung, DOWN_WINDOWS, LoadLadder, UP_WINDOWS, type LadderRung } from '../src/audio/load-ladder.ts';
import { ProcessMeter, WINDOW_S } from '../src/audio/process-meter.ts';
import { EngineSynth, synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { Hertz, Joules, RadPerS, Seconds } from '../src/shared/units.ts';

const FS = 48000;
const BLOCK = 128;
const BLOCK_MS = (BLOCK / FS) * 1000;

/** Feeds the ladder a share per window, from the second window on as the worklet's meter gives them. */
function climb(shares: number[]): LadderRung[] {
  const ladder = new LoadLadder();
  return shares.map((s) => {
    ladder.push(s);
    return ladder.rung;
  });
}

describe('the load ladder', () => {
  // The E30's drivetrain is stable at 32 samples (0.67 ms at 48 kHz); the Civic's stiffest mode wants 0.62 ms, so its
  // first rung keeps the fine step and the climb goes on past it unchanged.
  it.each([
    ['bmw-m3-e30', 32],
    ['civic-type-r-fk8', 16],
  ] as const)('takes the steps 1, 2, 3 in order under a synthetic load, the real synth with the %s on the crank', (id, coarse) => {
    // The worklet's loop on a fake clock: process() takes the block's time a model of the thread's work gives, from what
    // the synth does now: the engine's voice, the car's step (half as often at 32 samples) and the gears' voice (light at
    // the second rung). Together 1.7 blocks: no phone keeps up, so the ladder climbs to the top.
    const d = driveOf(factoryBuild(id));
    const synth = new EngineSynth(synthConfig(d.engine), Hertz(FS));
    synth.sim.attach(new LoadedCrank(d.map, createLoad(structuredClone(d.spec))));
    synth.sim.startImmediately();
    let now = 0;
    const meter = new ProcessMeter({ method: 'performance', now: () => now }, Hertz(FS));
    const ladder = new LoadLadder();
    const cost = (): number => 0.3 + (1.0 * 16) / synth.stepSamples + 0.4 * (synth.lightGears ? 0.4 : 1);
    const left = new Float32Array(BLOCK);
    const right = new Float32Array(BLOCK);
    const blocksPerWindow = Math.ceil((WINDOW_S * FS) / BLOCK);
    let seen = 0;
    const came: Array<{ rung: LadderRung; window: number; step: number; light: boolean }> = [];
    for (let block = 0; block < 8 * blocksPerWindow; block++) {
      meter.begin();
      if (meter.windows !== seen) {
        seen = meter.windows;
        if (ladder.push(meter.share)) came.push({ rung: ladder.rung, window: seen, step: 0, light: false });
      }
      applyRung(synth, ladder.rung, synth.sim.crank!.load.maxStepS!(), Hertz(FS));
      synth.process(left, right);
      const last = came[came.length - 1];
      if (last && last.step === 0) {
        last.step = synth.stepSamples;
        last.light = synth.lightGears;
      }
      now += cost() * BLOCK_MS;
      meter.end(BLOCK);
      // The rest of the block passes outside process(): here the thread is behind, so none.
    }
    // The first window is the compile; each rung holds for UP_WINDOWS before the next is judged.
    expect(came).toEqual([
      { rung: 1, window: 1 + UP_WINDOWS, step: coarse, light: false },
      { rung: 2, window: 1 + 2 * UP_WINDOWS, step: coarse, light: true },
      { rung: 3, window: 1 + 3 * UP_WINDOWS, step: coarse, light: true },
    ]);
    expect(ladder.peak).toBe(3);
    expect(Number.isFinite(synth.sim.rpm)).toBe(true);
  });

  it('stops at the rung that brings the share under the next one, and ignores the first window and a spike', () => {
    // The coarse step brings 0.72 → under 0.8: no light voice.
    expect(climb([0.95, 0.95, 0.95, 0.72, 0.72, 0.72, 0.72]).at(-1)).toBe(1);
    // The compile's slow window and a light one between reset the count.
    expect(climb([0.99, 0.6, 0.1, 0.6, 0.1])).toEqual([0, 0, 0, 0, 0]);
    expect(climb([0.99, 0.6, 0.6])).toEqual([0, 0, 1]);
  });

  it('comes back down a rung at a time once the share has stayed low for DOWN_WINDOWS windows', () => {
    const rungs = climb([0, 1, 1, 1, 1, 1, 1, ...Array<number>(3 * DOWN_WINDOWS).fill(0.1)]);
    expect(rungs[6]).toBe(3);
    expect(rungs[6 + DOWN_WINDOWS]).toBe(2);
    expect(rungs[6 + 2 * DOWN_WINDOWS]).toBe(1);
    expect(rungs[6 + 3 * DOWN_WINDOWS]).toBe(0);
    // A share between the rung's down and the next up holds it.
    expect(climb([0, 1, 1, ...Array<number>(20).fill(0.3)]).at(-1)).toBe(1);
  });

  it('keeps the fine step for a load that is not stable at 32 samples, and the full voice below the second rung', () => {
    const synth = { stepSamples: 16, lightGears: false };
    applyRung(synth, 1, Seconds(1 / FS * 20), Hertz(FS));
    expect(synth).toEqual({ stepSamples: 16, lightGears: false });
    applyRung(synth, 2, Seconds(0.001), Hertz(FS));
    expect(synth).toEqual({ stepSamples: 32, lightGears: true });
    applyRung(synth, 0, Seconds(0.001), Hertz(FS));
    expect(synth).toEqual({ stepSamples: 16, lightGears: false });
  });

  it('halves the step for a load that is not stable at 16 samples, on every rung', () => {
    const synth = { stepSamples: 16, lightGears: false };
    for (const rung of [0, 1, 2, 3] as const) {
      applyRung(synth, rung, Seconds(0.00015), Hertz(FS));
      expect(synth.stepSamples).toBe(8);
    }
    // The step returns with the next load.
    applyRung(synth, 0, Seconds(0.0004), Hertz(FS));
    expect(synth.stepSamples).toBe(16);
  });
});

describe('the light gear voice (the second rung)', () => {
  /** Amplitude of the `hz` component of x (Goertzel). */
  const level = (x: Float64Array, hz: number): number => {
    const w = (2 * Math.PI * hz) / FS;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < x.length; i++) {
      const s = x[i]! + 2 * Math.cos(w) * s1 - s2;
      s2 = s1;
      s1 = s;
    }
    return Math.sqrt(s1 * s1 + s2 * s2 - 2 * Math.cos(w) * s1 * s2) / (x.length / 2);
  };
  const whine = (light: boolean): Float64Array => {
    const v = new GearVoice(Hertz(FS));
    v.light = light;
    const tone = { count: 1, hz: Float64Array.of(700), shaftHz: Float64Array.of(0), level: Float64Array.of(0.1), coast: 0 };
    const out = new Float64Array(FS / 2);
    for (let i = 0; i < out.length; i++) {
      if (i % 16 === 0) v.set({ crunchHz: Hertz(0), clunkJ: Joules(0), whine: tone });
      out[i] = v.whine();
    }
    return out.subarray(FS / 4);
  };

  it('keeps the whine\'s first harmonic and drops the second and third', () => {
    const full = whine(false);
    const light = whine(true);
    expect(level(light, 700)).toBeCloseTo(level(full, 700), 3);
    expect(level(full, 1400)).toBeGreaterThan(0.1 * level(full, 700));
    expect(level(light, 1400)).toBeLessThan(1e-3 * level(full, 1400));
    expect(level(light, 2100)).toBeLessThan(1e-3 * level(full, 2100));
  });

  it('leaves the rattle out', () => {
    const energy = (light: boolean): number => {
      const v = new GearVoice(Hertz(FS));
      v.light = light;
      v.set({ crunchHz: Hertz(0), clunkJ: Joules(0), rattle: RadPerS(20) });
      let e = 0;
      for (let i = 0; i < 2000; i++) e += v.next() ** 2;
      return e;
    };
    expect(energy(false)).toBeGreaterThan(0);
    expect(energy(true)).toBe(0);
  });
});
