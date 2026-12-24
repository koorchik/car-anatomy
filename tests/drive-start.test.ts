// A start that waits for the sound (Drive.startWhenReady, src/audio/drive.ts): the first press downloads the audio
// thread's code, and on a slow network the visitor has time to press again or to leave the page before it comes. Neither
// may leave an engine running that nobody asked for. The browser's audio is a stand-in whose module comes when told.

import { globSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGINES } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';

const param = () => ({ value: 0, setTargetAtTime: () => {} });
const node = (): Record<string, unknown> => {
  const n: Record<string, unknown> = { gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), port: { postMessage: () => {} } };
  n.connect = (to: unknown) => to;
  return n;
};

/** The download of the audio thread's code comes to its end. */
let arrive: () => void;
/** The visitor has touched the page: before that a browser keeps the context waiting, however it is asked. */
let touched = true;
const held: Array<() => void> = [];
const listeners = new Map<string, Set<() => void>>();
/** Any press, on the pedal or beside it. */
const touch = (): void => {
  touched = true;
  for (const heard of [...(listeners.get('keydown') ?? [])]) heard();
};

class SlowContext {
  state = 'suspended';
  sampleRate = 48_000;
  destination = node();
  audioWorklet = { addModule: () => new Promise<void>((done) => (arrive = done)) };
  resume(): Promise<void> {
    return new Promise((done) => {
      held.push(() => {
        this.state = 'running';
        done();
      });
      if (touched) for (const go of held.splice(0)) go();
    });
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

vi.stubGlobal('document', {
  hidden: false,
  addEventListener: (type: string, hear: () => void, options?: { signal?: AbortSignal }) => {
    const all = listeners.get(type) ?? new Set();
    listeners.set(type, all.add(hear));
    options?.signal?.addEventListener('abort', () => all.delete(hear));
  },
});
vi.stubGlobal('AudioContext', SlowContext);
vi.stubGlobal('AudioWorkletNode', function () {
  return node();
});

const { ShellAudio } = await import('../src/shell/audio-host.ts');

const engine = buildEngine(ENGINES[0]!);
let audio: InstanceType<typeof ShellAudio>;
const drive = () => audio.drive(engine);
/** Half a second of the page's frames: a started engine cranks or runs by then. */
const wait = (): void => {
  for (let i = 0; i < 30; i++) audio.tick(1 / 60, false);
};

beforeEach(() => {
  touched = true;
  held.length = 0;
  listeners.clear();
  audio = new ShellAudio();
});

describe('a start that waits for the sound', () => {
  it('starts the engine when the sound comes, and not before', async () => {
    const started = drive().startWhenReady();
    wait();
    expect(drive().startPending).toBe(true);
    expect(drive().snapshot().state).toBe('off');
    arrive();
    expect(await started).toBe(true);
    expect(drive().startPending).toBe(false);
    expect(drive().wantsRunning).toBe(true);
    wait();
    expect(['cranking', 'running']).toContain(drive().snapshot().state);
  });

  // Every section stops the engine as it leaves, and the shell releases or suspends the sound after it.
  it.each([
    ['the button is pressed again, or a page of the same section takes over', () => drive().stop()],
    ['another section comes', () => audio.release()],
    ['a section without an engine comes', () => audio.suspend()],
  ])('is taken back when %s', async (_, leave) => {
    const started = drive().startWhenReady();
    leave();
    expect(drive().startPending).toBe(false);
    arrive();
    expect(await started).toBe(false);
    wait();
    expect(drive().wantsRunning).toBe(false);
    expect(drive().snapshot().state).toBe('off');
  });

  it('taken back and asked for again starts once, for the last who asked', async () => {
    const first = drive().startWhenReady(() => expect.unreachable('the page that was left'));
    drive().stop();
    const asked = vi.fn();
    const second = drive().startWhenReady(asked);
    const joined = drive().startWhenReady(() => expect.unreachable('it joins the start that waits'));
    arrive();
    expect(await Promise.all([first, second, joined])).toEqual([false, true, true]);
    expect(asked).toHaveBeenCalledOnce();
    expect(drive().wantsRunning).toBe(true);
  });

  // A demonstration opened by its address asks for the engine before any press: the pedal finds a start already waiting.
  it('comes with the first press, whatever it is for, when the page asked before any', async () => {
    touched = false;
    const started = drive().startWhenReady();
    arrive();
    await new Promise((done) => setTimeout(done));
    expect(drive().startPending).toBe(true);
    expect(drive().wantsRunning).toBe(false);
    touch();
    expect(await started).toBe(true);
    expect(drive().wantsRunning).toBe(true);
    // Nothing listens on once the sound is there.
    expect(listeners.get('keydown')!.size).toBe(0);
  });

  it('is refused by its page when the engine cannot turn by then', async () => {
    const started = drive().startWhenReady(() => false);
    arrive();
    expect(await started).toBe(false);
    expect(drive().startPending).toBe(false);
    expect(drive().wantsRunning).toBe(false);
  });
});

it('no page waits for the sound by itself: a start after ensureAudio() would miss that the page was left', () => {
  const own = globSync('src/ui/**/*.ts').filter((file) => /\bensureAudio\(/.test(readFileSync(file, 'utf8')));
  // The sound buttons of the lap and of «How a car works» open the sound inside the click and start nothing; the
  // hybrid's control starts its engine.
  expect(own.sort()).toEqual(['src/ui/car/lap-mode.ts', 'src/ui/gearboxes/power-split/section.ts', 'src/ui/how/scene.ts']);
});
