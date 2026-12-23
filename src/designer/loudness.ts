// The catalogue's loudness trims are measured offline. A designed engine doesn't exist until the visitor
// makes it, so it gets measured the same way, briefly, while nothing else is happening.

import { aWeighted } from '../audio/a-weight.ts';
import { Biquad, softClip, softUnclip } from '../audio/dsp.ts';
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

/** Held notes over the rev range, so one exhaust resonance doesn't set the level of the whole engine. */
export const LOUDNESS_POINTS: ReadonlyArray<readonly [share: number, pedal: number]> = [
  [0.35, 0.45],
  [0.55, 0.7],
  [0.8, 1],
  [0.95, 1],
];

/** Where the soft clip is measured besides the loudness points: full throttle at every tenth of the redline from 0.3. */
export const HEADROOM_POINTS: ReadonlyArray<readonly [share: number, pedal: number]> = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((share) => [share, 1]);

/**
 * The most the output's soft clip may add to a held note at the points above, dB(A) against the sound itself.
 * Loudness alone sets the trim of nearly every engine. One that puts its whole power into one low tone would have to
 * be driven so far into the clip that it grows a harsh edge, so its trim stops here and it stays a little quieter.
 */
export const CLIP_LIMIT_DBA = -19;

const MIN_TRIM = 0.05;
const MAX_TRIM = 2.5;

/** Below this the clip is a straight line (softClip). */
const CLIP_FROM = 0.5;

const levelDbA = (x: Float32Array, fs: number): number => {
  const heard = aWeighted(x, fs);
  let sum = 0;
  // The filter settles in the first tenth.
  const from = Math.floor(heard.length / 10);
  for (let i = from; i < heard.length; i++) sum += heard[i]! * heard[i]!;
  return 10 * Math.log10(sum / Math.max(1, heard.length - from) + 1e-15);
};

/** What the soft clip adds to a sound turned by `gain`, dB(A) against its output: all but the best scaled copy of it. */
export function clipDbA(clean: Float32Array, gain: number, fs: number): number {
  if (!clean.some((v) => Math.abs(v * gain) > CLIP_FROM)) return -Infinity;
  const out = clean.map((v) => softClip(v * gain));
  let cross = 0;
  let own = 0;
  for (let i = 0; i < clean.length; i++) {
    cross += out[i]! * clean[i]!;
    own += clean[i]! * clean[i]!;
  }
  const scale = cross / Math.max(own, 1e-12);
  return levelDbA(out.map((v, i) => v - scale * clean[i]!), fs) - levelDbA(out, fs);
}

/** 1, or less where one of the sounds, taken before the clip, would clip past CLIP_LIMIT_DBA. */
export function headroomGain(clean: Float32Array[], fs: number): number {
  let gain = 1;
  for (const sound of clean) {
    if (clipDbA(sound, gain, fs) <= CLIP_LIMIT_DBA) continue;
    let low = gain / 10;
    let high = gain;
    for (let i = 0; i < 10; i++) {
      const mid = Math.sqrt(low * high);
      if (clipDbA(sound, mid, fs) <= CLIP_LIMIT_DBA) low = mid;
      else high = mid;
    }
    gain = low;
  }
  return gain;
}

/** Level the trims count, dB, of one channel. */
const heardDb = (x: Float32Array, fs: number): number => {
  const filter = loudnessFilter(fs);
  let sum = 0;
  for (const v of x) sum += filter.process(v) ** 2;
  return 10 * Math.log10(sum / Math.max(1, x.length) + 1e-12);
};

/** Both channels of an engine's sound at one trim, held at a share of the redline and a pedal, once it has settled. */
export type Hear = (trim: number, share: number, pedal: number) => Float32Array[];

/** Mean level over the loudness points, dB. */
export const meanLevelDb = (hear: Hear, trim: number, fs: number): number => {
  const levels = LOUDNESS_POINTS.flatMap(([share, pedal]) => hear(trim, share, pedal).map((x) => heardDb(x, fs)));
  return levels.reduce((a, b) => a + b, 0) / levels.length;
};

/**
 * Finds the trim that brings an engine to LOUDNESS_TARGET_DB (`wanted`), and the one it gets (`trim`): less if the clip
 * would be heard. The exhaust steepens its waves less at a lower trim, so neither can be had from one measurement: both
 * are measured again at the trim they gave until it stays. Yields after each held note.
 */
export function* fitTrim(hear: Hear, fs: number): Generator<void, { wanted: number; trim: number }> {
  let trim = 0.45;
  for (let pass = 0; pass < 4; pass++) {
    let level = 0;
    for (const [share, pedal] of LOUDNESS_POINTS) {
      for (const x of hear(trim, share, pedal)) level += heardDb(x, fs) / (2 * LOUDNESS_POINTS.length);
      yield;
    }
    const change = LOUDNESS_TARGET_DB - level;
    trim *= 10 ** (change / 20);
    if (Math.abs(change) < 0.1) break;
  }
  const wanted = Math.min(MAX_TRIM, Math.max(MIN_TRIM, trim));
  trim = wanted;
  for (const [share, pedal] of [...LOUDNESS_POINTS, ...HEADROOM_POINTS]) {
    for (let pass = 0; pass < 6; pass++) {
      const gain = headroomGain(hear(trim, share, pedal).map((x) => x.map(softUnclip)), fs);
      trim *= gain;
      yield;
      if (gain > 0.99) break;
    }
  }
  return { wanted, trim };
}

/** The engine held at one point, both channels. */
const heardAt = (spec: EngineSpec): Hear => (trim, share, pedal) => {
  const synth = new EngineSynth(synthConfig(buildEngine(spec), trim), FS);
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
  const sounds = [new Float32Array(measure * left.length), new Float32Array(measure * left.length)];
  for (let block = 0; block < settle + measure; block++) {
    synth.process(left, right);
    if (block < settle) continue;
    sounds[0]!.set(left, (block - settle) * left.length);
    sounds[1]!.set(right, (block - settle) * left.length);
  }
  return sounds;
};

/** The output trim of a designed engine, at the catalogue's level, in slices for a page that must stay responsive. */
export function* trimSteps(spec: EngineSpec): Generator<void, number> {
  return (yield* fitTrim(heardAt(spec), FS)).trim;
}

/** What a generator returns, run to its end at once. */
export function runOut<T>(steps: Generator<void, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** trimSteps at once. */
export const measureTrim = (spec: EngineSpec): number => runOut(trimSteps(spec));
