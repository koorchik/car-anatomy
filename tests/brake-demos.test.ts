// The demonstrations of the brakes' pages (src/ui/brakes/demos.ts, demo-steps.ts, demo-player.ts): every step is played
// here on the cores its scene plays it on, and every figure its words state is held to what comes out. And the page comes
// back as it was when the card closes.

import { describe, expect, it, vi } from 'vitest';
import { FMVSS_135, newPedalState, PedalChain, TEST_PEDAL, type PedalCar } from '../src/brakes/press.ts';
import { noFaults } from '../src/brakes/hydraulics.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { criticalDecelG, lockPoints } from '../src/brakes/balance.ts';
import { VALVE } from '../src/brakes/control.ts';
import { discPulse, PedalStand } from '../src/brakes/pedal-pulse.ts';
import { M } from '../src/brakes/units.ts';
import { panicStory } from '../src/brakes/runs/panic.ts';
import { heatDuration, newHeatMoment, sampleHeat, type HeatRecord } from '../src/brakes/runs/heat-record.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import type { EspRecord } from '../src/brakes/runs/esp-record.ts';
import { espSceneRunOf } from '../src/data/brake-esp-scene.ts';
import { heatRunOf } from '../src/data/brake-heat.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, type BrakePageId } from '../src/data/brake-links.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { sameDesign, type BrakeDesign } from '../src/brake-designer/design.ts';
import { brakesToSpec } from '../src/brake-designer/to-spec.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { brakePage, type BrakeSceneId } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import type { DemoEntry } from '../src/shell/section.ts';
import { demoFromRoute } from '../src/shell/demos.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { absFactory, absRequests, absShown, clampAbs } from '../src/ui/brakes/abs-setup.ts';
import { AbsPlayback, PedalTravel, type AbsStretch } from '../src/ui/brakes/abs-playback.ts';
import { FULL_PEDAL_G } from '../src/ui/brakes/balance-scene.ts';
import { BRAKE_DEMOS, brakeDemoAddress, demosOfPage, type BrakeDemoId } from '../src/ui/brakes/demos.ts';
import { DemoPlayer, type DemoStage } from '../src/ui/brakes/demo-player.ts';
import * as steps from '../src/ui/brakes/demo-steps.ts';
import { EspPlayback } from '../src/ui/brakes/esp-playback.ts';
import { clampEsp, espFactory, espRequest } from '../src/ui/brakes/esp-setup.ts';
import { FLAT_FACTORY, flatRequest } from '../src/ui/brakes/flat-setup.ts';
import { HeatFailures } from '../src/ui/brakes/heat-failure.ts';
import { clampHeat, factoryHeat, heatRequest, heatSpec, type HeatPage } from '../src/ui/brakes/heat-setup.ts';
import { clampPress, factoryPress, writeFaults, type PressSetup } from '../src/ui/brakes/press-setup.ts';
import { pageBase } from '../src/ui/brakes/page-brakes.ts';
import type { SceneDemo } from '../src/ui/brakes/scene.ts';
import { scenesHere } from '../src/ui/brakes/section.ts';
import { StopClock } from '../src/ui/brakes/stop-clock.ts';
import { clampSetup, factorySetup, pageShare, splitOf, type BrakeSetup } from '../src/ui/brakes/setup.ts';

const { DEMO_FACTS, demoSteps } = steps;
const carOf = (page: BrakePageId) => carBodyById(BRAKE_PAGE_CAR[page])!;
const specOf = (page: BrakePageId) => brakesOf(BRAKE_PAGE_CAR[page])!.spec;
/** The brakes a step puts on its page. */
const wornBy = (page: BrakePageId, { brakes }: { readonly brakes?: (made: BrakeDesign) => BrakeDesign }): { brakes: BrakeDesign } => {
  const made = pageBase(BRAKE_PAGE_CAR[page]);
  return { brakes: brakes ? brakes(made) : made };
};
/** The act of a step, of the scene the demonstration is listed with. */
function actOf<S extends BrakeSceneId>(id: BrakeDemoId, step: number, scene: S) {
  const { act } = demoSteps(id)[step]!;
  if ((act.scene as BrakeSceneId) !== scene) throw new Error(`${id} ${step} plays in ${act.scene}`);
  return act as Extract<typeof act, { scene: S }>;
}

/** A figure of the words is the one the page itself writes for the run beside them: rounded, and to the same digit. */
const reads = (run: number, words: number, digits = 0): void => expect(run.toFixed(digits)).toBe(words.toFixed(digits));

describe('the table', () => {
  it('has six, each in a scene its page shows, and opens each from its address', () => {
    expect(BRAKE_DEMOS.map((d) => d.id)).toEqual(['gt3-brakes', 'lost-circuit', 'abs-cycle', 'boiling', 'warped-disc', 'same-iron']);
    for (const demo of BRAKE_DEMOS) {
      expect(scenesHere(demo.page), demo.id).toContain(demo.scene);
      const route = parseRoute(brakeDemoAddress(demo));
      expect(route.section).toBe('brakes');
      expect(demoFromRoute(route, demosOfPage(demo.page))).toBe(demo.id);
      expect(formatRoute(route)).toBe(brakeDemoAddress(demo));
    }
  });

  it('has steps with a name and words, every number in its place, all in the scene listed', () => {
    for (const { id, scene } of BRAKE_DEMOS) {
      expect(demoSteps(id).length, id).toBeGreaterThanOrEqual(3);
      for (const { title, text, act } of demoSteps(id)) {
        expect(act.scene).toBe(scene);
        for (const words of [title, text]) expect(words, id).toMatch(/^[^{}]+$/);
        expect(text).not.toMatch(/NaN|undefined/);
      }
    }
  });

  it('sets only what the visitor’s own controls can', () => {
    for (const { id, page } of BRAKE_DEMOS)
      for (const { act } of demoSteps(id)) {
        const car = carOf(page);
        const { balance } = brakePage(page)!;
        const { brakes } = wornBy(page, act);
        // A step that wears something changes something, and only what a panel of the page could.
        expect(sameDesign(brakes, pageBase(car.id))).toBe(act.brakes === undefined);
        if (act.scene === 'balance') {
          const factory = factorySetup(car.id, balance!);
          expect(clampSetup({ ...factory, brakes, ...act.setup }, factory)).toEqual({ ...factory, brakes, ...act.setup });
        } else if (act.scene === 'press') {
          const factory = factoryPress(car.id);
          expect(clampPress({ ...factory, brakes, ...act.setup }, factory)).toEqual({ ...factory, brakes, ...act.setup });
        } else if (act.scene === 'abs') {
          const factory = absFactory(car.id, balance!.tyre);
          expect(clampAbs({ ...factory, ...act.setup }, factory)).toEqual({ ...factory, ...act.setup });
        } else if (act.scene === 'esp') {
          const factory = espFactory('fixed', car.id, balance!.tyre);
          expect(clampEsp({ ...factory, brakes, surface: undefined, ...act.setup }, factory)).toMatchObject({ brakes, ...act.setup });
        } else {
          const heat = heatPage(page);
          expect(clampHeat({ ...factoryHeat(heat), brakes, ...act.setup }, heat)).toEqual({ ...factoryHeat(heat), brakes, ...act.setup });
        }
      }
  });
});

describe('the GT3’s brakes on the lighter-tailed car', () => {
  const f = DEMO_FACTS.gt3;
  const car = carOf('fixed');
  const balance = brakePage('fixed')!.balance!;
  const made = brakeCarOf(car);
  const factory = factorySetup(car.id, balance);
  const flatOut = (step: number) => {
    const act = actOf('gt3-brakes', step, 'balance');
    expect(act.does).toBe('flat-out');
    const setup: BrakeSetup = { ...factory, ...wornBy('fixed', act), ...act.setup };
    const record = stopRunOf(flatRequest(car.id, balance, setup, FLAT_FACTORY, car.published.vmaxKmh, FULL_PEDAL_G)).finish();
    return { record, story: panicStory(record) };
  };

  it('1: the split is ideal for the 911 at a deceleration it is not for the GT4', () => {
    const twin = brakeCarOf(carBodyById(balance.twin!.car)!);
    expect(made.frontShare).toBeCloseTo(f.gt4Front, 2);
    expect(twin.frontShare).toBeCloseTo(f.gt3Front, 2);
    expect(pageShare(factory.brakes, balance)).toBeCloseTo(f.share, 3);
    reads(criticalDecelG(made, balance.frontForceShare), f.idealGt4G, 2);
    reads(criticalDecelG(twin, balance.frontForceShare), f.idealGt3G, 2);
    // Beyond it, and not before, the rear is the one that has less left.
    for (const [car, g] of [[made, f.idealGt4G], [twin, f.idealGt3G]] as const)
      for (const [mu, first] of [[g - 0.05, 'front'], [g + 0.05, 'rear']] as const)
        expect(lockPoints(car, splitOf(factory, balance), { mu, slideMu: mu }, 2).first, `${car.frontShare} ${mu}`).toBe(first);
  });

  it('2: as made, the rear locks first and turns the car round', { timeout: 60_000 }, () => {
    const { record, story } = flatOut(1);
    expect(FLAT_FACTORY.flatKmh).toBe(f.kmh);
    expect(story.kind).toBe('spin');
    expect(story.rearAtS!).toBeLessThan(story.frontAtS ?? Infinity);
    expect(Math.abs(record.result.yaw) * (180 / Math.PI)).toBeCloseTo(f.spinDeg, 0);
    expect(Math.round(record.result.brakingM)).toBe(f.spinM);
  });

  it('3: with more to the front it stays straight and stops later', { timeout: 60_000 }, () => {
    const { record, story } = flatOut(2);
    expect(story.frontAtS!).toBeLessThan(story.rearAtS ?? Infinity);
    expect(Math.abs(record.result.yaw) * (180 / Math.PI)).toBeLessThan(2);
    expect(Math.round(record.result.brakingM)).toBe(f.straightM);
    expect(f.straightM).toBeGreaterThan(f.spinM);
  });

  it('4: in the wet the same factory split locks the front first', { timeout: 60_000 }, () => {
    expect(actOf('gt3-brakes', 3, 'balance').brakes).toBeUndefined();
    const { story } = flatOut(3);
    expect(story.frontAtS!).toBeLessThan(story.rearAtS ?? Infinity);
    const { first, front } = lockPoints(made, splitOf(factory, balance), tyreGrip(car, factory.tyre, 'wet'), FULL_PEDAL_G);
    expect(first).toBe('front');
    expect(front!).toBeCloseTo(f.wetG, 2);
  });
});

describe('a lost circuit', () => {
  const f = DEMO_FACTS.circuit;
  const own = specOf('drum');
  const factory = factoryPress(BRAKE_PAGE_CAR.drum);
  const car = pedalCar('drum');
  const footN = new PedalChain(brakesToSpec(factory.brakes), car).footAsking(1);
  const pressed = (setup: PressSetup) => {
    const chain = new PedalChain(brakesToSpec(setup.brakes), car);
    const faults = writeFaults(setup, noFaults());
    const state = chain.solve(footN, faults, newPedalState());
    const [askedG, slowsG, mm] = [state.askedG, state.slowsG, 1000 * state.line.pedalTravelM];
    return { askedG, slowsG, mm, most: chain.solve(TEST_PEDAL, faults, state).slowsG };
  };
  const step = (i: number) => pressed({ ...factory, ...wornBy('drum', actOf('lost-circuit', i, 'press')), ...actOf('lost-circuit', i, 'press').setup });

  it('1: the sound brakes give 1 g for this foot', () => {
    reads(footN, f.footN);
    const { askedG, mm } = step(0);
    expect(askedG).toBeCloseTo(1, 6);
    reads(mm, f.travelMm);
  });

  it('2 and 3: without the rear most is left, without the front less than the standard asks', () => {
    const [rear, front] = [step(1), step(2)];
    reads(rear.askedG, f.rearLostG, 2);
    // The front tyres hold all of it: what the brakes ask is what the car does.
    expect(rear.slowsG).toBeCloseTo(rear.askedG, 6);
    reads(rear.mm, f.rearLostMm);
    reads(front.askedG, f.frontLostG, 2);
    expect(front.slowsG).toBeCloseTo(front.askedG, 6);
    reads(front.mm, f.frontLostMm);
    reads(front.most, f.frontLost500G, 2);
    expect(front.most).toBeLessThan(FMVSS_135.failedG);
    expect(FMVSS_135.failedG).toBeCloseTo(f.requiredG, 2);
    expect(factory.brakes.circuits).toBe('front-rear');
  });

  it('4: diagonal circuits always leave a front brake', () => {
    const { askedG, slowsG, most } = step(3);
    reads(askedG, f.diagonalFirstG, 2);
    expect(slowsG).toBeCloseTo(askedG, 6);
    reads(most, f.diagonalFirst500G, 2);
    expect(most).toBeGreaterThan(FMVSS_135.failedG);
    expect(own.booster.kind).toBe('line-vacuum');
  });
});

describe('one cycle of the ABS', () => {
  const f = DEMO_FACTS.abs;
  const spec = specOf('floating');
  const factory = absFactory(BRAKE_PAGE_CAR.floating, brakePage('floating')!.balance!.tyre);
  const WHEEL = 1;
  const play = new AbsPlayback(absShown(stopRunOf(absRequests({ ...factory, ...actOf('abs-cycle', 0, 'abs').setup }).withAbs).finish()));
  const travel = new PedalTravel(play.record, new PedalStand(spec));
  const parts = (['rise', 'release', 'refill', 'whole'] as const satisfies readonly AbsStretch[]).map((part) => play.stretch(part, WHEEL));
  const bar = (t: number): number => play.at(t).pressure[WHEEL]! / 1e5;

  it('goes from one step to the next without a gap', () => {
    expect([0, 1, 2, 3].map((i) => actOf('abs-cycle', i, 'abs').stretch)).toEqual(['rise', 'release', 'refill', 'whole']);
    const [rise, release, refill, whole] = parts as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
    expect(rise[0]).toBe(play.record.brakeAtS);
    expect(release[0]).toBeCloseTo(rise[1], 3);
    expect(refill[0]).toBeCloseTo(release[1], 3);
    expect(whole).toEqual([play.record.brakeAtS, play.duration]);
    // Each part of the cycle takes some seconds on the screen: neither gone at once nor a wait.
    for (const [from, until] of [rise, release, refill]) expect((until - from) / demoSteps('abs-cycle')[0]!.factor!).toBeGreaterThan(1.5);
    expect((refill[1] - release[0]) / 0.02).toBeLessThan(15);
  });

  it('stands at the end of a step with the valves that its words are about', () => {
    expect(parts.slice(0, 3).map(([, until]) => play.at(until).valve[WHEEL])).toEqual([VALVE.build, VALVE.dump, VALVE.hold]);
    expect(play.pumping(parts[1]![1])).toBe(true);
    // The wheel is on its way back while the outlet is still open, and rolls when the fluid returns.
    const slipAt = (t: number): number => -play.at(t).slip[WHEEL]!;
    expect(slipAt(parts[1]![1])).toBeLessThan(slipAt((parts[1]![0] + parts[1]![1]) / 2) - 0.03);
  });

  it('has the pressures and the slip that the words state', () => {
    const [rise, release, refill] = parts;
    reads(play.first(VALVE.hold, WHEEL)! - rise![0], f.stopsS, 2);
    reads(bar(play.first(VALVE.hold, WHEEL)!), f.stopsBar);
    expect(rise![1] - rise![0]).toBeCloseTo(f.riseS, 2);
    reads(bar(rise![1]), f.topBar);
    reads(-100 * play.at(rise![1]).slip[WHEEL]!, 100 * f.slip);
    reads(bar(release![1]), f.heldBar);
    reads(bar(refill![1]), f.againBar);
    const cycles = play.record.result.cyclesPerS[WHEEL]!;
    expect(Math.round(cycles)).toBe(f.cycles);
    expect(1 / cycles).toBeCloseTo(f.cycleS, 2);
  });

  it('lifts the pedal while the valve lets pressure out and lowers it while it comes back', () => {
    const [, release, refill] = parts;
    expect(travel.at(release![1])).toBeLessThan(travel.at(release![0]) - 0.5);
    expect(travel.at(refill![1])).toBeGreaterThan(travel.at(refill![0]) + 1);
    // Many times over the stop: it trembles.
    let ups = 0;
    for (let t = parts[0]![1], falling = false; t < play.duration - 0.3; t += 0.01) {
      const now = travel.at(t + 0.01) < travel.at(t) - 0.05;
      if (now && !falling) ups++;
      falling = now;
    }
    expect(ups).toBeGreaterThan(10);
    // Within the pedal's own way, and enough of it to be drawn.
    expect(travel.most).toBeLessThan(80);
    expect(travel.most - travel.least).toBeGreaterThan(3);
  });

  it('plays a part and stands at its end, and the button goes on from there', () => {
    const clock = new StopClock();
    clock.load(0, 0.4, 4);
    clock.play(0.4, 0.44);
    for (let i = 0; i < 300; i++) clock.frame(1 / 60, 0.02);
    expect([clock.state, clock.t]).toEqual(['held', 0.44]);
    const back = clock.keep();
    clock.toggle();
    clock.frame(1, 1);
    expect(clock.t).toBeCloseTo(1.44, 9);
    back();
    expect([clock.state, clock.t]).toEqual(['held', 0.44]);
  });
});

describe('the same hardware as the anti-lock', () => {
  const f = DEMO_FACTS.iron;
  const factory = espFactory('fixed', BRAKE_PAGE_CAR.fixed, brakePage('fixed')!.balance!.tyre);
  const setupOf = (step: number) => clampEsp({ ...factory, surface: undefined, tyre: undefined, ...wornBy('fixed', actOf('same-iron', step, 'esp')), ...actOf('same-iron', step, 'esp').setup }, factory);
  const playOf = (setup: ReturnType<typeof setupOf>): EspPlayback => {
    const run = espSceneRunOf(espRequest(setup));
    while (!run.advance(1000));
    return new EspPlayback(run.finish() as EspRecord, { x: [1, 1, -1, -1], y: [1, -1, 1, -1] });
  };
  const [bare, own, start] = [0, 1, 2].map((i) => playOf(setupOf(i))) as [EspPlayback, EspPlayback, EspPlayback];
  const top = (play: EspPlayback): number => Math.max(...play.pressures());
  const dwell = (play: EspPlayback) => play.record.result as Extract<EspRecord['result'], { event: 'dwell' }>;

  it('steers both cars alike, one of them without the unit', () => {
    expect([setupOf(0).dwellKmh, setupOf(1).dwellKmh]).toEqual([f.kmh, f.kmh]);
    expect({ ...setupOf(0), brakes: null }).toEqual({ ...setupOf(1), brakes: null });
    expect([setupOf(0).brakes.esp, setupOf(0).brakes.abs, setupOf(1).brakes.esp]).toEqual([false, true, true]);
  });

  it('has the turn that is left, the angle and the pressures that the words state', () => {
    reads(100 * dwell(bare).first, 100 * f.leftBare);
    reads((180 / Math.PI) * dwell(bare).slip, f.slipBareDeg);
    expect(top(bare)).toBe(0);
    reads(Math.abs(100 * dwell(own).first), 100 * f.left);
    reads((180 / Math.PI) * dwell(own).slip, f.slipDeg);
    reads(top(own), f.bar);
  });

  it('starts with the rear left wheel on ice held by the pump, and goes as far as the words say', () => {
    expect(setupOf(2)).toMatchObject({ surface: 'ice', gasPlace: 'side' });
    reads(top(start), f.startBar);
    reads(start.duration, f.seconds);
    reads(start.wayM, f.wayM);
    reads(playOf({ ...setupOf(2), brakes: setupOf(0).brakes }).wayM, f.wayBareM);
    start.at(1);
    expect(start.now.wheel).toBe(2);
  });
});

describe('the fluid after the finish', () => {
  const f = DEMO_FACTS.boiling;
  const page = heatPage('fixed');
  const setupOf = (step: number) => clampHeat({ ...factoryHeat(page), ...wornBy('fixed', actOf('boiling', step, 'heat')), ...actOf('boiling', step, 'heat').setup }, page);
  const [old, , fresh] = [0, 1, 2].map((i) => heatRunOf(heatRequest(setupOf(i), page)).finish()) as [HeatRecord, HeatRecord, HeatRecord];
  const m = newHeatMoment();

  /** The first moment of a boil, and the deepest the pedal then goes. */
  const boil = (record: HeatRecord, step: number) => {
    const failures = new HeatFailures(heatSpec(setupOf(step)));
    let first: number | null = null;
    let [sunk, sound] = [0, 0];
    for (let t = 0; t <= heatDuration(record); t += 1) {
      const failure = failures.at(sampleHeat(record, t, m));
      if (failure?.kind !== 'boiling') continue;
      first ??= t;
      if (failure.travel > sunk) [sunk, sound] = [failure.travel, failure.sound];
    }
    return { first, sunk, sound, boils: failures.boils };
  };

  it('1: is cool at the finish, whatever the disc is', () => {
    expect(setupOf(0).laps).toBe(f.laps);
    expect(old.result.laps).toHaveLength(f.laps);
    sampleHeat(old, old.result.standsAt!, m);
    reads(m.bulk[0]!, f.discC);
    reads(m.fluid[0]!, f.fluidC);
  });

  it('2: boils while the car stands, not before, and the pedal sinks', () => {
    const { first, sunk, sound, boils } = boil(old, 1);
    expect(heatRequest(setupOf(1), page)).toEqual(heatRequest(setupOf(0), page));
    expect(Math.round(boils)).toBe(f.boilsOldC);
    expect(first).not.toBeNull();
    reads((first! - old.result.standsAt!) / 60, f.minutes, 1);
    expect(Math.round(1000 * sunk)).toBe(f.sunkMm);
    expect(Math.round(1000 * sound)).toBe(f.soundMm);
  });

  it('3: does not boil when it is fresh and a slow lap has cooled the disc', () => {
    const { first, boils } = boil(fresh, 2);
    expect(first).toBeNull();
    expect(Math.round(boils)).toBe(f.boilsFreshC);
    expect(fresh.result.laps.at(-1)!.cool).toBe(true);
    sampleHeat(fresh, fresh.result.standsAt!, m);
    reads(m.bulk[0]!, f.discCoolC);
    reads(fresh.result.fluidMax, f.peakC);
  });
});

describe('the «warped» disc', () => {
  const f = DEMO_FACTS.warped;
  const page = heatPage('floating');
  const setupOf = (step: number) => clampHeat({ ...factoryHeat(page), ...actOf('warped-disc', step, 'heat').setup }, page);
  const pulse = (step: number) => {
    const { runoutMm, depositMm } = setupOf(step);
    return discPulse(specOf('floating'), 'front', { runoutM: M(runoutMm / 1000), depositM: M(depositMm / 1000) })!;
  };

  it('1: a run-out five times the print moves no fluid', () => {
    expect(setupOf(0).runoutMm).toBe(f.runoutMm);
    expect(pulse(0).followsM).toBeGreaterThan(4e-5);
    expect(pulse(0).pedalM).toBe(0);
  });

  it('2: the print kicks the pedal once a turn', () => {
    expect(setupOf(1).depositMm).toBe(f.depositMm);
    expect(f.runoutMm / f.depositMm).toBeCloseTo(5, 9);
    expect(1000 * pulse(1).pedalM).toBeCloseTo(f.pedalMm, 2);
    const turns = f.kmh / 3.6 / (2 * Math.PI * tyreRadiiM(carOf('floating')).front);
    expect(Math.round(turns)).toBe(f.turnsPerS);
  });

  it('3: ten stops heat the disc to less than what changes the iron', () => {
    const { stops } = heatRunOf(heatRequest(setupOf(2), page)).finish().result;
    const hottest = Math.max(...stops.map((s) => s.after[0]));
    expect(stops).toHaveLength(10);
    reads(hottest, f.discC);
    expect(Math.max(...stops.map((s) => s.face[0]))).toBeLessThan(f.structureC - 100);
  });
});

describe('the player', () => {
  /** A page that keeps what it is told, without a browser. */
  function stageOf(page: BrakePageId, query: Record<string, string>) {
    const log: string[] = [];
    const first = scenesHere(page)[0]!;
    const demoOf = (id: BrakeSceneId): SceneDemo => ({ play: (act) => log.push(`play ${act.scene}`), keep: () => (log.push(`keep ${id}`), () => log.push(`resume ${id}`)) });
    const state = { query, scene: (query.s ?? first) as BrakeSceneId, mode: 'real', factor: 1, offered: [] as readonly DemoEntry[], worn: false, current: null as { id: string; step: number } | null, here: true };
    const demos = {
      offer: (list: readonly DemoEntry[]) => (state.offered = list),
      // What the shell does (src/shell/demos.ts): the section first, and then the address.
      open: (id: string | null, step = 0): void => {
        const was = state.current;
        const entryOf = (of: string): DemoEntry => state.offered.find((d) => d.id === of)!;
        if (id !== null) state.query = { ...state.query, demo: id };
        if (was && was.id !== id) {
          state.current = null;
          entryOf(was.id).close!();
          if (state.query.demo === was.id) delete state.query.demo;
        }
        if (id === null) return;
        state.current = { id, step };
        entryOf(id).run(step, {} as HTMLElement);
      },
      get current() {
        return state.current;
      },
      follow: () => log.push('words'),
    };
    const stage = {
      ctx: {
        demos,
        time: { get mode() { return state.mode; }, get factor() { return state.factor; }, open: (mode: string, factor = 1) => (Object.assign(state, { mode, factor }), true) },
        // The panels are the shell's to close and bring back (src/shell/demo-room.ts): the player must not touch them.
        panels: { relayout: () => undefined },
      },
      get present() { return state.here; },
      get scene() { return { id: state.scene, demo: demoOf(state.scene) }; },
      wear: (brakes: unknown) => (state.worn = brakes !== undefined),
      settle: () => log.push('settle'),
      turnTo: (id: BrakeSceneId, drop: string | null) => {
        const { demo, s: _s, ...rest } = state.query;
        state.query = { ...rest, ...(demo && demo !== drop ? { demo } : {}), ...(id === first ? {} : { s: id }) };
        state.scene = id;
        log.push(`turn ${id}`);
      },
    } as unknown as DemoStage;
    const trace = class { draw(): void {} };
    const player = new DemoPlayer(stage, () => Promise.resolve({ ...steps, PedalTrace: trace } as never));
    player.offer(page);
    return { state, log, player, demos };
  }
  const windowed = async (work: () => Promise<void>): Promise<void> => {
    vi.stubGlobal('window', { innerWidth: 1440 });
    try {
      await work();
    } finally {
      vi.unstubAllGlobals();
    }
  };

  it('turns to the scene, plays, and gives the page back as it was', () =>
    windowed(async () => {
      const before = { b: 'eyJ4IjoxfQ', s: 'press' };
      const { state, log, player, demos } = stageOf('fixed', { ...before });
      demos.open('boiling');
      player.frame();
      expect(log).toEqual([]);
      await Promise.resolve();
      player.frame();
      expect(log).toEqual(['words', 'settle', 'keep press', 'turn heat', 'play heat']);
      expect(state).toMatchObject({ scene: 'heat', mode: 'readable', query: { demo: 'boiling', s: 'heat' } });
      demos.open('boiling', 1);
      player.frame();
      expect(log.at(-1)).toBe('play heat');
      demos.open(null);
      expect(log.slice(-2)).toEqual(['turn press', 'resume press']);
      expect(state).toMatchObject({ scene: 'press', mode: 'real', factor: 1 });
      expect(state.query).toEqual(before);
    }));

  it('puts back what a scene keeps beside its address when the demonstration plays in the same one', () =>
    windowed(async () => {
      const { log, player, demos } = stageOf('fixed', {});
      demos.open('gt3-brakes');
      await Promise.resolve();
      player.frame();
      demos.open(null);
      expect(log).toEqual(['words', 'settle', 'keep balance', 'play balance', 'turn balance', 'resume balance']);
    }));

  it('goes from one demonstration to another by way of the page as it was', () =>
    windowed(async () => {
      const { state, player, demos } = stageOf('floating', {});
      demos.open('abs-cycle');
      await Promise.resolve();
      player.frame();
      expect(state).toMatchObject({ mode: 'slowdown', factor: 0.02 });
      demos.open('warped-disc');
      expect(state.query).toEqual({ demo: 'warped-disc' });
      player.frame();
      expect(state).toMatchObject({ scene: 'heat', query: { demo: 'warped-disc', s: 'heat' } });
      demos.open(null);
      expect([state.scene, state.mode, state.query]).toEqual(['press', 'real', {}]);
    }));

  it('leaves everything as it stands when a hand on a control takes over, or the address moves on', () =>
    windowed(async () => {
      const { state, log, player, demos } = stageOf('drum', { s: 'heat' });
      demos.open('lost-circuit');
      await Promise.resolve();
      player.frame();
      player.touched();
      expect(state.current).toBeNull();
      expect(state.scene).toBe('press');
      expect(state.query.demo).toBeUndefined();
      expect(log.filter((l) => l.startsWith('turn'))).toEqual(['turn press']);
      demos.open('lost-circuit');
      player.frame();
      expect(player.moveOn()).toMatchObject({ scene: 'press', mode: 'real', factor: 1 });
      demos.open(null);
      expect(state.scene).toBe('press');
    }));

  it('tells the pace of before when the address leads on under it', () =>
    windowed(async () => {
      const { state, player, demos } = stageOf('floating', { s: 'heat' });
      demos.open('warped-disc');
      await Promise.resolve();
      player.frame();
      expect(state).toMatchObject({ mode: 'slowdown' });
      expect(player.moveOn()).toMatchObject({ scene: 'heat', mode: 'real', factor: 1 });
      expect(player.moveOn()).toBeNull();
    }));

  it('is offered on every page that has one', () => {
    for (const page of BRAKE_PAGE_IDS) expect(stageOf(page, {}).state.offered.map((d) => d.id)).toEqual(BRAKE_DEMOS.filter((d) => d.page === page).map((d) => d.id));
  });
});

function heatPage(id: BrakePageId): HeatPage {
  const car = carOf(id);
  return { car: car.id, tyre: brakePage(id)!.balance!.tyre, laps: id === 'fixed', geared: 'engine' in car, vmaxKmh: car.published.vmaxKmh };
}

function pedalCar(id: BrakePageId): PedalCar {
  const car = carOf(id);
  const radii = tyreRadiiM(car);
  return { ...brakeCarOf(car), radii: { front: M(radii.front), rear: M(radii.rear) }, mu: tyreGrip(car, brakePage(id)!.balance!.tyre, 'dry').mu };
}
