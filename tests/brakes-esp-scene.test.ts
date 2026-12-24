// The scene 'ESP and traction' of the brakes' pages (stage BE3): what is drawn is the record, every control asks for another
// run, the words hold however a run ends, the demonstration's place is the scene's own, and a phone can draw it.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { LATE_S } from '../src/brakes/esp.ts';
import { roadShare } from '../src/brakes/grip.ts';
import { ESP_STRIDE, espAt, type EspRecord } from '../src/brakes/runs/esp-record.ts';
import { settles, SineDwellRun, STEER_ENDS_S } from '../src/brakes/runs/sine-dwell.ts';
import { STOP_STRIDE, stopCarAt, stopWheelAt } from '../src/brakes/runs/stop-record.ts';
import { Ms } from '../src/brakes/units.ts';
import { GAS_PLACES, startsOnMotors, type EspSceneRequest } from '../src/data/brake-esp-request.ts';
import { espSceneRunOf } from '../src/data/brake-esp-scene.ts';
import { BRAKE_PAGE_CAR } from '../src/data/brake-links.ts';
import { stabilityPartsOf, steeringRatio } from '../src/data/brake-stability.ts';
import { TRACTION_BEND } from '../src/data/brake-traction.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { brakePage, scenesOfPage } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { PeakSlip } from '../src/drive-layout/overlay-frame.ts';
import { EspModel, turnAngle } from '../src/scene/brakes/esp-model.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { ruleLimits, TIME, timePlan, roundStep, moosePlan } from '../src/ui/brakes/esp-chart.ts';
import { EspPlayback, fateOf, LIT_BAR, RULE_AT, stills, tellingMoment } from '../src/ui/brakes/esp-playback.ts';
import { BEND_KMH, BEND_M, clampEsp, editEsp, ESP_EVENTS, ESP_RANGES, espFactory, espFromQuery, espQuery, espRequest, eventRoad, limitsRequest, onRoadOf, otherUnit, placesOf, sameRun, type EspSetup } from '../src/ui/brakes/esp-setup.ts';
import { espCard, espCompare, espDiffers, espNotesHtml } from '../src/ui/brakes/esp-words.ts';
import { aQuery, brakesB, brakesOn, pageBase, rememberedB } from '../src/ui/brakes/page-brakes.ts';
import { SCENE_MODULES } from '../src/ui/brakes/scenes.ts';
import { scenesHere } from '../src/ui/brakes/section.ts';
import { PLAN } from '../src/ui/brakes/way-plan.ts';
import { SURFACE_IDS } from '../src/vehicle/surface.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
// A run takes some tenths of a second, more on a machine with other work.
vi.setConfig({ testTimeout: 60_000 });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const PAGES = ['fixed', 'blended'] as const;
type Page = (typeof PAGES)[number];
const carOf = (page: Page) => carBodyById(BRAKE_PAGE_CAR[page])!;
const factoryOf = (page: Page): EspSetup => espFactory(page, BRAKE_PAGE_CAR[page], brakePage(page)!.balance?.tyre ?? carOf(page).tyre.id);
const setupOf = (page: Page, change: Partial<EspSetup> = {}): EspSetup => editEsp(factoryOf(page), change, factoryOf(page));
const modelOf = (page: Page, phone = false): EspModel => new EspModel(carOf(page), brakesOf(BRAKE_PAGE_CAR[page])!.spec, ['wet', 'wet'], { phone });
const models = { fixed: modelOf('fixed'), blended: modelOf('blended') } as const;
const placesIn = (model: EspModel): { x: number[]; y: number[] } => ({ x: model.wheelsFromCg.map((w) => w.ahead), y: model.wheelsFromCg.map((w) => w.left) });

const made = new Map<string, EspRecord>();
const run = (q: EspSceneRequest): EspRecord => {
  const key = JSON.stringify(q);
  if (!made.has(key)) {
    const it = espSceneRunOf(q);
    while (!it.advance(1000));
    made.set(key, it.finish() as EspRecord);
  }
  return made.get(key)!;
};
const recordOf = (page: Page, change: Partial<EspSetup> = {}): EspRecord => run(espRequest(setupOf(page, change)));
const playOf = (page: Page, setup: EspSetup): EspPlayback => new EspPlayback(run(espRequest(setup)), placesIn(models[page]));
const cell = (r: EspRecord, i: number, at: number): number => r.data[i * STOP_STRIDE + at]!;
const beside = (r: EspRecord, i: number, c: Parameters<typeof espAt>[0]): number => r.extra[i * ESP_STRIDE + espAt(c)]!;

describe('the scene «ESP and traction»', () => {
  it('is offered on both pages of the plan, and no page has more than six scenes', () => {
    for (const page of PAGES) expect(scenesHere(page)).toContain('esp');
    for (const page of ['floating', 'drum'] as const) expect(scenesOfPage(page)).not.toContain('esp');
    for (const page of ['fixed', 'floating', 'drum', 'blended'] as const) expect(scenesHere(page).length).toBeLessThanOrEqual(6);
    expect(SCENE_MODULES.map((m) => m.id)).toContain('esp');
  });

  it('plays the record: the car, the turn, what is asked, the wheel and its pressure', () => {
    for (const page of PAGES) {
      const play = playOf(page, factoryOf(page));
      const { record } = play;
      const model = models[page];
      const tyre = tyreFor(carOf(page), factoryOf(page).tyre);
      const peak = new PeakSlip(tyre.set);
      const { x, y } = placesIn(model);
      let lit = 0;
      for (let i = 1; i < record.samples - 1; i += 7) {
        const t = i * record.sampleS;
        const m = play.at(t);
        play.overlay(tyre.set, peak, Array(4).fill(roadShare(factoryOf(page).tyre, 'wet')), model.overlay);
        model.updateEsp({ t, x: m.x, y: m.y, yaw: m.yaw, pitch: 0, angle: m.angle, steer: m.steer }, { wanted: play.now.wanted, turns: play.now.turns, wheel: play.now.wheel, bar: play.now.bar });
        expect(m.y).toBeCloseTo(cell(record, i, stopCarAt('y')), 2);
        expect(play.now.turns * (Math.PI / 180)).toBeCloseTo(cell(record, i, stopCarAt('yawRate')), 3);
        expect(play.now.wanted * (Math.PI / 180)).toBeCloseTo(beside(record, i, 'wanted'), 3);
        expect(model.litWheel).toBe(play.now.wheel);
        if (play.now.wheel < 0) continue;
        lit++;
        expect(play.now.bar).toBeGreaterThanOrEqual(LIT_BAR);
        expect(play.now.bar * 1e5).toBeCloseTo(cell(record, i, stopWheelAt('pressure', play.now.wheel)), -4);
        let brakes = 0;
        for (let w = 0; w < 4; w++) {
          const steer = w < 2 ? cell(record, i, stopCarAt('steer')) : 0;
          brakes += cell(record, i, stopWheelAt('fx', w)) * (x[w]! * Math.sin(steer) - y[w]! * Math.cos(steer));
        }
        expect(Math.abs(model.overlay.yawNm - brakes)).toBeLessThan(5);
      }
      expect(lit).toBeGreaterThan(5);
    }
  });

  it('lights a braked wheel whenever one has pressure, while the unit goes over from one to another too', () => {
    // The wheel the unit has just turned to has none yet, and the one before is still held by some tens of bar.
    let over = 0;
    for (const page of PAGES) {
      const play = playOf(page, factoryOf(page));
      const { record } = play;
      for (let i = 0; i < record.samples; i++) {
        const bar = [0, 1, 2, 3].map((w) => cell(record, i, stopWheelAt('pressure', w)) / 1e5);
        play.at(i * record.sampleS);
        // At just the least pressure that is shown, the moment is a rounding away from its sample.
        const most = Math.max(...bar);
        if (Math.abs(most - LIT_BAR) > 1e-6) expect(play.now.wheel >= 0, `${page} ${i}`).toBe(most > LIT_BAR);
        const unit = beside(record, i, 'wheel');
        if (unit >= 0 && play.now.wheel >= 0 && unit !== play.now.wheel) over++;
      }
    }
    expect(over).toBeGreaterThan(0);
  });

  it('brakes with no foot on the pedal', () => {
    for (const page of PAGES) {
      const record = recordOf(page);
      for (let i = 0; i < record.samples; i++) for (let w = 0; w < 4; w++) expect(cell(record, i, stopWheelAt('driver', w))).toBe(0);
    }
  });

  it('points the arrows at where the car will look in a second, and never behind it', () => {
    expect(turnAngle(0.4)).toBeCloseTo(0.4, 9);
    expect(turnAngle(-9)).toBeLessThan(-Math.PI / 2);
    expect(turnAngle(-9)).toBeGreaterThan(-Math.PI);
  });

  it('lays the cones, the bend or the lane, and a phone draws each', () => {
    for (const page of PAGES) {
      const model = modelOf(page, true);
      model.setView('xray');
      const { track } = recordOf(page, { espEvent: 'moose' }).result as Extract<EspRecord['result'], { event: 'moose' }>;
      const play = playOf(page, factoryOf(page));
      const path = play.path(0.5);
      model.setOwn(play.record, path);
      model.setOther(path);
      for (const place of [{ track }, { bend: path }, {}]) {
        model.setPlace(place);
        model.updateEsp({ t: 1, x: 10, y: 0, yaw: 0, pitch: 0, angle: [1, 1, 1, 1], steer: 0 }, { wanted: 0.2, turns: 0.3, wheel: 0, bar: 40 });
        expect(drawCalls(model.group), page).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
      }
      model.group.traverse((o) => {
        const key = o.userData.part as string | undefined;
        if (key?.startsWith('brk.')) expect(model.parts[key], key).toBeDefined();
      });
      model.dispose();
    }
  });

  it('puts a cone of the track where the car meets it', () => {
    const model = models.fixed;
    const record = recordOf('fixed', { espEvent: 'moose' });
    const { track } = record.result as Extract<EspRecord['result'], { event: 'moose' }>;
    model.setPlace({ track });
    const { x, y } = track.cones[0]!;
    // The car stands on the cone: the cone lies under the camera's fixed point, the centre of mass.
    model.updateEsp({ t: 1, x, y, yaw: 0, pitch: 0, angle: [0, 0, 0, 0], steer: 0 }, { wanted: 0, turns: 0, wheel: -1, bar: 0 });
    model.group.updateWorldMatrix(true, true);
    let nearest = Infinity;
    model.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.renderOrder !== -1 || !o.userData.noFit) return;
      const at = (o as THREE.Mesh<THREE.BufferGeometry>).geometry.getAttribute('position') as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < at.count; i++) nearest = Math.min(nearest, v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).setY(0).distanceTo(new THREE.Vector3(0, 0, -model.cgAheadM * 10)));
    });
    expect(nearest).toBeLessThan(0.02);
    model.setPlace({});
  });
});

describe('the runs behind it', () => {
  it('are those of the test of the rule, recorded: the tape changes nothing', () => {
    const setup = factoryOf('fixed');
    const q = espRequest(setup) as Extract<EspSceneRequest, { event: 'dwell' }>;
    const parts = stabilityPartsOf(q);
    const plain = new SineDwellRun({ ...parts, ratio: steeringRatio(parts.chassis), amplitude: q.amplitude, fromMs: Ms(q.fromKmh / 3.6) });
    while (!plain.advance(1000));
    const { event: _e, ratio: _r, ...result } = run(q).result as Extract<EspRecord['result'], { event: 'dwell' }>;
    expect(result).toEqual(plain.finish());
  });

  it('tell without a unit the turn the steering asks for, as with one, and brake nothing', () => {
    const bare = run(espRequest(otherUnit(factoryOf('fixed'))));
    const own = recordOf('fixed');
    let most = 0;
    for (let i = 0; i < bare.samples; i++) {
      most = Math.max(most, Math.abs(beside(bare, i, 'wanted')));
      expect(beside(bare, i, 'wheel')).toBe(-1);
      for (let w = 0; w < 4; w++) expect(cell(bare, i, stopWheelAt('pressure', w))).toBe(0);
    }
    expect(most).toBeGreaterThan(0.2);
    // Until a wheel is braked both cars are one.
    let first = 0;
    while (beside(own, first, 'wheel') < 0) first++;
    expect(first).toBeGreaterThan(5);
    // The listener on the bare car hears the lateral acceleration a step later than the unit does.
    for (let i = 0; i < first; i++) expect(Math.abs(beside(bare, i, 'wanted') - beside(own, i, 'wanted'))).toBeLessThan(0.002);
  });

  it('a late unit brakes later by the time it waits, and lets the car go further aside of its way', () => {
    for (const page of PAGES) {
      const own = playOf(page, factoryOf(page));
      const late = playOf(page, setupOf(page, { espLate: true }));
      const none = playOf(page, otherUnit(factoryOf(page)));
      expect(late.firstBrakeAt()! - own.firstBrakeAt()!, page).toBeGreaterThan(LATE_S - 0.03);
      expect(late.record.result.slip).toBeGreaterThan(1.5 * own.record.result.slip);
      expect(none.record.result.slip).toBeGreaterThan(late.record.result.slip);
    }
  });

  it('late, are those of the table in docs/brake-model.md', () => {
    // The other columns are the demonstration's (tests/brake-demos.test.ts) and the next test's.
    const late = playOf('fixed', setupOf('fixed', { espLate: true }));
    const { first, slip } = late.record.result as Extract<EspRecord['result'], { event: 'dwell' }>;
    expect([(100 * first).toFixed(0), ((180 / Math.PI) * slip).toFixed(0), Math.max(...late.pressures()).toFixed(0)]).toEqual(['-2', '19', '16']);
    for (const page of PAGES) expect(playOf(page, setupOf(page, { espEvent: 'moose', espLate: true })).record.result, page).toMatchObject({ end: 'cone' });
  });

  it('on the road each opens on the unit makes the difference', () => {
    for (const page of PAGES)
      for (const event of ESP_EVENTS)
        for (const gasPlace of event === 'gas' ? placesOf(BRAKE_PAGE_CAR[page]) : ['start' as const]) {
          const setup = setupOf(page, { espEvent: event, ...(event === 'gas' ? { gasPlace } : {}) });
          expect(setup.surface).toBe(eventRoad(event, gasPlace));
          const [own, bare] = [playOf(page, setup), playOf(page, otherUnit(setup))];
          const name = `${page} ${event} ${gasPlace}`;
          expect(own.fate, name).toBe('kept');
          if (event === 'gas') expect(own.wayM, name).toBeGreaterThan(1.3 * bare.wayM);
          else expect(bare.fate, name).not.toBe('kept');
        }
  });

  it('hold a car with motors by the motors alone', () => {
    const setup = setupOf('blended', { espEvent: 'gas' });
    const record = run(espRequest(setup));
    let held = 0;
    for (let i = 0; i < record.samples; i++) {
      held += beside(record, i, 'held');
      for (let w = 0; w < 4; w++) expect(cell(record, i, stopWheelAt('pressure', w))).toBe(0);
    }
    expect(held).toBeGreaterThan(record.samples / 4);
    const bare = run(espRequest(otherUnit(setup)));
    for (let i = 0; i < bare.samples; i++) expect(beside(bare, i, 'held')).toBe(0);
  });

  it('floor the gas in the bend the scene draws', () => {
    expect(TRACTION_BEND).toMatchObject({ radiusM: BEND_M, speedKmh: BEND_KMH });
    // Until the gas goes down the car keeps to the circle.
    const record = recordOf('fixed', { espEvent: 'gas', gasPlace: 'bend' });
    const i = Math.round(0.45 / record.sampleS);
    const [x, y] = [cell(record, i, stopCarAt('x')), cell(record, i, stopCarAt('y'))];
    expect(Math.abs(Math.hypot(x, Math.abs(y) - 40) - 40)).toBeLessThan(0.25);
  });
});

describe('the controls', () => {
  it('each asks for another run, which goes otherwise', () => {
    const outcome = (setup: EspSetup): string => {
      const { data, result } = run(espRequest(setup));
      return JSON.stringify([result, data.length]);
    };
    const changes: Partial<EspSetup>[] = [
      { espEvent: 'moose' }, { espEvent: 'gas' }, { espLate: true }, { surface: 'snow' }, { tyre: 'street' },
      { dwellKmh: 100 }, { steerDeg: 6 },
      { brakes: brakesOn(BRAKE_PAGE_CAR.fixed, { esp: false }) }, { brakes: brakesOn(BRAKE_PAGE_CAR.fixed, { abs: false, esp: false }) },
    ];
    const own = outcome(factoryOf('fixed'));
    for (const change of changes) expect(outcome(setupOf('fixed', change)), JSON.stringify(Object.keys(change))).not.toBe(own);
    const moose = setupOf('fixed', { espEvent: 'moose' });
    expect(outcome({ ...moose, mooseKmh: 40 })).not.toBe(outcome(moose));
    const gas = setupOf('fixed', { espEvent: 'gas' });
    const places = GAS_PLACES.map((gasPlace) => outcome(editEsp(gas, { gasPlace }, factoryOf('fixed'))));
    expect(new Set(places).size).toBe(3);
  });

  it('offer every surface and tyre of the shared tables and hold a link to them', () => {
    const factory = factoryOf('fixed');
    for (const surface of SURFACE_IDS) expect(clampEsp({ surface }, factory).surface).toBe(surface);
    const wild = clampEsp({ espEvent: 'fly', espLate: 3, surface: 'lava', tyre: 'wood', dwellKmh: 9e9, steerDeg: Number.NaN, mooseKmh: 47.2, gasPlace: 'sky' }, factory);
    expect(wild).toEqual({ ...factory, dwellKmh: ESP_RANGES.dwellKmh.max, mooseKmh: 48 });
    expect(clampEsp(wild as never, factory)).toEqual(wild);
    // The model has no help of the brakes for the open differential of a car with motors.
    expect(clampEsp({ gasPlace: 'side' }, factoryOf('blended')).gasPlace).toBe('start');
    expect([startsOnMotors(BRAKE_PAGE_CAR.fixed), startsOnMotors(BRAKE_PAGE_CAR.blended)]).toEqual([false, true]);
  });

  it('come back from the address, each event with its own road', () => {
    for (const page of PAGES) {
      const factory = factoryOf(page);
      expect(espQuery(factory, factory)).toEqual({ b: null, t: null, g: null });
      const setup = setupOf(page, { espEvent: 'moose', espLate: true, mooseKmh: 48, surface: 'snow' });
      expect(setup.tyre).toBe('winter');
      const q = espQuery(setup, factory);
      // Winter tyres are what snow is driven on here; others are the visitor's and stand in the address.
      expect(q).toMatchObject({ t: null, g: 'snow' });
      const summer = { ...setup, tyre: 'street' as const };
      expect(espQuery(summer, factory).t).toBe('street');
      expect(espFromQuery(espQuery(summer, factory) as Record<string, string>, factory)).toEqual(summer);
      expect(espFromQuery(q as Record<string, string>, factory)).toEqual(setup);
      const gas = setupOf(page, { espEvent: 'gas' });
      expect(espQuery(gas, factory).g).toBeNull();
      expect(espFromQuery(espQuery(gas, factory) as Record<string, string>, factory).surface).toBe(eventRoad('gas', factory.gasPlace));
    }
    // Another event takes the visitor to its own road; another speed leaves him on his.
    const dry = setupOf('fixed', { surface: 'dry' });
    expect(editEsp(dry, { dwellKmh: 100 }, factoryOf('fixed')).surface).toBe('dry');
    expect(editEsp(dry, { espEvent: 'gas' }, factoryOf('fixed')).surface).toBe('ice');
  });

  it('shoe the car for winter on snow and ice, and leave a tyre the visitor has picked', () => {
    const factory = factoryOf('fixed');
    for (const surface of SURFACE_IDS) expect(setupOf('fixed', { surface }).tyre, surface).toBe(surface === 'snow' || surface === 'ice' ? 'winter' : factory.tyre);
    // The gas opens on ice, and back on a wet road the car has its own tyres again.
    const gas = setupOf('fixed', { espEvent: 'gas' });
    expect(gas.tyre).toBe('winter');
    expect(editEsp(gas, { espEvent: 'dwell' }, factory).tyre).toBe(factory.tyre);
    const slick = editEsp(setupOf('fixed', { tyre: 'slick' }), { surface: 'snow' }, factory);
    expect(slick.tyre).toBe('slick');
    expect(editEsp(slick, { surface: 'wet' }, factory).tyre).toBe('slick');
  });

  it('lay beside the car the same one with its unit the other way about, or the one remembered, on this road', () => {
    const own = factoryOf('fixed');
    expect(otherUnit(own).brakes).toMatchObject({ abs: true, esp: false });
    expect(otherUnit(otherUnit(own)).brakes).toEqual(pageBase(own.brakes.car));
    // Without the anti-lock there is nothing to press with, so the other car has both.
    const bare = { ...own, brakes: brakesOn(own.brakes.car, { abs: false, esp: false }) };
    expect(otherUnit(bare).brakes).toMatchObject({ abs: true, esp: true });
    expect(sameRun(own, { ...own, mooseKmh: 40 })).toBe(true);
    expect(sameRun(own, otherUnit(own))).toBe(false);
    // Remembered late, then looked at on ice with the unit on time.
    const factory = factoryOf('fixed');
    const kept = rememberedB({ b: espQuery({ ...own, espLate: true }, factory).b! })!;
    const now = { b: kept };
    const a = espFromQuery(aQuery(now)!, factory);
    expect(a.espLate).toBe(true);
    const twin = onRoadOf(setupOf('fixed', { surface: 'ice' }), a, factory.tyre);
    // On the tyres of this road, unless others were picked for it.
    expect(twin).toMatchObject({ espLate: true, surface: 'ice', tyre: 'winter' });
    expect(onRoadOf(setupOf('fixed', { surface: 'ice' }), { ...a, tyre: 'slick' }, factory.tyre).tyre).toBe('slick');
    expect(espFromQuery({ b: brakesB(otherUnit(own).brakes, undefined)! }, factory).brakes.esp).toBe(false);
  });
});

describe('what the page says', () => {
  const everyEnd: ReadonlyArray<readonly [Page, Partial<EspSetup>]> = [
    ['fixed', {}], ['blended', {}], ['fixed', { espLate: true }], ['fixed', { surface: 'snow' }], ['fixed', { espEvent: 'moose' }], ['blended', { espEvent: 'moose', mooseKmh: 60 }],
    ['fixed', { espEvent: 'gas' }], ['fixed', { espEvent: 'gas', gasPlace: 'start' }], ['fixed', { espEvent: 'gas', gasPlace: 'bend' }], ['fixed', { espEvent: 'gas', gasPlace: 'bend', surface: 'ice' }], ['blended', { espEvent: 'gas' }],
  ];

  it('has a card for every moment of every run, and never one that contradicts the car', () => {
    const titles = new Set<string>();
    for (const [page, change] of everyEnd)
      for (const setup of [setupOf(page, change), otherUnit(setupOf(page, change))]) {
        const play = playOf(page, setup);
        for (let t = 0; t <= play.duration + 0.02; t += 0.05) {
          play.at(Math.min(t, play.duration));
          const card = espCard(play, t, setup, t < 0.5 ? 0 : 20);
          titles.add(card.title!);
          expect(card.title).toBeTruthy();
          expect(`${card.title} ${card.text}`).not.toMatch(/NaN|undefined|[{}]/);
          if (t < play.duration && play.now.wheel < 0) expect(card.title).not.toMatch(/гальмує|Гальмо/);
          if (!setup.brakes.esp && t < play.duration) expect(card.title).not.toMatch(/ESP|Електроніка|Гальмо/);
        }
        const end = espCard(play, play.duration, setup, 0);
        titles.add(end.title!);
        expect(end.tone, `${page} ${JSON.stringify(change)}`).toBe(play.fate === 'kept' ? 'info' : 'bad');
      }
    expect(titles.size).toBeGreaterThan(12);
  });

  it('compares the two runs by what became of them', () => {
    for (const [page, change] of everyEnd) {
      const setup = setupOf(page, change);
      const [now, other] = [playOf(page, setup), playOf(page, otherUnit(setup))];
      for (const text of [espCompare(now, other, setup), espCompare(other, now, setup)]) expect(text).toMatch(/^[^{}]{10,}$/);
      if (now.fate !== other.fate) expect(espCompare(now, other, setup), `${page} ${JSON.stringify(change)}`).not.toBe(espCompare(other, now, setup));
    }
    const own = factoryOf('fixed');
    expect(espDiffers(own, own)).toMatch(/те саме/);
    expect(espDiffers(otherUnit(own), own)).toBe('без ESP');
    expect(espDiffers({ ...own, espLate: true, tyre: 'street' }, own)).toMatch(/запізнюється, /);
  });

  it('sends a visitor only where a slider or a road can still go', () => {
    const said = (change: Partial<EspSetup>): string => {
      const setup = setupOf('fixed', change);
      return espCompare(playOf('fixed', setup), playOf('fixed', otherUnit(setup)), setup);
    };
    expect(said({ surface: 'ice', tyre: 'slick', dwellKmh: 50 })).toMatch(/повернути кермо більше\.$/);
    expect(said({ surface: 'dry' })).toMatch(/слизькішу дорогу/);
    expect(said({ espEvent: 'moose', surface: 'snow' })).toMatch(/меншу\.$/);
    expect(said({ espEvent: 'moose', surface: 'ice', mooseKmh: ESP_RANGES.mooseKmh.min })).toMatch(/не додає\.$/);
  });

  it('says that the unit is a plain one, whose the moose speed is, that no grip is added, and on motors that regeneration is off', () => {
    for (const page of PAGES) {
      const html = espNotesHtml(page, BRAKE_PAGE_CAR[page]);
      expect(html).toMatch(/спрощена ESP/);
      expect(html).toMatch(/від нашого водія/);
      expect(html).toMatch(/Зчеплення ESP не додає/);
      expect(/Рекуперацію .* вимкнено/.test(html)).toBe(page === 'blended');
    }
  });
});

describe('what became of the car', () => {
  const gas = (gasPlace: EspSetup['gasPlace'], surface: EspSetup['surface'], change: Partial<EspSetup> = {}): EspSetup => setupOf('fixed', { espEvent: 'gas', gasPlace, surface, ...change });
  const end = (play: EspPlayback, setup: EspSetup) => espCard(play, play.duration, setup, 0);

  it('counts the way along the road, round a bend as well', () => {
    const play = playOf('fixed', gas('bend', 'wet'));
    const { record } = play;
    let way = 0;
    for (let i = 0; i < record.samples; i++) way += Math.hypot(cell(record, i, stopCarAt('u')), cell(record, i, stopCarAt('v'))) * record.sampleS;
    expect(Math.abs(play.wayM / way - 1)).toBeLessThan(0.02);
    const last = record.samples - 1;
    expect(play.wayM).toBeGreaterThan(1.05 * Math.hypot(cell(record, last, stopCarAt('x')), cell(record, last, stopCarAt('y'))));
  });

  it('does not call a braked wheel held while it still spins', () => {
    const setup = gas('side', 'ice');
    const play = playOf('fixed', setup);
    play.at(2.8);
    expect(play.now.wheel).toBe(2);
    const card = espCard(play, 2.8, setup, 93);
    expect(card.title).toBe('Гальмо переводить тягу на друге колесо');
    expect(card.text).toContain('на 93 км/год швидше за авто');
    expect(espCard(play, 2.8, setup, 2).title).toBe('Гальмо тримає колесо, що буксує');
  });

  it('says that a car which sped up with its steering held has run wide, though it did not spin', () => {
    const dry = playOf('fixed', gas('bend', 'dry'));
    expect(dry.fate).toBe('kept');
    // The circle that this speed asks for with the grip a street car has is wider than the one it began on.
    expect(dry.outsideM(BEND_M)).toBeGreaterThan(5);
    expect(end(dry, gas('bend', 'dry')).title).toBe('Авто винесло назовні');
    const wet = playOf('fixed', gas('bend', 'wet'));
    expect(wet.outsideM(BEND_M)).toBeLessThan(2);
    expect(end(wet, gas('bend', 'wet')).title).toBe('Авто лишилося в повороті');
  });

  it('does not say that a car was too fast for a road it never got up to speed on', () => {
    const [ice, snow] = [playOf('fixed', gas('bend', 'ice')), playOf('fixed', gas('bend', 'snow'))];
    expect(ice.record.result).toMatchObject({ steady: false });
    expect(snow.record.result).toMatchObject({ steady: true });
    expect(3.6 * cell(ice.record, 0, stopCarAt('u'))).toBeLessThan(0.6 * BEND_KMH);
    expect(end(ice, gas('bend', 'ice')).text).toMatch(/не змогло розігнатися в повороті навіть до 40 км\/год/);
    expect(end(snow, gas('bend', 'snow')).text).toMatch(/зчеплення не додає/);
  });

  it('does not call two starts alike while one car goes a tenth further with its wheels held', () => {
    const setup = gas('start', 'ice');
    const [own, bare] = [playOf('fixed', setup), playOf('fixed', otherUnit(setup))];
    expect(own.wayM).toBeGreaterThan(1.05 * bare.wayM);
    expect(espCompare(own, bare, setup)).toMatch(/на 1 м більше/);
    expect(espCompare(own, own, setup)).toMatch(/однаково/);
  });

  it('follows the nose past a right angle when the car goes backwards', () => {
    const setup = otherUnit(gas('side', 'wet', { tyre: 'street' }));
    const play = playOf('fixed', setup);
    expect(play.slipDeg).toBeGreaterThan(120);
    expect(play.slipDeg).toBeLessThanOrEqual(180);
    // Under a right angle it is the run's own.
    const bare = playOf('fixed', otherUnit(factoryOf('fixed')));
    expect(bare.slipDeg).toBeCloseTo((180 / Math.PI) * bare.record.result.slip, 1);
  });

  it('says when the car went over, and shows no figure of a moment the run did not reach', () => {
    const setup = otherUnit(setupOf('fixed', { surface: 'dry', tyre: 'slick', dwellKmh: 120, steerDeg: 14 }));
    const { record } = playOf('fixed', setup);
    expect(record.result).toMatchObject({ rolledOver: true });
    // It goes over at the very end; the same car half a second sooner has no second moment of the rule.
    const play = new EspPlayback({ ...record, samples: record.samples - 50 }, placesIn(models.fixed));
    expect(play.duration).toBeLessThan(RULE_AT[1].t);
    expect(end(play, setup)).toMatchObject({ tone: 'bad', title: 'Авто перекинулося' });
    expect(ruleLimits(play).map((l) => l.t)).toEqual([RULE_AT[0].t]);
    const { track } = recordOf('fixed', { espEvent: 'moose' }).result as Extract<EspRecord['result'], { event: 'moose' }>;
    for (const [over, fate] of [['rollover', 'lost'], ['spin', 'lost'], ['cone', 'off'], ['pass', 'kept']] as const)
      expect(fateOf({ event: 'moose', end: over, failX: 20 as never, track, slip: 0.1 as never })).toBe(fate);
  });
});

describe('the charts', () => {
  it('draw the limits of the rule where the record is judged by them', () => {
    for (const setup of [factoryOf('fixed'), otherUnit(factoryOf('fixed'))]) {
      const play = playOf('fixed', setup);
      const limits = ruleLimits(play);
      expect(limits.map((l) => l.t)).toEqual(RULE_AT.map((r) => r.t));
      expect(limits[0]!.t).toBeCloseTo(STEER_ENDS_S + 1, 9);
      for (const { t, turns, limit, within } of limits) {
        play.at(t);
        expect(turns).toBeCloseTo(play.now.turns, 0);
        // Both on the side the car turned to last.
        expect(limit).toBeLessThan(0);
        expect(within).toBe(turns >= limit && turns <= -limit);
      }
      expect(limits.every((l) => l.within)).toBe(settles(play.record.result as never));
    }
  });

  it('keep every line in its band, whatever the car does', () => {
    const s = timePlan(4, [[-200, 40]], [[0, 90]], 40, 90);
    for (const v of [-200, -90, 0, 40]) expect(s.up(v)).toBeGreaterThanOrEqual(TIME.top - 1e-9);
    for (const v of [-200, -90, 0, 40]) expect(s.up(v)).toBeLessThanOrEqual(TIME.upEnd + 1e-9);
    expect([s.low(0), s.low(90)]).toEqual([TIME.lowEnd, TIME.lowTop]);
    expect([s.x(0), s.x(4)]).toEqual([TIME.left, TIME.w - TIME.right]);
    expect([roundStep(100, 4), roundStep(7, 4), roundStep(260, 4)]).toEqual([50, 2, 100]);
  });

  it('fit the cones and both ways of the moose test into the plan', () => {
    const setup = setupOf('fixed', { espEvent: 'moose' });
    const [now, other] = [playOf('fixed', setup), playOf('fixed', otherUnit(setup))];
    const { track } = now.record.result as Extract<EspRecord['result'], { event: 'moose' }>;
    const ways = [now.path(0.5), other.path(0.5)];
    const s = moosePlan(ways, track);
    for (const [x, y] of [...ways.flat(), ...track.cones.map((c) => [c.x, c.y] as const)]) {
      expect(s.x(x)).toBeGreaterThanOrEqual(0);
      expect(s.x(x)).toBeLessThanOrEqual(PLAN.w);
      expect(s.y(y)).toBeGreaterThanOrEqual(0);
      expect(s.y(y)).toBeLessThanOrEqual(PLAN.h - PLAN.bottom);
    }
  });

  it('open on a moment that tells something, and step a visitor who wants less motion through others in their order', () => {
    for (const page of PAGES)
      for (const espEvent of ESP_EVENTS) {
        const setup = setupOf(page, { espEvent });
        for (const of of [setup, otherUnit(setup)]) {
          const play = playOf(page, of);
          const at = tellingMoment(play);
          expect(at).toBeGreaterThan(0);
          expect(at).toBeLessThan(play.duration);
          if (of === setup && !(espEvent === 'gas' && page === 'blended')) {
            play.at(at);
            expect(play.now.wheel, `${page} ${espEvent}`).toBeGreaterThanOrEqual(0);
          }
          const steps = stills(play);
          expect(steps.length).toBeGreaterThanOrEqual(3);
          expect([...steps].sort((a, b) => a - b)).toEqual(steps);
          expect(steps.at(-1)!).toBeLessThan(play.duration);
        }
      }
  });

  it('finds the highest speed of the moose test at the speeds its slider has', () => {
    const setup = setupOf('blended', { espEvent: 'moose' });
    const best = (of: EspSetup): number => {
      const it = espSceneRunOf(limitsRequest(of));
      while (!it.advance(1000));
      return (it.finish() as { limits: { passKmh: number } }).limits.passKmh;
    };
    const [own, bare] = [best(setup), best(otherUnit(setup))];
    expect(own).toBeGreaterThan(bare);
    // The scene opens where only the car with the unit passes.
    expect(setup.mooseKmh).toBeGreaterThan(bare);
    expect(setup.mooseKmh).toBeLessThanOrEqual(own);
    expect((own - ESP_RANGES.mooseKmh.min) % ESP_RANGES.mooseKmh.step).toBe(0);
  });
});
