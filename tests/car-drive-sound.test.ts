// The WRX STI's drive with its sound on and off (stage V3b): the page's own Drive with the audio thread's own processor
// behind it, both in Node, the AudioContext a stand-in that only starts and stops the processor. The driver starts the
// engine, pulls away through the gears up to third, mutes and unmutes on the move, and brakes to a stop.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Drive } from '../src/audio/drive.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { centreCommand } from '../src/drivetrain/control/centre-level.ts';
import type { VehicleFrame } from '../src/vehicle/vehicle-frame.ts';

const STI = 'subaru-wrx-sti-va';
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
const thread: { processor: Processor | null; owed: number; state: string } = { processor: null, owed: 0, state: 'suspended' };

/** An audio node of the graph after the engine: every property and method there is, none of which does anything here. */
const node = (): unknown => new Proxy(() => undefined, { get: (_t, key) => (key === 'then' ? undefined : node()), apply: () => node(), set: () => true });

function standIns(): void {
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
const drive = driveOf(factoryBuild(STI));
let sound: Drive;

/** The page's frames for `seconds`, the audio thread rendering its blocks in between while it runs. */
function run(seconds: number, each?: (v: VehicleFrame) => void): VehicleFrame {
  const dt = 1 / 60;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    if (thread.state === 'running' && thread.processor) {
      for (thread.owed += dt * RATE; thread.owed >= BLOCK; thread.owed -= BLOCK) thread.processor.process([], [out]);
    }
    const v = sound.tick(dt).vehicle!;
    each?.(v);
  }
  return sound.snapshot().vehicle!;
}
const send = (cmd: Record<string, unknown>): void => sound.loadCommand({ kind: 'vehicle', ...cmd } as unknown as Parameters<Drive['loadCommand']>[0]);

beforeAll(async () => {
  standIns();
  const { Drive } = await import('../src/audio/drive.ts');
  sound = new Drive(drive.engine);
  sound.setTorqueMap(drive.map);
  sound.setLoad(drive.spec);
});
afterAll(() => vi.unstubAllGlobals());

describe('the WRX STI on the road with its sound', () => {
  it('starts, pulls away through the gears to third, keeps its state over a mute and an unmute, and brakes to a stop', async () => {
    expect(await sound.ensureAudio()).toBe(true);
    sound.start();
    run(2.5);
    expect(sound.snapshot().state).toBe('running');
    expect(sound.readingsSource).toBe('worklet');
    const centre = centreCommand(centreLevelsOf(STI)!, 3);
    send({ action: 'centreClutch', level: centre.clutch });
    let last = 0;
    for (const gear of ['1', '2', '3']) {
      sound.setPedal(0);
      send({ action: 'gear', gear });
      run(0.6);
      sound.setPedal(0.5);
      const v = run(gear === '1' ? 2.5 : 1.8);
      expect(v.gear, gear).toBe(gear);
      expect(v.speed).toBeGreaterThan(last + 1);
      last = v.speed;
    }

    // Muted: the main-thread copy goes on from the audio thread's last report, then the audio thread from the copy's.
    for (const muted of [true, false]) {
      const before = { ...sound.snapshot().vehicle! };
      const rpm = sound.snapshot().rpm;
      sound.pause(muted);
      let jump = 0;
      let speed = before.speed;
      const after = run(0.5, (v) => {
        jump = Math.max(jump, Math.abs(v.speed - speed));
        speed = v.speed;
      });
      expect(sound.readingsSource).toBe(muted ? 'local' : 'worklet');
      // 0.5 m/s in a frame would be 30 m/s²: the car never leaps, nor stops and starts again.
      expect(jump).toBeLessThan(0.5);
      expect(after.speed).toBeGreaterThan(before.speed - 0.5);
      expect(after.gear).toBe('3');
      expect(after.time - before.time).toBeGreaterThan(0.4);
      expect(after.driveline!.clutchLevel).toBe(centre.clutch);
      expect(sound.snapshot().state).toBe('running');
      expect(sound.snapshot().rpm).toBeGreaterThan(rpm - 200);
    }

    // A level and a gear asked for between the audio thread's last report and the mute are not lost with the thread.
    const top = centreCommand(centreLevelsOf(STI)!, 5);
    send({ action: 'centreClutch', level: top.clutch });
    send({ action: 'gear', gear: '4' });
    sound.pause(true);
    expect(run(1).driveline!.clutchLevel).toBe(top.clutch);
    sound.pause(false);
    const kept = run(0.5);
    expect(sound.readingsSource).toBe('worklet');
    expect([kept.driveline!.clutchLevel, kept.gear]).toEqual([top.clutch, '4']);

    sound.setPedal(0);
    send({ action: 'brake', value: 0.8 });
    expect(Math.abs(run(6).speed)).toBeLessThan(0.1);
    // The auto clutch keeps the engine alive.
    expect(sound.snapshot().state).toBe('running');
  }, 120_000);

  it('silenced for another page and put on the crank again, is a new car: at rest, in neutral, its engine off', () => {
    send({ action: 'brake', value: 0 });
    send({ action: 'gear', gear: '1' });
    run(0.6);
    sound.setPedal(0.5);
    expect(run(2).speed).toBeGreaterThan(1);
    // As ShellAudio.suspend does it, and then the next page as it resumes the sound and brings its own car.
    sound.setLoad(null);
    sound.setPedal(0);
    sound.stop();
    sound.halt();
    sound.pause(true);
    sound.pause(false);
    sound.setLoad(drive.spec);
    // The browser wakes the audio some frames after it is asked to.
    thread.state = 'suspended';
    run(0.1);
    thread.state = 'running';
    const seen = { fastest: 0, gears: new Set<string>(), rpm: 0 };
    run(0.5, (v) => {
      if (!v) return;
      seen.fastest = Math.max(seen.fastest, Math.abs(v.speed));
      seen.gears.add(v.gear);
      seen.rpm = Math.max(seen.rpm, sound.snapshot().rpm);
    });
    expect(sound.readingsSource).toBe('worklet');
    expect(seen.fastest).toBeLessThan(0.01);
    expect([...seen.gears]).toEqual(['N']);
    expect(seen.rpm).toBe(0);
    expect(sound.snapshot().state).toBe('off');
  }, 120_000);
});
