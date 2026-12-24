// The engine over a hand-over between the audio thread and the main thread (Drive.handOver, takeOver): a visitor who
// mutes and unmutes a running engine hears and sees the same engine go on. The page's own Drive with the audio thread's
// own processor behind it (audio-thread.ts).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Drive } from '../src/audio/drive.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { engineById, ENGINES } from '../src/data/engines.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { sizeAbsorber } from '../src/engine/dyno-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { LoadCommand } from '../src/engine/load.ts';
import { lapTraceSpec } from '../src/vehicle/lap-trace-load.ts';
import { frame, standIns, thread } from './audio-thread.ts';
import type { CarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

let DriveClass: typeof Drive;
let ShellAudio: typeof import('../src/shell/audio-host.ts').ShellAudio;
beforeAll(async () => {
  standIns();
  DriveClass = (await import('../src/audio/drive.ts')).Drive;
  ShellAudio = (await import('../src/shell/audio-host.ts')).ShellAudio;
});
afterAll(() => vi.unstubAllGlobals());

type Shown = ReturnType<Drive['tick']>;
const run = (d: Drive, seconds: number, each?: (s: Shown) => void): Shown => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const s = frame(d);
    each?.(s);
  }
  return d.snapshot();
};
const vehicle = (cmd: Record<string, unknown>): LoadCommand => ({ kind: 'vehicle', ...cmd }) as unknown as LoadCommand;

describe('a car at full throttle over a mute and an unmute', () => {
  /** Third gear, flat out: 1.2 s on, then 1.2 s more, with a mute before the first and an unmute before the second. */
  async function pull(id: CarId, muted: boolean) {
    const b = driveOf(factoryBuild(id));
    const d = new DriveClass(b.engine);
    await d.ensureAudio();
    d.setTorqueMap(b.map);
    d.setLoad(b.spec);
    d.start();
    // Up to speed on the main thread's copy, which has no sound to work out.
    d.pause(true);
    run(d, 1.5);
    d.loadCommand(vehicle({ action: 'gear', gear: '3' }));
    d.setPedal(0.35);
    run(d, 7);
    d.pause(false);
    d.setPedal(1);
    const from = run(d, 1.5);
    const speeds = [from.vehicle!.speed];
    let boost = from.boost;
    let boostDrop = 0;
    let accel = Infinity;
    for (const pause of [true, false]) {
      if (muted) d.pause(pause);
      speeds.push(
        run(d, 1.2, (s) => {
          boostDrop = Math.max(boostDrop, boost - s.boost);
          boost = s.boost;
          accel = Math.min(accel, s.vehicle!.accel);
        }).vehicle!.speed,
      );
      expect(d.readingsSource).toBe(muted && pause ? 'local' : 'worklet');
    }
    return { from, speeds, boostDrop, accel, end: d.snapshot() };
  }

  it.each(['civic-type-r-fk8', 'bmw-m3-e30'] as const)('%s pulls on as if nothing had happened', async (id) => {
    const kept = await pull(id, false);
    const over = await pull(id, true);
    // The visitor's car is on boost where it has a turbo, and well below its rev limit, so nothing but the hand-over
    // could take the torque away.
    if (id !== 'bmw-m3-e30') expect(kept.from.boost).toBeGreaterThan(0.9);
    expect(kept.accel).toBeGreaterThan(1);
    // A shaft that is driven does not slow down by a fifth in a frame, and a car flat out does not brake.
    expect(over.boostDrop).toBeLessThan(0.05);
    expect(over.accel).toBeGreaterThan(0.6 * kept.accel);
    for (const k of [1, 2]) expect(Math.abs(over.speeds[k]! / kept.speeds[k]! - 1)).toBeLessThan(0.004);
  }, 120_000);
});

describe('the engine alone', () => {
  it('muted at high revs in a car and back on the table at idle, it stays at idle', async () => {
    const b = driveOf(factoryBuild('bmw-m3-e30'));
    const d = new DriveClass(b.engine);
    await d.ensureAudio();
    d.setTorqueMap(b.map);
    d.setLoad(b.spec);
    d.start();
    run(d, 2);
    d.setPedal(1);
    expect(run(d, 1.5).rpm).toBeGreaterThan(6000);
    d.pause(true);
    d.setPedal(0);
    const idle = run(d, 8).rpm;
    expect(idle).toBeLessThan(1000);
    // As the gearbox section leaves the car (setMode): the load off first, then the audio thread on again.
    d.setLoad(null);
    d.setTorqueMap(null);
    d.pause(false);
    let top = 0;
    run(d, 1, (s) => (top = Math.max(top, s.rpm)));
    expect(d.readingsSource).toBe('worklet');
    // The car coming off the crank stirs the idle a little, muted or not; the revs of the mute are far above.
    expect(top).toBeLessThan(1.25 * idle);
  }, 60_000);

  it('started while the page has it muted, the audio thread stays asleep and the engine runs without it', async () => {
    const d = new DriveClass(buildEngine(ENGINES[0]!));
    await d.ensureAudio();
    d.start();
    run(d, 1);
    d.setVolume(0.8, true);
    d.pause(true);
    d.stop();
    expect(run(d, 4).state).toBe('off');
    await d.ensureAudio();
    d.start();
    expect(run(d, 1.5).state).toBe('running');
    expect(thread.state).toBe('suspended');
    expect(d.readingsSource).toBe('local');
    d.pause(false);
    run(d, 0.2);
    expect(d.readingsSource).toBe('worklet');
  });
});

describe('what the page does between the last report and a mute', () => {
  const CATALOGUE = Object.entries(ENGINE_VARIANTS)
    .flatMap(([page, v]) => v.variants.map((x) => engineById(`${page}/${x.id}`)!))
    .concat(ENGINES);

  it('an engine silenced by a section without one stays silent on coming back', async () => {
    const audio = new ShellAudio();
    const d = audio.drive(buildEngine(ENGINES[0]!));
    await d.ensureAudio();
    d.start();
    d.setPedal(0.8);
    expect(run(d, 2).rpm).toBeGreaterThan(3000);
    audio.suspend();
    expect([d.snapshot().state, d.snapshot().rpm]).toEqual(['off', 0]);
    audio.release();
    // A browser takes a frame or more to wake its audio.
    thread.state = 'suspended';
    frame(d);
    thread.state = 'running';
    let top = 0;
    run(d, 0.5, (s) => (top = Math.max(top, s.rpm)));
    expect(d.readingsSource).toBe('worklet');
    expect(top).toBe(0);
  });

  it('another engine put on does not get the last one\'s resting cylinders', async () => {
    const rests = CATALOGUE.find((e) => e.vvt?.deactivation)!;
    const never = CATALOGUE.find((e) => e.vvt && !e.vvt.deactivation)!;
    const d = new DriveClass(buildEngine(rests));
    await d.ensureAudio();
    d.start();
    d.setPedal(0.2);
    expect(run(d, 6).valves!.active).toBeLessThan(1);
    d.setEngine(buildEngine(never));
    d.pause(true);
    expect(run(d, 0.5).valves).toMatchObject({ off: [], active: 1 });
    expect(d.readingsSource).toBe('local');
  }, 60_000);

  it('an engine just started starts', async () => {
    const d = new DriveClass(buildEngine(ENGINES[0]!));
    await d.ensureAudio();
    run(d, 0.2);
    expect(d.readingsSource).toBe('worklet');
    d.start();
    d.pause(true);
    expect(run(d, 1.5).state).toBe('running');
  });
});

describe('a load that holds the revs', () => {
  const engine = buildEngine(ENGINES.find((e) => e.aspiration === 'turbo')!);
  const map = catalogueTorqueMap(engine.spec);
  const loads = [
    { name: 'the dyno', spec: sizeAbsorber(map, 'eddy'), command: { kind: 'dyno', action: 'hold', rpm: 3000, throttle: null, keep: true }, rpm: 3000 },
    { name: 'the lap', spec: lapTraceSpec(map), command: { kind: 'lap-trace', action: 'follow', rpm: 4000, rate: 0, throttle: 0.9 }, rpm: 4000 },
  ] as const;
  const holding = (d: Drive, l: (typeof loads)[number]): void => {
    d.start();
    d.setTorqueMap(map);
    run(d, 1.5);
    d.setLoad(l.spec);
    d.loadCommand(l.command as unknown as LoadCommand);
    d.setPedal(0.6);
    expect(Math.abs(run(d, 6).rpm - l.rpm)).toBeLessThan(10);
  };

  it.each(loads)('$name: a frame of no time changes nothing', (l) => {
    const d = new DriveClass(engine);
    holding(d, l);
    const before = { ...d.snapshot() };
    expect(d.tick(Seconds(0))).toEqual(before);
    // The clock of a page may even go back between two frames.
    d.tick(Seconds(-0.01));
    const after = run(d, 1);
    expect(Math.abs(after.rpm - l.rpm)).toBeLessThan(10);
    expect(Number.isFinite(after.angle)).toBe(true);
  }, 60_000);

  it.each(loads)('$name goes on holding over a mute and an unmute', async (l) => {
    const d = new DriveClass(engine);
    await d.ensureAudio();
    holding(d, l);
    for (const muted of [true, false]) {
      d.pause(muted);
      const boost = d.snapshot().boost;
      let off = 0;
      let low = boost;
      run(d, 1.5, (s) => {
        off = Math.max(off, Math.abs(s.rpm - l.rpm));
        low = Math.min(low, s.boost);
      });
      expect(d.readingsSource).toBe(muted ? 'local' : 'worklet');
      expect(off).toBeLessThan(15);
      expect(boost - low).toBeLessThan(0.02);
    }
  }, 60_000);
});
