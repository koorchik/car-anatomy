// The scene 'Heat' (stage B5b, docs/research/brakes.md §4): a brake of the page's car close up through ten stops, a long
// descent or laps of the site's circuit, and then a quarter of an hour of standing. A worker works the run out ahead
// (heat-runner.ts), and the scene plays the record: the disc's colours, the arrows of its heat, the chart and the figures
// are the same moments of it, so nothing here disagrees with the run.
//
// 'Remember as A' keeps the brakes as they are set and sends them through the same run: on a desktop they stand beside
// the ones set now, and their curves lie under both on every screen.

import { boilingPoint } from '../../brakes/fluid.ts';
import { discPulse, type DiscPulse } from '../../brakes/pedal-pulse.ts';
import { HEAT_CAR, HEAT_STRIDE, heatCarChannel, newHeatMoment, sampleHeat, type HeatMoment, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import { TEN_STOPS_RUN } from '../../brakes/runs/protocols.ts';
import type { BrakeSpec, DiscFace, PadCompound } from '../../brakes/spec.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { t } from '../../i18n/t.ts';
import { HEAT_LEGEND, HEAT_WAYS, type HeatMode } from '../../scene/brakes/heat-legend.ts';
import { HEAT_EDGE, HEAT_HOME, HeatModel } from '../../scene/brakes/heat-model.ts';
import { BRAKE_FLUID, HEAT_CURVE, HEAT_PAINT, HEAT_WAY } from '../../scene/palette.ts';
import type { PanelSizes, StatusCard, Viewport } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { lapDistanceOf } from '../../vehicle/lap-moment.ts';
import { G } from '../../vehicle/constants.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { demoCardRect } from '../widgets/demo-cover.ts';
import { HeatChart } from './heat-chart.ts';
import { HeatFailures } from './heat-failure.ts';
import { fastLaps, lapsLossHtml, lapsTableHtml } from './heat-laps.ts';
import { HeatMap } from './heat-map.ts';
import { HeatPlayback } from './heat-playback.ts';
import { HeatRunner, LATER } from './heat-runner.ts';
import {
  AXLES, BRAKES_PART, clampHeat, descentMaxKmh, DUCTS, FACES, factoryHeat, FLUIDS, GEARS, HEAT_RANGES, heatControls, heatFromQuery, heatQuery, heatRequest, HEAT_RUNS, heatSpec, PADS, runsOf, sameBrakes, shapeOf,
  type Ducts, type Gear, type HeatNumber, type HeatPage, type HeatRunKind, type HeatSetup,
} from './heat-setup.ts';
import { discsName, ductsName, endName, faceName, failureCard, fluidPeak, gearName, heatFigures, heatNotesHtml, padName, phaseText, pulseFigures, runName, soakCard, wayName, type HeatBand, type HeatFigure } from './heat-words.ts';
import type { SceneBody } from './lazy-scene.ts';
import type { PedalCurve, SceneDemo, SceneHost } from './scene.ts';
import { tyresOf } from './setup.ts';
import { esc, inG, num } from './words.ts';
import './heat.css';

/** Between these a wheel's turning is read by the readable mode's rule, rpm. */
const WHEEL_RPM = { slow: 60, fast: 1800 } as const;
/** A run is asked for this long after the last change, so that a slider does not start one at every step. */
const ASK_AFTER_MS = 120;
/** A failure that comes with every corner stays said between two of them, s of the screen. */
const CARD_STAYS_S = 2.5;
/** The dash's numbers follow this often, s: every frame they would be a blur. */
const READ_EVERY_S = 0.1;

const buttons = <T extends string>(ids: readonly T[], name: (v: T) => string): string => ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${esc(name(v))}</button>`).join('');

const slider = (key: HeatNumber, label: string): string => {
  const { min, max, step } = HEAT_RANGES[key];
  return `<div class="brk-ctl" id="brk-h-${key}-ctl">
      <label class="brk-ctl-head" for="brk-h-${key}"><span>${label}</span><output id="brk-h-${key}-value" for="brk-h-${key}"></output></label>
      <input type="range" id="brk-h-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-h-${key}-note"></p>
    </div>`;
};

/** A choice of the setup; its buttons come with the page where they depend on the car. */
const choice = <T extends string>(key: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl" id="brk-h-${key}-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="brk-h-${key}" role="group" aria-label="${label}">${buttons(ids, name)}</div>
      <p class="brk-note" id="brk-h-${key}-note"></p>
    </div>`;

const YES_NO = ['no', 'yes'] as const;
type YesNo = (typeof YES_NO)[number];
const yes = (v: boolean): YesNo => (v ? 'yes' : 'no');
/** The record's own brakes, where a button needs a name for null. */
const OWN = 'own';

/** The readings over the chart: each is also the key of its curve. */
const READINGS = [
  { id: 'bulk', color: HEAT_CURVE.bulk, name: () => '' },
  { id: 'surface', color: HEAT_CURVE.surface, name: () => t('поверхня') },
  { id: 'fluid', color: BRAKE_FLUID.fluid, name: () => t('рідина') },
  { id: 'pedal', color: HEAT_CURVE.pedal, name: () => t('педаль') },
  { id: 'decel', color: HEAT_CURVE.decel, name: () => t('сповільнення') },
] as const;

/** The curve of the pedal in a demonstration's card: so many turns of the wheel, and so much of a rise, mm. */
const PEDAL_TURNS = 2;
const PEDAL_TOP_MM = 0.3;

/** A window too low for the title, the tools and the disc keeps the disc this tall, under the tools if it must. */
const MODEL_MIN_PX = 200;
/** Fluid that stays cooler than this gives the driver nothing to think of, °C. */
const SOAK_WORTH = 50;

export class HeatScene implements SceneBody {
  private host!: SceneHost;
  private action!: ActionColumn;
  private chart!: HeatChart;
  private map!: HeatMap;
  private card!: StatusCard;
  private readonly runner = new HeatRunner();
  private readonly playback = new HeatPlayback();
  private page!: HeatPage;
  private setup!: HeatSetup;
  /** The brakes remembered, or null. */
  private a: HeatSetup | null = null;
  private record: HeatRecord | null = null;
  private recordA: HeatRecord | null = null;
  /** The same laps without ducts and with a track's: what is not known of the car's own lies between them. */
  private warm: HeatRecord | null = null;
  private cool: HeatRecord | null = null;
  private whole = false;
  private prepared = false;
  /** The pace that the dash has told. */
  private toldPace = NaN;
  private failures!: HeatFailures;
  private model: HeatModel | null = null;
  private modelKey = '';
  private readonly moment = newHeatMoment();
  private readonly momentA = newHeatMoment();
  private mode: HeatMode = 'scale';
  private cut = true;
  private spin = 0;
  private wheelRadius: readonly [front: number, rear: number] = [0.33, 0.33];
  /** The timer of the run to be asked for, 0 without one. */
  private asking = 0;
  private cardFor = 0;
  private readIn = 0;
  /** Of the fluid in the brake shown, over the whole run. */
  private peak: ReturnType<typeof fluidPeak> | null = null;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---- The markup ----

  panel(): string {
    return `<button type="button" class="btn" id="brk-h-factory">${t('Як із заводу')}</button>
    <div id="brk-h-descent-part">
      <h3>${t('Спуск')}</h3>
      ${slider('grade', t('Ухил'))}
      ${slider('speedKmh', t('Швидкість'))}
      ${choice('gear', t('Передача'), GEARS, gearName)}
    </div>
    <div id="brk-h-laps-part">
      <h3>${t('Кола')}</h3>
      ${slider('laps', t('Скільки кіл'))}
      ${slider('pace', t('Темп водія'))}
      ${choice('cool', t('Повільне коло перед зупинкою'), YES_NO, (v) => (v === 'yes' ? t('Так') : t('Ні')))}
    </div>
    <h3>${t('Гальма')}</h3>
    ${choice('axle', t('Яке гальмо показати'), AXLES, endName)}
    ${choice('option', t('Диски'), [], String)}
    ${choice('solid', t('Будова диска'), YES_NO, (v) => (v === 'yes' ? t('Суцільний') : t('З каналами')))}
    ${choice('face', t('Поверхня диска'), FACES, faceName)}
    ${choice('pad', t('Колодки'), PADS, padName)}
    ${choice('fluid', t('Гальмівна рідина'), FLUIDS, (v) => v)}
    ${choice('old', t('Її вік'), YES_NO, (v) => (v === 'yes' ? t('Стара') : t('Свіжа')))}
    ${choice('ducts', t('Повітроводи до гальм'), DUCTS, ductsName)}
    ${slider('bootKg', t('Вантаж над задньою віссю'))}
    ${slider('runoutMm', t('Биття диска'))}
    ${slider('depositMm', t('Слід колодки на диску'))}
    ${choice<TyreId>('tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}`;
  }

  figures(): string {
    const way = (id: (typeof HEAT_WAYS)[number]): string =>
      `<tr id="brk-h-way-${id}"><th scope="row"><i class="brk-key" data-shape="bar" style="--c:${HEAT_WAY[id]}" aria-hidden="true"></i><span>${wayName(id)}</span></th><td id="brk-h-w-${id}"></td></tr>`;
    const dab = ({ celsius, fresh, turned }: (typeof HEAT_PAINT)[number], i: number): string =>
      `<li id="brk-h-dab-${i}" style="--fresh:${fresh};--turned:${turned}"><i aria-hidden="true"></i>${t('{n} °C', { n: num(celsius) })}</li>`;
    return `<h3 id="brk-h-sum-title"></h3>
    <table class="brk-h-table" id="brk-h-sum"></table>
    <div id="brk-h-lap-by-lap" hidden><h3>${t('Коло за колом')}</h3>
    <div id="brk-h-lap-table"></div>
    <div id="brk-h-lap-lost"></div></div>
    <h3>${t('Куди зараз іде тепло')}</h3>
    <table class="brk-h-table brk-h-ways"><tbody>${HEAT_WAYS.map(way).join('')}</tbody></table>
    <p class="brk-note">${t('з одного гальма; стрілки на моделі мають ті самі кольори')}</p>
    <h3>${t('Колір тепла')}</h3>
    <div class="segmented" id="brk-h-look" role="group" aria-label="${t('Колір тепла')}">${buttons<HeatMode>(['scale', 'glow'], (v) => (v === 'glow' ? t('Як бачить око') : t('Псевдокольори')))}</div>
    <div class="brk-h-scale" id="brk-h-scale"></div>
    <p class="brk-note" id="brk-h-scale-note"></p>
    <label class="brk-h-check"><input type="checkbox" id="brk-h-cut" checked /> ${t('Розріз: видно тепло всередині')}</label>
    <div id="brk-h-paint"><h3>${t('Термофарба на диску')}</h3>
    <ul class="brk-h-dabs">${HEAT_PAINT.map(dab).join('')}</ul>
    <p class="brk-note">${t('Так перевіряють диски механіки на треку: мазок міняє колір на своїй температурі й назад не вертається.')}</p></div>
    <div id="brk-h-notes"></div>`;
  }

  dash(): string {
    const read = ({ id, color, name }: (typeof READINGS)[number]): string => `<span class="brk-h-read" id="brk-h-read-${id}"><i style="--c:${color}" aria-hidden="true"></i><span>${name()}</span> <b id="brk-h-now-${id}"></b></span>`;
    return `${actionColumnHtml({
      id: 'brk-h-action',
      label: t('Десять стопів'),
      primaryId: 'brk-h-go',
      more: [{ id: 'brk-h-stand', label: t('Стати й чекати') }],
      extra: `<div class="segmented brk-h-runs" id="brk-h-run" role="group" aria-label="${t('Заїзд')}">${buttons(HEAT_RUNS, runName)}</div>`,
    })}
    <section class="dash-col brk-h-chart-col">
      <div class="brk-h-head">
        <p class="brk-h-reads"><b class="brk-h-phase" id="brk-h-phase"></b>${READINGS.map(read).join('')}<span class="brk-h-read" id="brk-h-read-a"><i class="dashed" style="--c:${HEAT_CURVE.remembered}" aria-hidden="true"></i>A <b id="brk-h-now-a"></b></span></p>
        <button type="button" class="btn brk-h-remember" id="brk-h-remember"></button>
      </div>
      <div class="brk-h-chart" id="brk-h-chart"><canvas role="img"></canvas></div>
    </section>
    <section class="dash-col brk-h-map-col" id="brk-h-map-col"><div class="brk-h-map" id="brk-h-map"><canvas role="img"></canvas></div></section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = new ActionColumn(host.el('brk-h-action'), { primary: () => this.toggle() });
    this.chart = new HeatChart(host.el('brk-h-chart'), (at) => this.seek(at));
    this.map = new HeatMap(host.el('brk-h-map'), (lapS) => this.record && this.seekLap(lapS, this.record, this.moment.count));
    this.card = host.ctx.status.card('brk-heat');
    this.card.show(false);
    for (const key of Object.keys(HEAT_RANGES) as HeatNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-h-${key}`);
      input.addEventListener('input', () => this.edit({ [key]: Number(input.value) }));
    }
    const pick = <T extends string>(id: string, change: (v: T) => Partial<HeatSetup>): void => onSegment(host.el(`brk-h-${id}`), (v) => this.edit(change(v as T)));
    pick<Gear>('gear', (gear) => ({ gear }));
    pick<HeatSetup['axle']>('axle', (axle) => ({ axle }));
    pick('option', (v) => ({ option: v === OWN ? null : v }));
    pick<YesNo>('solid', (v) => ({ solid: v === 'yes' }));
    pick<DiscFace>('face', (face) => ({ face }));
    pick<PadCompound>('pad', (pad) => ({ pad }));
    pick<HeatSetup['fluid']>('fluid', (fluid) => ({ fluid }));
    pick<YesNo>('old', (v) => ({ old: v === 'yes' }));
    pick<YesNo>('cool', (v) => ({ cool: v === 'yes' }));
    pick<Ducts>('ducts', (ducts) => ({ ducts }));
    pick<TyreId>('tyre', (tyre) => ({ tyre }));
    onSegment(host.el('brk-h-run'), (v) => this.play(v as HeatRunKind));
    host.el('brk-h-stand').addEventListener('click', () => {
      this.playback.stand();
      this.writeAction();
    });
    onSegment(host.el('brk-h-look'), (v) => {
      this.mode = v as HeatMode;
      this.model?.setHeatMode(this.mode);
      this.writeScale();
    });
    const cut = host.el<HTMLInputElement>('brk-h-cut');
    cut.addEventListener('change', () => {
      this.cut = cut.checked;
      this.model?.setCut(this.cut);
    });
    this.writeScale();
    host.el('brk-h-lap-lost').addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('#brk-h-harder')) this.edit({ tyre: 'slick', pace: 1 });
    });
    host.el('brk-h-remember').addEventListener('click', () => this.remember(this.a === null));
    host.el('brk-h-factory').addEventListener('click', () => {
      const { run } = this.setup;
      this.edit({ ...factoryHeat(this.page), run });
    });
  }

  // ---- The scene and its address ----

  enter(query: Readonly<Record<string, string>>): void {
    const { host } = this;
    const { car } = host;
    const { page } = host;
    this.page = {
      car: car.id,
      record: brakesOf(car.id)!,
      tyre: page.balance?.tyre ?? car.tyre.id,
      // The plan gives the laps to the car for the track.
      laps: page.id === 'fixed',
      geared: 'engine' in car,
      vmaxKmh: car.published.vmaxKmh,
    };
    const { record } = this.page;
    const radii = tyreRadiiM(car);
    this.wheelRadius = [radii.front, radii.rear];
    this.a = null;
    this.playback.restart('ready');
    host.el('brk-h-option').innerHTML = buttons([OWN, ...record.options.map((o) => o.id)], (v) => discsName(record, v === OWN ? null : v));
    host.el('brk-h-tyre').innerHTML = buttons(tyresOf(this.page.tyre), (id) => TYRE_NAMES[id]);
    host.el<HTMLInputElement>('brk-h-speedKmh').max = String(descentMaxKmh(this.page));
    host.el('brk-h-notes').innerHTML = heatNotesHtml(page.id);
    const has = heatControls(this.page);
    for (const key of ['option', 'solid', 'face', 'pad', 'gear', 'runoutMm', 'depositMm'] as const) host.el(`brk-h-${key}-ctl`).hidden = !has.has(key);
    const runs = runsOf(this.page);
    for (const button of host.el('brk-h-run').querySelectorAll('button')) button.hidden = !runs.includes(button.dataset.v as HeatRunKind);
    this.modelKey = '';
    this.take(heatFromQuery(query, this.page), true);
    this.landOn(query);
  }

  open(query: Readonly<Record<string, string>>): void {
    this.letGo();
    this.take(heatFromQuery(query, this.page), false);
    this.landOn(query);
  }

  /** The address may name a place of the circuit (ls=): the last of the fast laps, the hottest, stands there. */
  private landOn(query: Readonly<Record<string, string>>): void {
    const s = lapDistanceOf(query);
    if (s === null || this.setup.run !== 'laps') return;
    const land = (record: HeatRecord): void => this.seekLap(s, record, fastLaps(record).length - 1);
    if (this.whole && this.record && !this.asking) land(this.record);
    else this.then = land;
  }

  leave(): void {
    window.clearTimeout(this.asking);
    this.asking = 0;
    this.letGo();
    this.edge = false;
    this.runner.forget('now');
    this.runner.forget('a');
    for (const later of LATER) this.runner.forget(later);
    this.card.show(false);
    this.model = null;
    this.record = this.recordA = this.warm = this.cool = null;
  }

  press(on: boolean): void {
    if (on) this.toggle();
  }

  /** The disc fills the stage, so it is framed under the title and over the tools, as high as a low window leaves it. */
  cover({ height, small }: Viewport): PanelSizes['cover'] {
    const { title, tools } = this.host.ctx.slots;
    // Beside a demonstration's card (section.ts, coverOf) the disc is clear of the title too, and may be as tall as the stage.
    const top = !small && demoCardRect() ? 0 : Math.ceil(title.parent.getBoundingClientRect().bottom) + 6;
    const bottom = Math.ceil(height - tools.parent.getBoundingClientRect().top);
    return { top, bottom: Math.min(bottom, Math.max(0, height - top - MODEL_MIN_PX)) };
  }

  // ---- A demonstration ----

  readonly demo: SceneDemo = {
    play: (act) => {
      if (act.scene !== 'heat') return;
      this.a = null;
      this.onward = act.on ?? false;
      this.playback.restart('ready');
      const { from } = act;
      this.then = (record) => {
        if (from === 'stand') this.playback.stand();
        else {
          this.playback.restart('playing');
          if (typeof from === 'object') this.playback.seek(record.result.laps.at(-from.lapsLeft)?.at ?? 0);
        }
      };
      this.take(clampHeat({ ...factoryHeat(this.page), ...act.setup }, this.page), false);
      this.lookAlong(act.edge ?? false);
    },
    keep: () => {
      const { a } = this;
      const back = this.playback.keep();
      return () => {
        this.onward = false;
        this.a = a;
        // The run of the address may still have to be worked out: until then it stands where it stood.
        back();
        this.then = back;
        this.ask();
        this.showModel();
        this.write();
        this.lookAlong(false);
      };
    },
    pedal: () => this.pedalCurve(),
  };
  /** What waits for the whole of the run asked for. */
  private then: ((record: HeatRecord) => void) | null = null;
  /** The pulse of the disc as it is set: worked out once a setup, for the card draws it in every frame. */
  private pulseOf: { setup: HeatSetup; pulse: DiscPulse | null } | null = null;
  /** The camera looks along the disc. */
  private edge = false;
  /** The car's stand follows the halt by itself. */
  private onward = false;

  /** The run is the visitor's again: nothing a demonstration has asked of it is still to come. */
  private letGo(): void {
    this.then = null;
    this.onward = false;
  }

  private lookAlong(edge: boolean): void {
    if (edge === this.edge) return;
    this.edge = edge;
    if (edge) this.laidOut();
    else this.host.ctx.stage.focusWhole({ home: true, durationS: 0 });
  }

  /** A layout frames the model from where the camera looked. */
  laidOut(): void {
    if (this.edge && this.model) this.host.ctx.stage.focusWhole({ direction: HEAT_EDGE, durationS: 0 });
  }

  /** The pedal over the last turns of the wheel, with the pads on the disc: the print lifts it. */
  private pedalCurve(): PedalCurve | null {
    const { model, page, setup, moment } = this;
    if (this.pulseOf?.setup !== setup) this.pulseOf = { setup, pulse: discPulse(heatSpec(setup, page), setup.axle, shapeOf(setup)) };
    const { pulse } = this.pulseOf;
    if (!model || !pulse) return null;
    const on = moment.pressure[this.wheel]! > 0 ? 1 : 0;
    const up = (turns: number): number => 1000 * pulse.pedalM * on * model.printUnder(2 * Math.PI * turns);
    const at = this.spin / (2 * Math.PI);
    return { at, span: PEDAL_TURNS, height: up, lo: 0, hi: PEDAL_TOP_MM, now: t('на {n} мм угору', { n: num(up(at), 2) }), axis: t('Педаль за два оберти колеса') };
  }

  // ---- What the visitor does ----

  /** Any change of the setup from the panel. */
  edit(change: Partial<HeatSetup>): void {
    this.letGo();
    const next = clampHeat({ ...this.setup, ...change }, this.page);
    this.edge = false;
    this.take(next, false);
    // Where a link has put the time is not where another run stands.
    this.host.record({ ...heatQuery(this.setup, this.page, this.host.ctx.router.current.query.b), ls: null });
  }

  /** Starts a run from the beginning. */
  play(run: HeatRunKind): void {
    this.playback.restart('playing');
    if (run === this.setup.run) this.writeAction();
    else this.edit({ run });
  }

  toggle(): void {
    this.playback.toggle();
    this.writeAction();
  }

  seek(at: number): void {
    this.playback.seek(at);
    // A failure's card outlives its moment while the time runs, but not a leap to another.
    this.cardFor = 0;
    this.readIn = 0;
    this.writeAction();
  }

  /** A lap of the run, from 0, at a place of the circuit. */
  private seekLap(lapS: number, r: HeatRecord, lap: number): void {
    const [phase, count, s] = [heatCarChannel('phase'), heatCarChannel('count'), heatCarChannel('lapS')];
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < r.samples; i++) {
      const row = i * HEAT_STRIDE;
      if (r.data[row + phase] !== r.data[phase] || r.data[row + count] !== lap) continue;
      const d = Math.abs(r.data[row + s]! - lapS);
      if (d < best) [best, at] = [d, r.data[row]!];
    }
    if (best < Infinity) this.seek(at);
  }

  /** Keeps the brakes as they are set for comparing, or lets them go. */
  remember(on: boolean): void {
    this.a = on ? { ...this.setup } : null;
    this.recordA = null;
    this.ask();
    this.showModel();
    this.write();
  }

  // ---- The run ----

  private take(setup: HeatSetup, anew: boolean): void {
    const before = anew ? null : this.setup;
    this.setup = setup;
    this.failures = new HeatFailures(heatSpec(setup, this.page));
    if (before && before.run !== setup.run) this.playback.restart(this.playback.state === 'playing' ? 'playing' : 'ready');
    window.clearTimeout(this.asking);
    this.asking = 0;
    if (before && before.run === setup.run)
      this.asking = window.setTimeout(() => {
        this.asking = 0;
        this.ask();
      }, ASK_AFTER_MS);
    else {
      this.record = this.recordA = null;
      this.whole = false;
      this.ask();
    }
    this.showModel();
    this.write();
  }

  private ask(): void {
    const { setup, a, page } = this;
    this.warm = this.cool = null;
    this.runner.ask('now', heatRequest(setup, page), (record, whole) => {
      if (!this.playback.load(record, whole)) return;
      this.record = record;
      this.whole = whole;
      if (whole) {
        // A run asked for before the last change may still come: what waits is not for it.
        const then = setup === this.setup ? this.then : null;
        if (then) this.then = null;
        then?.(record);
        this.askBand();
        this.prepareLaps();
      }
      this.showRecords();
    });
    if (!a) {
      this.runner.forget('a');
      return;
    }
    // The run follows the page: only the brakes are A's own.
    const then = { ...setup, ...Object.fromEntries(BRAKES_PART.map((key) => [key, a[key]])) };
    this.runner.ask('a', heatRequest(then, page), (record, whole) => {
      // What stands beside the run would stop with the first lap.
      if (!whole && this.recordA) return;
      this.recordA = record;
      this.showRecords();
    });
  }

  /** Nobody knows the ducts of the car for the track, so its laps are shown with the most and with the least they may be [estimate]. */
  private askBand(): void {
    const { setup, page } = this;
    if (setup.run !== 'laps') return;
    for (const [end, ducts] of [['warm', 'none'], ['cool', 'track']] as const) {
      this.runner.ask(end, heatRequest({ ...setup, ducts }, page), (record, whole) => {
        if (!whole) return;
        this[end] = record;
        if (this.warm && this.cool) this.showRecords();
      });
    }
  }

  private get band(): HeatBand | null {
    const { warm, cool } = this;
    return warm && cool ? { warm, cool } : null;
  }

  /** The first lap wants the engine, the gearbox and the site's lap worked out: done while the visitor looks at the stops, the laps start at once. */
  private prepareLaps(): void {
    const { setup, page } = this;
    if (!page.laps || this.prepared) return;
    if (setup.run === 'laps') this.prepared = true;
    // A change of the brakes meanwhile drops it, and then it is asked for again.
    else this.runner.ask('next', heatRequest({ ...setup, run: 'laps' }, page), (_, whole) => (this.prepared ||= whole));
  }

  /** The chart, the map and the figures of new records. */
  private showRecords(): void {
    const { record, recordA, setup, page, a } = this;
    if (!record) return;
    this.chart.show({
      now: record,
      a: a ? recordA : null,
      band: this.band,
      wheel: this.wheel,
      boils: this.failures.boils,
      boilsA: a && boilingPoint(heatSpec(a, page).fluid),
      window: !this.isDrum,
      track: setup.run === 'laps',
    });
    if (setup.run === 'laps') this.map.show(record);
    this.peak = this.whole ? fluidPeak(record, this.wheel) : null;
    this.readIn = 0;
    this.writeAction();
    this.writeSummary();
  }

  private get isDrum(): boolean {
    return this.page.record.spec[this.setup.axle].kind === 'drum';
  }

  private get wheel(): number {
    return this.setup.axle === 'front' ? 0 : RL;
  }

  /** The brakes on the stage, rebuilt when what is drawn of them changes. */
  private showModel(): void {
    const { setup, a, page, host } = this;
    const pair = a !== null && !host.phone;
    const specs: BrakeSpec[] = pair ? [heatSpec(a, page), heatSpec(setup, page)] : [heatSpec(setup, page)];
    const shapes = pair ? [shapeOf(a), shapeOf(setup)] : [shapeOf(setup)];
    const key = JSON.stringify([setup.axle, specs]);
    if (key === this.modelKey) {
      this.model?.setShapes(shapes);
      return;
    }
    const { model: before } = this;
    const kept = before !== null && before.units.length === specs.length;
    this.modelKey = key;
    this.model = new HeatModel({ specs, axle: setup.axle, detail: host.phone ? 'low' : 'high', ...(pair ? { names: ['A', t('Зараз')] } : {}) });
    this.model.setHeatMode(this.mode);
    this.model.setCut(this.cut);
    this.model.setShapes(shapes);
    this.draw(0, 0);
    host.show(this.model, { home: [...HEAT_HOME], keepCamera: kept, fitScale: host.phone ? 1 : pair ? 0.64 : 0.8 });
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { host, playback, setup, record } = this;
    if (!this.model) return;
    const { time } = host.ctx;
    const pace = playback.pace(setup.run, time.mode, time.factor);
    const before = playback.state;
    if (this.onward && before === 'stopped') playback.toggle();
    const went = record ? playback.advance(dt * pace) : 0;
    if (playback.state !== before || pace !== this.toldPace) this.writeAction();
    this.draw(dt, went > 0 ? this.turned(dt) : 0);
    time.clock(record ? this.moment.t : null);
    this.chart.move(playback.at);
    if (setup.run === 'laps') this.map.move(this.moment.lapS);
    this.readIn -= dt;
    if (this.readIn > 0) return;
    this.readIn = READ_EVERY_S;
    this.writeNow();
    this.writeCard(dt === 0 ? 0 : READ_EVERY_S);
  }

  /** How far the wheel turns on the screen, rad: truly in the true time, else by the site's rule for what turns. */
  private turned(dt: number): number {
    if (this.calm.matches) return 0;
    const omega = this.moment.v / this.wheelRadius[this.wheel === 0 ? 0 : 1];
    const { mode, factor } = this.host.ctx.time;
    if (mode !== 'readable') return omega * factor * dt;
    return (readableDegreesPerSecond((omega * 30) / Math.PI, WHEEL_RPM.slow, WHEEL_RPM.fast) * Math.PI * dt) / 180;
  }

  private draw(dt: number, turned: number): void {
    const { model, record, recordA, moment, momentA, playback } = this;
    if (!model) return;
    if (record) sampleHeat(record, playback.at, moment);
    else cold(moment);
    if (model.units.length > 1) {
      if (recordA) sampleHeat(recordA, playback.beside(recordA), momentA);
      else cold(momentA);
    }
    // The air and the bubbles stand while the time does.
    const flows = playback.state === 'paused' || this.calm.matches ? 0 : dt;
    this.spin = (this.spin + turned) % (2 * Math.PI);
    model.update({ spin: this.spin, turned, dt: flows, moments: model.units.length > 1 ? [momentA, moment] : [moment] });
  }

  // ---- What the page says ----

  private write(): void {
    const { host, setup, page } = this;
    const { put } = host;
    const factory = factoryHeat(page);
    for (const key of Object.keys(HEAT_RANGES) as HeatNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-h-${key}`);
      if (input.value !== String(setup[key])) input.value = String(setup[key]);
    }
    put('brk-h-grade-value', t('{n} %', { n: num(100 * setup.grade) }));
    put('brk-h-speedKmh-value', t('{n} км/год', { n: num(setup.speedKmh) }));
    put('brk-h-laps-value', num(setup.laps));
    put('brk-h-pace-value', t('{n} %', { n: num(100 * setup.pace) }));
    put('brk-h-pace-note', t('яку частку зчеплення шин бере водій; 100 % — межа'));
    put('brk-h-bootKg-value', t('{n} кг', { n: num(setup.bootKg) }));
    put('brk-h-runoutMm-value', t('{n} мм', { n: num(setup.runoutMm, 2) }));
    put('brk-h-runoutMm-note', t('на скільки край диска ходить за оберт; Tesla допускає 0,05 мм'));
    put('brk-h-depositMm-value', t('{n} мм', { n: num(setup.depositMm, 3) }));
    put('brk-h-depositMm-note', t('наскільки диск там товщий; Tesla допускає 0,01 мм'));
    // The lap of the site is planned without a load, and the brakes are what is asked here.
    put('brk-h-bootKg-note', setup.run === 'laps' ? t('коло їдуть зі швидкостями авто без вантажу, тож гальма мають більше роботи') : '');
    put('brk-h-gear-note', setup.gear === 'n' ? t('авто тримають самі гальма') : t('двигун бере частину роботи на себе'));
    put('brk-h-old-note', setup.old ? t('увібрала 3,7 % води й кипить на {n} °C', { n: num(this.failures.boils) }) : t('без води, кипить на {n} °C', { n: num(this.failures.boils) }));
    put('brk-h-ducts-note', t('оцінка: +25 або +50 % до обдуву'));
    put('brk-h-option-note', setup.option === factory.option ? t('як на моделі сайту') : t('стандартні диски GT4'));
    const pressed: Record<string, string> = {
      run: setup.run, gear: setup.gear, axle: setup.axle, option: setup.option ?? OWN, solid: yes(setup.solid), face: setup.face, pad: setup.pad, fluid: setup.fluid, old: yes(setup.old), ducts: setup.ducts, cool: yes(setup.cool), tyre: setup.tyre,
    };
    for (const [id, value] of Object.entries(pressed)) setSegment(host.el(`brk-h-${id}`), value);
    // Nobody dabs a drum: its rubbed face is inside.
    host.el('brk-h-paint').hidden = this.isDrum;
    // A solid disc has no vanes to blow through, and a drum neither those nor faces.
    const wheel = heatSpec(setup, page)[setup.axle];
    host.el('brk-h-way-vanes').hidden = wheel.kind === 'drum' || wheel.vanes === 0;
    host.el('brk-h-way-air').querySelector('span')!.textContent = wayName('air', this.isDrum);
    host.el('brk-h-descent-part').hidden = setup.run !== 'descent';
    host.el('brk-h-laps-part').hidden = setup.run !== 'laps';
    host.el('brk-h-map-col').classList.toggle('brk-h-none', setup.run !== 'laps');
    host.el<HTMLButtonElement>('brk-h-factory').disabled = (Object.keys(factory) as Array<keyof HeatSetup>).every((key) => key === 'run' || setup[key] === factory[key]);
    put('brk-h-remember', this.a ? t('Забути A') : t('Запам’ятати як A'));
    host.el('brk-h-remember').setAttribute('aria-pressed', String(this.a !== null));
    host.el('brk-h-read-a').hidden = this.a === null;
    put('brk-h-sum-title', runName(setup.run));
    host.el('brk-h-read-bulk').querySelector('span')!.textContent = this.isDrum ? t('барабан') : t('диск');
    this.showRecords();
    this.writeAction();
  }

  private writeAction(): void {
    const { playback, setup, action, host, record } = this;
    const { state } = playback;
    const label = { ready: runName(setup.run), playing: t('Пауза'), paused: t('Далі'), stopped: t('Стати й чекати'), done: t('Ще раз') }[state];
    action.setLabel(label, state === 'playing');
    const pace = playback.pace(setup.run, host.ctx.time.mode, host.ctx.time.factor);
    this.toldPace = pace;
    action.setStatus(!record ? t('Рахуємо заїзд…') : state === 'playing' ? t('Час іде ×{n}', { n: num(pace, pace < 1 ? 2 : 0) }) : state === 'stopped' ? t('Авто щойно зупинилося') : '');
    const stand = host.el<HTMLButtonElement>('brk-h-stand');
    stand.disabled = !this.whole || state === 'stopped';
  }

  private writeNow(): void {
    const { host, moment: m, momentA, wheel, setup, record, recordA, playback } = this;
    const { put } = host;
    if (!record) return;
    const degrees = (v: number): string => t('{n} °C', { n: num(v) });
    const { result } = record;
    put('brk-h-phase', phaseText(m, setup.run, setup.run === 'laps' ? setup.laps : TEN_STOPS_RUN.stops, result.standsAt, playback.standing) + (playback.standing ? '' : `, ${t('{n} км/год', { n: num(m.v * 3.6) })}`));
    put('brk-h-now-bulk', degrees(m.bulk[wheel]!));
    put('brk-h-now-surface', degrees(m.surface[wheel]!));
    put('brk-h-now-fluid', degrees(m.fluid[wheel]!));
    put('brk-h-now-pedal', t('{n} Н', { n: num(m.pedalN) }));
    put('brk-h-now-decel', inG(Math.max(0, m.decel) / G));
    if (this.a && recordA) {
      if (host.phone) sampleHeat(recordA, playback.beside(recordA), momentA);
      put('brk-h-now-a', degrees(momentA.bulk[wheel]!));
    }
    const { vanes, air, light, hub, pads, fluid } = { vanes: m.toVanes, air: m.toAir, light: m.toLight, hub: m.toHub, pads: m.toPads, fluid: m.toFluid };
    for (const [id, channel] of Object.entries({ vanes, air, light, hub, pads, fluid })) {
      const watts = Math.max(0, channel[wheel]!);
      put(`brk-h-w-${id}`, watts >= 1000 ? t('{n} кВт', { n: num(watts / 1000, 1) }) : t('{n} Вт', { n: num(watts) }));
    }
    for (const [i, { celsius }] of HEAT_PAINT.entries()) host.el(`brk-h-dab-${i}`).classList.toggle('turned', m.hottest[wheel]! >= celsius);
  }

  private writeCard(passed: number): void {
    const { card, record, peak, moment: m, playback } = this;
    const failure = record && playback.state !== 'ready' ? this.failures.at(m) : null;
    this.cardFor = failure ? CARD_STAYS_S : playback.state === 'playing' ? this.cardFor - passed : this.cardFor;
    if (failure) card.set(failureCard(failure));
    else if (this.cardFor > 0 && playback.state !== 'ready') return;
    else if (record && peak && playback.standing) {
      // Once it has begun to fall there is nothing left to wait for, and a drum's fluid barely warms at all.
      if (playback.at >= peak.at || peak.celsius < SOAK_WORTH) {
        card.show(false);
        return;
      }
      card.set(soakCard(m.fluid[this.wheel]!, peak.at - record.result.standsAt!, peak.celsius, peak.rising, this.isDrum));
    } else {
      this.cardFor = 0;
      card.show(false);
      return;
    }
    card.show(true);
  }

  /** The rows of the run, and the remembered set's beside them. */
  private writeSummary(): void {
    const { host, record, recordA, setup, page, a, whole } = this;
    const table = host.el('brk-h-sum');
    const laps = setup.run === 'laps' && record !== null && whole;
    host.el('brk-h-lap-by-lap').hidden = !laps;
    if (laps) {
      const other = a && recordA?.result.laps.length && recordA.result.standsAt !== null ? recordA : null;
      host.el('brk-h-lap-table').innerHTML = lapsTableHtml(record, other, setup.axle === 'front' ? 0 : 1);
      host.el('brk-h-lap-lost').innerHTML = lapsLossHtml(record, this.map.sectors, setup);
    }
    if (!record || !whole) {
      table.innerHTML = `<tbody><tr><td>${t('Рахуємо заїзд…')}</td></tr></tbody>`;
      return;
    }
    const pulse = (s: HeatSetup): HeatFigure[] => pulseFigures(heatSpec(s, page), setup.axle, shapeOf(s));
    const now = [...heatFigures(record, setup.run, setup.axle, this.failures.boils, this.isDrum, this.band), ...pulse(setup)];
    const then = a && recordA && recordA.result.standsAt !== null ? [...heatFigures(recordA, setup.run, setup.axle, boilingPoint(heatSpec(a, page).fluid), this.isDrum), ...pulse(a)] : null;
    const head = then ? `<thead><tr><td></td><th scope="col">A</th><th scope="col">${t('Зараз')}</th></tr></thead>` : '';
    table.innerHTML = `${head}<tbody>${now.map(({ id, label, value }) => `<tr><th scope="row">${esc(label)}</th>${then ? `<td>${esc(then.find((f) => f.id === id)?.value ?? '')}</td>` : ''}<td>${esc(value)}</td></tr>`).join('')}</tbody>`;
    if (a && sameBrakes(a, setup)) table.insertAdjacentHTML('beforeend', `<caption>${t('Поки що обидва однакові: змініть щось у «Налаштувати».')}</caption>`);
  }

  /** The key of the disc's colours as they are now. */
  private writeScale(): void {
    const { host, mode } = this;
    const stops = HEAT_LEGEND[mode];
    setSegment(host.el('brk-h-look'), mode);
    const [from, to] = [stops[0]!.celsius, stops.at(-1)!.celsius];
    const place = (celsius: number): string => `${((100 * (celsius - from)) / (to - from)).toFixed(1)}%`;
    host.el('brk-h-scale').innerHTML = `<i style="background:linear-gradient(90deg,${stops.map((s) => `${s.color} ${place(s.celsius)}`).join(',')})"></i>${[200, 400, 600, 800].map((c) => `<span style="left:${place(c)}">${num(c)}</span>`).join('')}`;
    host.put('brk-h-scale-note', mode === 'glow' ? t('Так світиться чавун: до 450 °C лише темніє, з 500 стає темно-червоним.') : t('Це не світіння, а шкала: холодне тут синє, і так видно й 150 °C.'));
  }
}

/** Before the first record: everything at rest and cold. */
function cold(m: HeatMoment): void {
  for (const c of HEAT_CAR) m[c] = 0;
  for (const c of ['surface', 'bulk', 'hottest', 'hub', 'pad', 'calliper', 'fluid', 'third', 'twoThirds', 'inside'] as const) m[c].fill(20);
}
