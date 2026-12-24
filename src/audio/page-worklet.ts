// Runs on the audio thread: PageVoice for the pages of the drivetrains section. A worklet of its own, apart from the
// engine's (worklet.ts): it steps no simulation and reports nothing back.

import { Hertz } from '../shared/units.ts';
import { PageVoice, type PageSoundFrame } from './page-voice.ts';
import type { ListenPosition } from './synth.ts';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

export type PageVoiceCommand = { type: 'frame'; frame: PageSoundFrame } | { type: 'listen'; position: ListenPosition };

class PageVoiceProcessor extends AudioWorkletProcessor {
  private readonly voice = new PageVoice(Hertz(sampleRate));

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<PageVoiceCommand>) => {
      const cmd = event.data;
      if (cmd.type === 'frame') this.voice.set(cmd.frame);
      else this.voice.setListen(cmd.position);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (out?.length) this.voice.process(out[0]!, out[1] ?? out[0]!);
    return true;
  }
}

registerProcessor('page-voice', PageVoiceProcessor);
