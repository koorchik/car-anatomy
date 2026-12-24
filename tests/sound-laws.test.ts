// The laws the synthesis stands on, each against its document or its own derivation (docs/sound-model.md): the filters,
// the noise, the delay line, the A-weighting, the speed of sound, the cylinder's volume and the blowdown's time. What
// the engine sounds like as a whole is synth.test.ts.

import { describe, expect, it } from 'vitest';
import { aWeighted } from '../src/audio/a-weight.ts';
import { Biquad, Delay, Noise, OnePoleHP, OnePoleLP, softClip, softUnclip } from '../src/audio/dsp.ts';
import { cylinderVolume, EngineSynth, PORT_M, synthConfig } from '../src/audio/synth.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { CrankDegrees, CrankRpm, Hertz } from '../src/shared/units.ts';

const FS = 48000;
const db = (x: number): number => 20 * Math.log10(x);

/** Gain of a linear filter at a frequency, from its answer to one sample. */
function gainAt(answer: ArrayLike<number>, hz: number, fs = FS): number {
  let re = 0;
  let im = 0;
  for (let i = 0; i < answer.length; i++) {
    re += answer[i]! * Math.cos((2 * Math.PI * hz * i) / fs);
    im += answer[i]! * Math.sin((2 * Math.PI * hz * i) / fs);
  }
  return Math.hypot(re, im);
}
const click = (n = FS / 2): Float32Array => new Float32Array(n).fill(1, 0, 1);
const answerOf = (filter: { process(x: number): number }): Float64Array => Float64Array.from(click(), (x) => filter.process(x));

describe('the filters', () => {
  it('a biquad has the gain of its recipe at its own frequency: Q, 0 dB and the boost asked for', () => {
    expect(db(gainAt(answerOf(new Biquad().lowpass(Hertz(1000), 2, Hertz(FS))), 1000))).toBeCloseTo(db(2), 2);
    expect(db(gainAt(answerOf(new Biquad().highpass(Hertz(1000), 2, Hertz(FS))), 1000))).toBeCloseTo(db(2), 2);
    expect(db(gainAt(answerOf(new Biquad().bandpass(Hertz(1000), 5, Hertz(FS))), 1000))).toBeCloseTo(0, 2);
    expect(db(gainAt(answerOf(new Biquad().peaking(Hertz(1000), 2, 9, Hertz(FS))), 1000))).toBeCloseTo(9, 2);
    expect(gainAt(answerOf(new Biquad().lowpass(Hertz(1000), 0.7, Hertz(FS))), 0)).toBeCloseTo(1, 4);
  });

  it('a one-pole filter is 3 dB down at its corner', () => {
    expect(db(gainAt(answerOf(lowpass(200)), 200))).toBeCloseTo(-3.01, 0);
    expect(db(gainAt(answerOf(highpass(200)), 200))).toBeCloseTo(-3.01, 0);
  });

  it('the delay line reads between two samples along a straight line', () => {
    const line = new Delay(8);
    for (const x of [1, 3, 7]) line.write(x);
    expect(line.read(0)).toBe(7);
    expect(line.read(0.25)).toBeCloseTo(6, 6);
    expect(line.read(1.5)).toBeCloseTo(2, 6);
  });

  it('the noise is Marsaglia’s xorshift with the shifts 13, 17, 5', () => {
    const noise = new Noise(1);
    let y = 1n;
    const word = 0xffffffffn;
    for (let i = 0; i < 1000; i++) {
      y ^= (y << 13n) & word;
      y ^= y >> 17n;
      y ^= (y << 5n) & word;
      expect(noise.next()).toBe(Number(BigInt.asIntN(32, y)) / 2 ** 31);
    }
  });

  it('the soft clip leaves small sounds alone, never passes 1, and is undone by its inverse', () => {
    for (const x of [-0.5, -0.2, 0, 0.3, 0.5]) expect(softClip(x)).toBe(x);
    for (const x of [0.6, 1, 2, -1.5]) {
      expect(Math.abs(softClip(x))).toBeLessThan(1);
      expect(softUnclip(softClip(x))).toBeCloseTo(x, 6);
    }
  });
});

const lowpass = (hz: number): OnePoleLP => {
  const filter = new OnePoleLP();
  filter.setCutoff(Hertz(hz), Hertz(FS));
  return filter;
};
const highpass = (hz: number): OnePoleHP => {
  const filter = new OnePoleHP();
  filter.setCutoff(Hertz(hz), Hertz(FS));
  return filter;
};

describe('A-weighting', () => {
  it('follows the analogue curve of IEC 61672 to half a decibel up to 5 kHz', () => {
    const [f1, f2, f3, f4] = [20.6, 107.7, 737.9, 12194] as const;
    // Rimell et al. 2015, equation 1, with G_A = −2.0 dB.
    const curve = (f: number): number =>
      db((f4 ** 2 * f ** 4) / ((f ** 2 + f1 ** 2) * Math.sqrt((f ** 2 + f2 ** 2) * (f ** 2 + f3 ** 2)) * (f ** 2 + f4 ** 2))) + 2;
    expect(curve(100)).toBeCloseTo(-19.1, 0);
    // The designer measures at half the rate of the rest (loudness.ts).
    for (const fs of [FS, FS / 2]) {
      const answer = aWeighted(click(fs), Hertz(fs));
      for (const hz of [31.5, 100, 500, 1000, 2000, 5000]) expect(Math.abs(db(gainAt(answer, hz, fs)) - curve(hz)), `${hz} Hz at ${fs}`).toBeLessThan(0.5);
    }
  });
});

/** What the voices of a running engine hold, for the laws no figure of its own shows. */
interface Voices {
  cyl: Array<{ cfg: { headerM: number }; tauScale: number; header: { delay: number }; exhaust: { tau: number } }>;
  groups: Array<{ pipe: { delay: number } }>;
}

describe('the engine’s pipes and pulses', () => {
  const held = (rpm: number): Voices => {
    const synth = new EngineSynth(synthConfig(buildEngine(engineById('i4')!)), Hertz(FS));
    synth.sim.startImmediately();
    synth.sim.lockedRpm = CrankRpm(rpm);
    const block = new Float32Array(FS / 2);
    synth.process(block, new Float32Array(block.length));
    return synth as unknown as Voices;
  };

  it('a wave runs through them at √(γRT) of the gas: some 950 K in the primary pipe and 600 K behind it', () => {
    const { cyl, groups } = held(3000);
    const speed = (kelvin: number): number => Math.sqrt(1.35 * 287 * kelvin);
    const pipeM = engineById('i4')!.exhaust.pipeM;
    expect(Math.abs(((cyl[0]!.cfg.headerM + PORT_M) * FS) / cyl[0]!.header.delay / speed(950) - 1)).toBeLessThan(0.02);
    expect(Math.abs((pipeM * FS) / groups[0]!.pipe.delay / speed(600) - 1)).toBeLessThan(0.02);
  });

  it('the blowdown lasts as rpm^(−2/3) and stays put above 6000 rpm', () => {
    const tau = (rpm: number): number => held(rpm).cyl[0]!.exhaust.tau;
    // The held speed still wavers a little with the firing.
    expect(Math.abs(tau(1500) / tau(3000) / 2 ** (2 / 3) - 1)).toBeLessThan(0.02);
    expect(tau(7500)).toBeCloseTo(tau(6800), 9);
  });

  it('the volume over the piston is one chamber at TDC and the compression ratio at BDC', () => {
    expect(cylinderVolume(10, 1.6, CrankDegrees(0))).toBeCloseTo(1, 9);
    expect(cylinderVolume(10, 1.6, CrankDegrees(180))).toBeCloseTo(10, 9);
    // The rod's slant: a shorter one carries the piston further by mid-stroke.
    expect(cylinderVolume(10, 1.4, CrankDegrees(90))).toBeGreaterThan(cylinderVolume(10, 2, CrankDegrees(90)));
  });
});
