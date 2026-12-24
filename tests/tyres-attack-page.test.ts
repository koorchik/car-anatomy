// The page of the laps against the clock (src/ui/tyres/attack-*.ts): its address, that the worker's laps are the core's
// and the strip and the words are the laps', that every control moves something, and that leaving it leaves nothing
// running. The DOM of the page here is a stand-in that answers everything; the 3D is not built.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';
import { BarDifference, Celsius, Metres, Millimetres, Seconds } from '../src/shared/units.ts';
import { AttackRun, bestLap, runAttack } from '../src/tyres/attack.ts';
import { canonicalTime, factsOf, serveAttack, specOf, type AttackAnswer, type AttackMessage, type AttackRequest } from '../src/ui/tyres/attack-job.ts';
import { attackChain, type SetRun } from '../src/ui/tyres/attack-chain.ts';
import { compareRuns } from '../src/ui/tyres/attack-compare.ts';
import { firstLaps, gapAt, ghostAhead } from '../src/ui/tyres/attack-ghosts.ts';
import { comparedHtml } from '../src/ui/tyres/attack-markup.ts';
import { overheatsFirst } from '../src/ui/tyres/attack-overheat.ts';
import { driven, meanTread, momentAt, newAttackMoment } from '../src/ui/tyres/attack-moment.ts';
import { carLapHref, oilHref } from '../src/ui/tyres/attack-pages.ts';
import { AttackRunner, attackTrack, type AttackResult } from '../src/ui/tyres/attack-runner.ts';
import { chainStrip, clockText, firstLapText, gapFigure, gapText, overheatText, runText } from '../src/ui/tyres/attack-says.ts';
import {
  allowed, ATTACK_CARS, carOf, coldBar, DEFAULT_ATTACK, lapsDriven, queryOf, settingsOf, stateOf, withGhost, withTyre, type AttackSettings, type AttackState,
} from '../src/ui/tyres/attack-state.ts';
import { NO_ATTACK } from '../src/ui/tyres/attack-target.ts';
import { NEAR_S, stripOf } from '../src/ui/tyres/attack-strip.ts';
import { timeAtDistance } from '../src/vehicle/lap.ts';
import { TRACK_TYRE_IDS, type TyreId } from '../src/vehicle/vehicle.ts';
import { CAR_LIST } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import type { CarId } from '../src/data/ids.ts';

const requestOf = ({ tyre, front, rear, ...rest }: AttackSettings): AttackRequest => ({ ...rest, tyre, front: coldBar(tyre, front), rear: coldBar(tyre, rear) });
const ATTACK_CAR = ATTACK_CARS[0]!;
const state = (change: Partial<AttackState> = {}): AttackState => ({ ...DEFAULT_ATTACK, laps: 3, ...change });
/** A run of the core as the page keeps it. */
function runOf(change: Partial<AttackState> = {}): SetRun {
  const settings = settingsOf(state(change));
  const request = requestOf(settings);
  const { laps } = runAttack(specOf(request));
  return { settings, result: { request, laps, canonical: canonicalTime(request), facts: factsOf(request.car), done: true, failed: false } };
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

// Whole laps are worked out here: seconds each on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

describe('the address of the laps against the clock', () => {
  it('is a page of the tyres of its own', () => {
    expect(parseRoute('#/tyres/attack')).toMatchObject({ section: 'tyres', page: 'attack' });
    expect(formatRoute({ section: 'tyres', page: 'attack', path: [], query: {} })).toBe('#/tyres/attack');
    // A plain link stays plain.
    expect(queryOf(DEFAULT_ATTACK)).toEqual({ c: undefined, t: undefined, y: undefined });
    expect(stateOf({})).toEqual(DEFAULT_ATTACK);
  });

  it('opens on the 718 Cayman GT4 on semi-slicks at 20 °C', () => {
    expect(ATTACK_CAR.id).toBe('porsche-718-cayman-gt4');
    expect(DEFAULT_ATTACK).toMatchObject({ car: ATTACK_CAR.id, tyre: 'semi', ghosts: ['slick', 'street'], air: 20, road: 20 });
  });

  it('carries every setting there and back', () => {
    const all: AttackState = { car: 'civic-type-r-fk8', tyre: 'slick', ghosts: ['touring', 'track200', 'semi'], wideFront: Millimetres(-10), wideRear: Millimetres(20), front: BarDifference(-0.3), rear: BarDifference(0.4), air: Celsius(5), road: Celsius(8), laps: 7, pace: 'warm', lap: 8 };
    expect(stateOf(queryOf(all))).toEqual(all);
    // One type names one who drives: there are no ghosts then.
    for (const alone of [{ ...DEFAULT_ATTACK, ghosts: [] }, { ...DEFAULT_ATTACK, tyre: 'street' as const, ghosts: [] }]) expect(stateOf(queryOf(alone))).toEqual(alone);
  });

  it('seats at most three ghosts, none of them on the visitor’s own tyres', () => {
    expect(stateOf({ t: 'street,semi,street,semi,slick,winter,touring' })).toMatchObject({ tyre: 'street', ghosts: ['semi', 'slick', 'winter'] });
    expect(withTyre(DEFAULT_ATTACK, 'slick')).toMatchObject({ tyre: 'slick', ghosts: ['semi', 'street'] });
    expect(withGhost(DEFAULT_ATTACK, 0, null)).toEqual(['street']);
    expect(withGhost(DEFAULT_ATTACK, 2, 'touring')).toEqual(['slick', 'street', 'touring']);
    // One that has a seat already changes it with the other.
    expect(withGhost(DEFAULT_ATTACK, 0, 'street')).toEqual(['street', 'slick']);
    expect(withGhost({ ghosts: ['slick'] }, 1, 'slick')).toEqual(['slick']);
  });

  it('opens on every car with a lap, and on the first one for the rest', () => {
    for (const { id, engine } of CAR_LIST) {
      expect(stateOf({ c: id }).car, id).toBe(NO_ATTACK.includes(id) ? ATTACK_CAR.id : id);
      if (!engineById(engine)) expect(NO_ATTACK).toContain(id);
    }
    expect(stateOf({ c: '__proto__' }).car).toBe(ATTACK_CAR.id);
    // No wider than the car's own wheels take.
    const wild = Buffer.from(JSON.stringify({ front: 400, rear: -400 })).toString('base64url');
    expect(stateOf({ y: wild })).toMatchObject({ wideFront: 40, wideRear: -40 });
  });

  it('takes a stranger’s link to what the page allows, and twice is as once', () => {
    const code = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(stateOf({ y: 'not a code', t: 'nothing' })).toEqual(DEFAULT_ATTACK);
    const wild = stateOf({ y: code({ laps: 900, lap: 77, air: '<b>', temperature: 400, coldFront: -9, pace: 'mad' }), t: 'street' });
    expect(wild).toEqual({ ...DEFAULT_ATTACK, tyre: 'street', ghosts: [], laps: 15, lap: 14, road: 45, front: -0.8 });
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
    new Promise((done) => runner.ask([request], (result) => (result.done || result.failed) && done(result)));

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
    runner.ask([requestOf(state({ laps: 15 }))], early);
    const request = requestOf(state({ laps: 1 }));
    await heard(runner, request);
    expect(early).not.toHaveBeenCalled();
    LocalWorker.messages = [];
    const again = vi.fn();
    runner.ask([request], again);
    expect(again).toHaveBeenCalledOnce();
    expect(LocalWorker.messages).toEqual([]);
  });

  it('works a list out in its order, one run at a time, and never more than half a lap in a turn of the loop', async () => {
    const { advance: original } = AttackRun.prototype as { advance: (this: AttackRun, passes: number) => ReturnType<AttackRun['advance']> };
    let busy = false;
    let pieces = 0;
    const advance = vi.spyOn(AttackRun.prototype, 'advance').mockImplementation(function (this: AttackRun, passes: number) {
      expect(passes).toBe(1);
      expect(busy, 'two pieces in one turn').toBe(false);
      busy = true;
      queueMicrotask(() => (busy = false));
      pieces++;
      return original.call(this, passes);
    });
    try {
      const requests = (['semi', 'slick', 'street', 'touring'] as const).map((tyre) => requestOf(state({ tyre, laps: 2 })));
      const order: number[] = [];
      await new Promise<void>((done) => new AttackRunner().ask(requests, (result, index) => {
        if (order.at(-1) !== index) order.push(index);
        if (result.done && index === 3) done();
      }));
      expect(order).toEqual([0, 1, 2, 3]);
      expect(pieces).toBe(4 * 2 * 2);
    } finally {
      advance.mockRestore();
    }
  });

  it('keeps the run in work when only what comes after it has changed', async () => {
    const runner = new AttackRunner();
    const own = requestOf(state({ laps: 2 }));
    let laps = 0;
    await new Promise<void>((done) => runner.ask([own, requestOf(state({ tyre: 'slick', laps: 2 }))], () => {
      if (++laps === 1) done();
    }));
    const started = LocalWorker.messages[0]!.id;
    const result = await new Promise<AttackResult>((done) => runner.ask([own, requestOf(state({ tyre: 'street', laps: 2 }))], (r, index) => index === 0 && r.done && done(r)));
    expect(result.laps).toHaveLength(2);
    expect(LocalWorker.messages.filter((m) => 'lap' in m && m.id === started)).toHaveLength(2);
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
      { car: 'civic-type-r-fk8' }, { tyre: 'street' }, { wideFront: Millimetres(-20) }, { wideRear: Millimetres(20) }, { front: BarDifference(0.4) }, { rear: BarDifference(-0.4) }, { air: Celsius(5) }, { road: Celsius(35) }, { pace: 'warm' }, { laps: 5 },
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

describe('the ghosts and the run set aside', () => {
  const own = runOf();
  const L = attackTrack().length;

  it('leave no gap between equal tyres, anywhere on any lap', () => {
    const twin = runOf();
    for (let lap = 0; lap < 3; lap++) {
      for (const s of [0, 0.37 * L, L - 1].map(Metres)) {
        expect(gapAt(own.result.laps, twin.result.laps, lap, s)).toEqual({ lap: 0, total: 0 });
        const time = timeAtDistance(own.result.laps[lap]!.trace, s);
        expect(Math.abs(ghostAhead(twin.result.laps, lap, time, s)!)).toBeLessThan(1e-3);
      }
    }
    expect(gapText(Seconds(0))).toBe('поруч');
  });

  it('come to the line in the order of their times, and the gap there is the difference of the laps', () => {
    const times = (['slick', 'street', 'touring'] as const).map((tyre) => runOf({ tyre }));
    const last = own.result.laps.length - 1;
    const mine = own.result.laps[last]!.trace.lapTime;
    const s = Metres(L - 1e-6);
    const finish = times.map((run) => ({ time: run.result.laps[last]!.trace.lapTime, ...gapAt(own.result.laps, run.result.laps, last, s)!, ahead: ghostAhead(run.result.laps, last, Seconds(mine - 1e-6), s)! }));
    for (const { time, lap, total, ahead } of finish) {
      expect(lap).toBeCloseTo(mine - time, 4);
      expect(Math.sign(ahead)).toBe(Math.sign(mine - time));
      expect(Math.abs(total)).toBeGreaterThan(Math.abs(lap));
    }
    const by = (key: 'time' | 'ahead'): number[] => finish.map((_, k) => k).sort((a, b) => (key === 'time' ? finish[a]!.time - finish[b]!.time : finish[b]!.ahead - finish[a]!.ahead));
    expect(by('ahead')).toEqual(by('time'));
    // As a timing board has it: the one ahead has the smaller time.
    expect(gapFigure(Seconds(1.5))).toBe('−1,50');
    expect(gapText(Seconds(1.5))).toBe('попереду на 1,50 с');
    expect(ghostAhead([], 0, Seconds(1), Metres(1))).toBeNull();
  });

  it('stand on the strip on the visitor’s scale, lap one under lap one', () => {
    const slick = runOf({ tyre: 'slick' });
    const strip = stripOf(own.result.laps, null, [slick.result.laps, []]);
    expect(strip.beside[0]!.map(({ index }) => index)).toEqual([0, 1, 2]);
    // A cold slick loses the first lap to the semi-slick, and its line runs below; warm it is the faster and runs above.
    expect(strip.beside[0]![0]!.at).toBeGreaterThan(strip.laps[0]!.at);
    expect(strip.beside[0]![2]!.at).toBeLessThan(strip.laps[2]!.at);
    expect(strip.beside[1]).toEqual([]);
    const warm = runOf({ pace: 'warm', laps: 2 });
    expect(stripOf(warm.result.laps, null, [slick.result.laps]).beside[0]!.map(({ index }) => index)).toEqual([2, 3, 4]);
  });

  it('say whom a cold first lap costs most, from the runs themselves', () => {
    const cold = (['semi', 'slick', 'street'] as const).map((tyre) => runOf({ tyre, laps: 8, air: Celsius(5), road: Celsius(5) }));
    const first = firstLaps(cold);
    expect(first[0]!.tyre).toBe('slick');
    const text = firstLapText(first, cold);
    expect(text).toContain('Сліки');
    // Whether it loses the lead too is what the laps say, not what the page would like.
    const firsts = cold.map(({ result }) => result.laps[0]!.trace.lapTime);
    expect(text.includes('програє')).toBe(firsts[1]! > Math.min(firsts[0]!, firsts[2]!));
    expect(firstLapText(firstLaps([cold[0]!]), [cold[0]!])).toBe('');
    // A first lap that is the fastest loses nothing, and no figure of nothing is written.
    const [dearest, next] = first;
    expect(text).toContain('ця втрата');
    const free = firstLapText([dearest!, { ...next!, loses: Seconds(0) }], cold);
    expect(free).toContain('не коштує нічого');
    expect(free).not.toContain('0,0 с');
  });

  it('say which axle overheats first, and whether it is the driven one', () => {
    const says = (car: CarId, tyre: TyreId): string => {
      // The laps alone: the canonical one of four cars would take as long again.
      const settings = settingsOf(state({ car, tyre, laps: 8 }));
      return overheatText(overheatsFirst(runAttack(specOf(requestOf(settings))).laps, tyre), carOf(settings));
    };
    expect(says('civic-type-r-fk8', 'street')).toContain('передня вісь: вона і повертає, і везе');
    expect(says(ATTACK_CAR.id, 'street')).toContain('задня вісь: вона і тримає');
    expect(says('subaru-wrx-sti-va', 'street')).toContain('хоч двигун крутить обидві');
    expect(says(ATTACK_CAR.id, 'semi')).toBe('');
  });

  it('put a run beside the one set aside, lap by lap', () => {
    const wide = runOf({ wideRear: Millimetres(20), laps: 2 });
    const compared = compareRuns(own, wide);
    expect(compared.differs).toEqual(['wideRear', 'laps']);
    expect(compared.laps.map((lap) => lap.number)).toEqual([1, 2]);
    expect(compared.total).toBeCloseTo(compared.laps.reduce((sum, lap) => sum + lap.now - lap.a, 0), 9);
    expect(compared.laps[1]!.now).toBe(wide.result.laps[1]!.trace.lapTime);
    expect(comparedHtml(own, wide, compared)).toContain('295/30 R20 → 315/');
    expect(comparedHtml(own, own, compareRuns(own, own))).toContain('той самий заїзд');
  });
});

// ---- The page itself, coming and going

const audio = { suspended: false, drives: 0, stopped: 0 };
const models: string[] = [];
const seen = { ghosts: [] as { ahead: number; hidden: boolean }[], colours: 0 };
vi.mock('../src/scene/tyres/attack-model.ts', () => ({
  AttackModel: class {
    constructor({ car, ghosts }: { car: { id: string }; ghosts: readonly string[] }) {
      models.push(car.id);
      seen.colours = ghosts.length;
    }
    update(frame: { ghosts: { ahead: number; hidden: boolean }[] }): void {
      seen.ghosts = frame.ghosts.map((ghost) => ({ ...ghost }));
    }
    setView(): void {}
    setExplode(): void {}
    setTyre(): void {}
    setGhosts(colours: readonly string[]): void {
      seen.colours = colours.length;
    }
    dispose(): void {}
  },
  bendSteer: () => 0,
  newAttackFrame: (ghosts: number) => ({ temperature: [], slide: [], ghosts: Array.from({ length: ghosts }, () => ({ ahead: 0, hidden: false })) }),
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
  },
}));

const press: { go?(): void; sound?(): void; label?: string } = {};
vi.mock('../src/ui/widgets/action-column.ts', () => ({
  actionColumnHtml: () => '',
  ActionColumn: class {
    muted = true;
    constructor(_root: unknown, handlers: { primary: () => void; mute: (muted: boolean) => void }) {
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
    getAttribute: () => null, querySelectorAll: () => [], querySelector: () => element(), closest: () => null, textContent: '', className: '', hidden: true,
  } as unknown as HTMLElement;
}

describe('coming to the laps and leaving them', () => {
  const body = element();
  const shell = { keys: [] as readonly string[], title: '', orbit: true, shadows: true, card: true, moves: 0, model: null as unknown, address: '' };

  /** The page's own elements by their selectors, so that what it wrote can be read back. */
  const written = new Map<string, HTMLElement>();
  const root: HTMLElement = Object.assign(element(), { querySelector: (at: string) => written.get(at) ?? written.set(at, element()).get(at)! });

  function context(): SectionContext {
    written.clear();
    const slot = () => ({ parent: element(), add: () => undefined });
    const level = { volume: 0.8, muted: false, onChange: () => undefined, setVolume: () => undefined, setMuted: () => undefined };
    return {
      slots: { status: slot(), panel: slot(), results: slot(), dash: slot(), root, partCard: element() },
      audio: { level, suspend: () => (audio.suspended = true), resume: () => (audio.suspended = false) },
      keys: { bind: () => undefined, use: (contexts: readonly string[]) => (shell.keys = contexts) },
      panels: { frame: () => undefined, setOpen: () => undefined, isOpen: () => true, relayout: () => undefined },
      time: { refresh: () => undefined, frozen: null, factor: 1 },
      view: { onChange: () => undefined, mode: 'solid' },
      status: { card: () => ({ el: element(), set: () => undefined, show: (on: boolean) => (shell.card = on) }) },
      demos: { current: null, offer: () => undefined },
      title: { set: (model: { title: string }) => (shell.title = model.title) },
      tools: { explode: () => undefined, add: () => undefined },
      stage: {
        fitScale: 0.68, get orbit() { return shell.orbit; }, setOrbit: (on: boolean) => (shell.orbit = on), get shadows() { return shell.shadows; }, setShadows: (on: boolean) => (shell.shadows = on),
        setModel: (model: unknown) => (shell.model = model), release: () => (shell.model = null), focusWhole: () => shell.moves++,
      },
      router: { current: parseRoute('#/tyres/attack'), link: (hash: string) => hash, amend: (_section: string, change: Record<string, string | null | undefined>) => (shell.address = JSON.stringify(change)) },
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
    // The ghosts have joined, the slick ahead of the semi-slick and the street tyre behind it.
    await vi.waitFor(() => expect(page.debug.rivals.map((run) => run?.done)).toEqual([true, true]), 20_000);
    page.frame(0);
    expect(seen.colours).toBe(2);
    expect(seen.ghosts.map((ghost) => ghost.hidden)).toEqual([false, false, true]);
    expect(seen.ghosts[0]!.ahead).toBeGreaterThan(0);
    expect(seen.ghosts[1]!.ahead).toBeLessThan(0);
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

  it('brings another car by its address: its model, its laps and its ghosts, and no frame works anything out', async () => {
    const { AttackPage } = await import('../src/ui/tyres/attack-page.ts');
    const page = new AttackPage();
    page.mount(context());
    models.length = 0;
    page.enter(parseRoute('#/tyres/attack?t=semi'), null);
    await vi.waitFor(() => expect(page.debug.shown?.laps.length).toBeGreaterThan(0), 20_000);
    expect(page.debug.rivals).toEqual([]);
    // Alone it opens at the tyres; the first ghost makes the camera step back.
    expect([seen.colours, shell.moves]).toEqual([0, 0]);
    page.enter(parseRoute(`#/tyres/attack?c=civic-type-r-fk8&t=street,semi&y=${queryOf({ ...DEFAULT_ATTACK, laps: 2 }).y}`), null);
    await vi.waitFor(() => expect(page.debug.rivals[0]?.done).toBe(true), 20_000);
    expect(page.debug.shown!.request).toMatchObject({ car: 'civic-type-r-fk8', tyre: 'street', laps: 2 });
    expect(page.debug.rivals[0]!.request).toMatchObject({ car: 'civic-type-r-fk8', tyre: 'semi', laps: 2 });
    expect(models).toEqual([ATTACK_CAR.id, 'civic-type-r-fk8']);
    expect([seen.colours, shell.moves]).toEqual([1, 1]);
    const advance = vi.spyOn(AttackRun.prototype, 'advance');
    press.go!();
    for (let k = 0; k < 100; k++) page.frame(0.02);
    expect(advance).not.toHaveBeenCalled();
    advance.mockRestore();
    page.leave();
  }, 40_000);

  it('builds only the model its address asks for', async () => {
    const { AttackPage } = await import('../src/ui/tyres/attack-page.ts');
    const page = new AttackPage();
    page.mount(context());
    models.length = 0;
    page.enter(parseRoute('#/tyres/attack?c=bmw-m3-e46&t=street'), null);
    expect(models).toEqual(['bmw-m3-e46']);
    page.leave();
  });

  it('never shows a seat the run of the type that has just left it', async () => {
    const { AttackPage } = await import('../src/ui/tyres/attack-page.ts');
    const page = new AttackPage();
    page.mount(context());
    page.enter(parseRoute(`#/tyres/attack?t=semi,slick,street&y=${queryOf({ ...DEFAULT_ATTACK, laps: 1 }).y}`), null);
    await vi.waitFor(() => expect(page.debug.rivals.map((run) => run?.done)).toEqual([true, true]), 20_000);
    const seats = (): (TyreId | undefined)[] => page.debug.rivals.map((run) => run?.request.tyre);
    expect(seats()).toEqual(['slick', 'street']);
    // Before the new list of runs is even asked for.
    page['edit']({ ghosts: ['street', 'touring'] });
    expect(seats()).toEqual(['street', undefined]);
    page['edit'](withTyre(page.debug.state, 'street'));
    expect(page.debug.state.ghosts).toEqual(['semi', 'touring']);
    // The scene still plays the semi-slick, which is no ghost of itself.
    expect(seats()).toEqual([undefined, undefined]);
    page.leave();
  }, 40_000);

  it('goes on saying that the laps failed while the ghosts still come', async () => {
    const { AttackPage } = await import('../src/ui/tyres/attack-page.ts');
    const page = new AttackPage();
    page.mount(context());
    const one = (tyres: string): string => `#/tyres/attack?t=${tyres}&y=${queryOf({ ...DEFAULT_ATTACK, laps: 1 }).y}`;
    page.enter(parseRoute(one('semi')), null);
    await vi.waitFor(() => expect(page.debug.shown?.done).toBe(true), 20_000);
    const says = (): string | null => written.get('#tya-says')!.textContent;
    expect(says()).toContain('Найшвидше коло');
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const advance = vi.spyOn(AttackRun.prototype, 'advance').mockImplementationOnce(() => {
      throw new Error('broken');
    });
    page.enter(parseRoute(one('street,slick')), null);
    await vi.waitFor(() => expect(LocalWorker.messages.filter((m) => 'done' in m)).toHaveLength(2), 20_000);
    expect(quiet).toHaveBeenCalled();
    expect(says()).toContain('не вдалося порахувати');
    advance.mockRestore();
    quiet.mockRestore();
    // Asked for again, they come.
    page.enter(parseRoute(one('street,slick')), null);
    await vi.waitFor(() => expect(page.debug.shown?.request.tyre).toBe('street'), 20_000);
    expect(says()).toContain('Найшвидше коло');
    page.leave();
  }, 40_000);
});
