// The audio thread in Node, for tests of Drive with its sound on: the worklet's own processor behind a stand-in for the
// browser's audio, whose context only starts and stops it. Messages cross as structured clones, as in a browser.
// `frame` is one frame of the page: the audio thread renders its blocks if its context runs, then the page ticks.

import { vi } from 'vitest';
import type { Drive, DriveSnapshot } from '../src/audio/drive.ts';
import { DynoLoad } from '../src/engine/dyno-load.ts';
import { registerLoad } from '../src/engine/load-registry.ts';
import { Seconds } from '../src/shared/units.ts';
import { LapTraceLoad } from '../src/vehicle/lap-trace-load.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

// The loads these tests put on the crank, as the chunks of their pages register them.
registerLoad('vehicle', VehicleLoad);
registerLoad('dyno', DynoLoad);
registerLoad('lap-trace', LapTraceLoad);

const RATE = 48000;
const BLOCK = 128;

interface Port {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(data: unknown): void;
}
interface Processor {
  port: Port;
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

/** The audio thread: its processor, and the samples of a block it still owes the clock. */
export const thread: { processor: Processor | null; owed: number; state: string } = { processor: null, owed: 0, state: 'suspended' };

/** An audio node of the graph after the engine: every property and method there is, none of which does anything here. */
const node = (): unknown => new Proxy(() => undefined, { get: (_t, key) => (key === 'then' ? undefined : node()), apply: () => node(), set: () => true });

/** Puts the stand-ins on the globals; `vi.unstubAllGlobals` takes them off. Drive is imported after it. */
export function standIns(): void {
  let ctor: (new () => Processor) | null = null;
  let waiting: Port | null = null;
  vi.stubGlobal('sampleRate', RATE);
  vi.stubGlobal('AudioWorkletProcessor', class {
    port = waiting!;
  });
  vi.stubGlobal('registerProcessor', (_name: string, c: new () => Processor) => (ctor = c));
  vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined });
  vi.stubGlobal('AudioContext', class {
    sampleRate = RATE;
    destination = node();
    currentTime = 0;
    audioWorklet = { addModule: () => import('../src/audio/worklet.ts') };
    get state(): string {
      return thread.state;
    }
    resume = async (): Promise<void> => void (thread.state = 'running');
    suspend = async (): Promise<void> => void (thread.state = 'suspended');
    createGain = node;
    createConvolver = node;
    createDynamicsCompressor = node;
    createAnalyser = node;
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
  });
  vi.stubGlobal('AudioWorkletNode', class {
    port: Port;
    connect = node;
    constructor() {
      const page: Port = { onmessage: null, postMessage: (data) => audio.onmessage?.({ data: structuredClone(data) }) };
      const audio: Port = { onmessage: null, postMessage: (data) => page.onmessage?.({ data: structuredClone(data) }) };
      this.port = page;
      waiting = audio;
      thread.processor = new ctor!();
    }
  });
}

const out = [new Float32Array(BLOCK), new Float32Array(BLOCK)];

export function frame(drive: Drive, dt = 1 / 60): DriveSnapshot {
  if (thread.state === 'running' && thread.processor) {
    for (thread.owed += dt * RATE; thread.owed >= BLOCK; thread.owed -= BLOCK) thread.processor.process([], [out]);
  }
  return drive.tick(Seconds(dt));
}
