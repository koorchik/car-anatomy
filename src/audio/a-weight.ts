// A-weighting (IEC 61672): the ear's sensitivity, k·s⁴/((s + ω₁)²(s + ω₂)(s + ω₃)(s + ω₄)²) with poles at 20.6, 107.7,
// 737.9 and 12194 Hz, as first-order sections by the bilinear transform, 0 dB at 1 kHz.

import type { Hertz } from '../shared/units.ts';

/** @source sound/a-weighting */
const LOW_POLES = [20.6, 20.6, 107.7, 737.9];
/** @source sound/a-weighting */
const HIGH_POLES = [12194, 12194];

/** The sound as loud as the ear takes each frequency in. A new array: `x` is left alone. @source sound/a-weighting */
export function aWeighted(x: Float32Array, fs: Hertz): Float32Array {
  const k = 2 * fs;
  const out = x.slice();
  const section = (hz: number, high: boolean): void => {
    const w = 2 * Math.PI * hz;
    // H(s) = s/(s + w) or w/(s + w), s = k(1 − z⁻¹)/(1 + z⁻¹).
    const b0 = (high ? k : w) / (k + w);
    const b1 = high ? -b0 : b0;
    const a1 = (w - k) / (k + w);
    let x1 = 0;
    let y1 = 0;
    for (let i = 0; i < out.length; i++) {
      const xi = out[i]!;
      const y = b0 * xi + b1 * x1 - a1 * y1;
      x1 = xi;
      y1 = y;
      out[i] = y;
    }
  };
  for (const hz of LOW_POLES) section(hz, true);
  for (const hz of HIGH_POLES) section(hz, false);
  // The analogue response at 1 kHz, to bring it to 0 dB there.
  const w = 2 * Math.PI * 1000;
  let gain = 1;
  for (const hz of LOW_POLES) gain *= w / Math.hypot(w, 2 * Math.PI * hz);
  for (const hz of HIGH_POLES) gain *= (2 * Math.PI * hz) / Math.hypot(w, 2 * Math.PI * hz);
  for (let i = 0; i < out.length; i++) out[i] = out[i]! / gain;
  return out;
}
