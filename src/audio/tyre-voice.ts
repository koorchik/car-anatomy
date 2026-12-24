// The tyres' voice (drivetrains plan, the sound; stage V10a): rubber sliding on the road, one voice per wheel. No DOM
// and no Web Audio: it runs in the worklet beside EngineSynth, and in Node for the tests.
//
// - Level from the slip power P (tyre-slip.ts): amplitude P/(P + P_half) of a wheel's full level, so it rises with
//   every watt, is silent at zero slip, whispers through an ordinary bend (some hundred watts) and nears its full level
//   in a burnout (tens of kilowatts).
// - Colour from the slip speed s: slow sliding is a dull rubbing, and the faster the rubber slides, the more of the
//   sound gathers in the squeal, a narrow band with its second harmonic whose pitch climbs from SQUEAL_HZ[0] towards
//   SQUEAL_HZ[1]. The shares keep the sum of squares at 1 and each band is scaled to unit RMS, so the colour never
//   changes the level.
// - Place: each wheel is heard more on its own side, at equal power.
//
// The voice is noise through filters, not a recording, and its shape (P_half, the bands, the shares, the gain) is set
// by measurement against the engine, not by ear [estimates]; only the power and the speed it follows are the model's.

import { type Hertz, type MetresPerS, Watts } from '../shared/units.ts';
import { Biquad, Noise } from './dsp.ts';
import type { ListenPosition } from './synth.ts';
import type { TyreSlip } from '../vehicle/tyre-slip.ts';

/** @source sound/numerics */
const WHEELS = 4;
/** RMS of one wheel at full level, against the engine's soft-clipped ±1 [estimate]. @source sound/tyre-level */
export const TYRE_GAIN = 0.19;
/** The sliding tyres at each listening position: under the car's floor and behind its glass they are quieter [estimates]. @source sound/tyre-level */
export const TYRES_AT: Record<ListenPosition, number> = { exhaust: 1, bay: 0.7, cabin: 0.5 };
/** Slip power at half of the full amplitude, W [estimate: a front tyre at the limit of a bend on the lap, 5–10 kW]. @source sound/tyre-level */
export const HALF_POWER_W = Watts(10_000);
/** The squeal's pitch at a crawl and at the fastest sliding, Hz, and the slip speed half way, m/s [estimates]. @source sound/tyre-colour */
const SQUEAL_HZ: readonly [number, number] = [480, 1250];
/** @source sound/tyre-colour */
const SQUEAL_HALF_MS = 3;
/** @source sound/tyre-colour */
const SQUEAL_Q = 14;
/** The rubbing is noise up to this share of the squeal's pitch [estimate]: a dull sound under the squeal. @source sound/tyre-colour */
const RUB_TOP = 0.9;
/** Slip speed at which the squeal takes half of the voice's energy, m/s, and its second harmonic's share of it. @source sound/tyre-colour */
const SQUEAL_FROM_MS = 1;
/** @source sound/tyre-colour */
const SECOND_SHARE = 0.15;
/** How much of a wheel's energy is heard on its own side. @source sound/tyre-level */
const NEAR_SHARE = 0.8;
/** The level and the colour follow the car's steps within this time, s: no zipper, and no click when a wheel locks. @source sound/numerics */
const FOLLOW_S = 0.012;
/** Below this amplitude a wheel is silent and costs nothing. @source sound/numerics */
const SILENT = 1e-5;
/** RMS of the uniform noise the bands are cut from. @source sound/noise-bandwidth */
const NOISE_RMS = 1 / Math.sqrt(3);

/** The amplitude of a wheel's voice at a slip power, 0…1. @source sound/tyre-level */
export const tyreLevel = (powerW: Watts): number => (powerW > 0 ? powerW / (powerW + HALF_POWER_W) : 0);

/** The squeal's pitch at a slip speed, Hz. @source sound/tyre-colour */
export const squealHz = (speed: MetresPerS): Hertz => (SQUEAL_HZ[0] + ((SQUEAL_HZ[1] - SQUEAL_HZ[0]) * speed) / (speed + SQUEAL_HALF_MS)) as Hertz;

/**
 * Gain that brings the noise through a filter to unit RMS, from the filter's noise width, Hz: π/2·hz/q for a band of
 * Biquad.bandpass, π/(2√2)·hz for a second-order lowpass without a peak.
 * @source sound/noise-bandwidth
 */
const unitGain = (widthHz: number, fs: number): number => 1 / (NOISE_RMS * Math.sqrt((2 * widthHz) / fs));
/** @source sound/noise-bandwidth */
const bandWidth = (hz: number): number => ((Math.PI / 2) * hz) / SQUEAL_Q;
/** @source sound/noise-bandwidth */
const lowpassWidth = (hz: number): number => (Math.PI / (2 * Math.SQRT2)) * hz;

class WheelVoice {
  private readonly noise: Noise;
  private readonly rub = new Biquad();
  private readonly squeal = new Biquad();
  private readonly second = new Biquad();
  private rubGain = 0;
  private squealGain = 0;
  private secondGain = 0;
  /** Amplitude and slip speed now, and where they head. */
  private level = 0;
  private target = 0;
  private speed = 0;

  constructor(seed: number) {
    this.noise = new Noise(seed);
  }

  /** The wheel's slip on this step, and how far the colour moves towards it (0…1). */
  set(powerW: number, speed: number, follow: number, fs: number): void {
    this.target = tyreLevel(powerW as Watts);
    if (this.silent) {
      this.level = 0;
      this.speed = speed;
      return;
    }
    this.speed += (speed - this.speed) * follow;
    const s = this.speed;
    const hz = squealHz(s as MetresPerS);
    // Shares of the energy: the squeal's s²/(s² + s₀²), so a tyre that only creeps rubs.
    const tone = (s * s) / (s * s + SQUEAL_FROM_MS * SQUEAL_FROM_MS);
    const top = hz * RUB_TOP;
    this.rub.lowpass(top as Hertz, Math.SQRT1_2, fs as Hertz);
    this.squeal.bandpass(hz, SQUEAL_Q, fs as Hertz);
    this.second.bandpass((2 * hz) as Hertz, SQUEAL_Q, fs as Hertz);
    this.rubGain = Math.sqrt(1 - tone) * unitGain(lowpassWidth(top), fs);
    this.squealGain = Math.sqrt(tone * (1 - SECOND_SHARE)) * unitGain(bandWidth(hz), fs);
    this.secondGain = Math.sqrt(tone * SECOND_SHARE) * unitGain(bandWidth(2 * hz), fs);
  }

  get silent(): boolean {
    return this.level < SILENT && this.target < SILENT;
  }

  next(glide: number): number {
    this.level += (this.target - this.level) * glide;
    // Noise of its own for the rubbing: the bands overlap, and from one source they would add as waves.
    const rub = this.rub.process(this.noise.next()) * this.rubGain;
    const x = this.noise.next();
    return this.level * (rub + this.squeal.process(x) * this.squealGain + this.second.process(x) * this.secondGain);
  }
}

/** @source sound/tyre-level */
export class TyreVoice {
  /** The last sample of next(). */
  left = 0;
  right = 0;
  /** Nothing sounds and nothing is coming: the synth can skip it. */
  idle = true;
  private readonly fs: number;
  private readonly wheels: WheelVoice[];
  private readonly glide: number;
  private readonly near = TYRE_GAIN * Math.sqrt(NEAR_SHARE);
  private readonly far = TYRE_GAIN * Math.sqrt(1 - NEAR_SHARE);

  constructor(fs: Hertz) {
    this.fs = fs;
    // A seed of their own for every wheel: two sliding tyres add their energy, not their waves.
    this.wheels = Array.from({ length: WHEELS }, (_, i) => new WheelVoice(0x2f6e2b1 + 0x3c6ef35 * i));
    this.glide = 1 - Math.exp(-1 / (FOLLOW_S * fs));
  }

  /** The tyres on this step of `samples` samples; null, a car without a road or no car: they fall silent. */
  set(slip: TyreSlip | null, samples: number): void {
    const follow = Math.min(1, this.glide * samples);
    let idle = true;
    for (let i = 0; i < WHEELS; i++) {
      const w = this.wheels[i]!;
      w.set(slip ? slip.powerW[i]! : 0, slip ? slip.speed[i]! : 0, follow, this.fs);
      if (!w.silent) idle = false;
    }
    this.idle = idle;
  }

  /** One sample, into left and right. */
  next(): void {
    let l = 0;
    let r = 0;
    // FL, FR, RL, RR: the even ones stand on the left.
    for (let i = 0; i < WHEELS; i++) {
      const w = this.wheels[i]!;
      if (w.silent) continue;
      const y = w.next(this.glide);
      if ((i & 1) === 0) {
        l += y * this.near;
        r += y * this.far;
      } else {
        l += y * this.far;
        r += y * this.near;
      }
    }
    this.left = l;
    this.right = r;
  }
}
