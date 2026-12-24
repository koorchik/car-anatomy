// The catalogue's loudness trims are measured offline. A designed engine doesn't exist until the visitor
// makes it, so it gets measured the same way, briefly, while nothing else is happening.

import { aWeighted } from '../audio/a-weight.ts';
import { Biquad, softClip, softUnclip } from '../audio/dsp.ts';
import { EngineSynth, synthConfig } from '../audio/synth.ts';
import { buildEngine } from '../engine/kinematics.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { CrankRpm, Hertz } from '../shared/units.ts';

/** @source sound/loudness-measure */
const FS = 24000;

/**
 * Loudness counts what is above this. A phone speaker plays little under it and the ear hears little of it, so an
 * engine with more bass must not be turned down for it. scripts/calibrate.ts measures the catalogue the same way.
 * @source sound/loudness-measure
 */
const HEARD_FROM_HZ = 150;
/** @source sound/loudness-measure */
export const loudnessFilter = (fs: number): Biquad => new Biquad().highpass(Hertz(HEARD_FROM_HZ), 0.7, Hertz(fs));
/** Level of the filtered sound every engine is set to: the catalogue's mean when bass still counted, at -13 dB. @source sound/loudness-measure */
export const LOUDNESS_TARGET_DB = -13.9;

/** Held notes over the rev range, so one exhaust resonance doesn't set the level of the whole engine. @source sound/loudness-measure */
export const LOUDNESS_POINTS: ReadonlyArray<readonly [share: number, pedal: number]> = [
  [0.35, 0.45],
  [0.55, 0.7],
  [0.8, 1],
  [0.95, 1],
];

/**
 * What a design's own choices are allowed to change in its level against the catalogue's, dB. Measured like the rest it
 * would come out at one level whatever is bolted to it, and a straight pipe would play no louder than a road silencer.
 * On cars the step from one to the other is 10 dB and more [typical]; here it is less than half of that, for the ears.
 * @source sound/design-loudness
 */
const MUFFLER_DB = 6;
/** A silencer this open leaves the level alone: between the road one and the sports one. @source sound/design-loudness */
const MUFFLER_NEUTRAL = 0.8;
/** Twice the charge through the same pipe: the turbine keeps much of the pulse, so little of it is left to hear [estimate]. @source sound/design-loudness */
const BOOST_DB = 2;
/** @source sound/design-loudness */
export const designTargetDb = (spec: EngineSpec): number =>
  LOUDNESS_TARGET_DB +
  MUFFLER_DB * (spec.exhaust.open - MUFFLER_NEUTRAL) +
  BOOST_DB * Math.min(2, Math.log2(Math.max(1, spec.tuning?.boostRatio ?? 1)));

/**
 * Where the soft clip is measured besides the loudness points: full throttle at every tenth of the redline from 0.3.
 * A narrow bass note may peak between two of them: the synth's own peak limiter holds it there (PEAK_LIMIT in synth.ts).
 * @source sound/headroom
 */
export const HEADROOM_POINTS: ReadonlyArray<readonly [share: number, pedal: number]> = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((share) => [share, 1]);

/**
 * The most the output's soft clip may add to a held note at the points above, dB(A) against the sound itself.
 * Loudness alone sets the trim of nearly every engine. One that puts its whole power into one low tone would have to
 * be driven so far into the clip that it grows a harsh edge, so its trim stops here and it stays a little quieter.
 * @source sound/headroom
 */
export const CLIP_LIMIT_DBA = -19;

/** @source sound/loudness-measure */
const MIN_TRIM = 0.05;
/** @source sound/loudness-measure */
const MAX_TRIM = 2.5;

/** Below this the clip is a straight line (softClip). @source sound/headroom */
const CLIP_FROM = 0.5;

/** @source sound/loudness-measure */
const levelDbA = (x: Float32Array, fs: number): number => {
  const heard = aWeighted(x, Hertz(fs));
  let sum = 0;
  // The filter settles in the first tenth.
  const from = Math.floor(heard.length / 10);
  for (let i = from; i < heard.length; i++) sum += heard[i]! * heard[i]!;
  return 10 * Math.log10(sum / Math.max(1, heard.length - from) + 1e-15);
};

/** What the soft clip adds to a sound turned by `gain`, dB(A) against its output: all but the best scaled copy of it. @source sound/headroom */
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

/** 1, or less where one of the sounds, taken before the clip, would clip past CLIP_LIMIT_DBA. @source sound/headroom */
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

/** Level the trims count, dB, of one channel. @source sound/loudness-measure */
const heardDb = (x: Float32Array, fs: number): number => {
  const filter = loudnessFilter(fs);
  let sum = 0;
  for (const v of x) sum += filter.process(v) ** 2;
  return 10 * Math.log10(sum / Math.max(1, x.length) + 1e-12);
};

/**
 * Both channels of an engine's sound at one trim, held at a share of the redline and a pedal, once it has settled. A
 * turbo keeps the boost it has there under load (EngineSim.lockedBoost): that is where the engine is at its loudest.
 * `limited` false leaves the synth's peak limiter out (EngineSynth.limitPeaks): the trim sets an engine's level before it.
 */
export type Hear = (trim: number, share: number, pedal: number, limited?: boolean) => Float32Array[];

/** Mean level over the loudness points, dB. @source sound/loudness-measure */
export const meanLevelDb = (hear: Hear, trim: number, fs: number): number => {
  const levels = LOUDNESS_POINTS.flatMap(([share, pedal]) => hear(trim, share, pedal).map((x) => heardDb(x, fs)));
  return levels.reduce((a, b) => a + b, 0) / levels.length;
};

/**
 * Finds the trim that brings an engine to the target level (`wanted`), and the one it gets (`trim`): less if the clip
 * would be heard. The trim turns only the exhaust, not the intake or the block beside it, so neither can be had from one
 * measurement: both are measured again at the trim they gave until it stays. Yields after each held note.
 * @source sound/loudness-measure
 */
export function* fitTrim(hear: Hear, fs: number, targetDb = LOUDNESS_TARGET_DB): Generator<void, { wanted: number; trim: number }> {
  let trim = 0.45;
  for (let pass = 0; pass < 4; pass++) {
    let level = 0;
    for (const [share, pedal] of LOUDNESS_POINTS) {
      for (const x of hear(trim, share, pedal, false)) level += heardDb(x, fs) / (2 * LOUDNESS_POINTS.length);
      yield;
    }
    const change = targetDb - level;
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

/** The engine held at one point, both channels. @source sound/loudness-measure */
const heardAt = (spec: EngineSpec): Hear => (trim, share, pedal, limited = true) => {
  const synth = new EngineSynth(synthConfig(buildEngine(spec), trim), Hertz(FS));
  const rpm = spec.redlineRpm * share;
  synth.sim.state = 'running';
  synth.sim.rpm = CrankRpm(rpm);
  synth.sim.load = pedal;
  synth.sim.pedal = pedal;
  synth.sim.lockedRpm = CrankRpm(rpm);
  synth.sim.lockedBoost = true;
  synth.limitPeaks = limited;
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

/** The output trim of a designed engine, at its designTargetDb, in slices for a page that must stay responsive. */
export function* trimSteps(spec: EngineSpec, targetDb = designTargetDb(spec)): Generator<void, number> {
  return (yield* fitTrim(heardAt(spec), FS, targetDb)).trim;
}

/** What a generator returns, run to its end at once. */
export function runOut<T>(steps: Generator<void, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** trimSteps at once. */
export const measureTrim = (spec: EngineSpec, targetDb?: number): number => runOut(trimSteps(spec, targetDb));
