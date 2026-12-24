// The six demonstrations of the tyres' pages (stage T7): every step is run on the core here, and what its words claim is
// held to what the model gives. The figures in the words are written by the same functions, so the tests look at the
// claims: who holds the bend, what grew and what did not, which run is the fastest.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { kmhToMps, KmPerH, mpsToKmh, Newtons, Radians, SlipRatio } from '../src/shared/units.ts';
import { AttackRun } from '../src/tyres/attack.ts';
import { treadMarks, treadState } from '../src/tyres/warmth.ts';
import { tyrePoint } from '../src/vehicle/tyre-curves.ts';
import { TYRE_IDS, type TyreId } from '../src/vehicle/vehicle.ts';
import { specOf } from '../src/ui/tyres/attack-job.ts';
import { hottestWheel, wheelTreads } from '../src/ui/tyres/attack-moment.ts';
import { allowed as allowedRun, coldBar, settingsOf, type AttackState } from '../src/ui/tyres/attack-state.ts';
import { compare } from '../src/ui/tyres/compare.ts';
import { demosOfPage, TYRE_DEMOS, type TyreDemoId } from '../src/ui/tyres/demo-list.ts';
import type { DemoEntry, DemoStep } from '../src/shell/section.ts';
import { TyreDemoPlayer, type DemoStage, type TyreDemoStep } from '../src/ui/tyres/demo-player.ts';
import { aheadFrom, fadeOf, steps as attackSteps, type Runs } from '../src/ui/tyres/demo-steps-attack.ts';
import { laneOf, steps as compareSteps } from '../src/ui/tyres/demo-steps-compare.ts';
import { areaOf, floatsSooner, stepsOf } from '../src/ui/tyres/demo-steps-type.ts';
import { readPatch } from '../src/ui/tyres/patch-reading.ts';
import { patchStateOf } from '../src/ui/tyres/patch-state.ts';
import { WET_CHANGE } from '../src/ui/tyres/says.ts';
import { allowed } from '../src/ui/tyres/state.ts';
import { readWater, waterStateOf } from '../src/ui/tyres/water-reading.ts';

const sentences = (text: string): number => text.split(/[.?!](?=\s|$)/).filter((part) => /\S/.test(part)).length;

/** What the brief asks of every demonstration's words. */
function wellSaid(id: TyreDemoId, texts: readonly { title: string; text: string }[]): void {
  expect(texts.length, id).toBeGreaterThanOrEqual(3);
  expect(texts.length, id).toBeLessThanOrEqual(5);
  for (const { title, text } of texts) {
    expect(title, id).toMatch(/\S/);
    expect(sentences(text), text).toBeLessThanOrEqual(2);
    expect(sentences(text), text).toBeGreaterThanOrEqual(1);
    // No figure left out, and none that is not a number.
    expect(`${title} ${text}`, id).not.toMatch(/[{}]|NaN|undefined|Infinity/);
  }
  // It asks before it answers, and does not leave a question behind.
  expect(texts[0]!.text, id).toMatch(/\?$/);
  expect(texts.at(-1)!.text, id).not.toMatch(/\?$/);
}

describe('the comparison', () => {
  /** The types that leave the road in each step. */
  const gone = (id: TyreDemoId): TyreId[][] => compareSteps(id).map(({ act }) => compare(act).lanes.filter((lane) => lane.leaves).map((lane) => lane.type));

  const outcomes = (id: TyreDemoId): string[][] => compareSteps(id).map(({ act }) => compare(act).lanes.map((lane) => lane.outcome));

  it('says each step in a sentence or two and sets only what the panel can', () => {
    for (const { id } of demosOfPage('compare')) {
      wellSaid(id, compareSteps(id));
      for (const { act } of compareSteps(id)) expect(act).toEqual(allowed(act));
    }
  });

  it('has the summer and the winter tyre change places in the wet and not in the dry', () => {
    const steps = compareSteps('seven-degrees');
    expect(steps.map(({ act }) => [act.surface, act.temperature])).toEqual([['wet', 20], ['wet', 7], ['wet', 0], ['dry', 0], ['dry', 20]]);
    const lead = steps.map(({ act }) => {
      const c = compare(act);
      return laneOf(c, 'touring').friction > laneOf(c, 'winter').friction ? 'summer' : 'winter';
    });
    expect(lead).toEqual(['summer', 'winter', 'winter', 'summer', 'summer']);
    const left = gone('seven-degrees');
    const [warm, , cold, dryCold] = left;
    expect([warm!.includes('winter'), warm!.includes('touring')]).toEqual([true, false]);
    expect([cold!.includes('winter'), cold!.includes('touring')]).toEqual([false, true]);
    expect([dryCold!.includes('winter'), dryCold!.includes('touring')]).toEqual([true, false]);
    // The words give the place of the change and call seven degrees no exact line.
    expect(WET_CHANGE.model).toBeGreaterThan(7);
    expect(WET_CHANGE.tested[1]).toBeGreaterThan(WET_CHANGE.tested[0]);
  });

  it('calls an estimate what no test covers', () => {
    const [warm, seven, cold] = compareSteps('seven-degrees');
    expect(seven!.text).not.toContain('оцінка');
    for (const step of [warm!, cold!]) expect(step.text).toContain('оцінка');
    // Winter tyres were not tested on this ice; the studded and the studless ones were, at freezing point too.
    const [, , , ice, thaw] = compareSteps('summer-on-snow');
    expect(ice!.text).toContain('оцінка');
    expect(thaw!.text).not.toContain('оцінка');
  });

  it('leaves the summer tyre off the snow, and all but the ice tyres off the ice', () => {
    expect(outcomes('summer-on-snow').filter((_, step) => step === 0 || step === 2).flat().every((outcome) => outcome === 'holds')).toBe(true);
    expect(gone('summer-on-snow')).toEqual([[], ['touring'], [], ['touring', 'allseason', 'winter'], ['touring', 'allseason', 'winter', 'nordic']]);
  });

  it('gives speeds the summer and the other tyres do hold on snow', () => {
    const slow = compareSteps('summer-on-snow')[2]!;
    const [own, others] = [...slow.text.matchAll(/(\d+) км\/год/g)].map((m) => Number(m[1]));
    expect(own).toBe(slow.act.speed);
    for (const { type, limitSpeed } of compare(slow.act).lanes) expect(mpsToKmh(limitSpeed), type).toBeGreaterThanOrEqual(type === 'touring' ? own! : others!);
    expect(others! - own!).toBeGreaterThan(5);
  });
});

describe('a type’s page', () => {
  it('says each step in a sentence or two on every type that has it, and sets only what the panel can', () => {
    for (const type of TYRE_IDS) {
      for (const { id, scene } of demosOfPage('catalogue', type)) {
        const steps = stepsOf(id, type);
        wellSaid(id, steps);
        for (const { act } of steps) {
          expect(act.scene).toBe(scene);
          expect(act.state).toEqual(allowed(act.state));
          expect(act.state.types).toEqual((scene === 'water' ? waterStateOf(type, {}) : patchStateOf(type, {})).types);
        }
      }
    }
  });

  it('keeps the area of the patch at any width and grows it only with less air', () => {
    for (const type of TYRE_IDS) {
      const [factory, wide, narrow, soft, again] = stepsOf('wider-not-bigger', type).map(({ act }) => readPatch(act.state));
      const area = areaOf(factory!);
      for (const other of [wide!, narrow!]) expect(Math.round(areaOf(other)), type).toBe(Math.round(area));
      expect([wide!.print.width > factory!.print.width, wide!.print.length < factory!.print.length], type).toEqual([true, true]);
      expect([narrow!.print.width < factory!.print.width, narrow!.print.length > factory!.print.length], type).toEqual([true, true]);
      expect(areaOf(soft!) / area, type).toBeGreaterThan(1.15);
      // «A small gain»: a few hundredths.
      const gain = again!.friction / factory!.friction - 1;
      expect(gain, type).toBeGreaterThan(0.01);
      expect(gain, type).toBeLessThan(0.08);
      // The dash beside the words shows a larger share of the wide patch sliding: what is shorter is the way it slides.
      const slides = ({ contact, print }: NonNullable<typeof wide>): number => (1 - contact.adhesion) * print.length;
      expect(slides(wide!), type).toBeLessThan(slides(factory!));
      // «The sharper answer to the steering is easier to feel».
      const [stiffer, usual] = [again!, factory!].map(({ tyre }) => Math.abs(tyrePoint(tyre.set, Newtons(4000), Radians(0.01), SlipRatio(0), Radians(0)).fy));
      expect(stiffer! / usual! - 1, type).toBeGreaterThan(2 * gain);
      expect(stepsOf('wider-not-bigger', type)[4]!.text.includes('спливе раніше'), type).toBe(floatsSooner(type));
    }
    expect(floatsSooner('touring')).toBe(true);
  });

  it('floats the worn tyre at a speed the new one still holds, on every type it is offered for', () => {
    for (const type of TYRE_IDS) {
      const offered = demosOfPage('catalogue', type).some(({ id }) => id === 'aquaplaning');
      const steps = stepsOf('aquaplaning', type).map(({ act }) => ({ rolls: act.state.rolls, ...readWater(act.state) }));
      const [newSlow, newFast, wornFast, wornSlow] = steps;
      // The list and the model agree about who has something to lose.
      expect(newFast!.dry >= 0.05, type).toBe(offered);
      if (!offered) continue;
      expect(steps.map(({ rolls, water }) => [rolls, water]), type).toEqual([[35, 8], [70, 8], [70, 8], [35, 8]]);
      expect(newFast!.dry, type).toBeLessThan(newSlow!.dry / 2);
      expect(newFast!.floats, type).toBeGreaterThan(kmhToMps(KmPerH(70)));
      expect(wornFast!.depth, type).toBeCloseTo(1.6, 6);
      expect(wornFast!.dry, type).toBe(0);
      expect(wornFast!.floats, type).toBeLessThan(newFast!.floats);
      expect(wornSlow!.dry, type).toBeGreaterThan(0.3);
      expect(wornSlow!.dry, type).toBeLessThan(newSlow!.dry);
    }
  });
});

/** Twenty runs of up to ten laps, on a machine that has other work. */
const RUNS_MS = 120_000;
const driven = new Map<string, Runs[number]>();
/** The runs a step asks the page for, the visitor's own first. */
function runsOf(state: AttackState): Runs {
  return [state.tyre, ...state.ghosts].map((tyre) => {
    const settings = { ...settingsOf(state), tyre };
    const key = JSON.stringify(settings);
    let run = driven.get(key);
    if (!run) {
      const request = { ...settings, front: coldBar(tyre, settings.front), rear: coldBar(tyre, settings.rear) };
      const core = new AttackRun(specOf(request));
      while (!core.done) core.advance(50);
      driven.set(key, (run = { settings, result: { request, laps: [...core.laps], canonical: null, facts: null, done: true, failed: false } }));
    }
    return run;
  });
}

describe('the laps against the clock', () => {
  const timesOf = (run: Runs[number]): number[] => run.result.laps.map((lap) => lap.trace.lapTime);
  const last = (run: Runs[number]): Runs[number]['result']['laps'][number] => run.result.laps.at(-1)!;
  const told = (steps: readonly TyreDemoStep<AttackState, Runs>[]) => steps.map((step) => ({ ...step, runs: runsOf(step.act), text: step.told!(runsOf(step.act)) }));

  it('says each step in a sentence or two once the laps are here, and sets only what the panel can', () => {
    for (const { id } of demosOfPage('attack')) {
      const steps = attackSteps(id);
      wellSaid(id, told(steps));
      for (const { act, text } of steps) {
        expect(act).toEqual(allowedRun(act));
        // Till then it says what is worked out, and no figure.
        expect(text).toMatch(/^Рахую .*…$/);
      }
    }
  }, RUNS_MS);

  it('names the fastest of the cold lap by the times, and warms the slick over ten', () => {
    const [hot, one, ten] = told(attackSteps('cold-slick'));
    expect(hot!.runs.map((run) => last(run).trace.lapTime)).toEqual(hot!.runs.map((run) => last(run).trace.lapTime).sort((a, b) => a - b));
    expect(treadState('slick', hottestWheel(last(hot!.runs[0]!)).tread)).toBe('working');

    const [slick, semi, winter] = one!.runs.map((run) => last(run).trace.lapTime);
    // On its first lap the rubber of a cold slick has not come near its working temperature, whoever wins.
    expect(hottestWheel(last(one!.runs[0]!)).tread).toBeLessThan(treadMarks('slick').from - 20);
    expect(semi!).toBeLessThan(winter!);
    expect(one!.text.startsWith('У моделі знову попереду сліки')).toBe(slick! < semi!);
    expect(one!.text.startsWith('Перші напівсліки')).toBe(slick! > semi!);

    const from = aheadFrom(ten!.runs);
    expect(from).not.toBeNull();
    // The gap to the semi-slick over ten laps is wider than over one.
    const gap = last(ten!.runs[1]!).trace.lapTime - last(ten!.runs[0]!).trace.lapTime;
    expect(gap).toBeGreaterThan(semi! - slick!);
    if (from === 1) expect(treadState('slick', hottestWheel(last(ten!.runs[0]!)).tread)).toBe('working');
    expect(ten!.text).toContain(from === 1 ? 'від першого кола' : `із ${from}-го кола`);
    expect(hottestWheel(last(ten!.runs[0]!)).tread).toBeGreaterThan(hottestWheel(last(one!.runs[0]!)).tread + 20);
  }, RUNS_MS);

  it('overheats the street tyre in ten laps, more in the heat, and not the semi-slick', () => {
    const [two, ten, hot, semi] = told(attackSteps('overheat'));
    const [first, second] = timesOf(two!.runs[0]!);
    expect(second!).toBeLessThan(first!);
    expect(Math.max(...wheelTreads(two!.runs[0]!.result.laps[1]!))).toBeGreaterThan(Math.max(...wheelTreads(two!.runs[0]!.result.laps[0]!)));

    const fades = [ten!, hot!, semi!].map(({ runs }) => fadeOf(runs[0]!));
    expect(fades[0]!.best).toBeLessThan(6);
    expect(fades[0]!.loses).toBeGreaterThan(0.3);
    expect(fades[1]!.loses).toBeGreaterThan(fades[0]!.loses + 0.3);
    expect(fades[2]!.loses).toBeLessThan(0.3);
    for (const [{ runs }, state] of [[ten!, 'overheated'], [hot!, 'overheated'], [semi!, 'working']] as const) {
      expect(treadState(runs[0]!.settings.tyre, hottestWheel(last(runs[0]!)).tread), runs[0]!.settings.tyre).toBe(state);
    }
    expect(last(semi!.runs[1]!).trace.lapTime).toBeGreaterThan(last(semi!.runs[0]!).trace.lapTime);
  }, RUNS_MS);
});

it('gives every demonstration of the list its steps', () => {
  const made = { compare: compareSteps, catalogue: (id: TyreDemoId) => stepsOf(id, 'touring'), attack: attackSteps } as const;
  for (const { id, page } of TYRE_DEMOS) expect(made[page](id).length, id).toBeGreaterThan(0);
});

describe('the player', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page with one figure on it, and the shell's card as far as the player sees it. */
  function page() {
    vi.stubGlobal('window', { innerWidth: 1440, innerHeight: 900, matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('document', { getElementById: () => null });
    const open = { left: true, right: true };
    const at = { shows: 1, mode: 'slowdown', factor: 0.25, ready: null as string | null, said: null as DemoStep | null, setOff: 0, retry: null as (() => void) | null, broken: false };
    let list: readonly DemoEntry[] = [];
    let current: { id: string; step: number } | null = null;
    const demos = {
      get current() {
        return current;
      },
      offer: (entries: readonly DemoEntry[]) => (list = entries),
      follow: (step: number, words?: DemoStep) => (at.said = words ?? list[0]!.steps[step]!),
      open: (id: string | null, step = 0) => {
        const entry = list[0]!;
        if (id === null) {
          current = null;
          entry.close?.();
          return;
        }
        current = { id, step };
        entry.run(step, undefined as never);
      },
    };
    const ctx = {
      demos,
      loading: { part: (_code: Promise<unknown>, retry: () => void) => (at.retry = retry) },
      time: { get mode() { return at.mode; }, get factor() { return at.factor; }, open: (mode: string, factor: number) => Object.assign(at, { mode, factor }) },
      panels: { isOpen: (side: 'left' | 'right') => open[side], setOpen: (side: 'left' | 'right', on: boolean) => (open[side] = on), relayout: () => undefined },
      slots: { root: { style: { setProperty: () => undefined } } },
    } as unknown as DemoStage<number, string>['ctx'];
    const stage: DemoStage<number, string> = {
      ctx, present: true,
      keep: () => {
        const { shows } = at;
        return () => (at.shows = shows);
      },
      perform: (act) => Object.assign(at, { shows: act, mode: 'real', factor: 1 }),
      ready: () => at.ready,
      setOff: () => at.setOff++,
    };
    const steps: readonly TyreDemoStep<number, string>[] = [{ title: 'a', text: 'b', act: 7 }, { title: 'c', text: 'wait', act: 8, told: (heard) => `heard ${heard}` }];
    const player = new TyreDemoPlayer(stage, () => (at.broken ? Promise.reject(new Error('no network')) : Promise.resolve({ steps: () => steps })));
    player.offer([TYRE_DEMOS[0]!]);
    return { at, open, demos, player };
  }

  it('plays a step once its chunk is here, and puts the page back as it was', async () => {
    const { at, open, demos, player } = page();
    demos.open('seven-degrees');
    player.frame();
    expect(at.shows).toBe(1);
    await Promise.resolve();
    await Promise.resolve();
    player.frame();
    // The panels are the shell's to close and to give back (src/shell/demo-room.ts).
    expect([at.shows, at.mode, open.left, player.playing]).toEqual([7, 'real', true, true]);
    demos.open(null);
    expect([at.shows, at.mode, at.factor, open.left, player.playing]).toEqual([1, 'slowdown', 0.25, true, false]);
  });

  it('hands a chunk that does not come to the shell, and plays the step once it is asked for again', async () => {
    const { at, demos, player } = page();
    at.broken = true;
    demos.open('seven-degrees');
    await new Promise((done) => setTimeout(done));
    player.frame();
    expect([at.shows, player.playing]).toEqual([1, false]);
    at.broken = false;
    at.retry!();
    await new Promise((done) => setTimeout(done));
    player.frame();
    expect([at.shows, player.playing]).toEqual([7, true]);
  });

  it('tells late words when the page is ready, and sets it off then', async () => {
    const { at, demos, player } = page();
    demos.open('seven-degrees', 1);
    await Promise.resolve();
    await Promise.resolve();
    player.frame();
    expect([at.shows, at.setOff]).toEqual([8, 0]);
    at.ready = 'laps';
    player.frame();
    expect([at.said, at.setOff]).toEqual([{ title: 'c', text: 'heard laps' }, 1]);
  });

  it('leaves the page to a hand on a control, and gives it back on the way to another address', async () => {
    const { at, open, demos, player } = page();
    demos.open('seven-degrees');
    await Promise.resolve();
    await Promise.resolve();
    player.frame();
    player.touched();
    expect([at.shows, demos.current, open.left, player.playing]).toEqual([7, null, true, false]);
    demos.open('seven-degrees', 1);
    player.frame();
    player.moveOn();
    expect([at.shows, player.playing]).toEqual([7, false]);
  });
});
