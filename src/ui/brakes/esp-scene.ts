// The scene 'ESP and traction' (stage BE3, docs/research/brakes.md §6): one wheel braked by the unit alone turns the car
// back to where the steering points. A sine with dwell, the moose test or the gas floored on a slippery road, from
// above, with the same car without the unit beside it, or the car the page remembers as A. The runs are worked out ahead
// in a worker (src/data/brake-esp-scene.ts) and played.
//
// Nothing is stepped in the frame: every figure is a record's at the clock's moment (esp-playback.ts).

import { Box3, Vector3 } from 'three';
import { roadShare, shareOnto } from '../../brakes/grip.ts';
import type { EspLimits, EspRecord } from '../../brakes/runs/esp-record.ts';
import { sameDesign } from '../../brake-designer/design.ts';
import { modelKey } from '../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { startsOnMotors, type GasPlace } from '../../data/brake-esp-request.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { PeakSlip } from '../../drive-layout/overlay-frame.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { EspModel, type EspPose } from '../../scene/brakes/esp-model.ts';
import type { PathPoint } from '../../scene/brakes/path-trace.ts';
import { DRIVE_OVERLAY, ESP_COLOUR } from '../../scene/palette.ts';
import { DEG_PER_RAD, G } from '../../shared/units.ts';
import type { PanelSizes, StatusCard } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { tyreFor, type Tyre } from '../../vehicle/tyre.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { EspCharts, espChartHtml } from './esp-chart.ts';
import { EspPlayback, RULE_AT, stills, tellingMoment } from './esp-playback.ts';
import { EspRunner } from './esp-runner.ts';
import { BEND_KMH, BEND_M, clampEsp, editEsp, ESP_EVENTS, ESP_RANGES, espFactory, espFromQuery, espQuery, espRequest, limitsRequest, onRoadOf, otherUnit, placesOf, sameRun, type EspEvent, type EspNumber, type EspSetup } from './esp-setup.ts';
import { espCard, espCompare, espDiffers, espNotesHtml, eventName, placeName, wheelName } from './esp-words.ts';
import type { SceneBody } from './lazy-scene.ts';
import { cardReachPx, type SceneDemo, type SceneHost } from './scene.ts';
import { StopClock } from './stop-clock.ts';
import { tyresOf } from './tyre-list.ts';
import { num, pct, surfaceName, tyreNote } from './words.ts';
import './split.css';
import './esp.css';
import type { QueryText, QueryTo } from '../../shell/routes.ts';

/** 'Readable': the wheel that is braked can be seen before the next one is. */
export const READABLE = 0.4;
/** A slider asks for a run this long after its last step, ms. */
const ASK_AFTER_MS = 180;
/** A point of a way over the road every so often, m. */
const PATH_M = 0.15;
/** The nose goes down this much a g, rad, as in 'Between the axles' [illustration]. */
const PITCH_PER_G = 0.03;
/** What the camera keeps in sight, scene units: the car, below the page's title, with the way beside and behind it, and on the moose test the cones ahead. */
const ROOM = {
  car: { wide: new Box3(new Vector3(-38, 0, -42), new Vector3(14, 10, 40)), tall: new Box3(new Vector3(-23, 0, -40), new Vector3(23, 10, 32)) },
  moose: { wide: new Box3(new Vector3(-38, 0, -50), new Vector3(14, 10, 32)), tall: new Box3(new Vector3(-23, 0, -52), new Vector3(23, 10, 20)) },
} as const;
/** How far round the bend is drawn, rad. */
const BEND_RAD = 3.4;

const buttons = <T extends string>(ids: readonly T[], name: (v: T) => string): string => ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('');
const choice = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl" id="brk-esp-${id}-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="brk-esp-${id}" role="group" aria-label="${label}">${buttons(ids, name)}</div>
      <p class="brk-note" id="brk-esp-${id}-note"></p>
    </div>`;
const slider = (key: EspNumber, label: string): string => {
  const { min, max, step } = ESP_RANGES[key];
  return `<div class="brk-ctl" id="brk-esp-${key}-ctl">
      <label class="brk-ctl-head" for="brk-esp-${key}"><span>${label}</span><output id="brk-esp-${key}-value" for="brk-esp-${key}"></output></label>
      <input type="range" id="brk-esp-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-esp-${key}-note"></p>
    </div>`;
};
const TIMELY = ['timely', 'late'] as const;
type Timely = (typeof TIMELY)[number];
const NUMBER_OF: Readonly<Record<EspNumber, EspEvent>> = { dwellKmh: 'dwell', steerDeg: 'dwell', mooseKmh: 'moose' };
const NUMBERS = Object.keys(NUMBER_OF) as EspNumber[];
/** The rows of 'Two runs', and in which events each stands. */
const ROWS: ReadonlyArray<readonly [id: string, label: () => string, events: readonly EspEvent[]]> = [
  ['first', () => t('Залишок повороту через 1 с'), ['dwell']],
  ['second', () => t('Залишок повороту через 1,75 с'), ['dwell']],
  ['aside', () => t('Зсув убік за 1,07 с, м'), ['dwell']],
  ['way', () => t('Проїхало, м'), ['gas']],
  ['speed', () => t('Набрало, км/год'), ['gas']],
  ['spin', () => t('Пробуксування, км/год'), ['gas']],
  ['slip', () => t('Найбільший кут ковзання'), ['dwell', 'moose', 'gas']],
  ['bar', () => t('Найбільший тиск, бар'), ['dwell', 'moose', 'gas']],
  ['most', () => t('Найшвидше між конусами, км/год'), ['moose']],
];

/** One of the two runs: what is known of it and how its car went over the road. */
interface Lap {
  play: EspPlayback;
  path: PathPoint[];
}

export class EspScene implements SceneBody {
  private host!: SceneHost;
  private action!: ActionColumn;
  private card!: StatusCard;
  private charts!: EspCharts;
  private readonly runner = new EspRunner();
  private readonly clock = new StopClock();
  private factory!: EspSetup;
  private setup!: EspSetup;
  /** The other car: the one remembered as A, on this road, or this one with its unit the other way about. */
  private twin!: EspSetup;
  private kept = false;
  private now: Lap | null = null;
  private other: Lap | null = null;
  private model: EspModel | null = null;
  private modelKey = '';
  /** What the road is drawn of: its geometry is built anew for another. */
  private sides = '';
  private roomKey = '';
  private tyre!: Tyre;
  private peak!: PeakSlip;
  private radii: readonly number[] = [];
  /** What the road under each wheel leaves of dry friction. */
  private shares: readonly number[] = [];
  private readonly pose: EspPose = { wanted: 0, turns: 0, wheel: -1, bar: 0 };
  private asking = 0;
  /** How long the other car has gone on since this one's run ended, s. */
  private onS = 0;
  private cardPx = 0;
  private measured = false;
  /** What a demonstration does once the run it asked for has come. */
  private then: (() => void) | null = null;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- The markup ----

  panel(): string {
    return `${choice('espEvent', t('Що відбувається'), ESP_EVENTS, eventName)}
    ${choice<Timely>('espLate', t('Відповідь ESP'), TIMELY, (v) => (v === 'timely' ? t('Вчасно') : t('Із запізненням')))}
    ${choice<GasPlace>('gasPlace', t('Де натискаємо газ'), [], placeName)}
    ${slider('dwellKmh', t('Швидкість на початку'))}
    ${slider('steerDeg', t('Поворот керма'))}
    ${slider('mooseKmh', t('Швидкість на вході'))}
    ${choice('surface', t('Дорога'), SURFACE_IDS, surfaceName)}
    ${choice<TyreId>('tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}`;
  }

  figures(): string {
    return `<h3>${t('Два заїзди')}</h3>
    <table class="brk-sp-table brk-e-table"><thead><tr><td></td><th scope="col">A</th><th scope="col">${t('Зараз')}</th></tr></thead><tbody>
      ${ROWS.map(([id, label]) => `<tr id="brk-esp-${id}-row"><th scope="row">${label()}</th><td id="brk-esp-${id}-other"></td><td id="brk-esp-${id}-now"></td></tr>`).join('')}
    </tbody></table>
    <p class="brk-note" id="brk-esp-a-is"></p>
    <p id="brk-esp-compare"></p>
    <div id="brk-esp-notes"></div>`;
  }

  dash(): string {
    const dot = (color: string): string => `<i class="brk-sp-dot" style="--c:${color}" aria-hidden="true"></i>`;
    return `${actionColumnHtml({ id: 'brk-esp-action', label: t('Поїхали'), primaryId: 'brk-esp-go', more: [{ id: 'brk-esp-again', label: t('З початку') }] })}
    ${espChartHtml()}
    <section class="dash-col brk-sp-now-col">
      <p class="brk-z"><b id="brk-esp-v"></b><span>${t('км/год')}</span></p>
      <table class="brk-sp-table"><tbody>
        <tr id="brk-esp-asks-row"><th scope="row">${dot(ESP_COLOUR.asked)}${t('Просить кермо, °/с')}</th><td id="brk-esp-asks"></td></tr>
        <tr id="brk-esp-turns-row"><th scope="row">${dot(ESP_COLOUR.turns)}${t('Повертає авто, °/с')}</th><td id="brk-esp-turns"></td></tr>
        <tr id="brk-esp-lead-row"><th scope="row">${t('Колесо швидше за авто, км/год')}</th><td id="brk-esp-lead"></td></tr>
        <tr id="brk-esp-engine-row"><th scope="row" id="brk-esp-engine-name"></th><td id="brk-esp-engine"></td></tr>
        <tr><th scope="row">${dot(ESP_COLOUR.wheel)}<span id="brk-esp-wheel"></span></th><td id="brk-esp-press"></td></tr>
        <tr id="brk-esp-along-row"><th scope="row">${dot(DRIVE_OVERLAY.yaw)}<span id="brk-esp-along-name"></span></th><td id="brk-esp-along"></td></tr>
      </tbody></table>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.charts = new EspCharts(host.ctx.slots.root);
    this.action = new ActionColumn(host.el('brk-esp-action'), { primary: () => this.toggle() });
    host.el('brk-esp-again').addEventListener('click', () => this.again());
    this.card = host.ctx.status.card('brk-esp');
    this.card.show(false);
    for (const key of NUMBERS) host.el<HTMLInputElement>(`brk-esp-${key}`).addEventListener('input', (event) => this.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    onSegment(host.el('brk-esp-espEvent'), (v) => this.edit({ espEvent: v as EspEvent }));
    onSegment(host.el('brk-esp-espLate'), (v) => this.edit({ espLate: v === 'late' }));
    onSegment(host.el('brk-esp-gasPlace'), (v) => this.edit({ gasPlace: v as GasPlace }));
    onSegment(host.el('brk-esp-surface'), (v) => this.edit({ surface: v as SurfaceId }));
    onSegment(host.el('brk-esp-tyre'), (v) => this.edit({ tyre: v as TyreId }));
  }

  // ---- The scene and its address ----

  enter(query: QueryText): void {
    const { host } = this;
    const { car } = host;
    this.factory = espFactory(host.page.id, car.id, host.page.balance?.tyre ?? car.tyre.id);
    const { front, rear } = tyreRadiiM(car);
    this.radii = [front, front, rear, rear];
    host.el('brk-esp-tyre').innerHTML = buttons(tyresOf(this.factory.tyre), (id) => TYRE_NAMES[id]);
    host.el('brk-esp-gasPlace').innerHTML = buttons(placesOf(car.id), placeName);
    host.el('brk-esp-notes').innerHTML = espNotesHtml(host.page.id, car.id);
    this.modelKey = this.roomKey = '';
    this.then = null;
    this.clock.state = 'ready';
    this.take(espFromQuery(query, this.factory), true);
  }

  open(query: QueryText): void {
    this.then = null;
    this.take(espFromQuery(query, this.factory), false);
  }

  leave(): void {
    window.clearTimeout(this.asking);
    for (const slot of ['now', 'other', 'most-now', 'most-other']) this.runner.forget(slot);
    this.now = this.other = null;
    this.then = null;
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
    const room = ROOM[this.setup.espEvent === 'moose' ? 'moose' : 'car'];
    ctx.stage.focus(phone ? room.tall : room.wide, { direction: phone ? [0, 0.94, 0.34] : [0.34, 0.94, 0], subject: this.model?.carBox(), durationS });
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

  // ---- A demonstration ----

  readonly demo: SceneDemo = {
    play: (act) => {
      if (act.scene !== 'esp') return;
      this.then = () => (this.calm.matches ? this.clock.stand() : this.clock.replay());
      this.take(clampEsp({ ...this.factory, surface: undefined, tyre: undefined, brakes: this.host.brakes, ...act.setup }, this.factory), false);
    },
    keep: () => {
      const back = this.clock.keep();
      return () => {
        // The address has been taken already: its run is here, or comes and is then put to the moment. While it has yet
        // to be asked for, the run here is still the demonstration's.
        this.then = back;
        if (this.now && !this.asking) this.follow();
      };
    },
  };

  private follow(): void {
    this.then?.();
    this.then = null;
  }

  // ---- What the visitor does ----

  edit(change: Partial<EspSetup>): void {
    this.then = null;
    this.take(editEsp(this.setup, change, this.factory), false);
    this.host.record(this.address());
  }

  address(): QueryTo<'brakes'> {
    return espQuery(this.setup, this.factory, this.host.query.b);
  }

  /** The button and Space: the run from its start, or held where it is. For a visitor who wants less motion, the next picture. */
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

  // ---- The runs ----

  private take(setup: EspSetup, anew: boolean): void {
    const before = anew ? null : this.setup;
    this.setup = setup;
    const { host } = this;
    const a = host.a && espFromQuery(host.a, this.factory);
    this.kept = !!a;
    this.twin = a ? onRoadOf(setup, a, this.factory.tyre) : otherUnit(setup);
    this.showModel();
    // With the gas down the car is modelled on its own tyres, and others stand on it as a share of their grip (brake-traction.ts).
    const modelled = setup.espEvent === 'gas' ? host.car.tyre.id : setup.tyre;
    this.tyre = tyreFor(host.car, modelled);
    this.peak = new PeakSlip(this.tyre.set);
    const [left, right] = sidesOf(setup);
    this.shares = [left, right, left, right].map((id) => shareOnto(modelled, setup.tyre, id));
    if (`${left}:${right}` !== this.sides) this.model!.setSides(left, right);
    this.sides = `${left}:${right}`;
    if (before?.espEvent !== setup.espEvent && !anew) this.lookFromAbove();
    window.clearTimeout(this.asking);
    if (before && (!sameDesign(before.brakes, setup.brakes) || NUMBERS.some((key) => before[key] !== setup[key]))) this.asking = window.setTimeout(() => this.ask(), ASK_AFTER_MS);
    else this.ask();
    this.writePanel();
  }

  /** The car with the brakes it has, built anew when something drawn of them changes. */
  private showModel(): void {
    const { host, setup } = this;
    const key = modelKey(setup.brakes);
    if (key === this.modelKey) return;
    const first = this.modelKey === '';
    this.modelKey = key;
    this.roomKey = '';
    this.model = new EspModel(host.car, brakesToSpec(setup.brakes), sidesOf(setup), { phone: host.phone });
    this.sides = sidesOf(setup).join(':');
    host.show(this.model, { home: [0.42, 0.9, -0.04], keepCamera: !first, fitScale: host.phone ? 0.98 : 0.8 });
    if (first) this.lookFromAbove(0);
  }

  private ask(): void {
    const { setup, twin, runner } = this;
    this.asking = 0;
    this.now = this.other = null;
    this.model!.setOwn(null);
    this.model!.setOther(null);
    for (const lane of ['now', 'other'] as const) this.host.put(`brk-esp-most-${lane}`, '…');
    this.showBoth();
    const lap = (record: EspRecord): Lap => {
      const play = new EspPlayback(record, places(this.model!));
      return { play, path: play.path(PATH_M) };
    };
    runner.ask('now', espRequest(setup), (answer) => {
      const record = answer as EspRecord;
      this.now = lap(record);
      this.model!.setOwn(record, this.now.path);
      this.layRoad(this.now);
      this.clock.load(0, tellingMoment(this.now.play), this.now.play.duration);
      this.follow();
      this.showBoth();
    });
    runner.ask('other', espRequest(twin), (answer) => {
      this.other = lap(answer as EspRecord);
      this.model!.setOther(this.other.path);
      this.showBoth();
    });
    for (const [lane, of] of [['now', setup], ['other', twin]] as const) {
      const slot = `most-${lane}`;
      if (setup.espEvent !== 'moose') runner.forget(slot);
      else runner.ask(slot, limitsRequest(of), (answer) => this.host.put(`brk-esp-most-${lane}`, mostText((answer as EspLimits).limits)));
    }
  }

  /** What the event stands on: the cones, or the line of the bend. */
  private layRoad({ play, path }: Lap): void {
    const { result: r } = play.record;
    const bend = r.event === 'gas' && this.setup.gasPlace === 'bend';
    // The bend goes the way the car turned first.
    const side = bend && (path[Math.min(8, path.length - 1)]?.[2] ?? 0) < 0 ? -1 : 1;
    const key = `${r.event}:${bend ? side : 0}`;
    if (key === this.roomKey) return;
    this.roomKey = key;
    this.model!.setPlace({ track: r.event === 'moose' ? r.track : null, bend: bend ? bendLine(side) : null });
  }

  /** What follows from the two runs together: the chart and the figures. */
  private showBoth(): void {
    const { host, now, other, setup } = this;
    if (now) {
      const r = now.play.record.result;
      if (r.event === 'moose') this.charts.showMoose(r.track, now.path, other?.path ?? null, this.model!.plan);
      else this.charts.showTime({ now: now.play, other: other?.play ?? null, radii: this.radii, motors: this.motors });
    }
    for (const [lane, lap] of [['now', now], ['other', other]] as const) {
      const put = (id: string, text: string): void => host.put(`brk-esp-${id}-${lane}`, lap ? text : '…');
      const play = lap?.play;
      const r = play?.record.result;
      if (r?.event === 'dwell') {
        // A run that ended before the rule looks has nothing to show there.
        const left = (share: number, i: 0 | 1): string => (play!.duration < RULE_AT[i].t ? '—' : percentText(num(100 * share)));
        put('first', left(r.first, 0));
        put('second', left(r.second, 1));
        put('aside', num(r.aside, 1));
      } else if (r?.event === 'gas') {
        put('way', num(play!.wayM));
        put('speed', num(3.6 * r.speed));
        put('spin', num(Math.max(...play!.spins(this.radii))));
      } else if (!r) for (const [id, , events] of ROWS) if (id !== 'most' && events.includes(setup.espEvent)) put(id, '');
      put('slip', play ? `${num(play.slipDeg)}°` : '');
      put('bar', play ? num(Math.max(...play.pressures())) : '');
    }
    host.put('brk-esp-compare', !now || !other ? t('Рахуємо…') : sameRun(setup, this.twin) ? '' : espCompare(now.play, other.play, setup));
  }

  /** The car starts with motors, whose own loop holds the wheels. */
  private get motors(): boolean {
    return this.setup.espEvent === 'gas' && startsOnMotors(this.host.car.id);
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { model, clock, host, setup, now, other, pose } = this;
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
    const { moments, going, now: beside } = now.play;
    now.play.overlay(this.tyre.set, this.peak, this.shares, model.overlay);
    // The other car goes by the same clock and, once this one's run is over, on to the end of its own.
    this.onS = clock.state === 'done' ? (this.calm.matches ? Infinity : this.onS + dt * pace) : 0;
    const otherS = at + this.onS;
    pose.wanted = beside.wanted / DEG_PER_RAD;
    pose.turns = beside.turns / DEG_PER_RAD;
    pose.wheel = beside.wheel;
    pose.bar = beside.bar;
    model.updateEsp({ t: at, x: m.x, y: m.y, yaw: m.yaw, pitch: going ? (-m.ax / G) * PITCH_PER_G : 0, angle: m.angle, steer: m.steer }, pose, otherS);
    this.charts.move(at, [m.x, m.y, m.yaw, at], other && placeAt(other.play, otherS));
    time.clock(at);

    const { put } = host;
    let lead = 0;
    for (let w = 0; w < 4; w++) lead = Math.max(lead, 3.6 * (m.omega[w]! * this.radii[w]! - m.u));
    put('brk-esp-v', num(3.6 * Math.hypot(m.u, m.v)));
    put('brk-esp-asks', turnText(beside.wanted, 0));
    put('brk-esp-turns', turnText(beside.turns, 0));
    put('brk-esp-lead', num(lead));
    put('brk-esp-engine', num(beside.engineNm));
    put('brk-esp-wheel', beside.wheel < 0 ? t('Жодне колесо не гальмує') : t('Гальмує {wheel}, бар', { wheel: wheelName(beside.wheel) }));
    put('brk-esp-press', beside.wheel < 0 ? '' : num(beside.bar));
    // With no wheel braked and no gas only the rolling is left, which is not the brakes'.
    put('brk-esp-along', turnText(beside.wheel < 0 && setup.espEvent !== 'gas' ? 0 : moments.along / 1000, 1));
    this.card.show(true);
    this.card.set(espCard(now.play, at, setup, lead));
    if (!this.measured) this.measure();
  }

  private writeAction(): void {
    const { clock, action, host, now } = this;
    const { state } = clock;
    const playing = state === 'playing';
    action.setLabel(playing ? t('Пауза') : state === 'held' ? (this.calm.matches ? t('Далі') : t('Продовжити')) : state === 'done' ? t('Ще раз') : t('Поїхали'), playing);
    action.setStatus(!now ? t('Рахуємо…') : state === 'ready' ? (host.phone ? t('Натисни кнопку') : t('Натисни пробіл')) : state === 'done' ? t('Кінець заїзду') : playing ? t('Їде') : t('Показ зупинено'));
  }

  private writePanel(): void {
    const { host, setup, twin, kept, motors } = this;
    const { put } = host;
    const { espEvent, surface } = setup;
    const show = (id: string, on: boolean): void => {
      host.el(`brk-esp-${id}`).hidden = !on;
    };
    const gas = espEvent === 'gas';
    for (const key of NUMBERS) {
      show(`${key}-ctl`, NUMBER_OF[key] === espEvent);
      host.el<HTMLInputElement>(`brk-esp-${key}`).value = String(setup[key]);
    }
    show('espLate-ctl', !gas && setup.brakes.esp);
    show('gasPlace-ctl', gas && placesOf(host.car.id).length > 1);
    for (const [id, , events] of ROWS) show(`${id}-row`, events.includes(espEvent));
    // Four rows are what a phone's dash holds.
    const bend = gas && setup.gasPlace === 'bend';
    for (const id of ['asks', 'turns']) show(`${id}-row`, !gas || bend);
    show('lead-row', gas);
    show('engine-row', gas && !bend);
    show('along-row', !gas || setup.gasPlace === 'side');
    put('brk-esp-along-name', gas ? t('Момент від тяги, кН·м') : t('Момент від гальма, кН·м'));
    put('brk-esp-engine-name', motors ? t('Дають мотори, Н·м') : t('Дає двигун, Н·м'));
    setSegment(host.el('brk-esp-espEvent'), espEvent);
    setSegment(host.el('brk-esp-espLate'), setup.espLate ? 'late' : 'timely');
    for (const key of ['gasPlace', 'surface', 'tyre'] as const) setSegment(host.el(`brk-esp-${key}`), setup[key]);
    put('brk-esp-espEvent-note', eventNote(setup, motors));
    put('brk-esp-espLate-note', setup.espLate ? t('вона чекає 0,3 с, перш ніж загальмувати колесо') : t('вона гальмує колесо, щойно авто повертає не так, як просить кермо'));
    put('brk-esp-dwellKmh-value', t('{n} км/год', { n: num(setup.dwellKmh) }));
    put('brk-esp-mooseKmh-value', t('{n} км/год', { n: num(setup.mooseKmh) }));
    put('brk-esp-steerDeg-value', t('передні колеса на {n}°', { n: num(setup.steerDeg) }));
    put('brk-esp-mooseKmh-note', t('водій знімає ногу з газу й лише повертає кермо'));
    const holds = surface === 'dry' ? '' : t('на такій дорозі зчеплення цих шин — {n} % від зчеплення на сухій', { n: pct(roadShare(setup.tyre, surface)) });
    put('brk-esp-surface-note', [gas && setup.gasPlace === 'side' && t('під лівими колесами, а праві на сухому'), holds].filter(Boolean).join('; '));
    put('brk-esp-tyre-note', tyreNote(setup.tyre, ['dry']));
    put('brk-esp-a-is', sameRun(setup, twin)
      ? t('A — авто, з яким порівнюєш. Зараз воно таке саме')
      : t('A — авто, з яким порівнюєш: {what}', { what: kept ? espDiffers(twin, setup) : espDiffers(twin, { ...setup, brakes: { ...setup.brakes, abs: twin.brakes.abs } }) }));
  }
}

function eventNote({ espEvent, gasPlace }: EspSetup, motors: boolean): string {
  if (espEvent === 'dwell') return t('без водія: кермо різко ліворуч, різко праворуч, пів секунди пауза й назад');
  if (espEvent === 'moose') return t('наш водій об’їжджає перешкоду між конусами й повертається у свою смугу');
  if (motors) return t('педаль одразу в підлогу; пробуксовку стримують самі мотори, а гальма не втручаються');
  return gasPlace === 'bend' ? t('дуга радіусом {r} м на {v} км/год, а потім педаль у підлогу', { r: num(BEND_M), v: num(BEND_KMH) }) : t('перша передача, педаль одразу в підлогу');
}

const sidesOf = ({ espEvent, gasPlace, surface }: EspSetup): [left: SurfaceId, right: SurfaceId] => [surface, espEvent === 'gas' && gasPlace === 'side' ? 'dry' : surface];

/** Where the wheels stand from the centre of mass, as the model draws them. */
const places = (model: EspModel): { x: number[]; y: number[] } => ({ x: model.wheelsFromCg.map((w) => w.ahead), y: model.wheelsFromCg.map((w) => w.left) });

/** The circle of the bend from where the car starts, `side` 1 to the left. */
function bendLine(side: number): PathPoint[] {
  return Array.from({ length: 80 }, (_, i) => {
    const a = -0.4 + ((BEND_RAD + 0.4) * i) / 79;
    return [BEND_M * Math.sin(a), side * BEND_M * (1 - Math.cos(a)), side * a, i / 79] as const;
  });
}

function placeAt(play: EspPlayback, at: number): PathPoint {
  const t0 = Math.min(at, play.duration);
  const m = play.at(t0);
  return [m.x, m.y, m.yaw, t0];
}

/** The fastest pass of the moose test; on ice even the slowest run of the search leaves the lanes. */
const mostText = ({ passKmh, failKmh }: EspLimits['limits']): string => (Number.isFinite(passKmh) ? num(passKmh) : `< ${num(failKmh)}`);

/** A turn with its way: to the left or to the right. */
const turnText = (v: number, digits: number): string => (Math.abs(v) < 0.5 * 10 ** -digits ? num(0, digits) : `${v > 0 ? '↺' : '↻'} ${num(Math.abs(v), digits)}`);
