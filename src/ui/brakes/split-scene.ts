// The scene 'A split road' (stage B5e, docs/research/brakes.md §6): a stop with ice under one side of the car, from above.
// The brakes of the better side turn the car; the hands on the wheel turn it back. The stop is worked out ahead (B3b) and
// played, and a second one is laid beside it on the road and on the plan: the same car with the hands the other way
// about, or the stop the visitor kept as A.
//
// Nothing is stepped in the frame: every figure is a record's at the clock's moment (split-playback.ts).

import { Box3, Vector3 } from 'three';
import type { StopRecord } from '../../brakes/runs/stop-record.ts';
import { M } from '../../brakes/units.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { PeakSlip } from '../../drive-layout/overlay-frame.ts';
import { t } from '../../i18n/t.ts';
import { SplitModel } from '../../scene/brakes/split-model.ts';
import type { PathPoint } from '../../scene/brakes/path-trace.ts';
import { DRIVE_OVERLAY } from '../../scene/palette.ts';
import type { PanelSizes, StatusCard } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { G } from '../../vehicle/constants.ts';
import { roadShare } from '../../brakes/grip.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import { tyreFor, type Tyre } from '../../vehicle/tyre.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import type { SceneBody } from './lazy-scene.ts';
import { cardReachPx, type SceneHost } from './scene.ts';
import { tyresOf } from './setup.ts';
import { SplitChart, splitChartHtml } from './split-chart.ts';
import { LANE_HALF_M, SplitPlayback, stills } from './split-playback.ts';
import { clampSplit, LATE_HANDS, otherHands, SPLIT_RANGES, splitFactory, splitFromQuery, splitKmhMax, splitQuery, splitRequest, steeringRatioOf, type SplitNumber, type SplitSetup } from './split-setup.ts';
import { SplitWheel, splitWheelHtml, wheelText } from './split-wheel.ts';
import { betterSide, differsText, splitCard, splitCompare, splitNotesHtml, wheelRate } from './split-words.ts';
import { StopClock } from './stop-clock.ts';
import { StopRunner } from './stop-runner.ts';
import { num, pct, surfaceName, tyreNote } from './words.ts';
import './split.css';

/** 'Readable': the hands' first moves can be followed. */
export const READABLE = 0.5;
/** A slider asks for a stop this long after its last step, ms. */
const ASK_AFTER_MS = 180;
/** A point of a way over the road every so often, m. */
const PATH_M = 0.15;
/** Before the first press the scene stands this long after the foot came down, s: the car turns and the hands are at work. */
const STILL_S = 0.9;
/** The nose goes down this much a g, rad, as in 'Between the axles' [illustration]. */
const PITCH_PER_G = 0.03;
/** What the camera keeps in sight, scene units: the car with the lane and some of the way it takes. */
const ROOM = { wide: new Box3(new Vector3(-24, 0, -34), new Vector3(24, 10, 40)), tall: new Box3(new Vector3(-22, 0, -30), new Vector3(22, 10, 34)) };

const buttons = <T extends string>(ids: readonly T[], name: (v: T) => string): string => ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('');
const choice = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="brk-sp-${id}" role="group" aria-label="${label}">${buttons(ids, name)}</div>
      <p class="brk-note" id="brk-sp-${id}-note"></p>
    </div>`;
const slider = (key: SplitNumber, label: string): string => {
  const { min, max, step } = SPLIT_RANGES[key];
  return `<div class="brk-ctl" id="brk-sp-${key}-ctl">
      <label class="brk-ctl-head" for="brk-sp-${key}"><span>${label}</span><output id="brk-sp-${key}-value" for="brk-sp-${key}"></output></label>
      <input type="range" id="brk-sp-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-sp-${key}-note"></p>
    </div>`;
};
const YES_NO = ['yes', 'no'] as const;
type YesNo = (typeof YES_NO)[number];
const NUMBERS: readonly SplitNumber[] = ['handRate', 'handDelay', 'splitKmh'];

/** One of the two stops: what is known of it and how its car went over the road. */
interface Lap {
  play: SplitPlayback;
  path: PathPoint[];
}

export class SplitScene implements SceneBody {
  private host!: SceneHost;
  private action!: ActionColumn;
  private card!: StatusCard;
  private chart!: SplitChart;
  private wheel!: SplitWheel;
  private readonly runner = new StopRunner();
  private readonly clock = new StopClock();
  private factory!: SplitSetup;
  private steeringRatio = 1;
  private setup!: SplitSetup;
  /** The stop the visitor kept to compare with, or null: then the hands do the other thing. */
  private kept: SplitSetup | null = null;
  private now: Lap | null = null;
  private other: Lap | null = null;
  private model: SplitModel | null = null;
  private tyre!: Tyre;
  private peak!: PeakSlip;
  private patchM = M(0.2);
  private asking = 0;
  /** How long the other car has gone on since this one stood, s. */
  private onS = 0;
  /** How far the status card reaches over the road, px, and whether it has been measured since the last layout. */
  private cardPx = 0;
  private measured = false;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- The markup ----

  panel(): string {
    return `${choice<YesNo>('steers', t('Руки'), YES_NO, (v) => (v === 'yes' ? t('Тримає') : t('Відпустив')))}
    ${slider('handRate', t('Швидкість рук'))}
    ${slider('handDelay', t('Руки починають через'))}
    ${choice<YesNo>('selectLow', t('Тиск на задній осі'), YES_NO, (v) => (v === 'yes' ? t('За слабшим') : t('Кожному своє')))}
    ${choice<YesNo>('gradual', t('Тиск спереду на кращому боці'), ['no', 'yes'], (v) => (v === 'yes' ? t('Поступово') : t('Одразу')))}
    ${choice('onLeft', t('Під лівими колесами'), SURFACE_IDS, surfaceName)}
    ${choice('onRight', t('Під правими колесами'), SURFACE_IDS, surfaceName)}
    ${slider('splitKmh', t('Швидкість на початку'))}
    ${choice<TyreId>('tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}
    <button type="button" class="btn" id="brk-sp-factory">${t('Як на початку')}</button>`;
  }

  figures(): string {
    const row = (id: string, label: string): string => `<tr><th scope="row">${label}</th><td id="brk-sp-${id}-now"></td><td id="brk-sp-${id}-other"></td></tr>`;
    return `<h3>${t('Два заїзди')}</h3>
    <table class="brk-sp-table"><thead><tr><td></td><th scope="col">${t('Цей')}</th><th scope="col">A</th></tr></thead><tbody>
      ${row('m', t('Шлях, м'))}${row('s', t('Час, с'))}${row('aside', t('Убік від лінії, м'))}${row('yaw', t('Найбільший поворот'))}${row('deg', t('Кермо, найбільше'))}
    </tbody></table>
    <p class="brk-note" id="brk-sp-a-is"></p>
    <p id="brk-sp-compare"></p>
    <button type="button" class="btn" id="brk-sp-keep"></button>
    <div id="brk-sp-notes"></div>`;
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-sp-action', label: t('Загальмувати'), primaryId: 'brk-sp-go', more: [{ id: 'brk-sp-again', label: t('З початку') }] })}
    ${splitWheelHtml()}
    ${splitChartHtml()}
    <section class="dash-col brk-sp-now-col">
      <p class="brk-z"><b id="brk-sp-v"></b><span>${t('км/год')}</span></p>
      <table class="brk-sp-table"><tbody>
        <tr><th scope="row">${t('Повернуло на')}</th><td id="brk-sp-yaw"></td></tr>
        <tr><th scope="row"><i class="brk-sp-dot" style="--c:${DRIVE_OVERLAY.yaw}" aria-hidden="true"></i>${t('Гальма крутять, кН·м')}</th><td id="brk-sp-along"></td></tr>
        <tr><th scope="row"><i class="brk-sp-dot" style="--c:${DRIVE_OVERLAY.across}" aria-hidden="true"></i>${t('Бічні сили крутять, кН·м')}</th><td id="brk-sp-asidenm"></td></tr>
        <tr><th scope="row">${t('Ліві | праві гальмують, кН')}</th><td id="brk-sp-sides"></td></tr>
      </tbody></table>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    const { root } = host.ctx.slots;
    this.chart = new SplitChart(root);
    this.wheel = new SplitWheel(root);
    this.action = new ActionColumn(host.el('brk-sp-action'), { primary: () => this.toggle() });
    host.el('brk-sp-again').addEventListener('click', () => this.again());
    this.card = host.ctx.status.card('brk-split');
    this.card.show(false);
    for (const key of NUMBERS) host.el<HTMLInputElement>(`brk-sp-${key}`).addEventListener('input', (event) => this.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    for (const key of ['steers', 'selectLow', 'gradual'] as const) onSegment(host.el(`brk-sp-${key}`), (v) => this.edit({ [key]: v === 'yes' }));
    for (const key of ['onLeft', 'onRight'] as const) onSegment(host.el(`brk-sp-${key}`), (v) => this.edit({ [key]: v as SurfaceId }));
    onSegment(host.el('brk-sp-tyre'), (v) => this.edit({ tyre: v as TyreId }));
    host.el('brk-sp-factory').addEventListener('click', () => this.edit(this.factory));
    host.el('brk-sp-keep').addEventListener('click', () => this.keep(this.kept === null));
    host.el('brk-sp-notes').addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('#brk-sp-late')) this.showLate();
    });
  }

  // ---- The scene and its address ----

  enter(query: Readonly<Record<string, string>>): void {
    const { host } = this;
    this.steeringRatio = steeringRatioOf(host.car.id);
    this.factory = splitFactory(host.page.balance?.tyre ?? host.car.tyre.id);
    this.setup = splitFromQuery(query, this.factory);
    this.kept = null;
    this.patchM = M(parseTyreSize(host.car.tyre.size).widthMm / 1000);
    host.el('brk-sp-tyre').innerHTML = buttons(tyresOf(this.factory.tyre), (id) => TYRE_NAMES[id]);
    host.el('brk-sp-notes').innerHTML = splitNotesHtml(this.factory.splitKmh, LATE_HANDS[host.page.id], this.steeringRatio);
    this.model = new SplitModel(host.car, brakesOf(host.car.id)!.spec, [this.setup.onLeft, this.setup.onRight], { phone: host.phone });
    host.show(this.model, { home: [0.42, 0.9, -0.04], fitScale: host.phone ? 0.98 : 0.8 });
    this.lookFromAbove(0);
    this.clock.state = 'ready';
    this.take(this.setup, true);
  }

  open(query: Readonly<Record<string, string>>): void {
    this.take(splitFromQuery(query, this.factory), false);
  }

  leave(): void {
    window.clearTimeout(this.asking);
    this.runner.forget('now');
    this.runner.forget('other');
    this.now = this.other = null;
    this.card.show(false);
    this.cardPx = 0;
    this.measured = false;
    this.host.ctx.time.clock(null);
    this.model = null;
  }

  press(on: boolean): void {
    if (on) this.toggle();
  }

  /** From above, the nose to the right where the screen is wide and up where it is tall. */
  private lookFromAbove(durationS?: number): void {
    const { phone, ctx } = this.host;
    ctx.stage.focus(phone ? ROOM.tall : ROOM.wide, { direction: phone ? [0, 0.94, 0.34] : [0.34, 0.94, 0], durationS });
  }

  /** A new layout frames the whole model again. */
  laidOut(): void {
    this.measured = false;
    if (this.model) this.lookFromAbove(0);
  }

  /** Under a long title the card comes down over the road, which then moves over. */
  cover(): PanelSizes['cover'] {
    return this.cardPx > 0 ? { right: this.cardPx } : undefined;
  }

  private measure(): void {
    this.measured = true;
    const px = cardReachPx(this.host, this.card);
    if (px === this.cardPx) return;
    this.cardPx = px;
    this.host.ctx.panels.relayout();
  }

  // ---- What the visitor does ----

  edit(change: Partial<SplitSetup>): void {
    this.take(clampSplit({ ...this.setup, ...change }, this.factory), false);
    this.host.record(splitQuery(this.setup, this.factory, this.host.ctx.router.current.query.b));
  }

  /** The button and Space: the stop from its start, or held where it is. For a visitor who wants less motion, the next picture. */
  toggle(): void {
    if (this.calm.matches && this.clock.state !== 'playing') this.step();
    else this.clock.toggle();
  }

  private again(): void {
    if (this.calm.matches) this.clock.stand();
    else this.clock.replay();
  }

  private step(): void {
    const { now, clock } = this;
    if (!now) return;
    if (clock.state === 'done' || clock.state === 'ready') clock.t = 0;
    clock.hold(stills(now.play).find((at) => at > clock.t + 1e-6) ?? null);
  }

  /** Keeps this stop as A, or goes back to the same one with the hands the other way about. */
  keep(on: boolean): void {
    this.kept = on ? { ...this.setup } : null;
    this.ask();
    this.writePanel();
  }

  /** On the page's own tyres, whose limits these moments were chosen by. Where the delay shows what it is for: these hands lose the car with the pressure at once, and hold it by degrees. */
  private showLate(): void {
    const late = { ...this.factory, ...LATE_HANDS[this.host.page.id]! };
    this.kept = { ...late, gradual: false };
    this.edit({ ...late, gradual: true });
    this.again();
  }

  // ---- The stops ----

  private take(setup: SplitSetup, anew: boolean): void {
    const before = anew ? null : this.setup;
    this.setup = setup;
    this.tyre = tyreFor(this.host.car, setup.tyre);
    this.peak = new PeakSlip(this.tyre.set);
    if (before && (before.onLeft !== setup.onLeft || before.onRight !== setup.onRight)) this.model!.setSides(setup.onLeft, setup.onRight);
    this.wheel.setHands(setup.steers);
    window.clearTimeout(this.asking);
    if (before && NUMBERS.some((key) => before[key] !== setup[key])) this.asking = window.setTimeout(() => this.ask(), ASK_AFTER_MS);
    else this.ask();
    this.writePanel();
  }

  private ask(): void {
    const { host, setup, kept } = this;
    this.now = this.other = null;
    this.model!.setOwn(null);
    this.model!.setOther(null);
    this.showBoth();
    const lap = (record: StopRecord): Lap => {
      const play = new SplitPlayback(record, places(this.model!), this.steeringRatio);
      return { play, path: play.path(PATH_M) };
    };
    this.runner.ask('now', splitRequest(host.car.id, setup), (record) => {
      this.now = lap(record);
      this.model!.setOwn(record, this.now.path);
      this.clock.load(0, Math.min(record.brakeAtS + STILL_S, this.now.play.duration), this.now.play.duration);
      this.showBoth();
    });
    this.runner.ask('other', splitRequest(host.car.id, kept ?? otherHands(setup)), (record) => {
      this.other = lap(record);
      this.model!.setOther(this.other.path);
      this.showBoth();
    });
  }

  /** What follows from the two stops together: the plan and the figures. */
  private showBoth(): void {
    const { host, now, other, setup } = this;
    if (now) this.chart.show(now.path, other?.path ?? null, this.model!.plan, setup.tyre, [setup.onLeft, setup.onRight], LANE_HALF_M, now.play.record.result.reactionM);
    for (const [lane, lap] of [['now', now], ['other', other]] as const) {
      const end = lap?.play.end;
      const put = (id: string, text: (e: NonNullable<typeof end>) => string): void => host.put(`brk-sp-${id}-${lane}`, end ? text(end) : '…');
      put('m', (e) => num(e.brakingM, 1));
      put('s', (e) => num(e.brakingS, 1));
      put('aside', (e) => num(Math.abs(e.aside), 1));
      put('yaw', (e) => `${num(e.maxYaw)}°`);
      put('deg', (e) => `${num(e.wheelDeg)}°`);
    }
    host.put('brk-sp-compare', now && other ? splitCompare(now.play.end, other.play.end, setup, this.kept ?? otherHands(setup)) : t('Рахуємо…'));
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { model, clock, host, setup, now, other } = this;
    const { time } = host.ctx;
    if (!model) return;
    this.writeAction();
    if (!now) {
      this.card.show(false);
      return;
    }
    const pace = time.mode === 'readable' ? READABLE : time.factor;
    clock.frame(dt, pace);
    const at = Math.min(clock.t, now.play.duration);
    const m = now.play.at(at);
    const { moments, going } = now.play;
    now.play.overlay(this.tyre.set, this.peak, { left: roadShare(setup.tyre, setup.onLeft), right: roadShare(setup.tyre, setup.onRight), patchM: this.patchM }, model.overlay);
    // The other car goes by the same clock and, once this one stands, on to where it stopped.
    this.onS = clock.state === 'done' ? (this.calm.matches ? Infinity : this.onS + dt * pace) : 0;
    const otherS = at + this.onS;
    model.updateSplit({ t: at, x: m.x, y: m.y, yaw: m.yaw, pitch: going ? (-m.ax / G) * PITCH_PER_G : 0, angle: m.angle, steer: m.steer }, moments.aside, otherS);
    this.chart.move([m.x, m.y, m.yaw, at], other && placeAt(other.play, otherS));
    const deg = (m.steer * 180 * this.steeringRatio) / Math.PI;
    this.wheel.turn(deg);
    time.clock(Math.max(0, at - now.play.record.brakeAtS));

    const { put } = host;
    put('brk-sp-wheel-deg', wheelText(deg));
    put('brk-sp-wheel-says', !setup.steers ? t('Водій відпустив кермо') : Math.abs(deg) < 1 ? t('Руки на кермі') : t('Руки повертають назустріч'));
    put('brk-sp-v', num(3.6 * Math.hypot(m.u, m.v)));
    put('brk-sp-yaw', turnText((m.yaw * 180) / Math.PI, '°', 0));
    put('brk-sp-along', turnText(moments.along / 1000, '', 1));
    put('brk-sp-asidenm', turnText(moments.aside / 1000, '', 1));
    const [left, right] = now.play.sides();
    put('brk-sp-sides', `${num(left / 1000, 1)} | ${num(right / 1000, 1)}`);
    this.card.show(true);
    this.card.set(splitCard(now.play, at, setup));
    if (!this.measured) this.measure();
  }

  private writeAction(): void {
    const { clock, action, host, now } = this;
    const { state } = clock;
    const playing = state === 'playing';
    action.setLabel(playing ? t('Пауза') : state === 'held' ? (this.calm.matches ? t('Далі') : t('Продовжити')) : state === 'done' ? t('Ще раз') : t('Загальмувати'), playing);
    action.setStatus(!now ? t('Рахуємо…') : state === 'ready' ? (host.phone ? t('Натисніть кнопку') : t('Натисніть пробіл')) : state === 'done' ? t('Авто стоїть') : playing ? t('Гальмує') : t('Показ зупинено'));
  }

  private writePanel(): void {
    const { host, setup, factory, kept } = this;
    const { put } = host;
    for (const key of NUMBERS) {
      const input = host.el<HTMLInputElement>(`brk-sp-${key}`);
      if (key === 'splitKmh') input.max = String(splitKmhMax(setup));
      if (key !== 'splitKmh') input.disabled = !setup.steers;
      input.value = String(setup[key]);
    }
    for (const key of ['steers', 'selectLow', 'gradual'] as const) setSegment(host.el(`brk-sp-${key}`), setup[key] ? 'yes' : 'no');
    for (const key of ['onLeft', 'onRight', 'tyre'] as const) setSegment(host.el(`brk-sp-${key}`), setup[key]);
    put('brk-sp-handRate-value', t('{n}°/с на кермі', { n: num(wheelRate(setup.handRate, this.steeringRatio)) }));
    put('brk-sp-handDelay-value', t('{n} с', { n: num(setup.handDelay, 1) }));
    put('brk-sp-splitKmh-value', t('{n} км/год', { n: num(setup.splitKmh) }));
    put('brk-sp-steers-note', setup.steers ? t('водій повертає кермо назустріч і втримує авто') : t('кермо стоїть прямо, хоч куди крутить авто'));
    put('brk-sp-handRate-note', t('передні колеса повертаються на {n}° за секунду', { n: num(setup.handRate) }));
    put('brk-sp-handDelay-note', t('від миті, коли авто почало повертатися'));
    put('brk-sp-selectLow-note', setup.selectLow ? t('обидва задні гальма мають стільки, скільки витримує гірше колесо (select-low)') : t('краще заднє колесо гальмує щосили й уже не тримає вбік'));
    put('brk-sp-gradual-note', setup.gradual ? t('різниця між передніми гальмами росте за секунди: рукам є коли відповісти') : t('краще переднє гальмо одразу бере все, що тримає шина'));
    const holds = (id: SurfaceId): string => t('на такій дорозі ці шини тримають {n} % від сухого', { n: pct(roadShare(setup.tyre, id)) });
    put('brk-sp-onLeft-note', holds(setup.onLeft));
    put('brk-sp-onRight-note', betterSide(setup) === 0 ? t('те саме, що ліворуч: крутити нема чому') : holds(setup.onRight));
    put('brk-sp-splitKmh-note', '');
    put('brk-sp-tyre-note', tyreNote(setup.tyre, [setup.onLeft, setup.onRight]));
    put('brk-sp-a-is', kept ? t('A — ваш заїзд: {what}', { what: differsText(kept, setup, this.steeringRatio) }) : setup.steers ? t('A — той самий заїзд, але водій відпустив кермо') : t('A — той самий заїзд, але водій тримає кермо'));
    put('brk-sp-keep', kept ? t('Прибрати A') : t('Запам’ятати як A'));
    host.el('brk-sp-keep').setAttribute('aria-pressed', String(kept !== null));
    host.el<HTMLButtonElement>('brk-sp-factory').disabled = (Object.keys(factory) as Array<keyof SplitSetup>).every((key) => setup[key] === factory[key]);
  }
}

/** Where the wheels stand from the centre of mass, as the model draws them. */
const places = (model: SplitModel): { x: number[]; y: number[] } => ({ x: model.wheelsFromCg.map((w) => w.ahead), y: model.wheelsFromCg.map((w) => w.left) });

function placeAt(play: SplitPlayback, at: number): PathPoint {
  const t0 = Math.min(at, play.duration);
  const m = play.at(t0);
  return [m.x, m.y, m.yaw, t0];
}

/** A turn with its way: to the left or to the right. */
const turnText = (v: number, unit: string, digits: number): string => (Math.abs(v) < 0.5 * 10 ** -digits ? `${num(0, digits)}${unit}` : `${v > 0 ? '↺' : '↻'} ${num(Math.abs(v), digits)}${unit}`);
