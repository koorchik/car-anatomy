// The page of the laps against the clock (src/ui/tyres/attack-*.ts): its address, that the worker's laps are the core's
// and the strip and the words are the laps', that every control moves something, and that leaving it leaves nothing
// running. The DOM of the page here is a stand-in that answers everything; the 3D is not built.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';
import { BarDifference, Celsius, Metres, Seconds } from '../src/shared/units.ts';
import { bestLap, runAttack } from '../src/tyres/attack.ts';
import { canonicalTime, serveAttack, specOf, type AttackAnswer, type AttackMessage, type AttackRequest } from '../src/ui/tyres/attack-job.ts';
import { attackChain, type SetRun } from '../src/ui/tyres/attack-chain.ts';
import { driven, meanTread, momentAt, newAttackMoment } from '../src/ui/tyres/attack-moment.ts';
import { carLapHref, oilHref } from '../src/ui/tyres/attack-pages.ts';
import { AttackRunner, attackTrack, type AttackResult } from '../src/ui/tyres/attack-runner.ts';
import { chainStrip, clockText, runText } from '../src/ui/tyres/attack-says.ts';
import { ATTACK_CAR, allowed, coldBar, DEFAULT_ATTACK, lapsDriven, queryOf, settingsOf, stateOf, type AttackSettings, type AttackState } from '../src/ui/tyres/attack-state.ts';
import { NEAR_S, stripOf } from '../src/ui/tyres/attack-strip.ts';
import { timeAtDistance } from '../src/vehicle/lap.ts';
import { TRACK_TYRE_IDS } from '../src/vehicle/vehicle.ts';

const requestOf = ({ tyre, front, rear, ...rest }: AttackSettings): AttackRequest => ({ ...rest, car: ATTACK_CAR.id, tyre, front: coldBar(tyre, front), rear: coldBar(tyre, rear) });
const state = (change: Partial<AttackState> = {}): AttackState => ({ ...DEFAULT_ATTACK, laps: 3, ...change });
/** A run of the core as the page keeps it. */
function runOf(change: Partial<AttackState> = {}): SetRun {
  const settings = settingsOf(state(change));
  const request = requestOf(settings);
  const { laps } = runAttack(specOf(request));
  return { settings, result: { request, laps, canonical: canonicalTime(request), done: true, failed: false } };
}
const best = ({ result }: SetRun): number => bestLap(result.laps)!.trace.lapTime;

/** A worker whose queue runs here, in turns of the event loop as in a real one. */
class LocalWorker {
  static all: LocalWorker[] = [];
  static messages: AttackAnswer[] = [];
  onmessage: ((e: { data: AttackAnswer }) => void) | null = null;
  onerror: (() => void) | null = null;
  ended = false;
  private readonly hear: (message: AttackMessage) => void;
  constructor() {
    LocalWorker.all.push(this);
    this.hear = serveAttack((answer) => {
      if (this.ended) return;
      // A message is a copy: nothing the page holds is the worker's.
      const data = structuredClone(answer);
      LocalWorker.messages.push(data);
      this.onmessage?.({ data });
    });
  }
  postMessage(message: AttackMessage): void {
    this.hear(structuredClone(message));
  }
  terminate(): void {
    this.ended = true;
    this.hear({ stop: true });
  }
}

beforeAll(() => vi.stubGlobal('Worker', LocalWorker));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  LocalWorker.all = [];
  LocalWorker.messages = [];
});

describe('the address of the laps against the clock', () => {
  it('is a page of the tyres of its own', () => {
    expect(parseRoute('#/tyres/attack')).toMatchObject({ section: 'tyres', page: 'attack' });
    expect(formatRoute({ section: 'tyres', page: 'attack', path: [], query: {} })).toBe('#/tyres/attack');
    // A plain link stays plain.
    expect(queryOf(DEFAULT_ATTACK)).toEqual({ t: undefined, y: undefined });
    expect(stateOf({})).toEqual(DEFAULT_ATTACK);
  });

  it('opens on the 718 Cayman GT4 on semi-slicks at 20 °C', () => {
    expect(ATTACK_CAR.id).toBe('porsche-718-cayman-gt4');
    expect(DEFAULT_ATTACK).toMatchObject({ tyre: 'semi', air: 20, road: 20 });
  });

  it('carries every setting there and back', () => {
    const all: AttackState = { tyre: 'slick', front: BarDifference(-0.3), rear: BarDifference(0.4), air: Celsius(5), road: Celsius(8), laps: 7, pace: 'warm', lap: 8 };
    expect(stateOf(queryOf(all))).toEqual(all);
  });

  it('takes a stranger’s link to what the page allows, and twice is as once', () => {
    const code = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(stateOf({ y: 'not a code', t: 'nothing' })).toEqual(DEFAULT_ATTACK);
    const wild = stateOf({ y: code({ laps: 900, lap: 77, air: '<b>', temperature: 400, coldFront: -9, pace: 'mad' }), t: 'street' });
    expect(wild).toEqual({ ...DEFAULT_ATTACK, tyre: 'street', laps: 15, lap: 14, road: 45, front: -0.8 });
    expect(allowed(wild)).toEqual(wild);
    // The comparison's own code: its road and its pressure of all four tyres.
    expect(stateOf({ y: code({ temperature: 7, pressure: 0.2, speed: 60 }) })).toEqual({ ...DEFAULT_ATTACK, road: 7, front: 0.2, rear: 0.2 });
  });

  it('leads to the same metre of the car’s lap and of the oil', () => {
    expect(parseRoute(carLapHref(ATTACK_CAR, Metres(812.4)))).toMatchObject({ section: 'car', page: 'overview', path: [ATTACK_CAR.id], query: { m: 'lap', ls: '812' } });
    expect(parseRoute(oilHref(ATTACK_CAR, Metres(812.4), 'semi'))).toMatchObject({ section: 'engines', page: 'sump', path: ATTACK_CAR.engine.split('/'), query: { ls: '812', t: 'semi' } });
    expect(parseRoute(oilHref(ATTACK_CAR, Metres(5), null)).query).toEqual({ ls: '5' });
    expect(TRACK_TYRE_IDS).not.toContain('winter');
  });
});

describe('the worker of the laps', () => {
  const heard = (runner: AttackRunner, request: AttackRequest): Promise<AttackResult> =>
    new Promise((done) => runner.ask(request, (result) => (result.done || result.failed) && done(result)));

  it('gives the core’s laps to the bit, one by one, and the canonical lap', async () => {
    const request = requestOf(state({ pace: 'warm', laps: 2 }));
    const result = await heard(new AttackRunner(), request);
    const { laps } = runAttack(specOf(request));
    expect(result.laps).toHaveLength(4);
    result.laps.forEach((lap, k) => {
      const { trace, ...rest } = lap;
      const { trace: own, ...others } = laps[k]!;
      expect(rest).toEqual(others);
      expect(trace.lapTime).toBe(own.lapTime);
      expect(trace.v).toEqual(own.v);
      expect(trace.track).toEqual(own.track);
    });
    expect(result.canonical).toBe(canonicalTime(request));
    // The first lap comes before anything else: the car can start.
    expect(LocalWorker.messages.map((m) => Object.keys(m).find((key) => key !== 'id'))).toEqual(['lap', 'canonical', 'lap', 'lap', 'lap', 'done']);
  });

  it('drops the run a later change has replaced, and keeps the ones it has finished', async () => {
    const runner = new AttackRunner();
    const early = vi.fn();
    runner.ask(requestOf(state({ laps: 15 })), early);
    const request = requestOf(state({ laps: 1 }));
    await heard(runner, request);
    expect(early).not.toHaveBeenCalled();
    LocalWorker.messages = [];
    const again = vi.fn();
    runner.ask(request, again);
    expect(again).toHaveBeenCalledOnce();
    expect(LocalWorker.messages).toEqual([]);
  });

  it('works without a worker too', async () => {
    vi.stubGlobal('Worker', class {
      constructor() {
        throw new Error('no worker here');
      }
    });
    try {
      const result = await heard(new AttackRunner(), requestOf(state({ laps: 1 })));
      expect(result.laps[0]!.trace.lapTime).toBe(best(runOf({ laps: 1 })));
    } finally {
      vi.stubGlobal('Worker', LocalWorker);
    }
  });
});

describe('the laps on the page', () => {
  const own = runOf();

  it('change with every control: a time of a lap or a temperature', () => {
    const changes: Array<Partial<AttackState>> = [
      { tyre: 'street' }, { front: BarDifference(0.4) }, { rear: BarDifference(-0.4) }, { air: Celsius(5) }, { road: Celsius(35) }, { pace: 'warm' }, { laps: 5 },
    ];
    const figures = ({ result }: SetRun): string => JSON.stringify(result.laps.map((lap) => [lap.trace.lapTime.toFixed(3), meanTread(lap).toFixed(1)]));
    for (const change of changes) expect(figures(runOf(change)), JSON.stringify(change)).not.toBe(figures(own));
  });

  it('stand on the strip with their own times: the first warms, the fastest is the fastest', () => {
    const { laps, canonical } = runOf({ laps: 10 }).result;
    const strip = stripOf(laps, canonical);
    expect(strip.laps.map((lap) => lap.time)).toEqual(laps.map((lap) => lap.trace.lapTime));
    expect(strip.canonical!.time).toBe(canonical);
    expect(strip.laps[0]!.mark).toBe('warm-up');
    expect(strip.best!.time).toBe(Math.min(...laps.map((lap) => lap.trace.lapTime)));
    // The scale is one: a slower lap stands lower, the dashed line where its time is.
    for (const a of strip.laps) for (const b of strip.laps) if (a.time < b.time) expect(a.at).toBeLessThan(b.at);
  });

  it('mark the fade of tyres that overheat, and put warming laps off the scale', () => {
    const street = runOf({ tyre: 'street', laps: 10 });
    const strip = stripOf(street.result.laps, street.result.canonical);
    const marks = strip.laps.map((lap) => lap.mark);
    expect(strip.best!.index).toBeLessThan(4);
    expect(marks.at(-1)).toBe('fade');
    for (const { mark, time } of strip.laps) if (mark === 'fade') expect(time - strip.best!.time).toBeGreaterThan(NEAR_S);
    expect(runText(strip, street.result.laps, street.settings)).toContain('перегрівається');
    const warm = runOf({ pace: 'warm', laps: 2 });
    const eased = stripOf(warm.result.laps, warm.result.canonical);
    expect(eased.laps.map((lap) => [lap.mark === 'warming', lap.number])).toEqual([[true, 1], [true, 2], [false, 1], [false, 2]]);
    expect(eased.best!.index).toBeGreaterThanOrEqual(2);
    expect(eased.laps[2]!.time).toBeLessThan(own.result.laps[0]!.trace.lapTime);
  });

  it('are read at a moment without a gap at the line', () => {
    const out = newAttackMoment();
    const [first, second] = own.result.laps;
    const end = Number(driven(0, momentAt(first!, Seconds(first!.trace.lapTime), out), first!.trace.track));
    const hot = out.tread[0]!;
    const start = Number(driven(1, momentAt(second!, Seconds(0), out), second!.trace.track));
    expect(start).toBeCloseTo(attackTrack().length, 6);
    expect(start - end).toBeLessThan(0.01);
    expect(Math.abs(out.tread[0]! - hot)).toBeLessThan(1);
    expect(out.pressure[0]).toBeGreaterThan(coldBar('semi', BarDifference(0)));
  });

  it('tell what the last change did: the rubber, the fastest lap and which lap it is', () => {
    const warmer = runOf({ road: Celsius(40), air: Celsius(35) });
    const chain = attackChain(own, warmer)!;
    expect(chain).toMatchObject({ changed: 'road', others: true });
    expect(chain.time).toBeCloseTo(best(warmer) - best(own), 9);
    expect(chain.rubber!.change).toBeGreaterThan(0);
    expect(warmer.result.laps[chain.bestAfter.index]!.trace.lapTime).toBe(best(warmer));
    expect(attackChain(own, own)).toBeNull();
    const pressed = chainStrip(attackChain(own, runOf({ front: BarDifference(0.5) })))!;
    expect(pressed.cells).toHaveLength(4);
    // The model does not know what pressure does to friction on the lap, so the page must not sell a pressure by its time.
    expect(pressed.note).toContain('не варто');
  });

  it('write times as a stopwatch does', () => {
    expect(clockText(Seconds(64.294))).toBe('1:04,29');
    expect(clockText(Seconds(59.999))).toBe('1:00,00');
    expect(lapsDriven({ laps: 4, pace: 'warm' })).toBe(6);
  });
});

// ---- The page itself, coming and going

const audio = { suspended: false, drives: 0, stopped: 0 };
vi.mock('../src/scene/tyres/attack-model.ts', () => ({
  AttackModel: class { update(): void {} setView(): void {} setExplode(): void {} setTyre(): void {} },
  bendSteer: () => 0,
  newAttackFrame: () => ({ temperature: [], slide: [], ghosts: [] }),
}));
vi.mock('../src/ui/tyres/attack-strip-view.ts', () => ({ stripHtml: () => '', StripView: class { draw(): void {} select(): void {} } }));
vi.mock('../src/ui/tyres/attack-gauges.ts', () => ({ gaugesHtml: () => '', WheelGauges: class { draw(): void {} scale(): void {} } }));
vi.mock('../src/ui/tyres/attack-map.ts', () => ({ LapMap: class { move(): void {} } }));
vi.mock('../src/ui/tyres/attack-sound.ts', () => ({
  AttackSound: class {
    play(): void {
      audio.drives++;
    }
    stop(): void {
      audio.stopped++;
    }
    wake(): void {}
  },
}));

const press: { go?(): void; sound?(): void; label?: string } = {};
vi.mock('../src/ui/widgets/action-column.ts', () => ({
  actionColumnHtml: () => '',
  ActionColumn: class {
    muted = true;
    constructor(_root: unknown, handlers: { primary(): void; mute(muted: boolean): void }) {
      press.go = handlers.primary;
      press.sound = () => handlers.mute(false);
    }
    setMuted(): void {}
    setVolume(): void {}
    setStatus(): void {}
    setLabel(label: string): void {
      press.label = label;
    }
    toggleMute(): void {}
  },
}));

/** An element that takes whatever the page writes and answers with more of the same. */
function element(): HTMLElement {
  return {
    style: { setProperty: () => undefined }, classList: { contains: () => false, toggle: () => undefined }, dataset: {}, addEventListener: () => undefined, setAttribute: () => undefined,
    getAttribute: () => null, querySelectorAll: () => [], querySelector: () => element(), textContent: '', className: '', hidden: true,
  } as unknown as HTMLElement;
}

describe('coming to the laps and leaving them', () => {
  const body = element();
  const shell = { keys: [] as readonly string[], title: '', orbit: true, shadows: true, card: true, model: null as unknown, address: '' };

  function context(): SectionContext {
    const slot = () => ({ parent: element(), add: () => undefined });
    const level = { volume: 0.8, muted: false, onChange: () => undefined, setVolume: () => undefined, setMuted: () => undefined };
    return {
      slots: { status: slot(), panel: slot(), results: slot(), dash: slot(), root: element(), partCard: element() },
      audio: { level, suspend: () => (audio.suspended = true), resume: () => (audio.suspended = false) },
      keys: { bind: () => undefined, use: (contexts: readonly string[]) => (shell.keys = contexts) },
      panels: { frame: () => undefined, setOpen: () => undefined, isOpen: () => true, relayout: () => undefined },
      time: { refresh: () => undefined, frozen: null, factor: 1 },
      view: { onChange: () => undefined, mode: 'solid' },
      status: { card: () => ({ el: element(), set: () => undefined, show: (on: boolean) => (shell.card = on) }) },
      title: { set: (model: { title: string }) => (shell.title = model.title) },
      tools: { explode: () => undefined, add: () => undefined },
      stage: {
        fitScale: 0.68, get orbit() { return shell.orbit; }, setOrbit: (on: boolean) => (shell.orbit = on), get shadows() { return shell.shadows; }, setShadows: (on: boolean) => (shell.shadows = on),
        setModel: (model: unknown) => (shell.model = model), release: () => (shell.model = null),
      },
      router: { current: parseRoute('#/tyres/attack'), link: (hash: string) => hash, replace: ({ query }: { query: Record<string, string> }) => (shell.address = JSON.stringify(query)) },
    } as unknown as SectionContext;
  }

  beforeAll(() => {
    vi.stubGlobal('document', { body, title: '' });
    vi.stubGlobal('window', { innerWidth: 1440 });
  });

  it('works the laps out as it opens, plays them, and stops the worker and the sound as it is left', async () => {
    const { AttackPage } = await import('../src/ui/tyres/attack-page.ts');
    const page = new AttackPage();
    page.mount(context());
    page.enter(parseRoute('#/tyres/attack?ls=600'), null);
    expect(shell).toMatchObject({ title: 'На час', orbit: false, keys: ['tyres/attack'] });
    expect(shell.model).not.toBeNull();
    expect(audio.suspended).toBe(true);
    await vi.waitFor(() => expect(page.debug.shown?.laps.length).toBeGreaterThan(0), 20_000);
    page.frame(0);
    // At the metre of the link.
    expect(page.debug.clock).toBeGreaterThan(5);
    // Another lap is of another length in time, and the car stays at its metre.
    await vi.waitFor(() => expect(page.debug.shown?.done).toBe(true), 20_000);
    const [cold, , warm] = page.debug.shown!.laps;
    page.enter(parseRoute(formatRoute({ section: 'tyres', page: 'attack', path: [], query: { y: queryOf({ ...DEFAULT_ATTACK, lap: 2 }).y! } })), null);
    expect(page.debug.lap).toBe(2);
    expect(page.debug.clock).toBeCloseTo(timeAtDistance(warm!.trace, Metres(600)), 2);
    expect(Math.abs(page.debug.clock - timeAtDistance(cold!.trace, Metres(600)))).toBeGreaterThan(0.1);
    page.frame(0);
    const from = page.debug.clock;
    press.go!();
    page.frame(0.1);
    expect(page.debug.clock).toBeCloseTo(from + 0.1, 6);
    // Silent until asked for.
    expect(audio.drives).toBe(0);
    press.sound!();
    expect(audio.suspended).toBe(false);
    await vi.waitFor(() => {
      page.frame(0.01);
      expect(audio.drives).toBeGreaterThan(0);
    });
    const [worker] = LocalWorker.all;
    expect(worker!.ended).toBe(false);
    // The last lap ends the drive, and the button offers a fresh one.
    page.frame(1000);
    page.frame(0);
    expect(page.debug).toMatchObject({ playing: false, lap: DEFAULT_ATTACK.laps - 1 });
    expect(press.label).toBe('Поїхали');
    page.leave();
    expect(worker!.ended).toBe(true);
    expect(audio).toMatchObject({ suspended: true });
    expect(audio.stopped).toBeGreaterThan(0);
    expect(page.debug.playing).toBe(false);
    expect(shell).toMatchObject({ orbit: true, keys: [], model: null, card: false });
    expect(body.className).toBe('');
    const { drives } = audio;
    page.frame(1);
    expect(audio.drives).toBe(drives);
  }, 40_000);
});
