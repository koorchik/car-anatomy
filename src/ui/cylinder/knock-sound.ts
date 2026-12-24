// The knock heard, on a press only: a few pings at the frequency the model gives this bore. The frequency is computed; the
// loudness, the fading and how often it pings are made to be heard: in the engine a listener gets it through the iron.

import type { Knock } from '../../combustion/knock.ts';
import type { CrankRpm } from '../../shared/units.ts';

const PINGS = 6;
/** Fades to 1/e in this long, s. */
const FADE_S = 0.004;
/** The next mode of the bore rings with the first: the ratio of the roots of J₂′ and J₁′, and how loud. */
const SECOND_MODE = 3.054 / 1.841;
const SECOND_SHARE = 0.3;
const LOUDEST = 0.35;

/** The samples of the pings: one a cycle of the engine, each a little unlike the last. */
export function pingSamples(knock: Knock, rpm: CrankRpm, rate: number): Float32Array<ArrayBuffer> {
  const every = 120 / rpm;
  const out = new Float32Array(Math.ceil((every * PINGS + 10 * FADE_S) * rate));
  const level = LOUDEST * Math.min(1, 0.4 + 1.5 * knock.share);
  const w = (2 * Math.PI * knock.frequency) / rate;
  for (let ping = 0; ping < PINGS; ping++) {
    const start = Math.round((ping * every + 0.002) * rate);
    const strong = level * (0.65 + 0.35 * ((ping * 0.618 + 0.4) % 1));
    const most = Math.min(out.length - start, Math.round(8 * FADE_S * rate));
    for (let i = 0; i < most; i++) out[start + i]! += strong * Math.exp(-i / (FADE_S * rate)) * (Math.sin(w * i) + SECOND_SHARE * Math.sin(w * SECOND_MODE * i));
  }
  return out;
}

export class KnockSound {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;

  /** From a press: browsers let sound start only so. `volume` is the site's (SoundLevel). */
  play(knock: Knock, rpm: CrankRpm, volume: number): void {
    try {
      const ctx = (this.ctx ??= new AudioContext());
      void ctx.resume();
      this.stop();
      const samples = pingSamples(knock, rpm, ctx.sampleRate);
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.copyToChannel(samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(ctx.destination);
      source.start();
      this.source = source;
    } catch (error) {
      console.warn('Sound is unavailable:', error);
    }
  }

  stop(): void {
    this.source?.stop();
    this.source = null;
  }

  /** The page is left: nothing holds the sound device until the next press. */
  leave(): void {
    this.stop();
    void this.ctx?.suspend();
  }
}
