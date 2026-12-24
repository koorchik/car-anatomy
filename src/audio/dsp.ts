// Small sample-rate DSP blocks. Allocation happens only in constructors, never per sample.

import type { Hertz, Metres, MetresPerS, Seconds } from '../shared/units.ts';

/** Fractional delay line, linear interpolation. @source sound/delay-line */
export class Delay {
  private readonly buf: Float32Array;
  private readonly mask: number;
  private w = 0;

  constructor(maxSamples: number) {
    let size = 2;
    while (size < maxSamples + 2) size *= 2;
    this.buf = new Float32Array(size);
    this.mask = size - 1;
  }

  write(x: number): void {
    this.buf[this.w] = x;
    this.w = (this.w + 1) & this.mask;
  }

  /** Reads `d` samples back from the most recent write. */
  read(d: number): number {
    const pos = this.w - 1 - d;
    const i = Math.floor(pos);
    const f = pos - i;
    const a = this.buf[i & this.mask]!;
    const b = this.buf[(i + 1) & this.mask]!;
    return a + (b - a) * f;
  }
}

/** @source sound/one-pole */
export class OnePoleLP {
  private y = 0;
  private a = 1;

  setCutoff(hz: Hertz, fs: Hertz): void {
    this.a = 1 - Math.exp((-2 * Math.PI * hz) / fs);
  }

  process(x: number): number {
    this.y += this.a * (x - this.y);
    return this.y;
  }
}

/** @source sound/one-pole */
export class OnePoleHP {
  private lp = new OnePoleLP();

  setCutoff(hz: Hertz, fs: Hertz): void {
    this.lp.setCutoff(hz, fs);
  }

  process(x: number): number {
    return x - this.lp.process(x);
  }
}

/** RBJ biquad in transposed direct form II. @source sound/biquads */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private z1 = 0;
  private z2 = 0;

  private set(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): void {
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }

  lowpass(hz: Hertz, q: number, fs: Hertz): this {
    const w = (2 * Math.PI * Math.min(hz, fs * 0.45)) / fs;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    this.set((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha);
    return this;
  }

  highpass(hz: Hertz, q: number, fs: Hertz): this {
    const w = (2 * Math.PI * Math.min(hz, fs * 0.45)) / fs;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    this.set((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha);
    return this;
  }

  /** Band-pass with 0 dB peak gain. */
  bandpass(hz: Hertz, q: number, fs: Hertz): this {
    const w = (2 * Math.PI * Math.min(hz, fs * 0.45)) / fs;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    this.set(alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha);
    return this;
  }

  peaking(hz: Hertz, q: number, gainDb: number, fs: Hertz): this {
    const a = Math.pow(10, gainDb / 40);
    const w = (2 * Math.PI * Math.min(hz, fs * 0.45)) / fs;
    const c = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    this.set(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a);
    return this;
  }

  process(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/**
 * One-dimensional pipe: everything entering comes out after `delay`, and bounces back with reflection `r`. An open end
 * throws the bass back harder than the top: `rLow` is added to the reflection under `lowHz`.
 * @source sound/pipe
 */
export class Pipe {
  private readonly line: Delay;
  private readonly damp = new OnePoleLP();
  private delay: number;
  private readonly r: number;
  private readonly rLow: number;
  private readonly low = new OnePoleLP();

  constructor(lengthM: Metres, soundSpeed: MetresPerS, r: number, dampHz: Hertz, fs: Hertz, rLow = 0, lowHz = 0) {
    this.delay = (lengthM / soundSpeed) * fs;
    this.line = new Delay(Math.ceil(this.delay * 2) + 4);
    this.r = r;
    this.rLow = rLow;
    this.damp.setCutoff(dampHz, fs);
    if (rLow !== 0) this.low.setCutoff(lowHz as Hertz, fs);
  }

  process(x: number): number {
    const back = this.damp.process(this.line.read(this.delay * 2));
    let v = x + this.r * back;
    if (this.rLow !== 0) v += this.rLow * this.low.process(back);
    this.line.write(v);
    return this.line.read(this.delay);
  }
}

/** Schroeder all-pass: every frequency keeps its level, but the energy of a click spreads over several echoes. @source sound/all-pass */
export class AllPass {
  private readonly buf: Float32Array;
  private readonly g: number;
  private i = 0;

  constructor(delayS: Seconds, g: number, fs: Hertz) {
    this.buf = new Float32Array(Math.max(1, Math.round(delayS * fs)));
    this.g = g;
  }

  process(x: number): number {
    const old = this.buf[this.i]!;
    const v = x + this.g * old;
    this.buf[this.i] = v;
    if (++this.i === this.buf.length) this.i = 0;
    return old - this.g * v;
  }
}

/** Fast noise source. xorshift32. @source sound/noise-generator */
export class Noise {
  private s: number;

  constructor(seed = 0x9e3779b9) {
    this.s = seed | 1;
  }

  /** Uniform in -1..1. */
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x;
    return (x | 0) / 2147483648;
  }

  /** Uniform in 0..1. */
  unit(): number {
    return this.next() * 0.5 + 0.5;
  }
}

/** Asymmetric soft clip. Keeps small signals linear. @source sound/soft-clip */
export const softClip = (x: number): number => {
  const a = Math.abs(x);
  if (a < 0.5) return x;
  const s = x > 0 ? 1 : -1;
  return s * (0.5 + 0.5 * Math.tanh((a - 0.5) / 0.5));
};

/** What went into softClip to give this, for measuring how much it bent. @source sound/soft-clip */
export const softUnclip = (y: number): number => {
  const a = Math.abs(y);
  if (a < 0.5) return y;
  return Math.sign(y) * (0.5 + 0.5 * Math.atanh(Math.min(a * 2 - 1, 0.999999)));
};
