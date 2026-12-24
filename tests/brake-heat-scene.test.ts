// The scene 'Heat' of the brakes' pages (src/ui/brakes/heat-*.ts, src/scene/brakes/heat-model.ts): it plays the record of
// a run and nothing else, its arrows carry the record's watts, no control of its panel is dead, and it knows the two ways
// hot brakes fail from each other.

import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HEAT_STRIDE, heatCarChannel, heatDuration, heatWheelChannel, newHeatMoment, sampleHeat, type HeatRecord } from '../src/brakes/runs/heat-record.ts';
import { PEDAL_MAX } from '../src/brakes/pedal.ts';
import { Kmh } from '../src/brakes/units.ts';
import { heatRunOf } from '../src/data/brake-heat.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, type BrakePageId } from '../src/data/brake-links.ts';
import type { BrakeDesign } from '../src/brake-designer/design.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { brakePage, scenesOfPage } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { VAPOUR_MAX } from '../src/brakes/fluid.ts';
import type { CornerBrakeModel } from '../src/scene/brakes/corner-brake.ts';
import { HeatModel } from '../src/scene/brakes/heat-model.ts';
import { HEAT_WAYS } from '../src/scene/brakes/heat-legend.ts';
import { AP_WINDOW, heatScale, RUN_SHARE, timeAxis } from '../src/ui/brakes/heat-chart.ts';
import { HeatFailures, type HeatFailure } from '../src/ui/brakes/heat-failure.ts';
import { lapPower } from '../src/ui/brakes/heat-map.ts';
import { HeatPlayback, READABLE_PACE, STAND_PACE } from '../src/ui/brakes/heat-playback.ts';
import { HeatRunner, LATER, type HeatSlot } from '../src/ui/brakes/heat-runner.ts';
import { clampHeat, descentMaxKmh, factoryHeat, heatControls, heatFromQuery, heatQuery, heatRequest, heatSpec, runsOf, shapeOf, STAND, type HeatPage, type HeatSetup } from '../src/ui/brakes/heat-setup.ts';
import { failureCard, fluidPeak, heatFigures, highest, phaseText, pulseFigures, soakCard } from '../src/ui/brakes/heat-words.ts';
import { brakesB, brakesOn, pageBase, pageOptions, withOption } from '../src/ui/brakes/page-brakes.ts';
import { SCENE_MODULES } from '../src/ui/brakes/scenes.ts';
import { readChanges, writeChanges } from '../src/ui/brakes/changes.ts';
import { tyresOf } from '../src/ui/brakes/tyre-list.ts';
import { TEST_CIRCUIT, buildTrack } from '../src/vehicle/track.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';

const pageOf = (id: BrakePageId): HeatPage => {
  const car = carBodyById(BRAKE_PAGE_CAR[id])!;
  return { car: car.id, tyre: brakePage(id)!.balance!.tyre, laps: id === 'fixed', geared: 'engine' in car, vmaxKmh: car.published.vmaxKmh };
};
const kept = new Map<string, HeatRecord>();
const runOf = (setup: HeatSetup, page: HeatPage): HeatRecord => {
  const request = heatRequest(setup, page);
  const key = JSON.stringify(request);
  if (!kept.has(key)) kept.set(key, heatRunOf(request).finish());
  return kept.get(key)!;
};
/** The page's brakes with these fields of the panel. */
const made = (page: HeatPage, patch: Partial<BrakeDesign>): BrakeDesign => brakesOn(page.car, { ...pageBase(page.car), ...patch });
/** The GT4 on its iron discs, and what the visitor changes on them. */
const iron = (patch: Partial<BrakeDesign> = {}): BrakeDesign => brakesOn(fixed.car, { ...withOption(pageBase(fixed.car), pageOptions(fixed.car).find((o) => o.id === 'iron')!), ...patch });
const setupOf = (page: HeatPage, change: Partial<HeatSetup>): HeatSetup => clampHeat({ ...factoryHeat(page), ...change }, page);
/** The figures of the left panel for a setup, as numbers. */
const shown = (setup: HeatSetup, page: HeatPage): number[] => [...heatFigures(runOf(setup, page), setup.run, setup.axle, new HeatFailures(heatSpec(setup)).boils), ...pulseFigures(heatSpec(setup), setup.axle, shapeOf(setup))].map((f) => f.raw);

const fixed = pageOf('fixed');
const drum = pageOf('drum');

/** The kinds of failure over a run, and one of each. */
const failuresOf = (setup: HeatSetup, page: HeatPage): Map<string, { at: number; failure: HeatFailure }> => {
  const r = runOf(setup, page);
  const failures = new HeatFailures(heatSpec(setup));
  const m = newHeatMoment();
  const out = new Map<string, { at: number; failure: HeatFailure }>();
  for (let t = 0; t <= heatDuration(r); t += 1) {
    const failure = failures.at(sampleHeat(r, t, m));
    if (failure) out.set(failure.kind, { at: t, failure });
  }
  return out;
};

describe('the scene on the pages', () => {
  it('is a row of the scenes and is offered on all four pages', () => {
    expect(SCENE_MODULES.map((m) => m.id)).toContain('heat');
    for (const id of BRAKE_PAGE_IDS) expect(scenesOfPage(id), id).toContain('heat');
  });

  it('gives the laps to the car for the track alone, and a gear to the cars that have one', () => {
    expect(BRAKE_PAGE_IDS.map((id) => runsOf(pageOf(id)).includes('laps'))).toEqual([true, false, false, false]);
    expect(BRAKE_PAGE_IDS.map((id) => heatControls(pageOf(id)).has('gear'))).toEqual([true, true, true, false]);
    expect(descentMaxKmh(drum)).toBeLessThan(descentMaxKmh(fixed));
  });

  it('opens the GT4 on its ceramic discs and has the iron ones as the option', () => {
    expect(heatSpec(factoryHeat(fixed)).front).toMatchObject({ material: 'carbon-ceramic' });
    expect(heatSpec(setupOf(fixed, { brakes: iron() })).front).toMatchObject({ material: 'iron' });
  });
});

describe('the address', () => {
  it('carries the change alone and leaves the other scenes’ fields where they are', () => {
    const brakes = made(fixed, { padF: 'race', waterPct: 3.7 });
    const before = brakesB(brakes, writeChanges(undefined, { ebd: true }, { ebd: false }, ['ebd'])!)!;
    const setup = setupOf(fixed, { brakes, run: 'laps', laps: 4, tyre: 'slick' });
    const query = heatQuery(setup, fixed, before);
    expect(readChanges(query.b!)).toEqual({ ebd: true, brakes: { padF: 'race', waterPct: 3.7 }, run: 'laps', laps: 4 });
    expect(heatFromQuery({ b: query.b!, t: query.t! }, fixed)).toEqual(setup);
    expect(heatQuery(factoryHeat(fixed), fixed, undefined)).toEqual({ b: null, t: null });
  });

  it('takes nothing from a stranger’s link that the page cannot show', () => {
    expect(clampHeat({ brakes: { materialF: 'gold', brakeF: 'disc' }, run: 'laps', laps: 99, gear: 7, grade: NaN, tyre: 'rain' }, drum)).toEqual(factoryHeat(drum));
    expect(clampHeat({ laps: 99, pace: 0.1, speedKmh: 400 }, fixed)).toMatchObject({ laps: 15, pace: 0.6, speedKmh: 110 });
  });
});

describe('the playback', () => {
  const page = pageOf('floating');
  const record = runOf(setupOf(page, {}), page);
  const halt = record.result.standsAt!;

  it('shows the record’s own moments, stops with the car, and lets it stand only when told', () => {
    const p = new HeatPlayback();
    p.load(record, true);
    expect(p.advance(1)).toBe(0);
    p.toggle();
    const at: number[] = [];
    const playing = (): boolean => (p.state as string) === 'playing';
    while (playing()) {
      p.advance((READABLE_PACE.stops * 1) / 60);
      at.push(p.at);
    }
    expect(p.state).toBe('stopped');
    expect(p.at).toBe(halt);
    expect(at.every((t, i) => i === 0 || t > at[i - 1]!)).toBe(true);
    // What it shows at a sample's time is that sample.
    const m = newHeatMoment();
    for (let i = 1; i < record.samples; i += 97) {
      const row = i * HEAT_STRIDE;
      p.seek(record.data[row]!);
      sampleHeat(record, p.at, m);
      expect(m.t).toBe(record.data[row]);
      expect(m.bulk[0]).toBeCloseTo(record.data[row + heatWheelChannel('bulk', 0)]!, 3);
      expect(m.fluid[2]).toBeCloseTo(record.data[row + heatWheelChannel('fluid', 2)]!, 3);
    }
    p.restart('stopped');
    p.at = halt;
    expect(p.pace('stops', 'readable', 1)).toBe(STAND_PACE);
    expect(p.pace('stops', 'slowdown', 0.1)).toBe(STAND_PACE / 10);
    p.toggle();
    while (playing()) p.advance(5);
    expect(p.state).toBe('done');
    expect(p.at).toBe(heatDuration(record));
    expect(p.at - halt).toBeCloseTo(STAND, 1);
    p.toggle();
    expect([p.state, p.at]).toEqual(['playing', 0]);
  });

  it('waits at the end of a first part, and plays on from there when the rest has come', () => {
    const laps = setupOf(fixed, { run: 'laps', laps: 3 });
    const run = heatRunOf(heatRequest(laps, fixed));
    let part: HeatRecord | null = null;
    while (!run.advance(5)) part ??= run.early();
    expect(part).not.toBeNull();
    const p = new HeatPlayback();
    p.toggle();
    p.load(part!, false);
    for (let i = 0; i < 400; i++) p.advance(1);
    expect(p.state).toBe('playing');
    const waited = p.at;
    expect(waited).toBe(heatDuration(part!));
    expect(p.stand()).toBe(false);
    p.load(run.finish(), true);
    expect(p.at).toBe(waited);
    expect(p.advance(2)).toBe(2);
    expect(p.stand()).toBe(true);
    expect(p.standing).toBe(true);
  });

  it('refuses the first lap of another set while a later one is shown', () => {
    const setup = setupOf(fixed, { run: 'laps', laps: 3 });
    const run = heatRunOf(heatRequest({ ...setup, brakes: made(fixed, { padF: 'race' }) }, fixed));
    let part: HeatRecord | null = null;
    while (!run.advance(5)) part ??= run.early();
    const p = new HeatPlayback();
    p.toggle();
    const before = runOf(setup, fixed);
    expect(p.load(before, true)).toBe(true);
    const inTheThird = before.result.laps[2]!.at + 10;
    p.seek(inTheThird);
    expect(p.load(part!, false)).toBe(false);
    expect([p.at, p.state]).toEqual([inTheThird, 'playing']);
    expect(p.load(run.finish(), true)).toBe(true);
    expect(p.at).toBe(inTheThird);
  });

  it('keeps a standing car standing over a change of the brakes, and sets the other set beside it by the same rule', () => {
    const longer = runOf(setupOf(page, { brakes: made(page, { ducts: true }), bootKg: 200 }), page);
    const p = new HeatPlayback();
    p.load(record, true);
    p.stand();
    p.advance(120);
    expect(p.beside(longer)).toBeCloseTo(longer.result.standsAt! + 120, 6);
    p.load(longer, true);
    expect(p.at).toBeCloseTo(longer.result.standsAt! + 120, 6);
  });
});

describe('the controls', () => {
  const cases: ReadonlyArray<[page: string, HeatPage, HeatSetup, Partial<HeatSetup>]> = [
    ...([{ brakes: iron() }, { bootKg: 200 }, { tyre: 'slick' }, { axle: 'rear' }, { laps: 4 }, { pace: 0.9 }, { cool: true }, { runoutMm: 0.05 }, { depositMm: 0.01 }] as Partial<HeatSetup>[]).map(
      (change) => ['fixed', fixed, setupOf(fixed, { run: 'laps', laps: 3 }), change] as [string, HeatPage, HeatSetup, Partial<HeatSetup>],
    ),
    ...([{ grade: 0.12 }, { speedKmh: 40 }, { gear: '2' }, { run: 'stops' }, { bootKg: 200 }, { axle: 'rear' }] as Partial<HeatSetup>[]).map(
      (change) => ['drum', drum, setupOf(drum, { run: 'descent' }), change] as [string, HeatPage, HeatSetup, Partial<HeatSetup>],
    ),
  ];

  it.each(cases)('%s: no control is dead', { timeout: 60_000 }, (_, page, base, change) => {
    const setup = setupOf(page, { ...base, ...change });
    expect(setup, JSON.stringify(change)).not.toEqual(base);
    expect(shown(setup, page), JSON.stringify(change)).not.toEqual(shown(base, page));
  });

  it('has a case for every control of the pages', () => {
    const tried = (page: HeatPage): Set<string> => new Set(cases.filter((c) => c[1] === page).flatMap((c) => Object.keys(c[3])));
    const all = new Set([...tried(fixed), ...tried(drum)]);
    // What the panel changes on the brakes: tests/brake-panel.test.ts.
    for (const id of BRAKE_PAGE_IDS) for (const key of heatControls(pageOf(id))) expect(all, `${id}: ${key}`).toContain(key);
  });
});

describe('what the runs teach', () => {
  it('the first stop is the same on iron and on ceramic discs', () => {
    const first = (brakes: BrakeDesign): number => runOf(setupOf(fixed, { brakes }), fixed).result.stops[0]!.metres;
    expect(first(iron())).toBeCloseTo(first(pageBase(fixed.car)), 6);
  });

  // What the notes of the scene say of the page 'Stopping distance'.
  it('the first stop is within a few per cent of the stopping distance page’s, on the drums too', () => {
    const over = (page: HeatPage, tyre: TyreId): number => {
      const { data, result } = runOf(setupOf(page, { tyre }), page);
      const fromKmh = Kmh(data[heatCarChannel('v')]! * 3.6);
      return stopRunOf({ car: page.car, tyre, fromKmh }).finish().result.brakingM / result.stops[0]!.metres;
    };
    for (const id of BRAKE_PAGE_IDS.filter((page) => page !== 'drum')) {
      for (const tyre of (['classic', 'street', 'semi', 'slick'] as const).filter((offered) => tyresOf(pageOf(id).tyre).includes(offered))) expect(Math.abs(over(pageOf(id), tyre) - 1), `${id} ${tyre}`).toBeLessThan(0.04);
    }
    expect(Math.abs(over(drum, drum.tyre) - 1)).toBeLessThan(0.05);
    // Why the driver of the drums does not press all they can there.
    expect(stopRunOf({ car: drum.car, tyre: drum.tyre, fromKmh: Kmh(80), pedal: PEDAL_MAX }).finish().result.end).toBe('rollover');
  });

  it('standing still after the laps heats the fluid on while the disc cools', () => {
    const r = runOf(setupOf(fixed, { run: 'laps' }), fixed);
    const { standsAt, fluidAt, fluidMax } = r.result;
    const m = sampleHeat(r, standsAt!, newHeatMoment());
    expect(fluidAt).toBeGreaterThan(standsAt! + 300);
    expect(fluidMax).toBeGreaterThan(m.fluid[0]! + 30);
    const disc = m.bulk[0]!;
    expect(sampleHeat(r, fluidAt, m).bulk[0]).toBeLessThan(disc / 2);
  });

  it('old fluid boils after the stop, and the pedal goes further for the same foot', () => {
    const setup = setupOf(fixed, { brakes: iron({ waterPct: 3.7 }), run: 'laps', pace: 1 });
    const { at, failure } = failuresOf(setup, fixed).get('boiling')!;
    expect(at).toBeGreaterThan(runOf(setup, fixed).result.standsAt!);
    if (failure.kind !== 'boiling') throw new Error(failure.kind);
    expect(failure.fluid).toBeGreaterThan(failure.boils);
    expect(failure.travel).toBeGreaterThan(1.5 * failure.sound);
    // Fresh fluid in the same car holds.
    expect(failuresOf({ ...setup, brakes: iron() }, fixed).has('boiling')).toBe(false);
  });

  it('a slow lap before the stop costs the disc its heat and changes no lap before it', () => {
    const setup = setupOf(fixed, { brakes: iron(), run: 'laps', pace: 1 });
    const [at, eased] = [runOf(setup, fixed), runOf({ ...setup, cool: true }, fixed)];
    expect(eased.result.laps.slice(0, -1)).toEqual(at.result.laps);
    const slow = eased.result.laps.at(-1)!;
    expect(slow.cool).toBe(true);
    // Half the speed, but for the way on which the driver eases down to it.
    expect(slow.seconds / at.result.laps[0]!.seconds).toBeGreaterThan(1.8);
    expect(slow.seconds / at.result.laps[0]!.seconds).toBeLessThan(2);
    const m = newHeatMoment();
    const disc = (r: HeatRecord): number => sampleHeat(r, r.result.standsAt!, m).bulk[0]!;
    expect(disc(eased)).toBeLessThan(disc(at) - 150);
    expect(eased.result.fluidMax).toBeLessThan(at.result.fluidMax - 4);
    sampleHeat(eased, slow.at + 20, m);
    expect(phaseText(m, 'laps', setup.laps, eased.result.standsAt, false)).toBe('Повільне коло');
    // The map's thick line and the row of the pedal are the fast lap's.
    const length = buildTrack(TEST_CIRCUIT, 1).length;
    expect(Math.max(...lapPower(eased, length))).toBeCloseTo(Math.max(...lapPower(at, length)), -2);
    const pedal = (r: HeatRecord): number => heatFigures(r, 'laps', 'front', 230).find((f) => f.id === 'pedal')!.raw;
    expect(pedal(eased)).toBe(pedal(at));
  });

  it('a street pad fades at the limit, hot, and a race pad does not', () => {
    const setup = setupOf(fixed, { brakes: iron(), run: 'laps', pace: 1 });
    const { failure } = failuresOf(setup, fixed).get('fade')!;
    if (failure.kind !== 'fade') throw new Error(failure.kind);
    expect(failure.mu).toBeLessThan(0.8 * failure.cold);
    expect(failure.surface).toBeGreaterThan(400);
    expect(failuresOf({ ...setup, brakes: iron({ padF: 'race', padR: 'race' }) }, fixed).has('fade')).toBe(false);
  });
});

describe('the cards', () => {
  it('have every number in its place', () => {
    const failures: HeatFailure[] = [
      { kind: 'boiling', axle: 'front', fluid: 169, boils: 155, travel: 0.08, sound: 0.02, floored: true },
      { kind: 'fade', axle: 'rear', surface: 700, mu: 0.25, cold: 0.4, missing: 0.5, legOut: true },
    ];
    for (const { title, text } of [...failures.map((f) => failureCard(f)), ...[1, 3, 9].map((min) => soakCard(100, 60 * min, 130, min === 9, min === 3))]) {
      expect(title).not.toMatch(/[{}]|NaN|undefined/);
      expect(text).not.toMatch(/[{}]|NaN|undefined/);
    }
    expect(soakCard(100, 180, 130, false, false).text).toContain('найгарячішою буде через 3 хвилини');
    // The record ends while the fluid still gets hotter: that is not its peak.
    expect(soakCard(100, 900, 130, true, false).text).not.toContain('найгарячішою');
  });

  it('say that the car slows less only when the leg has no more', () => {
    const fade = { kind: 'fade', axle: 'front', surface: 500, mu: 0.3, cold: 0.4, missing: 0, legOut: false } as const;
    expect(failureCard(fade).title).not.toContain('гальмує слабше');
    expect(failureCard({ ...fade, missing: 1, legOut: true }).title).toContain('гальмує слабше');
    // The loaded E30's tenth stop on hot street pads is as long as its first: the foot pays, not the road.
    const page = pageOf('floating');
    const setup = setupOf(page, { bootKg: 200 });
    const { stops } = runOf(setup, page).result;
    expect([...failuresOf(setup, page).keys()]).toEqual(['fade']);
    expect(stops[9]!.metres).toBeCloseTo(stops[0]!.metres, 1);
    expect(stops[9]!.pedalN).toBeGreaterThan(1.15 * stops[0]!.pedalN);
  });

  it('name what the car does, and from what speed it stops', () => {
    const at = (setup: HeatSetup, page: HeatPage, before: number): string => {
      const r = runOf(setup, page);
      return phaseText(sampleHeat(r, r.result.standsAt! - before, newHeatMoment()), setup.run, 10, r.result.standsAt, before === 0);
    };
    expect(at(setupOf(drum, {}), drum, 1)).toBe('Гальмування 10 з 10');
    expect(at(setupOf(drum, { run: 'descent' }), drum, 1)).toBe('Гальмує внизу');
    expect(at(setupOf(drum, {}), drum, 0)).toBe('Стоїть 0 хв 00 с');
    // The car of the drums does not reach 100 km/h.
    const first = (page: HeatPage): string => heatFigures(runOf(setupOf(page, {}), page), 'stops', 'front', 230).find((f) => f.id === 'first')!.label;
    expect([first(drum), first(fixed)]).toEqual(['Перше гальмування, 80–0 км/год', 'Перше гальмування, 100–0 км/год']);
  });

  it('give the peak of the fluid of the brake shown', () => {
    const r = runOf(setupOf(fixed, { run: 'laps' }), fixed);
    const [front, rear] = [fluidPeak(r, 0), fluidPeak(r, 2)];
    expect(front.celsius).toBeCloseTo(r.result.fluidMax, 3);
    expect(front.celsius).toBeGreaterThan(rear.celsius + 30);
    for (const { at, rising } of [front, rear]) expect(rising).toBe(at === heatDuration(r));
  });
});

describe('the runner', () => {
  it('works on this thread without a worker, drops what is no longer wanted, and keeps what it has', async () => {
    const page = pageOf('floating');
    const runner = new HeatRunner();
    const heard: string[] = [];
    runner.ask('now', heatRequest(setupOf(page, { bootKg: 100 }), page), () => heard.push('dropped'));
    const request = heatRequest(setupOf(page, {}), page);
    const record = await new Promise<HeatRecord>((done) => runner.ask('now', request, (r, whole) => whole && done(r)));
    expect(record.data).toEqual(runOf(setupOf(page, {}), page).data);
    let again: HeatRecord | null = null;
    runner.ask('a', request, (r) => (again = r));
    expect(again).toBe(record);
    expect(heard).toEqual([]);
  });
});

describe('the runner’s queue', () => {
  it('lets a run wanted now go before what may be asked for later', async () => {
    const page = pageOf('floating');
    const runner = new HeatRunner();
    const heard: string[] = [];
    const ask = (slot: HeatSlot, bootKg: number): Promise<void> => new Promise((done) => runner.ask(slot, heatRequest(setupOf(page, { bootKg }), page), (_, whole) => whole && (heard.push(`${slot} ${bootKg}`), done())));
    for (const [i, slot] of LATER.entries()) void ask(slot, 50 + 10 * i);
    // The one of them that has become the run wanted goes on.
    const last = 50 + 10 * (LATER.length - 1);
    await ask('now', last);
    expect(heard).toEqual([`next ${last}`, `now ${last}`]);
  });
});

describe('the chart and the lap', () => {
  it('puts the laps between the estimates of their ducts', () => {
    const laps = (ducts: boolean): HeatRecord => runOf(setupOf(fixed, { run: 'laps', brakes: made(fixed, { ducts }) }), fixed);
    const top = (ducts: boolean): number => highest(laps(ducts), 'bulk', 0);
    expect(top(true)).toBeLessThan(top(false) - 40);
    const [warm, cool] = [laps(false), laps(true)];
    const setup = setupOf(fixed, { run: 'laps' });
    const rows = heatFigures(runOf(setup, fixed), 'laps', 'front', 230, false, { warm, cool });
    expect(rows.find((f) => f.id === 'band')!.value).toBe(`${Math.round(top(true))}–${Math.round(top(false))} °C`);
  });

  it('gives the stand a part of the width, and finds the time under a finger', () => {
    const axis = timeAxis(100, 1000);
    expect(axis.x(100)).toBe(RUN_SHARE);
    expect(axis.x(1000)).toBeCloseTo(1, 9);
    for (const t of [0, 30, 100, 550, 1000]) expect(axis.t(axis.x(t))).toBeCloseTo(t, 6);
    expect(heatScale(300, 230, false)).toBe(400);
    expect(heatScale(300, 230, true)).toBeGreaterThan(AP_WINDOW.to);
  });

  it('marks the braking zones of the site’s lap and leaves its straights bare', () => {
    const zones = lapPower(runOf(setupOf(fixed, { run: 'laps', laps: 3 }), fixed), buildTrack(TEST_CIRCUIT, 1).length);
    const most = Math.max(...zones);
    const hot = zones.filter((w) => w > 0.02 * most).length / zones.length;
    expect(most).toBeGreaterThan(50_000);
    expect(hot).toBeGreaterThan(0.05);
    expect(hot).toBeLessThan(0.5);
  });
});

describe('the model', () => {
  // The drum's cast surface is drawn on a canvas, which Node has not.
  beforeAll(() => {
    const context = new Proxy({}, { get: () => () => undefined, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const drawn = (model: HeatModel): number => {
    let calls = 0;
    model.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) calls += Array.isArray((o as THREE.Mesh).material) ? ((o as THREE.Mesh).material as THREE.Material[]).length : 1;
    });
    return calls;
  };

  it('has no bubbles in the air where the section cut took the calliper away', () => {
    const model = new HeatModel({ specs: [heatSpec(factoryHeat(fixed))], axle: 'front', detail: 'high' });
    const m = newHeatMoment();
    m.vapour.fill(VAPOUR_MAX);
    const bubbles = (): THREE.Vector3[] => {
      model.update({ spin: 0, turned: 0, dt: 0.3, moments: [m] });
      const mesh = model.units[0]!.flows.group.children.find((o) => (o as THREE.InstancedMesh).geometry?.type === 'IcosahedronGeometry') as THREE.InstancedMesh;
      const matrix = new THREE.Matrix4();
      return Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, matrix), matrix.clone())).filter((x) => x.elements[0]! > 0).map((x) => new THREE.Vector3().setFromMatrixPosition(x));
    };
    const { model: brake } = model.units[0]! as { model: CornerBrakeModel };
    model.setCut(false);
    const all = bubbles().length;
    model.setCut(true);
    const seen = bubbles();
    expect(seen.length).toBeGreaterThan(5);
    expect(seen.length).toBeLessThan(all);
    for (const { y, z } of seen) expect(brake.cutsAt(y, z)).toBe(false);
    model.dispose();
  });

  it.each(BRAKE_PAGE_IDS)('%s: draws the watts of the record on both axles, within a phone’s budget', (id) => {
    const page = pageOf(id);
    const setup = setupOf(page, { brakes: made(page, { waterPct: 3.7 }) });
    const r = runOf(setup, page);
    const m = sampleHeat(r, r.result.standsAt! - 1, newHeatMoment());
    for (const [axle, wheel] of [['front', 0], ['rear', 2]] as const) {
      const model = new HeatModel({ specs: [heatSpec(setup)], axle, detail: 'low' });
      model.setCut(true);
      model.setView('solid');
      model.update({ spin: 1, turned: 0.1, dt: 0.016, moments: [m] });
      expect(drawn(model), axle).toBeLessThanOrEqual(250);
      const { drawnW } = model.units[0]!.flows;
      const total = [...drawnW].reduce((sum, w) => sum + w, 0);
      const watts = HEAT_WAYS.reduce((sum, way) => sum + Math.max(0, m[({ vanes: 'toVanes', air: 'toAir', light: 'toLight', hub: 'toHub', pads: 'toPads', fluid: 'toFluid' } as const)[way]][wheel]!), 0);
      // A way of a few watts is left undrawn.
      expect(Math.abs(total - watts), axle).toBeLessThan(25);
      model.dispose();
    }
  });
});
