// The one Drive's pause (src/audio/drive.ts) against a sound that is still on its way: a page that wants silence before
// the audio thread has come keeps it once it is there. The browser's audio is a stand-in that only notes its state.

import { expect, it, vi } from 'vitest';
import { ENGINES } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';

const param = () => ({ value: 0 });
const node = (): Record<string, unknown> => {
  const n: Record<string, unknown> = { gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), port: { postMessage: () => {} } };
  n.connect = (to: unknown) => to;
  return n;
};

class FakeContext {
  static last: FakeContext;
  state = 'suspended';
  sampleRate = 48_000;
  destination = node();
  audioWorklet = { addModule: () => Promise.resolve() };
  constructor() {
    FakeContext.last = this;
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
  createGain = node;
  createConvolver = node;
  createDynamicsCompressor = node;
  createAnalyser = node;
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
}

vi.stubGlobal('document', { hidden: false, addEventListener: () => {} });
vi.stubGlobal('AudioContext', FakeContext);
vi.stubGlobal('AudioWorkletNode', function () {
  return node();
});

const { Drive } = await import('../src/audio/drive.ts');

it.each([true, false])('paused (%s) while the sound is starting, the audio thread is as asked once it is there', async (paused) => {
  const drive = new Drive(buildEngine(ENGINES[0]!));
  const ready = drive.ensureAudio();
  drive.pause(paused);
  expect(await ready).toBe(true);
  expect(FakeContext.last.state).toBe(paused ? 'suspended' : 'running');
  drive.pause(false);
  expect(FakeContext.last.state).toBe('running');
});
