// The scene 'ABS' and the event 'Flat out' of the brakes' pages (stage B5d): what is drawn is the record, the car without
// the electronics is the same stop with them off, every control asks for another stop, and a phone can draw it.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { newBalanceState } from '../src/brakes/balance.ts';
import { VALVE } from '../src/brakes/control.ts';
import { brakeTyresOf } from '../src/brakes/grip.ts';
import { panicStory } from '../src/brakes/runs/panic.ts';
import { sampleStop, newStopMoment, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS } from '../src/data/brake-links.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { stopRunOf, type StopRequest } from '../src/data/brake-stops.ts';
import { wheelSizeOf } from '../src/data/brake-wheels.ts';
import { BRAKE_PAGES, brakePage, scenesOfPage, type PageBalance } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { Kmh, M } from '../src/brakes/units.ts';
import { SURFACE_IDS } from '../src/vehicle/surface.ts';
import { AbsCornerModel, type AbsFrame } from '../src/scene/brakes/abs-corner.ts';
import { BalanceModel } from '../src/scene/brakes/balance-model.ts';
import { SkidTrails } from '../src/scene/brakes/skid-trails.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { AbsPlayback, joules, slipCurve } from '../src/ui/brakes/abs-playback.ts';
import { absFactory, absFromQuery, absQuery, absRequests, absShown, absStop, clampAbs, kmhMax, type AbsSetup } from '../src/ui/brakes/abs-setup.ts';
import { aboveCurve, askedByLock, firstLock, flatCard, FlatOut } from '../src/ui/brakes/flat-out.ts';
import { FLAT_FACTORY, flatB, flatFromQuery, flatKmh, flatRequest, type FlatSetup } from '../src/ui/brakes/flat-setup.ts';
import { editPage, factorySetup, pageShare, setupQuery, splitOf, withPageShare, type BrakeSetup } from '../src/ui/brakes/setup.ts';
import { brakesB, editOnPage } from '../src/ui/brakes/page-brakes.ts';
import { compareText } from '../src/ui/brakes/abs-words.ts';
import { ownTyre, requestOf, type Lane } from '../src/ui/brakes/stop/comparison.ts';
import { StopClock } from '../src/ui/brakes/stop-clock.ts';
import { PeakSlip } from '../src/drive-layout/overlay-frame.ts';
import type { BodyCarId } from '../src/data/ids.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const E30 = 'bmw-m3-e30';
const made = new Map<string, StopRecord>();
const run = (r: StopRequest): StopRecord => {
  const key = JSON.stringify(r);
  if (!made.has(key)) made.set(key, absShown(stopRunOf(r).finish()));
  return made.get(key)!;
};
const own = absFactory(E30, carBodyById(E30)!.tyre!.id);
const record = run(absRequests(own).withAbs);
const [tyre] = brakeTyresOf(carBodyById(E30)!, own.tyre);
const SIZE = { freeRadiusM: 0.31, widthM: 0.205 };
const cell = (r: StopRecord, i: number, at: number): number => r.data[i * STOP_STRIDE + at]!;

describe('the wheel in close-up', () => {
  it('is the record at every sample', () => {
    const play = new AbsPlayback(record);
    const out = {} as AbsFrame;
    for (let i = 0; i < record.samples - 1; i += 7) {
      const t = i * record.sampleS;
      play.at(t);
      const f = play.frame(t, 1, tyre, 1, SIZE, out);
      expect(f.spin).toBeCloseTo(cell(record, i, stopWheelAt('angle', 1)), 2);
      expect(f.distanceM).toBeCloseTo(cell(record, i, stopCarAt('x')), 3);
      expect(f.pressure / 1e5).toBeCloseTo(cell(record, i, stopWheelAt('pressure', 1)) / 1e5, 2);
      expect(f.forceN).toBeCloseTo(Math.max(0, -cell(record, i, stopWheelAt('fx', 1))), 0);
      // No force beyond what the tyre could give, but for the sample's rounding.
      expect(f.forceN).toBeLessThanOrEqual(1.02 * f.limitN + 5);
      expect(f.sticks).toBeGreaterThanOrEqual(0);
      expect(f.sticks).toBeLessThanOrEqual(1);
    }
  });

  it('shows a moment alike however one got to it', () => {
    const [on, back] = [new AbsPlayback(record), new AbsPlayback(record)];
    const at = (p: AbsPlayback, t: number): AbsFrame => (p.at(t), { ...p.frame(t, 1, tyre, 1, SIZE, {} as AbsFrame) });
    const forward = [0.5, 1, 1.5, 2].map((t) => at(on, t));
    const backward = [2, 1.5, 1, 0.5].map((t) => at(back, t)).reverse();
    expect(backward).toEqual(forward);
  });

  it('steps through hold, dump and build, and turns the pump once the fluid has gone out', () => {
    const play = new AbsPlayback(record);
    const seen = new Set<number>();
    let t: number | null = 0;
    for (let k = 0; k < 40 && t !== null; k++) {
      t = play.nextPhase(t, 1);
      if (t !== null) seen.add(play.at(t).valve[1]!);
    }
    for (const phase of [VALVE.hold, VALVE.dump, VALVE.build]) expect(seen.has(phase), String(phase)).toBe(true);
    const dump = play.first(VALVE.dump, 1)!;
    expect(play.pumping(record.brakeAtS)).toBe(false);
    expect(play.pumping(dump + 0.02)).toBe(true);
  });

  it('puts the point on the curve of the same tyre', () => {
    const play = new AbsPlayback(record);
    const off: number[] = [];
    for (let t = record.brakeAtS + 0.4; t < 2.5; t += 0.05) {
      const [slip, mu] = play.curveAt(t, 1);
      const load = play.at(t).fz[1]!;
      const curve = slipCurve(tyre, load, 1, 400);
      const near = curve.reduce((a, b) => (Math.abs(b[0] - slip) < Math.abs(a[0] - slip) ? b : a));
      const top = Math.max(...curve.map(([, m]) => m));
      // The tyre's force follows its slip with a delay, so the point may leave the line, but not go over its top.
      expect(mu).toBeLessThanOrEqual(1.05 * top);
      off.push(Math.abs(mu - near[1]) / top);
    }
    // It lies on the line for most of the stop.
    expect(off.sort((a, b) => a - b)[Math.floor(off.length / 2)]).toBeLessThan(0.06);
  });

  it('has a card for every part, and a phone draws it', () => {
    const phoneCars = BRAKE_PAGE_IDS.filter((id) => scenesOfPage(id).includes('abs')).map((id) => BRAKE_PAGE_CAR[id]);
    expect(phoneCars).toHaveLength(3);
    for (const car of phoneCars)
      for (const axle of ['front', 'rear'] as const) {
        const model = new AbsCornerModel({ spec: brakesOf(car)!.spec, axle, tyre: wheelSizeOf(car, axle), phone: true });
        model.group.traverse((o) => {
          const key = o.userData.part as string | undefined;
          if (key) expect(model.parts[key], `${car} ${key}`).toBeDefined();
        });
        expect(drawCalls(model.group), car).toBeLessThanOrEqual(120);
        model.dispose();
      }
  });
});

describe('the car without ABS', () => {
  it('is the same stop with the electronics off', () => {
    const { withAbs, without } = absRequests(own);
    expect(without).toEqual({ ...withAbs, electronics: false });
    const ghost = run(without);
    // The two are one until a valve moves, but for the speed the electronics go by.
    const moved = (i: number): boolean => [0, 1, 2, 3].some((w) => cell(record, i, stopWheelAt('valve', w)) !== VALVE.open);
    let until = 0;
    while (!moved(until)) until++;
    expect(until * record.sampleS).toBeGreaterThan(record.brakeAtS);
    for (let i = 0; i < until - 1; i++) for (let c = 0; c < STOP_STRIDE; c++) if (c !== stopCarAt('sensedSpeed')) expect(cell(ghost, i, c)).toBe(cell(record, i, c));
    for (let i = 0; i < ghost.samples; i++) for (let w = 0; w < 4; w++) expect(cell(ghost, i, stopWheelAt('valve', w))).toBe(VALVE.open);
    expect(ghost.result.brakingM).toBeGreaterThan(record.result.brakingM);
  });

  it('puts its heat into the tyres instead of the discs', () => {
    const end = (r: StopRecord): { brakes: number; tyres: number } => joules(new AbsPlayback(r).at(stopDuration(r)));
    const [abs, ghost] = [end(record), end(run(absRequests(own).without))];
    expect(ghost.tyres / (ghost.brakes + ghost.tyres)).toBeGreaterThan(2 * (abs.tyres / (abs.brakes + abs.tyres)));
  });
});

describe('the metres of the scene', () => {
  // 32.55 and 40.5 m are written 32,6 and 40,5: the words under them say 7,9 and not the 8,0 of the unrounded pair.
  it('differ by what the words under them say', () => {
    const words = (a: number, b: number): string => compareText({ ...record.result, brakingM: M(a) }, { ...record.result, brakingM: M(b) });
    expect(words(32.55, 40.5)).toContain('7,9 м');
    expect(words(70.1, 51.1)).toContain('коротший на 19,0 м');
    expect(words(32.55, 32.6)).toContain('різниці майже немає');
  });

  // One car has one stopping distance: the scene and the page of distances ask for the very same run.
  it('are those of the page of stopping distances', () => {
    const cars = BRAKE_PAGE_IDS.filter((page) => scenesOfPage(page).includes('abs')).map((page) => BRAKE_PAGE_CAR[page]);
    expect(cars).toHaveLength(3);
    for (const car of cars)
      for (const surface of SURFACE_IDS) {
        const setup = { ...absFactory(car, ownTyre(car)), surface, absKmh: 60 };
        // The scene sends the brakes as made with the request, where the other page leaves them to the record.
        const [withAbs, without] = Object.values(absRequests(setup)).map(({ spec, ...rest }) => (expect(spec).toBeDefined(), rest));
        const lane: Lane = { car, tyre: setup.tyre, surface, abs: true, hot: false, option: null };
        expect(withAbs, car).toEqual(requestOf(lane, Kmh(60)));
        expect(without, car).toEqual(requestOf({ ...lane, abs: false }, Kmh(60)));
        if (surface === 'dry') expect(stopRunOf(absRequests(setup).withAbs).finish().result.brakingM, car).toBe(stopRunOf(requestOf(lane, Kmh(60))).finish().result.brakingM);
      }
  });

  it('do not change when the car is shown rolling in', () => {
    const plain = stopRunOf(absRequests(own).withAbs).finish();
    expect(record.result.brakingM).toBe(plain.result.brakingM);
    expect(record.result.reactionM).toBeCloseTo(record.brakeAtS * plain.fromMs, 6);
    const extra = record.samples - plain.samples;
    expect(extra * plain.sampleS).toBeCloseTo(record.brakeAtS, 9);
    // The way and the wheels go on without a jump where the run begins, and the car comes in carrying its weight.
    const dt = record.sampleS;
    for (let i = 1; i <= extra + 1; i++) {
      expect(cell(record, i, stopCarAt('x')) - cell(record, i - 1, stopCarAt('x'))).toBeCloseTo(plain.fromMs * dt, 2);
      for (let w = 0; w < 4; w++) expect(cell(record, i, stopWheelAt('angle', w)) - cell(record, i - 1, stopWheelAt('angle', w))).toBeCloseTo(cell(record, 0, stopWheelAt('omega', w)) * dt, 1);
      const fz = [0, 1, 2, 3].reduce((sum, w) => sum + cell(record, i, stopWheelAt('fz', w)), 0);
      expect(fz).toBeGreaterThan(10_000);
    }
    for (let i = 1; i < plain.samples; i += 13) for (const c of ['u', 'ax', 'pedalN'] as const) expect(cell(record, i + extra, stopCarAt(c))).toBe(cell(plain, i, stopCarAt(c)));
  });
});

describe('the controls of the scene «ABS»', () => {
  const changes: Array<Partial<AbsSetup>> = [{ absKmh: 130 }, { tyre: 'slick' }, { surface: 'wet' }];

  it('each of the stop asks for another one', () => {
    const { withAbs } = absRequests(own);
    for (const change of changes) {
      const other = absRequests({ ...own, ...change }).withAbs;
      expect(other, JSON.stringify(change)).not.toEqual(withAbs);
      expect(Math.abs(run(other).result.brakingM - record.result.brakingM), JSON.stringify(change)).toBeGreaterThan(1);
    }
  }, 60_000);

  it('the wheel and the switch choose what of the two records is shown', () => {
    const [front, rear] = [1, 3].map((w) => cell(record, 400, stopWheelAt('pressure', w)));
    expect(front).not.toBe(rear);
    expect(absStop({ ...own, brakes: editOnPage(own.brakes, 'abs', false) })).toEqual(absRequests(own).without);
    expect(absStop(own)).toEqual(absRequests(own).withAbs);
    expect(absQuery({ ...own, absWheel: 'rear' }, own).b).not.toBeNull();
  });

  it('come back from the address beside the other scenes’ fields', () => {
    const setup: AbsSetup = { brakes: editOnPage(own.brakes, 'abs', false), absWheel: 'rear', absKmh: 60, tyre: 'slick', surface: 'wet' };
    const b = setupQuery({ ...balance, bootKg: 100 }, balance, brakesB(setup.brakes, undefined)!).b!;
    const query = absQuery(setup, own, b);
    expect(absFromQuery(query as Record<string, string>, own)).toEqual(setup);
    // Back as it opens, the address holds only what the other scene wrote.
    expect(absQuery(own, own, query.b!)).toEqual({ b, t: null, g: null });
  });

  it('take nothing the scene cannot show', () => {
    expect(clampAbs({ absKmh: 900, surface: 'ice', tyre: 'wood', absWheel: 'fifth', brakes: { abs: 'yes' } }, own)).toEqual({ ...own, surface: 'ice', absKmh: kmhMax('ice') });
    expect(clampAbs({ absKmh: Number.NaN, surface: 'mud' }, own)).toEqual(own);
  });
});

describe('the clock', () => {
  it('stands, plays at a pace, holds, ends and starts over', () => {
    const clock = new StopClock();
    clock.load(0, 1, 4);
    expect([clock.t, clock.state]).toEqual([1, 'ready']);
    clock.toggle();
    clock.frame(1, 0.5);
    expect([clock.t, clock.state]).toEqual([0.5, 'playing']);
    clock.toggle();
    clock.frame(1, 1);
    expect([clock.t, clock.state]).toEqual([0.5, 'held']);
    clock.toggle();
    clock.frame(10, 1);
    expect([clock.t, clock.state]).toEqual([4, 'done']);
    clock.toggle();
    expect([clock.t, clock.state]).toEqual([0, 'playing']);
    clock.hold(null);
    expect(clock.state).toBe('done');
  });
});

const balance: BrakeSetup = factorySetup(E30, brakePage('floating')!.balance!);
const FULL_G = 1.8;
const balanceOf = (car: BodyCarId): PageBalance => BRAKE_PAGES.find((p) => p.car === car)!.balance!;
const ask = (car: BodyCarId, setup: BrakeSetup, flat: Partial<FlatSetup> = {}): StopRequest => flatRequest(car, balanceOf(car), setup, { ...FLAT_FACTORY, ...flat }, carBodyById(car)!.published.vmaxKmh, FULL_G);

/** The page's car with that share of the force at the front. */
const shared = (share: number): BrakeSetup => ({ ...balance, brakes: withPageShare(balance.brakes, balanceOf(E30), share) });

describe('the event «Flat out»', () => {
  it('has the panel’s split, valve, load, tyres and road, and no electronics', () => {
    const base = ask(E30, balance);
    expect(base).toMatchObject({ electronics: false, fromKmh: 180, panel: { split: { frontShare: pageShare(balance.brakes, balanceOf(E30)), valve: { kind: 'none' } }, foot: 'to-lock' } });
    const changed: StopRequest[] = [
      ask(E30, shared(0.8)), ask(E30, { ...balance, brakes: editPage(balance.brakes, 'limiter', true, balanceOf(E30)) }), ask(E30, { ...balance, ebd: true }), ask(E30, { ...balance, bootKg: 200 }), ask(E30, { ...balance, tyre: 'slick' }),
      ask(E30, { ...balance, surface: 'wet' }), ask(E30, balance, { flatKmh: 100 }), ask(E30, balance, { flatFoot: 'floor' }),
    ];
    for (const other of changed) {
      expect(other).not.toEqual(base);
      expect(run(other).result.brakingM).not.toBe(run(base).result.brakingM);
    }
  }, 60_000);

  it('keeps to what the road and the car allow, and to the address', () => {
    const luaz = carBodyById('luaz-969m')!.published.vmaxKmh;
    expect(flatKmh(FLAT_FACTORY, 'dry', luaz)).toBeLessThanOrEqual(luaz);
    expect(flatKmh(FLAT_FACTORY, 'dry', luaz)).toBeGreaterThan(luaz - 10);
    expect(flatKmh(FLAT_FACTORY, 'ice', 250)).toBe(kmhMax('ice'));
    const flat: FlatSetup = { flatKmh: 100, flatFoot: 'floor' };
    const b = setupQuery({ ...balance, bootKg: 100 }, balance).b!;
    expect(flatFromQuery({ b: flatB(flat, b)! })).toEqual(flat);
    expect(flatB(FLAT_FACTORY, flatB(flat, b)!)).toBe(b);
    expect(flatFromQuery({ b: 'nonsense' })).toEqual(FLAT_FACTORY);
  });

  it('runs on every page', () => {
    for (const id of BRAKE_PAGE_IDS) {
      const car = BRAKE_PAGE_CAR[id];
      const page = brakePage(id)!;
      expect(scenesOfPage(id)).toContain('balance');
      const r = run(ask(car, factorySetup(car, page.balance!)));
      const story = panicStory(r);
      expect(story.kind, id).not.toBe('none');
      // The chart's algebra and the free car name the same axle, but for the Tesla's tyres, which hold less of a big load.
      const { front, rear } = { front: story.frontAtS ?? Infinity, rear: story.rearAtS ?? Infinity };
      const setup = factorySetup(car, page.balance!);
      expect(aboveCurve(brakeCarOf(carBodyById(car)!), splitOf(setup, page.balance!), askedByLock(r, story, FULL_G)) === rear < front, id).toBe(id !== 'blended');
      expect(r.result.end, id).toBe('stopped');
    }
  }, 60_000);

  it('says which axle locked and what the point on the chart has to do with it', () => {
    const say = (setup: BrakeSetup, flat: Partial<FlatSetup> = {}): { at: (t: number) => string; above: boolean; record: StopRecord } => {
      const r = run(ask(E30, setup, flat));
      const story = panicStory(r);
      const above = aboveCurve(brakeCarOf(carBodyById(E30)!), splitOf(setup, balanceOf(E30)), askedByLock(r, story, FULL_G));
      return { above, record: r, at: (t) => JSON.stringify(flatCard(r, story, t, { above, faster: true, floored: flat.flatFoot === 'floor' })) };
    };
    const rear = say(balance);
    expect(rear.above).toBe(true);
    expect(rear.at(0)).toContain('Їдемо без ABS');
    expect(rear.at(firstLock(panicStory(rear.record))! + 0.1)).toMatch(/Заблокувалися задні, авто розвертає.*вище/);
    expect(rear.at(1e3)).toMatch(/розвернуло на [5-8]\d°/);
    const front = say(shared(0.85));
    expect(front.above).toBe(false);
    expect(front.at(1e3)).toMatch(/Заблокувалися передні.*нижче/);
    expect(say(balance, { flatFoot: 'floor' }).at(1e3)).toContain('Заблоковано всі чотири');
    expect(say(balance, { flatKmh: 100 }).at(1e3)).toMatch(/Заблокувалися задні".*раніше/);
    // Nothing locked: the tyres had more only if the pedal went to the floor.
    const [none, still] = [{ kind: 'none', frontAtS: null, rearAtS: null, turned: 0 } as const, record];
    const said = (floored: boolean): string => JSON.stringify(flatCard(still, none, 1e3, { above: true, faster: true, floored }));
    expect(said(true)).toContain('тримають більше');
    expect(said(false)).toContain('раніше, ніж нога дотиснула до межі');
  }, 60_000);

  it('gives no distance to a car that went over: the LuAZ on semi-slicks with the pedal at the floor', () => {
    const car = 'luaz-969m';
    const setup = factorySetup(car, brakePage('drum')!.balance!);
    const r = run(ask(car, { ...setup, tyre: 'semi' }, { flatFoot: 'floor' }));
    expect(r.result.end).toBe('rollover');
    const card = JSON.stringify(flatCard(r, panicStory(r), 1e3, { above: true, faster: false, floored: true }));
    expect(card).toContain('перекинулося');
    expect(card).not.toMatch(/\d м\./);
  }, 60_000);

  it('does not call it straight when the car came round on ice with all four locked', () => {
    const r = run(ask(E30, { ...balance, surface: 'ice' }, { flatFoot: 'floor' }));
    const story = panicStory(r);
    expect(story.kind).toBe('spin');
    expect(story.frontAtS!).toBeLessThanOrEqual(story.rearAtS!);
    const card = JSON.stringify(flatCard(r, story, 1e3, { above: true, faster: false, floored: true }));
    expect(card).toContain('поволі розвертається');
    expect(card).not.toContain('прямо');
    // The wheels stand to the end, and so do the marks behind them.
    const trails = new SkidTrails(r, [{ ahead: 1.3, left: 0.7, width: 0.2 }]);
    const drawn = (t: number): number => (trails.show(t, 0, 0), trails.mesh.geometry.drawRange.count);
    const end = stopDuration(r);
    expect(drawn(end)).toBeGreaterThan(drawn(end - 1.2));
  }, 60_000);

  it('draws the record: the car turned about its centre of mass, the marks under its wheels', () => {
    const car = carBodyById(E30)!;
    const model = new BalanceModel(car, brakesOf(E30)!.spec, { phone: true });
    const r = run(ask(E30, balance));
    const trails = new SkidTrails(r, model.wheelsFromCg);
    model.setRun(trails);
    const flat = new FlatOut(() => {});
    flat.record = r;
    flat.story = panicStory(r);
    flat.clock.load(0, 0, stopDuration(r));
    const state = newBalanceState();
    const tyres = brakeTyresOf(car, balance.tyre);
    const moment = newStopMoment();
    const wheels = model.wheelsFromCg;
    const at = new THREE.Vector3();
    for (const time of [1, 3.4, 4.5, 5.5, stopDuration(r)]) {
      flat.clock.hold(time);
      flat.frame(model, state, tyres, 1, [new PeakSlip(tyres[0].set), new PeakSlip(tyres[1].set)], 0.02, FULL_G);
      sampleStop(r, time, moment);
      model.group.updateMatrixWorld(true);
      // The vehicle's group: its forward is the record's heading, and the centre of mass stays where it stood.
      const vehicle = model.group.children.find((o) => o.children.includes(model.overlays.group))!;
      expect(vehicle.rotation.y).toBeCloseTo(moment.yaw, 6);
      const ahead = model.cgAheadM * 10;
      at.set(0, 0, -ahead).applyMatrix4(vehicle.matrixWorld);
      expect(at.distanceTo(new THREE.Vector3(0, 0, -ahead))).toBeLessThan(1e-6);
    }
    expect(state.frontLoadN + state.rearLoadN).toBeGreaterThan(0.9 * brakeCarOf(car).massKg * 9.81);
    // At the end every mark's last line is under a wheel or behind it on the wheel's way: the locked rear ones', under it.
    const p = trails.mesh.geometry.getAttribute('position');
    const drawn = trails.mesh.geometry.drawRange.count;
    expect(drawn).toBeGreaterThan(100);
    trails.mesh.updateMatrixWorld(true);
    const index = trails.mesh.geometry.getIndex()!;
    for (const w of [2, 3]) {
      const { ahead, left } = wheels[w]!;
      const [c, s] = [Math.cos(moment.yaw), Math.sin(moment.yaw)];
      const under = new THREE.Vector3(-(ahead * s + left * c) * 10, 0, (-(ahead * c - left * s) - model.cgAheadM) * 10);
      let near = Infinity;
      for (let i = 0; i < drawn; i++) near = Math.min(near, at.fromBufferAttribute(p, index.getX(i)).applyMatrix4(trails.mesh.matrixWorld).setY(0).distanceTo(under));
      expect(near / 10, `wheel ${w}`).toBeLessThan(0.4);
    }
    expect(drawCalls(model.group)).toBeLessThanOrEqual(120);
    model.setRun(null);
    expect(model.group.children).not.toContain(trails.mesh);
    model.dispose();
  });

  it('steps from still to still for a visitor who wants less motion', () => {
    const flat = new FlatOut(() => {});
    const r = run(ask(E30, balance));
    flat.record = r;
    flat.story = panicStory(r);
    flat.clock.load(r.sampleS, r.sampleS, stopDuration(r));
    const seen: number[] = [];
    for (let k = 0; k < 4; k++) {
      flat.step();
      seen.push(flat.clock.t);
    }
    expect(seen[0]).toBe(firstLock(flat.story));
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(flat.clock.state).toBe('done');
    flat.step();
    expect(flat.clock.t).toBe(seen[0]);
  });
});
