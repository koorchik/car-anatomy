// The catalogue's loudness trims are measured offline. A designed engine doesn't exist until the visitor
// makes it, so it gets measured the same way, briefly, while nothing else is happening.

import { Biquad } from '../audio/dsp.ts';
import { EngineSynth, synthConfig } from '../audio/synth.ts';
import { buildEngine } from '../engine/kinematics.ts';
import type { EngineSpec } from '../engine/spec.ts';

const FS = 24000;

/**
 * Loudness counts what is above this. A phone speaker plays little under it and the ear hears little of it, so an
 * engine with more bass must not be turned down for it. scripts/calibrate.ts measures the catalogue the same way.
 */
const HEARD_FROM_HZ = 150;
export const loudnessFilter = (fs: number): Biquad => new Biquad().highpass(HEARD_FROM_HZ, 0.7, fs);
/** Level of the filtered sound every engine is set to: the catalogue's mean when bass still counted, at -13 dB. */
export const LOUDNESS_TARGET_DB = -13.9;
const POINTS: Array<[number, number]> = [
  [0.55, 0.7],
  [0.85, 1],
];

const levelDb = (spec: EngineSpec, trim: number, share: number, pedal: number): number => {
  const engine = buildEngine(spec);
  const synth = new EngineSynth(synthConfig(engine, trim), FS);
  const rpm = spec.redlineRpm * share;
  synth.sim.state = 'running';
  synth.sim.rpm = rpm;
  synth.sim.load = pedal;
  synth.sim.pedal = pedal;
  synth.sim.lockedRpm = rpm;
  const left = new Float32Array(256);
  const right = new Float32Array(256);
  const settle = Math.floor((FS * 0.15) / left.length);
  const measure = Math.floor((FS * 0.25) / left.length);
  const heardLeft = loudnessFilter(FS);
  const heardRight = loudnessFilter(FS);
  let sum = 0;
  let count = 0;
  for (let block = 0; block < settle + measure; block++) {
    synth.process(left, right);
    for (let i = 0; i < left.length; i++) {
      const l = heardLeft.process(left[i]!);
      const r = heardRight.process(right[i]!);
      if (block >= settle) sum += l * l + r * r;
    }
    if (block >= settle) count += left.length * 2;
  }
  return 10 * Math.log10(sum / Math.max(count, 1) + 1e-12);
};

/** Output trim that brings this engine to the same level as the catalogue. */
export function measureTrim(spec: EngineSpec): number {
  let trim = 0.45;
  const levels = POINTS.map(([share, pedal]) => levelDb(spec, trim, share, pedal));
  const level = levels.reduce((a, b) => a + b, 0) / levels.length;
  trim *= 10 ** ((LOUDNESS_TARGET_DB - level) / 20);
  return Math.min(2.5, Math.max(0.05, trim));
}
