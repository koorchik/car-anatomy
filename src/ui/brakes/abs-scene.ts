// The scene 'ABS' (stage B5d, docs/research/brakes.md §6): one wheel close up in a stop worked out ahead (B3a) and
// played at any pace down to ×1/50, with the patch it holds the road by and the two valves that keep it from locking.
// The same stop without the electronics is always worked out beside it: the strip over the tools shows both cars, and the
// close-up takes either.
//
// Nothing is stepped in the frame: every figure is the record's at the clock's moment (abs-playback.ts).

import { VALVE } from '../../brakes/control.ts';
import type { StopRecord } from '../../brakes/runs/stop-record.ts';
import { modelKey } from '../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { PedalStand } from '../../brakes/pedal-pulse.ts';
import { brakeTyresOf } from '../../data/brake-cars.ts';
import { wheelSizeOf } from '../../data/brake-wheels.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { t } from '../../i18n/t.ts';
import { AbsCornerModel, type AbsFrame } from '../../scene/brakes/abs-corner.ts';
import { PANEL_RIGHT_W } from '../../shell/panels.ts';
import type { PanelSizes, StatusCard, Viewport } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { SURFACE_IDS, SURFACE_PLOUGH, type SurfaceId } from '../../vehicle/surface.ts';
import { roadShare, tyreGrip } from '../../brakes/grip.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../../vehicle/tyre-data.ts';
import { outerDiameterM } from '../../vehicle/tyre-size.ts';
import { staticWheelLoadN, type Tyre } from '../../vehicle/tyre.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { lowLayout } from '../../shell/phone.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { demoCardRect } from '../widgets/demo-cover.ts';
import { SlipChart, slipChartHtml, TraceChart, traceHtml } from './abs-chart.ts';
import { AbsLabels, labelsHtml } from './abs-labels.ts';
import { AbsPlayback, joules, PedalTravel } from './abs-playback.ts';
import { absFactory, absFromQuery, absQuery, absRequests, absShown, absStop, ABS_WHEELS, clampAbs, KMH_MIN, KMH_STEP, kmhMax, type AbsSetup, type AbsWheel } from './abs-setup.ts';
import { AbsStrip, LANES, stripHtml, type Lane } from './abs-strip.ts';
import { absNotesHtml, compareText, kJ, leftKmh, nowCard } from './abs-words.ts';
import { comparePlace, showCompared } from './compare.ts';
import type { SceneBody } from './lazy-scene.ts';
import { cardReachPx, LEFT_PX, SCENE_ATTR, type PedalCurve, type SceneDemo, type SceneHost } from './scene.ts';
import { Rebuild } from './rebuild.ts';
import { tyresOf } from './tyre-list.ts';
import { StopClock } from './stop-clock.ts';
import { StopRunner } from './stop-runner.ts';
import { num, pct, surfaceName, tyreNote } from './words.ts';
import './abs.css';
import type { QueryText, QueryTo } from '../../shell/routes.ts';

/** 'Readable': a cycle of the anti-lock in about a second. */
export const READABLE = 0.2;
/** Above this pace the phases go by too fast to name each. */
const NAMES_UP_TO = 0.1;
/** The right wheels of the record, by the axle: the camera looks from the right. */
const WHEEL: Readonly<Record<AbsWheel, number>> = { front: 1, rear: 3 };
/** A slider asks for a stop this long after its last step, ms. */
const ASK_AFTER_MS = 180;
/** The strip stands this far over the tools, px, and the model keeps at least this much of the height. */
const STRIP_GAP_PX = 8;
const MODEL_MIN_PX = 200;
/** The strip over the tools gives way where it would take more than this of that room, px. */
const STRIP_GIVES_PX = 30;
/** The modulator beside the wheel, wide over tall; the page's top row; and the status cards at the right of the stage, px. */
const MODEL_ASPECT = 1.6;
const TOP_PX = 60;
const STATUS_PX = 300;

const buttons = <T extends string>(ids: readonly T[], name: (v: T) => string): string => ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('');
const choice = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="brk-a-${id}" role="group" aria-label="${label}">${buttons(ids, name)}</div>
      <p class="brk-note" id="brk-a-${id}-note"></p>
    </div>`;
/** The curve of the pedal in a demonstration's card goes back so far, s of the record. */
const PEDAL_SPAN_S = 0.6;

/** How far to the right the title reaches, from the page's name down: its lines are as wide as the stage, their words not. */
function titleRight(title: HTMLElement): number {
  const name = title.querySelector('h1');
  if (!name) return 0;
  const words = document.createRange();
  words.selectNodeContents(name);
  const { top, right } = words.getBoundingClientRect();
  const under = [...title.querySelectorAll('button, a')].map((el) => el.getBoundingClientRect()).filter((r) => r.top > top);
  return Math.max(right, ...under.map((r) => r.right));
}

export class AbsScene implements SceneBody {
  private readonly id = 'abs';
  private host!: SceneHost;
  private action!: ActionColumn;
  private card!: StatusCard;
  private slip!: SlipChart;
  private trace!: TraceChart;
  private strip!: AbsStrip;
  private labels!: AbsLabels;
  private measured = false;
  /** How far the status card reaches from the right where a long title has pushed it down beside the wheel, px. */
  private cardPx = 0;
  /** The wheel stands beside the title. */
  private beside = false;
  private readonly runner = new StopRunner();
  private readonly clock = new StopClock();
  private factory!: AbsSetup;
  private setup!: AbsSetup;
  private readonly plays: Record<Lane, AbsPlayback | null> = { with: null, without: null };
  /** A's stop, while a car is remembered to compare with. */
  private playA: StopRecord | null = null;
  private compared = false;
  private model: AbsCornerModel | null = null;
  private readonly rebuild = new Rebuild();
  /** The wheel the model is. */
  private wheelShown: AbsWheel | null = null;
  private tyre!: Tyre;
  private size = { freeRadiusM: 0.33, widthM: 0.22 };
  private asking = 0;
  private readonly frameOut: AbsFrame = { spin: 0, distanceM: 0, pressure: 0, foot: 0, valve: 0, pump: 0, forceN: 0, limitN: 0, patchLengthM: 0, patchWidthM: 0, sticks: 1, skidM: 0 };
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Made once: the chart asks for a dozen moments gone by in every frame. */
  private readonly came = (ago: number): readonly [number, number] => this.play!.curveAt(this.clock.t - ago, WHEEL[this.setup.absWheel]);

  // ---- The markup ----

  panel(): string {
    return `${choice('wheel', t('Яке колесо видно зблизька'), ABS_WHEELS, (v) => (v === 'front' ? t('Переднє') : t('Заднє')))}
    <div class="brk-ctl">
      <label class="brk-ctl-head" for="brk-a-kmh"><span>${t('Швидкість на початку')}</span><output id="brk-a-kmh-value" for="brk-a-kmh"></output></label>
      <input type="range" id="brk-a-kmh" min="${KMH_MIN}" step="${KMH_STEP}" />
      <p class="brk-note" id="brk-a-kmh-note"></p>
    </div>
    ${choice('surface', t('Дорога'), SURFACE_IDS, surfaceName)}
    ${choice<TyreId>('tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}`;
  }

  figures(): string {
    return `${comparePlace('brk-ab-abs')}
    <h3>${t('Від дотику до педалі до зупинки')}</h3>
    <table class="brk-a-table"><thead><tr><td></td><th scope="col">${t('З ABS')}</th><th scope="col">${t('Без ABS')}</th></tr></thead><tbody>
      <tr><th scope="row">${t('Шлях, м')}</th><td id="brk-a-m-with"></td><td id="brk-a-m-without"></td></tr>
      <tr><th scope="row">${t('Час, с')}</th><td id="brk-a-s-with"></td><td id="brk-a-s-without"></td></tr>
      <tr><th scope="row">${t('Тепло в диски, %')}</th><td id="brk-a-d-with"></td><td id="brk-a-d-without"></td></tr>
      <tr><th scope="row">${t('Тепло в шини, %')}</th><td id="brk-a-t-with"></td><td id="brk-a-t-without"></td></tr>
    </tbody></table>
    <p id="brk-a-compare"></p>
    <p id="brk-a-left"></p>
    <div id="brk-a-notes"></div>`;
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-a-action', label: t('Загальмувати'), primaryId: 'brk-a-go', more: [{ id: 'brk-a-step', label: t('Наступна фаза') }] })}
    ${slipChartHtml()}
    ${traceHtml()}
    <section class="dash-col brk-a-now-col">
      <p class="brk-z"><b id="brk-a-v"></b><span>${t('авто, км/год')}</span></p>
      <table class="brk-a-table"><tbody>
        <tr><th scope="row">${t('Колесо, км/год')}</th><td id="brk-a-vw"></td></tr>
        <tr><th scope="row">${t('Ковзання, %')}</th><td id="brk-a-slip-pct"></td></tr>
        <tr><th scope="row">${t('Тиск у гальмі, бар')}</th><td id="brk-a-bar"></td></tr>
      </tbody></table>
      <div class="brk-a-heat" id="brk-a-heat"><i></i><i></i></div>
      <p class="brk-a-heat-text"><span id="brk-a-j-disc"></span><span id="brk-a-j-tyre"></span></p>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    const { slots, status } = host.ctx;
    const holder = document.createElement('template');
    holder.innerHTML = labelsHtml() + stripHtml();
    for (const el of Array.from(holder.content.children)) {
      el.setAttribute(SCENE_ATTR, this.id);
      slots.status.add(el);
    }
    this.labels = new AbsLabels(host.el('brk-a-labels'));
    this.strip = new AbsStrip(host.el('brk-a-strip'));
    this.slip = new SlipChart(slots.root);
    this.trace = new TraceChart(slots.root);
    this.action = new ActionColumn(host.el('brk-a-action'), { primary: () => this.toggle() });
    host.el('brk-a-step').addEventListener('click', () => this.step());
    // The slow-down's list and clock wrap the tools into another row, which lifts the strip: the wheel is framed over it anew.
    let tools = 0;
    new ResizeObserver(() => {
      const { height } = slots.tools.parent.getBoundingClientRect();
      if (this.model && tools > 0 && height !== tools) host.ctx.panels.relayout();
      tools = height;
    }).observe(slots.tools.parent);
    this.card = status.card('brk-abs');
    this.card.show(false);
    host.el<HTMLInputElement>('brk-a-kmh').addEventListener('input', (event) => this.edit({ absKmh: Number((event.target as HTMLInputElement).value) }));
    onSegment(host.el('brk-a-wheel'), (v) => this.edit({ absWheel: v as AbsWheel }));
    onSegment(host.el('brk-a-surface'), (v) => this.edit({ surface: v as SurfaceId }));
    onSegment(host.el('brk-a-tyre'), (v) => this.edit({ tyre: v as TyreId }));
  }

  // ---- The scene and its address ----

  enter(query: QueryText): void {
    const { host } = this;
    this.factory = absFactory(host.car.id, host.page.balance?.tyre ?? host.car.tyre.id);
    host.el('brk-a-tyre').innerHTML = buttons(tyresOf(this.factory.tyre), (id) => TYRE_NAMES[id]);
    host.el('brk-a-notes').innerHTML = absNotesHtml(host.page.id === 'blended');
    this.rebuild.forget();
    this.model = null;
    this.clock.state = 'ready';
    this.take(absFromQuery(query, this.factory), true);
  }

  open(query: QueryText): void {
    this.then = null;
    this.take(absFromQuery(query, this.factory), false);
  }

  leave(): void {
    window.clearTimeout(this.asking);
    this.asking = 0;
    this.then = null;
    this.pedalOf = null;
    for (const lane of LANES) this.runner.forget(lane);
    this.runner.forget('a');
    this.playA = null;
    this.plays.with = this.plays.without = null;
    this.card.show(false);
    this.host.ctx.time.clock(null);
    this.rebuild.forget();
    this.model = null;
  }

  press(on: boolean): void {
    if (on) this.toggle();
  }

  /** The strip over the tools, and the title over the model or, where that leaves the wheel larger, beside it. */
  cover({ width, height, small }: Viewport): PanelSizes['cover'] {
    const { title, tools, dash } = this.host.ctx.slots;
    this.measured = false;
    const top = Math.ceil(title.parent.getBoundingClientRect().bottom) + 6;
    const strip = this.host.el('brk-a-strip');
    // On a phone held sideways the tools stand in the page's title, and the strip on the dash.
    const low = lowLayout(width, height);
    const stand = low ? dash.parent : tools.parent;
    const bottom = Math.ceil(height - stand.getBoundingClientRect().top) + strip.offsetHeight + 2 * STRIP_GAP_PX + (small && !low ? 44 : 0);
    this.beside = false;
    if (!small) {
      const { panels } = this.host.ctx;
      const right = panels.isOpen('right') ? PANEL_RIGHT_W : 0;
      // The section keeps clear of a demonstration's card itself, which may reach further than the title does.
      const left = Math.max(titleRight(title.parent), demoCardRect()?.right ?? 0) + 2 * STRIP_GAP_PX;
      const shown = (w: number, h: number): number => Math.min(w / MODEL_ASPECT, h);
      const under = shown(width - Math.max(right, this.cardPx) - (panels.isOpen('left') ? LEFT_PX : 0), height - top - bottom);
      const beside = shown(width - right - STATUS_PX - left, height - TOP_PX - bottom);
      this.beside = beside > under;
      // The model stands on the strip, no taller than its width allows.
      strip.classList.remove('squeezed');
      if (this.beside) return { top: Math.floor(height - bottom - beside), left, bottom, right: right + STATUS_PX };
    }
    const squeezed = (!small || low) && height - top - bottom < MODEL_MIN_PX - STRIP_GIVES_PX;
    strip.classList.toggle('squeezed', squeezed);
    const kept = squeezed ? bottom - strip.offsetHeight - STRIP_GAP_PX : bottom;
    return { top, bottom: low ? kept : Math.min(kept, Math.max(0, height - top - MODEL_MIN_PX)), right: this.cardPx };
  }

  /** After a layout: where the canvas and the status card stand. A card beside the wheel moves the wheel over. */
  private measure(): void {
    this.measured = true;
    const { stage, panels } = this.host.ctx;
    this.labels.measure(stage.renderer.domElement, panels.isOpen('left') ? LEFT_PX + 6 : 4);
    const px = this.beside ? this.cardPx : cardReachPx(this.host, this.card);
    if (px === this.cardPx) return;
    this.cardPx = px;
    panels.relayout();
  }

  // ---- A demonstration ----

  readonly demo: SceneDemo = {
    play: (act) => {
      if (act.scene !== 'abs') return;
      this.then = () => {
        const [from, until] = this.play!.stretch(act.stretch, WHEEL[this.setup.absWheel]);
        if (this.calm.matches) this.clock.hold(until);
        else this.clock.play(from, until);
      };
      this.take(clampAbs({ ...this.factory, brakes: this.host.brakes, ...act.setup }, this.factory), false);
    },
    keep: () => {
      const back = this.clock.keep();
      return () => {
        // The address has been taken already: its stop is here, or comes and is then put to the moment.
        this.then = back;
        if (this.play && !this.asking) this.showRecord(true);
      };
    },
    pedal: () => this.pedalCurve(),
  };
  /** What waits for the close-up's record. */
  private then: (() => void) | null = null;
  private pedalOf: { play: AbsPlayback; travel: PedalTravel } | null = null;

  /** The pedal over the last of the stop: a deeper one stands lower. */
  private pedalCurve(): PedalCurve | null {
    const { play, clock } = this;
    if (!play) return null;
    if (this.pedalOf?.play !== play) this.pedalOf = { play, travel: new PedalTravel(play.record, new PedalStand(brakesToSpec(this.setup.brakes))) };
    const { travel } = this.pedalOf;
    return {
      at: clock.t, span: PEDAL_SPAN_S, height: (t) => -travel.at(t), lo: -travel.most, hi: -travel.least,
      now: t('хід {n} мм', { n: num(travel.at(clock.t)) }), axis: t('Педаль за останні {n} с', { n: num(PEDAL_SPAN_S, 1) }),
    };
  }

  // ---- What the visitor does ----

  edit(change: Partial<AbsSetup>): void {
    this.then = null;
    this.take(clampAbs({ ...this.setup, ...change }, this.factory), false);
    this.host.record(this.address());
  }

  address(): QueryTo<'brakes'> {
    return absQuery(this.setup, this.factory, this.host.query.b);
  }

  /** The button and Space: the stop from its start, or held where it is. For a visitor who wants less motion, the next phase. */
  toggle(): void {
    if (this.calm.matches && this.clock.state !== 'playing') this.step();
    else this.clock.toggle();
  }

  /** Stands at the next change of the valves; without ABS there is one, where the wheel comes to a stand, and then the end. */
  step(): void {
    const { play, clock } = this;
    if (!play) return;
    const wheel = WHEEL[this.setup.absWheel];
    if (clock.state === 'done' || clock.state === 'ready') clock.hold(play.record.brakeAtS);
    const next = play.nextPhase(clock.t, wheel);
    const stands = this.setup.brakes.abs ? null : play.first(null, wheel);
    clock.hold(next ?? (stands !== null && stands > clock.t + 1e-3 ? stands : null));
  }

  /** The car of the close-up. */
  private get lane(): Lane {
    return this.setup.brakes.abs ? 'with' : 'without';
  }

  private get play(): AbsPlayback | null {
    return this.plays[this.lane];
  }

  private take(setup: AbsSetup, anew: boolean): void {
    const before = anew ? null : this.setup;
    this.setup = setup;
    this.tyre = brakeTyresOf(this.host.car, setup.tyre)[setup.absWheel === 'front' ? 0 : 1];
    this.showModel();
    this.slip.show(this.tyre, roadShare(setup.tyre, setup.surface), staticWheelLoadN(this.host.car), SURFACE_PLOUGH[setup.surface]);
    const stops = (of: AbsSetup): string => JSON.stringify(absRequests(of));
    const same = before && stops(before) === stops(setup);
    // Another wheel or the other car of the same two stops: a stop the slider has asked for is still to come.
    if (same) this.showRecord(true);
    else {
      window.clearTimeout(this.asking);
      this.asking = 0;
      if (before && (before.absKmh !== setup.absKmh || before.brakes !== setup.brakes)) this.asking = window.setTimeout(() => this.ask(), ASK_AFTER_MS);
      else this.ask();
    }
    this.askA();
    this.writePanel();
  }

  /** The stop of the car remembered as A, for the table. */
  private askA(): void {
    const { host, setup } = this;
    this.playA = null;
    const a = host.a && absFromQuery(host.a, this.factory);
    this.compared = a !== null;
    if (!a) this.runner.forget('a');
    else
      this.runner.ask('a', absStop({ ...setup, brakes: a.brakes, tyre: a.tyre }), (record) => {
        this.playA = record;
        this.showCompared();
      });
    this.showCompared();
  }

  private showCompared(): void {
    const place = this.host.el('brk-ab-abs');
    const { play, playA } = this;
    if (!this.compared) {
      showCompared(place, null);
      return;
    }
    const figures = (r: StopRecord | null | undefined): readonly string[] => {
      if (!r) return ['…', '…', '…'];
      const { brakingM, brakingS, brakeJ, tyreJ } = r.result;
      return [t('{n} м', { n: num(brakingM, 1) }), t('{n} с', { n: num(brakingS, 1) }), t('{n} %', { n: num((100 * tyreJ) / (brakeJ + tyreJ)) })];
    };
    const [a, now] = [figures(playA), figures(play?.record)];
    showCompared(place, [t('Гальмівний шлях'), t('Час до зупинки'), t('Тепло в шини')].map((label, i) => ({ label, a: a[i]!, now: now[i]! })));
  }

  private ask(): void {
    this.asking = 0;
    const { withAbs, without } = absRequests(this.setup);
    // Neither car waits beside the other one's new stop: the two are only ever compared at the same speed, road and tyres.
    this.plays.with = this.plays.without = null;
    const take = (lane: Lane) => (record: StopRecord): void => {
      this.plays[lane] = new AbsPlayback(absShown(record));
      if (lane === this.lane) this.showRecord();
      this.showBoth();
    };
    this.runner.ask('with', withAbs, take('with'));
    this.runner.ask('without', without, take('without'));
    this.showBoth();
  }

  private showModel(): void {
    const { setup } = this;
    // The other wheel and a demonstration's brakes at once; under a slider the wheel stands until it rests.
    this.rebuild.want(`${setup.absWheel}|${modelKey(setup.brakes)}`, () => this.build(), this.then !== null || this.wheelShown !== setup.absWheel);
    this.model!.setSurface(setup.surface);
  }

  private build(): void {
    const { host, setup } = this;
    const kept = this.model !== null;
    this.wheelShown = setup.absWheel;
    const spec = brakesToSpec(setup.brakes);
    const tyre = wheelSizeOf(host.car.id, setup.absWheel);
    this.size = { freeRadiusM: outerDiameterM(tyre) / 2, widthM: tyre.widthMm / 1000 };
    this.model = new AbsCornerModel({ spec, axle: setup.absWheel, tyre, phone: host.phone });
    this.model.setSurface(setup.surface);
    if (this.play) this.model.setRolling(this.play.rollingM[WHEEL[setup.absWheel]]!);
    host.show(this.model, { home: [-0.94, 0.26, 0.1], keepCamera: kept, fitScale: host.phone ? 0.8 : 0.62 });
  }

  /** The close-up's record is here, or the visitor took the other wheel or the other car: then the moment stays (`on`), to compare them at it. */
  private showRecord(on = false): void {
    const { play, clock, setup } = this;
    if (!play) return;
    const wheel = WHEEL[setup.absWheel];
    const from = play.record.brakeAtS;
    const still = play.first(setup.brakes.abs ? VALVE.dump : null, wheel);
    if (!on || clock.state === 'ready') clock.load(0, still === null ? from : still + (setup.brakes.abs ? 0.01 : 0.05), play.duration);
    this.model!.setRolling(play.rollingM[wheel]!);
    this.trace.show(play.record, wheel, play.rollingM[wheel]!);
    // While another stop is still to be asked for this one is the last setup's: what waits is not for it.
    if (!this.asking) {
      const { then } = this;
      this.then = null;
      then?.();
    }
    this.showBoth();
  }

  /** What follows from the two stops together: the strip's scale, the clock's end and the figures. */
  private showBoth(): void {
    const { plays, host, clock } = this;
    let longest = 0;
    for (const lane of LANES) {
      const r = plays[lane]?.record.result;
      if (r) {
        longest = Math.max(longest, r.brakingM);
        clock.extend(plays[lane]!.duration);
      }
      host.put(`brk-a-m-${lane}`, r ? num(r.brakingM, 1) : '…');
      host.put(`brk-a-s-${lane}`, r ? num(r.brakingS, 1) : '…');
      const heat = r ? r.brakeJ / (r.brakeJ + r.tyreJ) : 0;
      host.put(`brk-a-d-${lane}`, r ? num(100 * heat) : '…');
      host.put(`brk-a-t-${lane}`, r ? num(100 - Math.round(100 * heat)) : '…');
    }
    this.showCompared();
    if (longest > 0) this.strip.scale(longest, this.lane);
    const [a, b] = [plays.with, plays.without];
    host.put('brk-a-compare', a && b ? compareText(a.record.result, b.record.result) : t('Рахуємо…'));
    host.put('brk-a-left', a && b && b.record.result.brakingM > 1.02 * a.record.result.brakingM ? leftKmh(b.speedAfter(a.record.result.brakingM)) : '');
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { model, clock, host, setup, play } = this;
    const { time } = host.ctx;
    if (!model) return;
    const pace = time.mode === 'readable' ? READABLE : time.factor;
    this.writeAction();
    if (!play) {
      this.card.show(false);
      for (const lane of LANES) this.moveLane(lane);
      return;
    }
    clock.frame(dt, pace);
    const wheel = WHEEL[setup.absWheel];
    const at = Math.min(clock.t, play.duration);
    const moment = play.at(at);
    const frame = play.frame(at, wheel, this.tyre, roadShare(setup.tyre, setup.surface), this.size, this.frameOut, SURFACE_PLOUGH[setup.surface]);
    model.update(frame);
    this.labels.place(model.group, model.spots, host.ctx.stage.camera, model.showsForces);
    this.labels.write(frame.valve === VALVE.open || frame.valve === VALVE.build, frame.valve === VALVE.dump, play.pumping(at));
    for (const lane of LANES) this.moveLane(lane);
    this.trace.move(at);
    this.slip.move(Math.min(1, Math.max(0, -moment.slip[wheel]!)), frame.forceN, moment.fz[wheel]!, this.came);
    time.clock(Math.max(0, clock.t - play.record.brakeAtS));

    const stopped = at >= play.duration;
    const { put } = host;
    put('brk-a-v', num(3.6 * moment.u));
    put('brk-a-vw', num(3.6 * moment.omega[wheel]! * play.rollingM[wheel]!));
    put('brk-a-slip-pct', stopped ? '—' : num(Math.max(0, -100 * moment.slip[wheel]!)));
    put('brk-a-bar', num(frame.pressure / 1e5));
    const { brakes, tyres } = joules(moment);
    put('brk-a-j-disc', t('Диски {n}', { n: kJ(brakes) }));
    put('brk-a-j-tyre', t('Шини {n}', { n: kJ(tyres) }));
    // Over the whole energy of the stop: the bar fills as the car loses it.
    const whole = play.record.result.kineticJ;
    const bar = host.el('brk-a-heat');
    bar.style.setProperty('--disc', `${((100 * brakes) / whole).toFixed(1)}%`);
    bar.style.setProperty('--tyre', `${((100 * tyres) / whole).toFixed(1)}%`);
    const released = play.first(VALVE.dump, wheel);
    const card = nowCard({
      braking: at >= play.record.brakeAtS, stopped, abs: setup.brakes.abs, locked: moment.slip[wheel]! < -0.95 && moment.u > 0.5,
      valve: frame.valve, worked: released !== null && at > released, fast: clock.state === 'playing' && pace > NAMES_UP_TO, cyclesPerS: play.record.result.cyclesPerS[wheel]!,
    });
    this.card.show(card !== null);
    if (card) this.card.set(card);
    if (!this.measured) this.measure();
  }

  private moveLane(lane: Lane): void {
    const play = this.plays[lane];
    if (!play) {
      this.strip.move(lane, null, 0, null);
      return;
    }
    const at = Math.min(this.clock.t, play.duration);
    const way = play.wayAt(at);
    this.strip.move(lane, way, play.slidM(at), at >= play.duration ? play.record.result.brakingM : null);
  }

  private writeAction(): void {
    const { clock, action, host } = this;
    const { state } = clock;
    const playing = state === 'playing';
    action.setLabel(playing ? t('Пауза') : state === 'held' ? (this.calm.matches ? t('Далі') : t('Продовжити')) : state === 'done' ? t('Ще раз') : t('Загальмувати'), playing);
    action.setStatus(!this.play ? t('Рахуємо…') : state === 'ready' ? (host.phone ? t('Натисніть кнопку') : t('Натисніть пробіл')) : state === 'done' ? t('Обидва авто стоять') : playing ? t('Гальмує') : t('Показ зупинено'));
  }

  private writePanel(): void {
    const { host, setup } = this;
    const { put } = host;
    const kmh = host.el<HTMLInputElement>('brk-a-kmh');
    kmh.max = String(kmhMax(setup.surface));
    kmh.value = String(setup.absKmh);
    put('brk-a-kmh-value', t('{n} км/год', { n: num(setup.absKmh) }));
    put('brk-a-kmh-note', t('на цій дорозі показуємо щонайбільше {n} км/год', { n: num(kmhMax(setup.surface)) }));
    put('brk-a-wheel-note', t('праве колесо; авто їде праворуч'));
    const { slideMu } = tyreGrip(this.host.car, setup.tyre, setup.surface);
    put('brk-a-surface-note', SURFACE_PLOUGH[setup.surface] > 0
      ? t('шина тримає {n} від ваги, що на неї тисне, а заблокована нагортає перед собою клин каміння й тримає {locked}', { n: num(TYRE_MU[setup.tyre] * BRAKING_OVER_CORNERING[setup.tyre] * roadShare(setup.tyre, setup.surface), 2), locked: num(slideMu, 2) })
      : t('на такій дорозі ці шини тримають {n} % від сухого', { n: pct(roadShare(setup.tyre, setup.surface)) }));
    put('brk-a-tyre-note', tyreNote(setup.tyre, [setup.surface]));
    setSegment(host.el('brk-a-wheel'), setup.absWheel);
    setSegment(host.el('brk-a-surface'), setup.surface);
    setSegment(host.el('brk-a-tyre'), setup.tyre);
  }
}
