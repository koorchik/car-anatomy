// The scene 'A split road' of the brakes' pages (stage B5e): what is drawn is the record, every control asks for another
// stop, the words hold on both cars, and a phone can draw it.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { roadShare } from '../src/brakes/grip.ts';
import { DEFAULT_HANDS } from '../src/brakes/runs/mu-split.ts';
import { newStopMoment, sampleStop, STOP_STRIDE, stopCarAt, stopDuration, stopWheelAt, type StopRecord } from '../src/brakes/runs/stop-record.ts';
import { M } from '../src/brakes/units.ts';
import { BRAKE_PAGE_CAR } from '../src/data/brake-links.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { stopRunOf, type StopRequest } from '../src/data/brake-stops.ts';
import { brakePage, scenesOfPage } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { PeakSlip } from '../src/drive-layout/overlay-frame.ts';
import { SplitModel } from '../src/scene/brakes/split-model.ts';
import { PAD_M, SplitGround } from '../src/scene/brakes/split-ground.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { catalogueChassis, catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { evaluateSteering } from '../src/suspension/evaluate-steering.ts';
import { SCENE_MODULES } from '../src/ui/brakes/scenes.ts';
import { aQuery, brakesB, brakesOn, pageBase, rememberedIn } from '../src/ui/brakes/page-brakes.ts';
import { factorySetup, setupQuery } from '../src/ui/brakes/setup.ts';
import { strobes } from '../src/ui/brakes/split-chart.ts';
import { fateOf, LANE_HALF_M, SplitPlayback, stills } from '../src/ui/brakes/split-playback.ts';
import { clampSplit, lateQuery, LAST_HANDS, LATE_HANDS, onRoadOf, otherHands, SPLIT_RANGES, splitFactory, splitFromQuery, splitKmhMax, splitQuery, splitRequest, steeringRatioOf, type SplitSetup } from '../src/ui/brakes/split-setup.ts';
import { differsText, splitCard, splitCompare } from '../src/ui/brakes/split-words.ts';
import { PLAN, splitPlan } from '../src/ui/brakes/way-plan.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
// A stop takes some tenths of a second, more on a machine with other work.
vi.setConfig({ testTimeout: 60_000 });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const PAGES = ['fixed', 'floating'] as const;
type Page = (typeof PAGES)[number];
const factoryOf = (page: Page): SplitSetup => splitFactory(BRAKE_PAGE_CAR[page], brakePage(page)!.balance!.tyre);
/** The page's brakes whose unit gives those things away for the driver, or does not. */
const unit = (page: Page, patch: { selectLow?: boolean; yawDelay?: boolean }): Pick<SplitSetup, 'brakes'> => ({ brakes: brakesOn(BRAKE_PAGE_CAR[page], { ...pageBase(BRAKE_PAGE_CAR[page]), ...patch }) });
const modelOf = (page: Page, phone = false): SplitModel => {
  const car = carBodyById(BRAKE_PAGE_CAR[page])!;
  return new SplitModel(car, brakesOf(car.id)!.spec, ['ice', 'dry'], { phone });
};
const placesOf = (model: SplitModel): { x: number[]; y: number[] } => ({ x: model.wheelsFromCg.map((w) => w.ahead), y: model.wheelsFromCg.map((w) => w.left) });

const made = new Map<string, StopRecord>();
const run = (r: StopRequest): StopRecord => {
  const key = JSON.stringify(r);
  if (!made.has(key)) made.set(key, stopRunOf(r).finish());
  return made.get(key)!;
};
const stopOf = (page: Page, change: Partial<SplitSetup> = {}): StopRecord => run(splitRequest({ ...factoryOf(page), ...change }));
const models = Object.fromEntries(PAGES.map((page) => [page, modelOf(page)])) as Record<Page, SplitModel>;
const playOf = (page: Page, change: Partial<SplitSetup> = {}): SplitPlayback => new SplitPlayback(stopOf(page, change), placesOf(models[page]), steeringRatioOf(BRAKE_PAGE_CAR[page]));
const cell = (r: StopRecord, i: number, at: number): number => r.data[i * STOP_STRIDE + at]!;

describe('the scene «A split road»', () => {
  it('is offered on both pages of the plan', () => {
    for (const page of PAGES) expect(scenesOfPage(page)).toContain('mu-split');
    expect(SCENE_MODULES.map((m) => m.id)).toContain('mu-split');
  });

  it('shows the record: the car, its forces and what turns it', () => {
    const play = playOf('floating');
    const { record } = play;
    const model = models.floating;
    const car = carBodyById(BRAKE_PAGE_CAR.floating)!;
    const tyre = tyreFor(car, factoryOf('floating').tyre);
    const peak = new PeakSlip(tyre.set);
    const { x, y } = placesOf(model);
    for (let i = 1; i < record.samples - 40; i += 11) {
      const m = play.at(i * record.sampleS);
      if (!play.going) continue;
      play.overlay(tyre.set, peak, { left: roadShare(factoryOf('floating').tyre, 'ice'), right: 1, patchM: M(0.2) }, model.overlay);
      model.updateSplit({ t: i * record.sampleS, x: m.x, y: m.y, yaw: m.yaw, pitch: 0, angle: m.angle, steer: m.steer }, play.moments.aside);
      expect(m.x).toBeCloseTo(cell(record, i, stopCarAt('x')), 2);
      let brakes = 0;
      for (let w = 0; w < 4; w++) {
        const fx = cell(record, i, stopWheelAt('fx', w));
        expect(model.overlay.fx[w]!).toBeCloseTo(fx, 0);
        // On a wheel that goes straight the moment is the force times half the track.
        const steer = w < 2 ? cell(record, i, stopCarAt('steer')) : 0;
        brakes += fx * (x[w]! * Math.sin(steer) - y[w]! * Math.cos(steer));
      }
      expect(Math.abs(model.overlay.yawNm - brakes)).toBeLessThan(5);
      expect(model.overlay.steer[0]).toBeCloseTo(cell(record, i, stopCarAt('steer')), 4);
      expect(model.overlay.steer[2]).toBe(0);
    }
    // The end is the record's own.
    expect(play.end.aside).toBeCloseTo(sampleStop(record, stopDuration(record), newStopMoment()).y, 6);
    expect(play.at(play.duration).x - record.result.reactionM).toBeCloseTo(record.result.brakingM, 0);
  });

  it('turns the front wheels and the car with the record', () => {
    const model = models.fixed;
    const pose = { t: 1, x: 10, y: 0.5, yaw: 0.2, pitch: 0, angle: [1, 1, 1, 1], steer: 0.1 };
    model.updateSplit(pose, 1000);
    model.group.updateWorldMatrix(true, true);
    const turned: THREE.Vector3[] = [];
    model.group.traverse((o) => {
      if (o instanceof THREE.Group && Math.abs(o.rotation.y - 0.1) < 1e-9) turned.push(o.getWorldPosition(new THREE.Vector3()));
    });
    expect(turned).toHaveLength(2);
    // The car turns about its centre of mass, which stays where the camera has it.
    model.wheelsFromCg.slice(0, 2).forEach(({ ahead, left }, i) => {
      expect(turned[i]!.x).toBeCloseTo(-10 * (ahead * Math.sin(0.2) + left * Math.cos(0.2)), 6);
      expect(turned[i]!.z).toBeCloseTo(-10 * (model.cgAheadM + ahead * Math.cos(0.2) - left * Math.sin(0.2)), 6);
    });
  });

  it('draws the pad as wide as a lost car needs', () => {
    // The furthest of a sweep over both cars, the tyres and the hands, 74 m: a car that spins on goes by chance, hence the room.
    const lost = playOf('fixed', { splitKmh: SPLIT_RANGES.splitKmh.max, tyre: 'semi', handRate: 15, handDelay: 0.8 });
    const far = Math.max(...lost.path(1).map(([, y]) => Math.abs(y)));
    expect(far).toBeGreaterThan(70);
    expect(far).toBeLessThan(0.8 * PAD_M);
    const ground = new SplitGround('ice', 'dry');
    let meshes = 0;
    ground.group.traverse((o) => (meshes += o instanceof THREE.Mesh ? 1 : 0));
    expect(meshes).toBe(1);
    ground.dispose();
  }, 60_000);

  it('has a card for every part, and a phone draws it with both arcs', () => {
    for (const page of PAGES) {
      const model = modelOf(page, true);
      const play = playOf(page);
      const path = play.path(0.5);
      model.setView('xray');
      model.setOwn(play.record, path);
      model.setOther(path);
      expect(model.overlays.layerOn('yaw')).toBe(true);
      model.group.traverse((o) => {
        const key = o.userData.part as string | undefined;
        // The body's card is the shared registry's.
        if (key?.startsWith('brk.')) expect(model.parts[key], key).toBeDefined();
      });
      expect(drawCalls(model.group), page).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
      model.dispose();
    }
  });
});

describe('the steering wheel', () => {
  it('goes by the ratio each car’s maker gives, which its axle is built to', () => {
    for (const page of PAGES) {
      const steering = evaluateSteering(catalogueChassis(catalogueEntry(BRAKE_PAGE_CAR[page])!.design))!;
      expect(steering.ratioCentre).toBeCloseTo(steeringRatioOf(BRAKE_PAGE_CAR[page]), 1);
    }
  });
});

describe('the controls', () => {
  const changes: Array<Partial<SplitSetup>> = [{ steers: false }, { handRate: 10 }, { handDelay: 0.1 }, unit('fixed', { selectLow: false }), unit('fixed', { yawDelay: false }), { onLeft: 'snow' }, { onRight: 'wet' }, { splitKmh: 60 }, { tyre: 'slick' }];

  it('each asks for another stop, which ends otherwise', () => {
    const own = factoryOf('fixed');
    const base = playOf('fixed');
    // No control is left out of the list.
    expect(new Set(changes.flatMap((c) => Object.keys(c)))).toEqual(new Set(Object.keys(own)));
    for (const change of changes) {
      const name = JSON.stringify(change);
      expect(splitRequest({ ...own, ...change }), name).not.toEqual(splitRequest(own));
      const other = playOf('fixed', change);
      const moved = Math.max(Math.abs(other.end.brakingM - base.end.brakingM), Math.abs(other.end.maxYaw - base.end.maxYaw), Math.abs(other.end.aside - base.end.aside));
      expect(moved, name).toBeGreaterThan(0.4);
    }
  }, 120_000);

  it('come back from the address beside the other scenes’ fields, and a link cannot ask for more than they offer', () => {
    const own = factoryOf('floating');
    const setup: SplitSetup = { ...unit('floating', { selectLow: false, yawDelay: false }), steers: false, handRate: 40, handDelay: 0.7, onLeft: 'wet', onRight: 'ice', splitKmh: 50, tyre: 'semi' };
    const balance = factorySetup(BRAKE_PAGE_CAR.floating, brakePage('floating')!.balance!);
    const b = setupQuery({ ...balance, bootKg: 100 }, balance, brakesB(setup.brakes, undefined)!).b!;
    const query = splitQuery(setup, own, b);
    expect(splitFromQuery(query as Record<string, string>, own)).toEqual(setup);
    expect(splitQuery(own, own, query.b!)).toEqual({ b, t: null });
    const wild = clampSplit({ steers: 'no', handRate: 1e9, handDelay: -3, onLeft: 'lava', onRight: 'ice', splitKmh: NaN, tyre: 7 }, own);
    expect(wild).toEqual({ ...own, handRate: SPLIT_RANGES.handRate.max, handDelay: SPLIT_RANGES.handDelay.min, onRight: 'ice', splitKmh: splitKmhMax({ onLeft: 'ice', onRight: 'ice' }) });
    expect(clampSplit({ ...wild }, own)).toEqual(wild);
  });

  it('open with the driver of the core', () => {
    const { hands } = splitRequest(factoryOf('fixed'));
    expect(hands!.rate).toBeCloseTo(DEFAULT_HANDS.rate, 9);
    expect(hands!.delayS).toBe(DEFAULT_HANDS.delayS);
  });
});

describe('what the page says', () => {
  it.each(PAGES)('%s: the hands keep the car in its lane, and let go it leaves with the pressure either way', (page) => {
    const own = factoryOf(page);
    expect(fateOf(playOf(page).end)).toBe('kept');
    for (const yawDelay of [true, false]) expect(fateOf(playOf(page, { steers: false, ...unit(page, { yawDelay }) }).end), String(yawDelay)).not.toBe('kept');
    const [held, gone] = [playOf(page).end, playOf(page, { steers: false }).end];
    expect(gone.brakingM).toBeLessThan(held.brakingM);
    expect(splitCompare(held, gone, own, otherHands(own))).toContain('лише тому');
    // The reason holds for the same tyres and rear brakes alone.
    expect(splitCompare(held, gone, own, { ...own, tyre: 'slick' })).toContain('не порівнюємо');
    expect(splitCompare(held, playOf(page, unit(page, { selectLow: false })).end, own, { ...own, ...unit(page, { selectLow: false }) })).not.toContain('лише тому');
  }, 60_000);

  it.each(PAGES)('%s: without the weaker wheel’s pressure at the rear not even the hands hold it', (page) => {
    expect(fateOf(playOf(page, unit(page, { selectLow: false })).end)).not.toBe('kept');
  }, 60_000);

  it.each(PAGES)('%s: the late hands of the note lose the car at once and hold it by degrees', (page) => {
    const late = LATE_HANDS[page]!;
    expect(clampSplit({ ...factoryOf(page), ...late }, factoryOf(page))).toEqual({ ...factoryOf(page), ...late });
    expect(fateOf(playOf(page, { ...late, ...unit(page, { yawDelay: false }) }).end)).not.toBe('kept');
    expect(fateOf(playOf(page, late).end)).toBe('kept');
    // The button of the note puts the two beside each other: the car as made, and A without the delay.
    const { b } = lateQuery(page, factoryOf(page), { b: brakesB(unit(page, { selectLow: false }).brakes, undefined)!, g: 'wet' });
    const query = { b: b! };
    expect(rememberedIn(query)).toEqual({ has: true, compared: true });
    expect(splitFromQuery(query, factoryOf(page))).toEqual({ ...factoryOf(page), ...late });
    expect(onRoadOf(splitFromQuery(query, factoryOf(page)), splitFromQuery(aQuery(query)!, factoryOf(page)))).toEqual({ ...factoryOf(page), ...late, ...unit(page, { yawDelay: false }) });
  }, 60_000);

  it.each(PAGES)('%s: the latest hands of the note hold the car, and a tenth of a second later they do not', (page) => {
    const last = LAST_HANDS[page]!;
    for (const [yawDelay, handDelay] of [[false, last.atOnce], [true, last.byDegrees]] as const) {
      const fate = (delay: number): string => fateOf(playOf(page, { handDelay: delay, ...unit(page, { yawDelay }) }).end);
      expect(fate(handDelay), `delay ${yawDelay}`).toBe('kept');
      expect(fate(Number((handDelay + SPLIT_RANGES.handDelay.step).toFixed(1))), `delay ${yawDelay}, later`).not.toBe('kept');
    }
  }, 60_000);

  it('has a card for every moment, and names the side the car goes to', () => {
    for (const steers of [true, false])
      for (const swap of [false, true]) {
        const setup = { ...factoryOf('fixed'), steers, ...(swap ? { onLeft: 'dry', onRight: 'ice' } as const : {}) };
        const play = playOf('fixed', setup);
        const titles = new Set<string>();
        for (let t = 0; t <= play.duration + 0.1; t += 0.05) {
          play.at(t);
          titles.add(splitCard(play, t, setup).title!);
        }
        const [to, from] = swap ? ['ліворуч', 'праворуч'] : ['праворуч', 'ліворуч'];
        expect(titles).toContain(`Авто крутить ${to}`);
        if (!steers) {
          expect(titles).toContain('Авто вже поза смугою');
          play.at(play.duration);
          expect(splitCard(play, play.duration, setup).text!).toContain(to);
          expect(splitCard(play, play.duration, setup).text!).not.toContain(from);
        } else expect(titles).toContain('Авто спинилося у своїй смузі');
      }
  }, 60_000);

  it.each(PAGES)('%s: the card’s figures are ones a road gives, though the anti-lock lets a whole side go', (page) => {
    // The better side holds by the ratio of the surfaces, a little more for the load that came forward.
    const most = 2 / roadShare(factoryOf(page).tyre, 'ice');
    for (const change of [{}, { steers: false }, { steers: false, ...unit(page, { yawDelay: false }), splitKmh: 40 }, unit(page, { selectLow: false, yawDelay: false })] as Array<Partial<SplitSetup>>) {
      const setup = { ...factoryOf(page), ...change };
      const play = playOf(page, change);
      let titles = 0;
      let last = '';
      for (let t: number = play.record.brakeAtS; t < play.duration; t += 1 / 60) {
        play.at(t);
        const { title, text } = splitCard(play, t, setup);
        const n = /у (\d+) раз/.exec(text ?? '');
        if (n) expect(Number(n[1]), `${JSON.stringify(change)} ${t}`).toBeLessThan(most);
        // The title goes by what the car does.
        if (title!.startsWith('Авто крутить') && Math.abs(play.moment.yawRate) > 0.05) expect(title).toBe(play.moment.yawRate > 0 ? 'Авто крутить ліворуч' : 'Авто крутить праворуч');
        if (title === 'Гальмує рівно') expect(Math.abs(play.moment.yaw)).toBeLessThan(0.06);
        if (title !== last) titles++;
        last = title!;
      }
      // It is read, so it does not follow the valves.
      expect(titles, JSON.stringify(change)).toBeLessThan(12);
    }
  }, 60_000);

  it('tells how a kept run differs', () => {
    const own = factoryOf('fixed');
    expect(differsText(own, own, 17)).toBe('те саме, що й зараз');
    expect(differsText(otherHands(own), own, 17)).toBe('руки відпустили');
    expect(differsText({ ...own, ...unit('fixed', { yawDelay: false }), tyre: 'slick' }, own, 17)).toContain('тиск росте одразу, ');
  });
});

describe('the plan', () => {
  it('fits both ways at one scale and lays them where the cars went', () => {
    const [a, b] = [playOf('floating'), playOf('floating', { steers: false })];
    const [now, other] = [a.path(0.5), b.path(0.5)];
    const s = splitPlan([now, other], LANE_HALF_M);
    for (const [x, y] of [...now, ...other]) {
      expect(s.x(x)).toBeGreaterThanOrEqual(0);
      expect(s.x(x)).toBeLessThanOrEqual(PLAN.w);
      expect(s.y(y)).toBeGreaterThanOrEqual(0);
      expect(s.y(y)).toBeLessThanOrEqual(PLAN.h - PLAN.bottom);
    }
    // Left is up, and a metre is as long across as along.
    expect(s.y(0) - s.y(1)).toBeCloseTo(s.x(1) - s.x(0), 9);
    expect(now.at(-1)![3]).toBeCloseTo(a.duration, 6);
    for (const p of strobes(now)) expect(now).toContain(p);
  });

  it('steps a visitor who wants less motion through moments in their order', () => {
    const at = stills(playOf('fixed'));
    expect(at.length).toBeGreaterThanOrEqual(3);
    expect([...at].sort((p, q) => p - q)).toEqual(at);
  });
});
