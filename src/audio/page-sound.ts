// The main thread's side of PageVoice: an audio context and a node of their own beside the site's Drive, which stays
// suspended on these pages. The page calls wake() from a gesture (browsers let sound start only so), sends a frame a
// frame, and pause()s on leaving.

import type { PageSoundFrame } from './page-voice.ts';
import type { PageVoiceCommand } from './page-worklet.ts';
import type { ListenPosition } from './synth.ts';
import workletUrl from './page-worklet.ts?worker&url';

/** The volume falls this long before the context is suspended, so that leaving a page does not click, s. @source sound/numerics */
const HUSH_S = 0.06;

/** @source sound/numerics */
export class PageSound {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private gain: GainNode | null = null;
  private starting: Promise<void> | null = null;
  private paused = false;
  private hush: ReturnType<typeof setTimeout> | null = null;
  private level = 0.8;
  private listen: ListenPosition = 'exhaust';
  /** The browser would not give a sound; the page goes on without. */
  failed = false;
  /** Hears what goes out, for checks in the browser. */
  analyser: AnalyserNode | null = null;

  get ready(): boolean {
    return this.node !== null && this.ctx?.state === 'running';
  }

  /** From a visitor's gesture: starts the sound the first time, and lets a context the browser held go on. */
  wake(): void {
    this.paused = false;
    this.starting ??= this.start();
    this.follow();
  }

  /** The page went away (true) or came back; coming back starts nothing that was never woken. */
  pause(on: boolean): void {
    this.paused = on;
    this.follow();
  }

  /** The volume heard, 0 while muted. */
  setLevel(level: number): void {
    this.level = level;
    this.follow();
  }

  setListen(position: ListenPosition): void {
    this.listen = position;
    this.post({ type: 'listen', position });
  }

  send(frame: PageSoundFrame): void {
    if (this.ready) this.post({ type: 'frame', frame });
  }

  private post(cmd: PageVoiceCommand): void {
    this.node?.port.postMessage(cmd);
  }

  private async start(): Promise<void> {
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = ctx;
      document.addEventListener('visibilitychange', () => this.follow());
      await ctx.audioWorklet.addModule(workletUrl);
      const node = new AudioWorkletNode(ctx, 'page-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const analyser = ctx.createAnalyser();
      node.connect(gain).connect(ctx.destination);
      gain.connect(analyser);
      this.node = node;
      this.gain = gain;
      this.analyser = analyser;
      this.post({ type: 'listen', position: this.listen });
      this.follow();
    } catch (error) {
      console.warn('Sound is unavailable:', error);
      this.failed = true;
    }
  }

  /** Brings the context and the volume to what the page wants now. */
  private follow(): void {
    const { ctx, gain } = this;
    if (!ctx) return;
    const quiet = this.paused || document.hidden;
    gain?.gain.setTargetAtTime(quiet ? 0 : this.level, ctx.currentTime, HUSH_S / 4);
    if (this.hush !== null) clearTimeout(this.hush);
    this.hush = quiet ? setTimeout(() => void ctx.suspend(), HUSH_S * 1000) : null;
    // Not only when it says suspended: a suspend() still on its way would win over a visitor who came straight back.
    if (!quiet) void ctx.resume();
  }
}
