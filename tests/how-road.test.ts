// Steps 7 to 9 of «How a car works» on the road (src/ui/how/road.ts), in Node and without WebGL: what the card and the
// picture show is the record's (src/vehicle/road-record.ts), the hump drawn lies under the wheel when the record says
// so, a press waits for its run, and the road keeps the overview's budget beside the car.

import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Metres, mpsToKmh, Seconds } from '../src/shared/units.ts';
import { pathRoads } from '../src/suspension/road.ts';
import { newRoadMoment, roadDuration, RoadRecorder, sampleRoad, type RoadRecord } from '../src/vehicle/road-record.ts';
import { HUMP_AT, HUMP_HEIGHT, HUMP_LENGTH, stoppingDistance } from '../src/vehicle/route-runs.ts';
import { LIFT } from '../src/vehicle/lift.ts';
import { FL, RL, RR } from '../src/vehicle/wheel-bus.ts';
import { lockedAt, runOf, startDistance, stopOf, timeAt } from '../src/ui/how/road-readings.ts';
import type { RouteCar } from '../src/ui/how/road-job.ts';
import { roadControlsHtml, roadFigures, swingPath } from '../src/ui/how/road-controls.ts';
import { HUMP_FACTOR, newRoadChoice, newRoadReading, PEDAL, ROAD_READY_FROM, runKey, runsFor, type RoadStepId, type RunKey } from '../src/ui/how/road-steps.ts';
import { HOW_STEP_IDS, HOW_STEPS } from '../src/ui/how/steps.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
vi.stubGlobal('matchMedia', () => ({ matches: true }));

const { drawCalls, drawn } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS, ROAD_Y } = await import('../src/scene/car/road-look.ts');
const { ShellIdle } = await import('../src/shell/idle.ts');
const { SoundLevel } = await import('../src/shell/sound-level.ts');
const { drawnTriangles, PHONE_TRIANGLES } = await import('../src/scene/car/phone-room.ts');
const { HowRoad } = await import('../src/ui/how/road.ts');
const { RoadRuns } = await import('../src/ui/how/road-queue.ts');
const { routeCarSteps } = await import('../src/ui/how/road-job.ts');
const { HowLive } = await import('../src/ui/how/live.ts');
const { HowScene } = await import('../src/ui/how/scene.ts');

const idle = new ShellIdle();
const time = { mode: 'real', factor: 1, frozen: null, seconds: null as number | null, clock: (s: number | null) => void (time.seconds = s), open: (mode: string, factor = 1) => (Object.assign(time, { mode, factor }), true) };
const view = { mode: 'xray' as 'xray' | 'solid' | 'mechanism' };
const world = new THREE.Scene();
/** What the shaders are asked for of: what of the car is lit and drawn at that moment. */
const compiled: string[] = [];
const renderer = { domElement: { addEventListener: () => {} }, info: { programs: [] }, compile: (part: THREE.Object3D) => void (part === world && compiled.push(dressed())) };
const stage = new Proxy({ renderer, scene: world, shadows: true, extras: new THREE.Group() } as Record<string, unknown>, { get: (o, key: string) => o[key] ?? (() => {}) });
/** The site's sound, noted instead of heard. */
const heard: string[] = [];
/** The car's look, all a shader depends on: the parts drawn, which of them are glass and which lit; not the chalk, the road's own. */
const dressed = (): string => {
  const parts: string[] = [];
  scene.model.group.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && drawn(mesh) && mesh.renderOrder < 100) parts.push(`${mesh.userData.part ?? mesh.renderOrder} ${(mesh.material as THREE.Material).transparent}`);
  });
  return parts.join('\n');
};
const engineDrive = {
  wantsRunning: false,
  setEngine: () => {}, lock: () => {}, setPedal: () => {}, setTorqueMap: () => {}, setLoad: (spec: unknown) => void heard.push(spec ? 'load' : 'no load'),
  loadCommand: (c: { action: string }) => void (heard.at(-1) !== c.action && heard.push(c.action)),
  pause: (on: boolean) => void heard.push(on ? 'pause' : 'go on'),
  startWhenReady: (before: () => boolean) => void (before() && ((engineDrive.wantsRunning = true), heard.push('start'))),
};
const audio = { current: null, snapshot: null, drive: () => engineDrive, suspend: () => void ((engineDrive.wantsRunning = false), heard.push('off')), resume: () => {}, level: new SoundLevel() };
const scene = new HowScene({ stage, view, idle, time, audio } as unknown as ConstructorParameters<typeof HowScene>[0], new HowLive(audio.level));
world.add(scene.model.group);
scene.enter(false);
const choice = newRoadChoice();
// No worker in Node: the runs are worked out here, in the page's idle time.
const road = scene.bringRoad(HowRoad, choice, new RoadRuns(idle, routeCarSteps()));

const show = (id: RoadStepId): void => scene.show(HOW_STEPS.find((s) => s.id === id)!, 0);
/** Works out everything asked for. */
const work = (): void => {
  for (let i = 0; idle.pending && i < 100_000; i++) idle.run();
};
/** Plays on until the record's moment `t`, or to its end. */
const playTo = (t = Infinity): void => {
  for (let i = 0; i < 20_000 && road.playing && !road.playing.done && road.playing.t < t; i++) scene.frame(1 / 120);
};
const start = (id: RoadStepId, change: Partial<typeof choice> = {}): void => {
  Object.assign(choice, change);
  show(id);
  road.chosen();
  road.ready(id);
  work();
  road.press();
  expect(road.reading.state).toBe('playing');
};

beforeAll(() => {
  // The first press comes before anything is worked out.
  show('tyre');
  choice.gas = 'floored';
  road.press();
}, 60_000);

describe('a press', () => {
  it('before its run is worked out waits for it, and the run starts by itself', () => {
    expect(road.reading.state).toBe('waiting');
    expect(roadFigures(road.reading).note).not.toBe('');
    scene.frame(1 / 60);
    expect(road.playing).toBeNull();
    work();
    scene.frame(1 / 60);
    expect(road.reading.state).toBe('playing');
    expect(road.playing!.key).toBe('tyre:floored:dry');
  }, 60_000);

  it('takes the run of one pass, however it was cut into portions', () => {
    const whole = new RoadRecorder(road.runs.car!, runOf('tyre:floored:dry')).finish();
    expect(road.runs.get('tyre:floored:dry')!.data).toEqual(whole.data);
  }, 60_000);

  it('has every run of a step and of the next one ready by the time it can be made', () => {
    expect(HOW_STEP_IDS[ROAD_READY_FROM]).toBe('differential');
    for (const id of HOW_STEP_IDS.slice(ROAD_READY_FROM, -2)) {
      const next = HOW_STEP_IDS[HOW_STEP_IDS.indexOf(id) + 1]! as RoadStepId;
      expect(runsFor(id, choice), id).toContain(runKey(next, choice));
    }
    expect(runsFor('fuel', choice)).toEqual([]);
  });
});

it('makes the shaders of the steps beside the one read, and leaves the car dressed for that one', () => {
  const look = (id: (typeof HOW_STEP_IDS)[number]): string => {
    scene.show(HOW_STEPS.find((s) => s.id === id)!, 0);
    return dressed();
  };
  const [gears, tyre, differential] = [look('gears'), look('tyre'), look('differential')];
  compiled.length = 0;
  for (let i = 0; i < 60; i++) scene.frame(1 / 30);
  // The camera has landed by then, and nothing more is asked for however long the step is read.
  for (let i = 0; i < 60; i++) {
    idle.run();
    scene.frame(1 / 30);
  }
  expect(compiled).toEqual([tyre, gears]);
  expect(dressed()).toBe(differential);
  look('gears');
  look('differential');
  for (let i = 0; i < 120; i++) scene.frame(1 / 30);
  work();
  expect(compiled).toHaveLength(2);
}, 60_000);

describe('what the card shows', () => {
  it('is the car’s speed and the wheel’s of the moment shown', () => {
    for (const surface of ['dry', 'snow'] as const) {
      start('tyre', { gas: 'floored', surface });
      playTo(2);
      const { record, t } = road.playing!;
      const m = sampleRoad(record, t, newRoadMoment(record));
      expect(road.reading.car).toBe(mpsToKmh(m.speed));
      const rims = (m.omega[RL]! * record.radius[RL]! + m.omega[RR]! * record.radius[RR]!) / 2;
      expect(road.reading.wheel).toBeCloseTo(rims * 3.6, 9);
      // Floored, the wheel spins on both; the car gets far less of it on snow.
      expect(road.reading.wheel).toBeGreaterThan(2 * road.reading.car);
    }
    start('tyre', { gas: 'gentle', surface: 'dry' });
    playTo(3);
    expect(Math.abs(road.reading.wheel - road.reading.car)).toBeLessThan(1);
  }, 60_000);

  it('is the record’s stop, with the one before beside it, and says when the wheels stand', () => {
    start('brakes', { pedal: 0.3, surface: 'dry' });
    playTo();
    const rolling = stoppingDistance(road.runs.get('brakes:30:dry')!)!;
    expect(road.reading.stop).toMatchObject({ metres: rolling, locked: false, pedal: 0.3 });
    expect(road.reading.braked).toBe(rolling);
    expect(roadFigures(road.reading).note).toBe('');

    start('brakes', { pedal: 1 });
    let slid = 0;
    while (!road.playing!.done) {
      scene.frame(1 / 120);
      const { record, m, t } = road.playing!;
      if (lockedAt(record, m)) slid++;
      // Never more on the way than at the end of it.
      if (road.reading.braked !== null) expect(road.reading.braked, `${t}`).toBeLessThanOrEqual(stoppingDistance(record)! + 1e-9);
    }
    const locked = stoppingDistance(road.runs.get('brakes:100:dry')!)!;
    expect(slid).toBeGreaterThan(100);
    expect(road.reading.stop).toMatchObject({ metres: locked, locked: true });
    expect(road.reading.previous).toMatchObject({ metres: rolling, pedal: 0.3 });
    const shown = roadFigures(road.reading);
    expect(shown.metres).toBe(`${locked.toFixed(1).replace('.', ',')} м`);
    expect(shown.before).toContain(rolling.toFixed(1).replace('.', ','));
    expect(shown.note).toContain('ABS');
    // Where the wheels stand the heat does not go to the disc.
    expect(stopOf(road.runs.get('brakes:100:dry')!).heatJ).toBeLessThan(0.2 * stopOf(road.runs.get('brakes:30:dry')!).heatJ);

    start('brakes', { surface: 'snow' });
    playTo();
    // The card's words: about three times longer on snow.
    expect(road.reading.stop!.metres / locked).toBeGreaterThan(2.8);
    expect(road.reading.stop!.metres / locked).toBeLessThan(3.6);
  }, 120_000);

  it('shows about three times the way on snow with the pedal the step opens on, and none more under a light foot', () => {
    const metres = (pedal: number, surface: 'dry' | 'snow'): number => {
      const s = stopOf(new RoadRecorder(road.runs.car!, runOf(runKey('brakes', { ...newRoadChoice(), pedal, surface }))).finish());
      expect(s.metres).not.toBeNull();
      if (surface === 'dry') expect(s.locked).toBe(false);
      return s.metres!;
    };
    const { pedal } = newRoadChoice();
    expect(Math.round(metres(pedal, 'snow') / metres(pedal, 'dry'))).toBe(3);
    // The words of «About the route» on a light pedal.
    expect(metres(PEDAL.min, 'snow') / metres(PEDAL.min, 'dry')).toBeCloseTo(1, 2);
  }, 60_000);

  it('stops from the lightest pedal the slider has too', () => {
    const record = new RoadRecorder(road.runs.car!, runOf('brakes:10:snow')).finish();
    expect(stoppingDistance(record)).not.toBeNull();
  }, 60_000);

  it('has the controls of each step, and no figure before a run', () => {
    expect(roadControlsHtml('tyre', choice, false)).toMatch(/data-road-press="gentle"[\s\S]*data-road-press="floored"[\s\S]*data-road="surface"/);
    expect(roadControlsHtml('spring', choice, false)).toMatch(/data-road-press[\s\S]*data-road="dampers"/);
    expect(roadControlsHtml('brakes', choice, false)).toMatch(/type="range"[\s\S]*data-road-press[\s\S]*data-road="metres"/);
    expect(roadFigures(newRoadReading('brakes')).metres).toBe('— м');
  });
});

describe('the hump', () => {
  it('is ahead of the wheels before the start and under the front wheel at the moment the record has it there', () => {
    start('spring', { dampers: true });
    const { record, from } = road.playing!;
    const { hump, pose } = road.road;
    const box = (): THREE.Box3 => {
      world.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(hump!);
    };
    // The front axle stands at the scene's zero, and the run is played from a metre before the hump.
    expect(box().min.z).toBeGreaterThan(8);
    expect(box().min.z).toBeLessThan(11);
    expect(timeAt(record, startDistance(runOf('spring:on'), pose.frontAxle))).toBe(from);

    const crest = Metres(HUMP_AT + HUMP_LENGTH / 2 - record.axleX[0]);
    playTo(timeAt(record, crest));
    const { m } = road.playing!;
    const at = box();
    expect(Math.abs((at.min.z + at.max.z) / 2 - pose.patches[FL]!.z)).toBeLessThan(0.8);
    expect(at.max.y - ROAD_Y).toBeCloseTo(HUMP_HEIGHT * 10, 2);
    // It is the very road the record's wheel is on: the hub rose with it, less what the tyre gave.
    const hub = pose.rise(record, m, FL) / 10 + m.travel[FL]!;
    expect(hub).toBeGreaterThan(0.6 * HUMP_HEIGHT);
    expect(hub).toBeLessThan(1.4 * HUMP_HEIGHT);
    expect(pathRoads(runOf('spring:on').paths!).left!.heightAt(crest + record.axleX[0])).toBeCloseTo(HUMP_HEIGHT, 9);
  }, 60_000);

  it('leaves the body swinging without the damper, which the picture has taken out', () => {
    const swing = (record: RoadRecord): number => {
      const m = newRoadMoment(record);
      let low = Infinity;
      let high = -Infinity;
      for (let t = 3; t < roadDuration(record); t += 0.01) {
        const { heave } = sampleRoad(record, Seconds(t), m);
        low = Math.min(low, heave);
        high = Math.max(high, heave);
      }
      return high - low;
    };
    expect(swing(road.runs.get('spring:off')!)).toBeGreaterThan(10 * swing(road.runs.get('spring:on')!));
    // The card draws the same swinging over the whole run, on one scale for both: calm by its end, or still going.
    const drawnEnd = (dampers: boolean): number => {
      start('spring', { dampers });
      const { body, wheel } = road.reading.swing!;
      expect([body[0], wheel[0]]).toEqual([0, 0]);
      // The hump lifted the wheel by about its own height.
      expect(Math.max(...wheel)).toBeGreaterThan(0.6 * HUMP_HEIGHT);
      const end = body.slice(-body.length / 3);
      return Math.max(...end) - Math.min(...end);
    };
    expect(drawnEnd(true)).toBeLessThan(0.002);
    expect(drawnEnd(false)).toBeGreaterThan(0.02);
    // The picture has room for all of both ways.
    const [, top, , height] = /viewBox="([^"]+)"/.exec(roadControlsHtml('spring', choice, false))![1]!.split(' ').map(Number);
    const { body, wheel } = road.reading.swing!;
    for (const way of [body, wheel]) {
      const ys = swingPath(way).slice(1).split('L').map((point) => Number(point.split(' ')[1]));
      expect(Math.min(...ys)).toBeGreaterThan(top!);
      expect(Math.max(...ys)).toBeLessThan(top! + height!);
    }
    expect(road.reading.played).toBe(0);
    playTo();
    expect(road.reading.played).toBeGreaterThan(0.99);
    start('brakes');
    expect(road.reading.swing).toBeNull();
    const rods = (): boolean[] => {
      const found: boolean[] = [];
      scene.model.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData.part === 'susp.front.damper-rod') found.push(drawn(o));
      });
      return found;
    };
    expect(rods()).toEqual([true, true]);
    start('spring', { dampers: false });
    expect(rods()).toEqual([false, false]);
    show('brakes');
    expect(rods()).toEqual([true, true]);
  }, 60_000);

  it('is shown slowly and the swinging after it in real time, unless the visitor has a speed of their own', () => {
    const onHump = Seconds(0.9);
    const afterIt = Seconds(1.3);
    time.open('slowdown', HUMP_FACTOR);
    start('spring', { dampers: false });
    playTo(onHump);
    expect(road.playing!.t).toBeLessThan(road.playing!.past!);
    expect(time.mode).toBe('slowdown');
    playTo(afterIt);
    expect(time.mode).toBe('real');
    // The whole swinging is over in as many seconds as the record has it.
    const from = road.playing!.t;
    let seconds = 0;
    for (; !road.playing!.done; seconds += 1 / 60) scene.frame(1 / 60);
    expect(seconds).toBeLessThan(1.5 * (roadDuration(road.playing!.record) - from));
    // Another press shows the hump slowly again; a speed chosen by hand after it stays.
    road.press();
    expect([time.mode, time.factor]).toEqual(['slowdown', HUMP_FACTOR]);
    playTo(afterIt);
    expect(time.mode).toBe('real');
    time.open('slowdown', HUMP_FACTOR);
    playTo(Seconds(1.6));
    road.press();
    playTo(afterIt);
    expect(time.mode).toBe('slowdown');
    // As one chosen before it does.
    show('brakes');
    time.open('slowdown', 1 / 2);
    start('spring');
    playTo(afterIt);
    expect(time.factor).toBe(1 / 2);
    time.open('real');
  }, 60_000);
});

describe('the car', () => {
  it('turns its wheels, leans and glows by the record, and stands level off the road', () => {
    start('brakes', { pedal: 0.5, surface: 'dry' });
    playTo(1.5);
    const { record, m } = road.playing!;
    expect(m.speed).toBeGreaterThan(1);
    // Braking, the nose goes down: the front of the body is under its place at rest, and the back over it,
    // though less: the rear brakes, a third of the whole, pull their end of the body down through the arms.
    expect(road.road.pose.rise(record, m, FL)).toBeLessThan(-0.05);
    expect(road.road.pose.rise(record, m, RL)).toBeGreaterThan(0.03);
    expect(scene.model.group.rotation.x).toBeGreaterThan(0.005);
    scene.show(HOW_STEPS.at(-1)!, 0);
    expect(scene.model.group.rotation.x).toBe(0);
    // The last step has the car up on the lift (how-whole.test.ts), and nowhere else than over its place.
    const { position } = scene.model.group;
    expect([position.x, position.z]).toEqual([0, 0]);
    expect(position.y).toBeCloseTo(LIFT.heightM * 10, 9);
    expect(road.road.group.parent).toBeNull();
    expect(world.getObjectByName('road')).toBeUndefined();
    expect(time.seconds).toBeNull();
  }, 60_000);

  it('has as long an arrow back on the road as ahead on the car, by the force of the wheel', () => {
    start('tyre', { gas: 'floored', surface: 'dry' });
    playTo(3);
    const dry = road.road.arrows!.lengths[0]!;
    expect(dry).toBeGreaterThan(2);
    start('tyre', { surface: 'snow' });
    playTo(3);
    expect(road.road.arrows!.lengths[0]!).toBeLessThan(0.5 * dry);
    expect(road.road.arrows!.lengths[0]!).toBeGreaterThan(0.5);
  }, 60_000);
});

describe('the way from the lift', () => {
  it('lets the car down first, and only then plays the run asked for meanwhile', () => {
    start('tyre', { gas: 'floored', surface: 'dry' });
    scene.show(HOW_STEPS.find((s) => s.id === 'differential')!, 0);
    const { position } = scene.model.group;
    expect(position.y).toBeCloseTo(10 * LIFT.heightM, 9);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    try {
      show('tyre');
      road.press();
      let last = 10 * LIFT.heightM;
      for (let i = 0; i < 20; i++) {
        scene.frame(1 / 60);
        expect(position.y).toBeLessThan(last);
        expect(road.playing!.t).toBe(road.playing!.from);
        last = position.y;
      }
      for (let i = 0; i < 100; i++) scene.frame(1 / 60);
      expect(road.playing!.t).toBeGreaterThan(road.playing!.from);
      expect(Math.abs(position.y)).toBeLessThan(0.5);
    } finally {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
    }
  }, 60_000);
});

describe('the engine heard', () => {
  it('waits for the road when it is asked for off it, and follows the run in real time only', () => {
    scene.show(HOW_STEPS[0]!, 0);
    heard.length = 0;
    road.setSound(true);
    scene.frame(1 / 60);
    expect(heard).toEqual([]);

    start('tyre', { gas: 'floored', surface: 'dry' });
    scene.frame(1 / 60);
    expect(heard).toEqual(['start', 'load', 'follow']);
    time.mode = 'slowdown';
    scene.frame(1 / 60);
    expect(heard.at(-1)).toBe('pause');
    time.mode = 'real';
    scene.frame(1 / 60);
    expect(heard).toContain('go on');

    scene.show(HOW_STEPS[0]!, 0);
    expect(heard.slice(-2)).toEqual(['no load', 'off']);
    road.setSound(false);
  }, 60_000);
});

describe('the budget', () => {
  const shown = (): { calls: number; casters: number; meshes: number; triangles: number } => {
    const n = { calls: drawCalls(world), casters: 0, meshes: 0, triangles: drawnTriangles(world) };
    world.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !drawn(mesh)) return;
      n.meshes++;
      if (mesh.castShadow) n.casters++;
    });
    return n;
  };

  it.each(['tyre', 'spring', 'brakes'] as const)('of step %s holds on a desktop and on a phone in every view, the road drawn', (id) => {
    for (const phone of [false, true]) {
      stage.shadows = !phone;
      scene.layout(phone, phone);
      for (const mode of ['mechanism', 'solid', 'xray'] as const) {
        view.mode = mode;
        scene.setView(mode);
        start(id, { dampers: true, surface: 'dry', pedal: 0.3 });
        playTo(road.playing!.from + 1);
        const what = `${id} ${mode} ${phone ? 'phone' : 'desktop'}`;
        const n = shown();
        expect(world.getObjectByName('road')!.parent!.visible, what).toBe(true);
        if (phone) {
          expect(n.calls, what).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
          expect(n.triangles, what).toBeLessThanOrEqual(PHONE_TRIANGLES);
        } else {
          expect(n.meshes, what).toBeLessThanOrEqual(450);
          expect(n.calls + n.casters, what).toBeLessThanOrEqual(600);
        }
      }
    }
  }, 120_000);
});

it('runs on the route’s own car', () => {
  expect(road.runs.car!.engine.spec.id).toBe(scene.model.engine.spec.id);
  expect(road.runs.car!.box.members).toEqual(scene.model.gearboxModel.box.members);
});

describe('the runs in a worker', () => {
  /** The worker itself, its messages copied as a browser copies them. */
  const ask = async (messages: Array<{ run: RunKey | null }>): Promise<Array<{ data?: unknown; error?: string }>> => {
    const answers: Array<{ data?: unknown; error?: string }> = [];
    const scope = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage: (answer: object) => void answers.push(structuredClone(answer)) };
    vi.stubGlobal('self', scope);
    await import('../src/ui/how/road-worker.ts');
    messages.forEach((m, id) => scope.onmessage!({ data: structuredClone({ id, ...m }) }));
    return answers;
  };

  it('are the runs worked out here, and its car turns the picture the same', async () => {
    const [car, run] = await ask([{ run: null }, { run: 'tyre:gentle:dry' }]);
    expect(car!.error ?? run!.error).toBeUndefined();
    start('tyre', { gas: 'gentle', surface: 'dry' });
    expect((run!.data as RoadRecord).data).toEqual(road.runs.get('tyre:gentle:dry')!.data);
    const { spec, box } = car!.data as RouteCar;
    expect(spec.drivetrain).toEqual(road.runs.car!.spec.drivetrain);
    expect(box.members).toEqual(road.runs.car!.box.members);
  }, 60_000);

  const record = { samples: 1 } as RoadRecord;
  const settled = () => new Promise((done) => setTimeout(done, 0));

  it('come one after another, the one the visitor waits for next', async () => {
    const asked: string[] = [];
    let answer: (r: RoadRecord) => void = () => {};
    const runs = new RoadRuns(new ShellIdle(), async () => routeCarSteps(), {
      car: async () => road.runs.car!,
      record: (key) => (asked.push(key), new Promise((done) => (answer = done))),
    });
    runs.want(['tyre:gentle:dry', 'tyre:floored:dry']);
    await settled();
    runs.want(['tyre:gentle:dry', 'tyre:floored:dry'], 'tyre:floored:snow');
    answer(record);
    await settled();
    expect(asked).toEqual(['tyre:gentle:dry', 'tyre:floored:snow']);
    expect(runs.get('tyre:gentle:dry')).toBe(record);
    // The page left: the run on its way is kept and no other is asked for.
    runs.want([]);
    answer(record);
    await settled();
    expect(asked).toHaveLength(2);
    runs.want(['tyre:floored:dry']);
    await settled();
    expect(asked.at(-1)).toBe('tyre:floored:dry');
  });

  it('are worked out on the page where no worker can run', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const own = new ShellIdle();
    const refuse = () => Promise.reject(new Error('no worker'));
    const runs = new RoadRuns(own, async () => routeCarSteps(), { car: refuse, record: refuse });
    runs.want(['tyre:gentle:dry']);
    await settled();
    expect(own.pending).toBe(1);
    const broken = new RoadRuns(own, refuse, { car: refuse, record: refuse });
    broken.want(['tyre:gentle:dry']);
    await settled();
    expect(broken.failed).toBe(true);
    said.mockRestore();
  });
});
