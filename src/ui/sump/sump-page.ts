// The oil-on-track page (#/sump): a real engine in its car laps the test circuit while the oil sloshes in its pan.
// The lap and the oil are worked out ahead (src/vehicle, src/lubrication) and played back here, so the 3D, the gauges,
// the comparison table and the tests all see the same numbers. The engine on stage, the sound and the systems layers
// belong to the engines section (src/ui/engines/sump-host.ts) and are reached through SumpHost. The lap is the site's
// canonical one (L2); an address opens it at ls= (metres from the start, from another page) or lt= (seconds into this
// page's own lap), and the sound follows it with the engine under load (src/vehicle/lap-trace-load.ts), boost and all.

import { engineById, engineFacts, isCatalogueEngineId } from '../../data/engines.ts';
import { oilMark } from '../../data/stated-systems.ts';
import { DEFAULT_SUMP_CAR, genericCar, SUMP_CARS, sumpCarFor, type SumpCar } from '../../data/sump-cars.ts';
import { sectorName, TYRE_NAMES } from '../../data/vehicle-names.ts';
import { decodeDesign, encodeDesign } from '../../designer/codec.ts';
import { isRotary, type Design, type PublishedFigures } from '../../designer/design.ts';
import { SUMP_NAMES } from '../../designer/lubrication.ts';
import { evaluate } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { designToSpec } from '../../designer/to-spec.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { SUMP_KINDS, systemsOf, type SumpKind, type SystemsSpec } from '../../engine/systems-spec.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { ACCUMULATOR_DEAD_L, ACCUMULATOR_L } from '../../lubrication/constants.ts';
import { buildersRule } from '../../lubrication/bearings.ts';
import { worstMoments, type OilMoment, type Phase } from '../../lubrication/events.ts';
import type { LubeRun, LubeRunner, RiskBand } from '../../lubrication/run.ts';
import { lapAwdDrive, lapCarDrive } from '../../data/car-drive.ts';
import { carById } from '../../data/cars.ts';
import { lapTyreOf } from '../../data/lap-tyre.ts';
import { publishedFigures } from '../../data/published-figures.ts';
import { DRIVELINE, lapFor, lapGearbox, lapLevelOf, lapZeroTo100, oilRunner, setupFor, systemsWith, type OilChoice } from '../../lubrication/scenario.ts';
import { catalogueTorqueMap, torqueMapFor } from '../../designer/torque-map.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import type { EngineModel } from '../../scene/model-types.ts';
import { router } from '../../shell/router.ts';
import { addressOf } from '../../shell/routes.ts';
import type { Route } from '../../shell/routes.ts';
import { SumpScene, type SumpSceneFrame } from '../../scene/lubrication/sump-scene.ts';
import { RELIEF_BAR, reliefBarOf } from '../../systems/oil.ts';
import { oneOf } from '../../shared/parse.ts';
import type { BarGauge, Seconds } from '../../shared/units.ts';
import { WELL_PLACES, type WellPlace } from '../../systems/sump.ts';
import { newLapSample, sampleLap, type LapSample, type LapTrace } from '../../vehicle/lap.ts';
import { layoutPathOf } from '../../vehicle/car-systems.ts';
import { lapMomentTime } from '../../vehicle/lap-moment.ts';
import { lapFollowAt, newLapFollow } from '../../vehicle/lap-trace-follow.ts';
import { TRACK_TYRE_IDS, type TyreId, type VehicleSpec } from '../../vehicle/vehicle.ts';
import { Tacho } from '../widgets/tacho.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import { siteTimes } from '../drivetrains/site-time.ts';
import { factoryModelHtml } from '../widgets/factory-model.ts';
import { nextTask } from '../next-task.ts';
import { sumpArticleHtml } from './article.ts';
import { GgMeter, PressureGauge, StripChart, TrackMap } from './gauges.ts';
import { suspensionLapTarget } from './lap-links.ts';
import { carLapTarget } from '../car/lap-cars.ts';
import { sumpCarTitle, sumpWalk } from './walk.ts';

/** The lap's engine at a moment, for the sound: the lap-trace load's command and the engine's torque map. */
export interface LapSound {
  rpm: number;
  /** rpm/s. */
  rate: number;
  throttle: number;
  map: EngineTorqueMap;
}

export interface SumpHost {
  /** Puts this engine on stage and gives back its model. */
  showEngine(engine: Engine, keepCamera: boolean): EngineModel;
  /** Title, line under it, and the neighbours on the page's own list of engines (the shell's ItemNav and ← →). */
  heading(title: string, sub: string, walk: { prev: WalkLink; next: WalkLink }): void;
  /** The live card over the stage: the oil now. `more` holds the card's further lines, put under its title and line. */
  status(content: StatusCardContent, more: HTMLElement): void;
  /** The site's one volume (src/shell/sound-level.ts), which the action column's slider works. */
  volume: { get(): number; set(value: number): void; unmute(): void };
  /**
   * Starts the engine's sound on the first call; then the lap drives the engine under load (lap-trace-load.ts), so a
   * turbo engine keeps its boost. 'idle' lets it idle with the pedal up, null stops it.
   */
  sound(s: LapSound | 'idle' | null): void;
  /** The share of oil the pump gets, for the oil layer's flow. */
  oilSupply(share: number): void;
  showFailure(part: string | null): void;
}

export interface SumpFrame {
  rpm: number;
  throttle: number;
  running: boolean;
}

type Source = { kind: 'car'; car: SumpCar } | { kind: 'design'; design: Design; code: string };

/** The oil is worked out in chunks of this many steps until a slice has used its time, so a click never stalls a frame. */
const STEPS_PER_CHUNK = 100;
const SLICE_MS = 7;

/** Advances a run for about SLICE_MS; true once it is done. */
const advanceSlice = (runner: LubeRunner): boolean => {
  const start = performance.now();
  let done = runner.advance(STEPS_PER_CHUNK);
  while (!done && performance.now() - start < SLICE_MS) done = runner.advance(STEPS_PER_CHUNK);
  return done;
};

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
const fmt = (v: number, digits = 1): string => FORMATS[digits]!.format(v);

const BAND_TEXT: Record<RiskBand, string> = {
  none: t('знос незначний'),
  hundreds: t('сотні кіл'),
  tens: t('десятки кіл'),
  few: t('кілька кіл'),
  lap: t('менш ніж коло'),
};

const PHASE_TEXT: Record<Phase, string> = {
  braking: t('гальмування'),
  cornering: t('поворот'),
  accelerating: t('розгін'),
  crest: t('горб'),
};

const KIND_SHORT: Record<SumpKind, string> = {
  wet: t('Мокрий'),
  baffled: t('З перегородками'),
  'integrated-dry': t('Інтегрований сухий'),
  dry: t('Сухий'),
};

/** The oil levels offered: full, about the dipstick's minimum, and a litre under it, as an engine that burns oil on track ends up. */
const OIL_LEVELS: Array<[number, string, string]> = [
  [0, t('Повно'), t('повно')],
  [-1, t('Мінімум (−1 л)'), t('мінімум за щупом')],
  [-2, t('Нижче мінімуму (−2 л)'), t('на літр нижче мінімуму')],
];

const PLACE_TEXT: Record<WellPlace, string> = {
  front: t('Спереду'),
  middle: t('Посередині'),
  rear: t('Ззаду'),
};

/** Letters and digits only, for comparing names that differ in punctuation: "Civic Type R (FK8)" and "Civic Type R FK8". */
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const segmented = (label: string, options: Array<[string, string]>, onPick: (value: string) => void, grid = ''): { root: HTMLElement; set: (value: string, factory?: string) => void; disable: (value: string, off: boolean) => void } => {
  const root = el('div', 'sump-field');
  root.append(el('span', 'sump-label', label));
  const group = el('div', `segmented sump-segmented${grid ? ` ${grid}` : ''}`);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const buttons = options.map(([value, text]) => {
    const b = el('button', '', text);
    b.type = 'button';
    b.dataset.v = value;
    b.addEventListener('click', () => onPick(value));
    group.append(b);
    return b;
  });
  root.append(group);
  return {
    root,
    set(value, factory) {
      for (const b of buttons) {
        b.setAttribute('aria-pressed', String(b.dataset.v === value));
        b.classList.toggle('factory', b.dataset.v === factory);
        b.title = b.dataset.v === factory ? t('заводський') : '';
      }
    },
    disable(value, off) {
      const b = buttons.find((x) => x.dataset.v === value);
      if (b) b.disabled = off;
    },
  };
};

export class SumpPage {
  private readonly host: SumpHost;
  /**
   * The right panel's tab 'Setup': the car, the sump, the tyres, the oil, the well, the accumulator, the same lap with
   * the other sumps and the lap's worst moments.
   */
  readonly settings: HTMLElement;
  /** The tab 'About oil': the article. */
  readonly about: HTMLElement;
  readonly dash: HTMLElement;
  /** The status card's lines under its title and line (SumpHost.status). */
  readonly summary: HTMLElement;
  private readonly live: HTMLElement;
  // Choices.
  private source: Source = { kind: 'car', car: DEFAULT_SUMP_CAR };
  private sumpKind: SumpKind = 'wet';
  private tyre: TyreId = 'street';
  private oilDeltaL = 0;
  private accumulator = false;
  private place: WellPlace = 'middle';
  // What is on stage and being played.
  private engine: Engine | null = null;
  private baseSystems: SystemsSpec | null = null;
  private car: VehicleSpec = DEFAULT_SUMP_CAR.vehicle;
  private trace: LapTrace | null = null;
  private run: LubeRun | null = null;
  private runner: LubeRunner | null = null;
  private scene: SumpScene | null = null;
  private model: EngineModel | null = null;
  private time = 0;
  private playing = false;
  private speed = 1;
  private soundOn = false;
  private health = 1;
  private broken = false;
  private active = false;
  private generation = 0;
  private readonly compare = new Map<string, LubeRun>();
  private compareQueue: Array<{ key: string; choice: OilChoice }> = [];
  private compareRunner: { key: string; runner: LubeRunner } | null = null;
  private moments: OilMoment[] = [];
  /** What each head holds at most, and the suction tube's bore, of the setup on stage. */
  private headCapacity = 1;
  private tubeArea = 3e-4;
  private lastText = 0;
  private lastSound = 0;
  /** Paused with the sound on: the engine idles until the lap plays again. */
  private idling = false;
  /** What the 3D was last built for: engine, sump, well and accumulator. Tyres and oil only change the numbers. */
  private geometryKey = '';
  private lastAnnounce = '';
  private readonly sample: LapSample = newLapSample();
  private readonly follow = newLapFollow();
  /** The site's 0–100 of a car with both axles driven. */
  /** The engine's torque map for the lap's sound, and the source it is for. */
  private soundMap: { key: string; map: EngineTorqueMap } | null = null;
  private readonly sceneFrame: SumpSceneFrame = { levelOut: 0, levelBox: 0, slopeX: 0, slopeZ: 0, pickupOil: 1, pumpSupply: 1, boxFlow: 0, heads: new Float32Array(4), tankShare: 0, accumulatorShare: 0, dt: 0, tubeSpeed: 0 };
  // Widgets.
  private readonly tacho = new Tacho();
  private readonly gauge = new PressureGauge();
  private readonly gg = new GgMeter();
  private readonly map = new TrackMap();
  private readonly strip = new StripChart();
  private readonly carSelect: HTMLSelectElement;
  private readonly kindField;
  private readonly tyreField;
  private readonly oilField;
  private readonly placeField;
  private readonly accToggle: HTMLInputElement;
  private readonly accRow: HTMLElement;
  private readonly table: HTMLElement;
  private readonly momentsList: HTMLElement;
  /** The dash's first column: 'Go', its speed and restart, the sound, the revs and the bearings. */
  private readonly action: ActionColumn;
  private readonly speedButton: HTMLButtonElement;
  private readonly bearingBar: HTMLElement;
  private readonly bearingText: HTMLElement;
  private readonly failure: HTMLElement;
  private readonly lines: HTMLElement[];
  private readonly flags: HTMLElement;
  private readonly rpmText: HTMLElement;
  /** Which gearbox the lap drives and the car's top speed and 0–100 (stage K7). */
  private readonly gearboxNote: HTMLElement;
  private readonly gearboxFigures: HTMLElement;
  /** How much oil the engine takes, where that figure comes from, and where the well was put. */
  private readonly oilNote: HTMLElement;
  /** The same place of the lap in the suspensions' lap scene, for a car the suspension pages show. */
  private readonly lapLink: HTMLAnchorElement;
  /** The same place of the lap on the car's own lap (stage C3b), for a car the overview shows. */
  private readonly carLapLink: HTMLAnchorElement;

  constructor(host: SumpHost) {
    this.host = host;
    this.settings = el('div', 'sump-panel');
    this.about = el('div', 'sump-panel');
    this.dash = el('div', 'sump-dash-inner');
    this.summary = el('div', 'sump-summary-inner');
    this.live = el('div', 'visually-hidden');
    this.live.setAttribute('aria-live', 'polite');

    // The panel's two tabs. Setup: the car, the sump, the tyres, the oil, the well, the accumulator, the same lap with
    // the other sumps and the lap's worst moments. About oil: the article.
    const carField = el('label', 'sump-field');
    carField.append(el('span', 'sump-label', t('Двигун і авто')));
    this.carSelect = el('select', 'sump-select');
    this.carSelect.addEventListener('change', () => this.pickCar(this.carSelect.value));
    carField.append(this.carSelect);
    this.gearboxNote = el('p', 'note small sump-gearbox');
    this.gearboxFigures = el('div', 'sump-figures');
    this.oilNote = el('p', 'note small sump-oil-note');
    this.lapLink = el('a', 'btn sump-to-lap', t('Що тут із підвіскою'));
    this.lapLink.title = t('Те саме місце кола у сцені «Коло» розділу підвісок, на тих самих шинах');
    this.lapLink.hidden = true;
    this.carLapLink = el('a', 'btn sump-to-lap', t('Те саме місце на колі авто'));
    this.carLapLink.title = t('Ціле авто на тому самому місці траси, на його заводських шинах');
    this.carLapLink.hidden = true;
    this.kindField = segmented(t('Картер'), SUMP_KINDS.map((k) => [k, KIND_SHORT[k]]), (v) => this.choose({ kind: v as SumpKind }), 'sump-two');
    this.tyreField = segmented(t('Шини'), TRACK_TYRE_IDS.map((id) => [id, TYRE_NAMES[id]]), (v) => this.choose({ tyre: v as TyreId }));
    this.oilField = segmented(t('Олива'), OIL_LEVELS.map(([v, text]) => [String(v), text]), (v) => this.choose({ oil: Number(v) }), 'sump-oil');
    this.placeField = segmented(t('Колодязь піддона'), WELL_PLACES.map((p) => [p, PLACE_TEXT[p]]), (v) => this.choose({ place: v as WellPlace }));
    this.accRow = el('label', 'check sump-check');
    this.accToggle = el('input');
    this.accToggle.type = 'checkbox';
    this.accToggle.addEventListener('change', () => this.choose({ accumulator: this.accToggle.checked }));
    this.accRow.append(this.accToggle, document.createTextNode(` ${t('Акумулятор оливи')}`));
    this.table = el('div', 'sump-compare');
    this.momentsList = el('div', 'sump-moments');
    const article = el('div', 'sump-article');
    article.innerHTML = sumpArticleHtml();
    this.settings.append(carField, this.oilNote, this.gearboxNote, this.gearboxFigures, this.lapLink, this.carLapLink, this.kindField.root, this.tyreField.root, this.oilField.root, this.placeField.root, this.accRow, el('h3', '', t('Те саме коло з іншим картером')), this.table, el('h3', '', t('Найгірші моменти кола')), this.momentsList);
    this.about.append(article);

    // Dash: the shared action column ('Go', the speed of playback and the restart, the sound, the revs, the bearings),
    // then the tachometer, pressure, g-g, map and strip chart.
    const holder = el('div');
    holder.innerHTML = actionColumnHtml({ id: 'sump-action', label: t('Поїхали'), sound: true, volume: host.volume.get() });
    const controls = holder.firstElementChild as HTMLElement;
    controls.classList.add('sump-play');
    this.action = new ActionColumn(controls, {
      primary: () => this.togglePlay(),
      // The lap starts silent: the button is the page's sound, on and off, not a mute over a sound already playing.
      mute: (muted) => this.setSound(!muted),
      volume: (value) => host.volume.set(value),
    });
    this.action.setMuted(true);
    const row = el('div', 'sump-play-row');
    this.speedButton = el('button', 'btn', '×1');
    this.speedButton.type = 'button';
    this.speedButton.title = t('Швидкість відтворення');
    this.speedButton.setAttribute('aria-label', t('Швидкість відтворення'));
    this.speedButton.addEventListener('click', () => this.setSpeed(this.speed === 1 ? 0.25 : 1));
    const restart = el('button', 'btn', t('З початку'));
    restart.type = 'button';
    restart.addEventListener('click', () => this.seek(0));
    restart.classList.add('sump-restart');
    row.append(this.speedButton, restart);
    controls.querySelector('.action-primary')!.after(row);
    this.rpmText = el('span', 'sump-rpm');
    const bearings = el('div', 'health sump-bearings');
    bearings.setAttribute('role', 'meter');
    bearings.setAttribute('aria-label', t('Ресурс вкладишів'));
    // The wear belongs to the engine: another engine comes with new bearings, a change of sump, tyres or oil keeps them.
    bearings.title = t('Вкладиші цього двигуна. Інший картер, шини чи рівень оливи їх не відновлять, допоможе лише ремонт; в іншого двигуна вкладиші нові.');
    bearings.setAttribute('aria-valuemin', '0');
    bearings.setAttribute('aria-valuemax', '100');
    const track = el('i');
    this.bearingBar = el('u');
    track.append(this.bearingBar);
    this.bearingText = el('b', '', '100%');
    bearings.append(el('span', '', t('Вкладиші')), track, this.bearingText);
    controls.append(this.rpmText, bearings);
    const tachoBox = el('section', 'sump-tacho');
    tachoBox.append(this.tacho.element);
    const gaugeBox = el('section', 'sump-instrument');
    gaugeBox.append(el('h4', '', t('Тиск оливи')), this.gauge.element);
    const ggBox = el('section', 'sump-instrument');
    ggBox.append(el('h4', '', t('Перевантаження')), this.gg.element);
    const mapBox = el('section', 'sump-instrument sump-map');
    mapBox.append(el('h4', '', t('Коло')), this.map.element);
    this.map.element.addEventListener('click', (event) => {
      const rect = this.map.element.getBoundingClientRect();
      const at = this.map.timeAt(event.clientX - rect.left, event.clientY - rect.top);
      if (at !== null) this.seek(at);
    });
    const stripBox = el('section', 'sump-instrument sump-strip');
    stripBox.append(el('h4', '', t('Останні 20 секунд')), this.strip.element);
    this.dash.append(controls, tachoBox, gaugeBox, ggBox, mapBox, stripBox, this.live);

    // The status card's lines under its title (the pressure) and its line (where on the track, how fast).
    this.lines = [el('div', 'sump-line'), el('div', 'sump-line'), el('div', 'sump-line extra')];
    this.flags = el('div', 'sump-flags');
    this.failure = el('div', 'sump-failure');
    this.failure.hidden = true;
    this.summary.append(...this.lines, this.flags, this.failure);
  }

  /** The route's choices: #/sump/<engine id>?k=&t=&o=&a=&w=&ls=&lt= or #/sump/design/<code>?... */
  static parse(route: Route): { source: Source | null; params: URLSearchParams } {
    const path = route.path.join('/');
    const params = new URLSearchParams(route.query);
    if (!path) return { source: null, params };
    if (path.startsWith('design/')) {
      const code = path.slice(7);
      const design = decodeDesign(code);
      return { source: design && !isRotary(design) ? { kind: 'design', design, code } : null, params };
    }
    const car = sumpCarFor(path);
    if (car) return { source: { kind: 'car', car }, params };
    // A catalogue engine outside the selection rides in the generic car.
    const spec = engineById(path);
    if (spec && isCatalogueEngineId(path) && spec.layout.kind !== 'wankel') {
      const facts = engineFacts(path);
      return { source: { kind: 'car', car: { engineId: path, vehicle: genericCar(spec.example, facts?.powerHp ?? 300), well: 'middle', note: '', sources: [], secondary: [], unverified: ['massKg'] } }, params };
    }
    return { source: null, params };
  }

  get isActive(): boolean {
    return this.active;
  }

  enter(route: Route): void {
    const wasActive = this.active;
    this.active = true;
    // Another page may have moved the site's one volume since the page was last shown.
    this.showVolume();
    const { source, params } = SumpPage.parse(route);
    const nextSource = source ?? (wasActive ? this.source : { kind: 'car', car: DEFAULT_SUMP_CAR });
    const changedEngine = !wasActive || this.sourceKey(nextSource) !== this.sourceKey(this.source);
    this.source = nextSource;
    const spec = this.specOf(nextSource);
    const factoryKind = systemsOf(spec).sump;
    this.sumpKind = oneOf(SUMP_KINDS, params.get('k')) ?? (changedEngine ? factoryKind : this.sumpKind);
    this.tyre = oneOf(TRACK_TYRE_IDS, params.get('t')) ?? (changedEngine ? lapTyreOf(nextSource.kind === 'car' ? nextSource.car.vehicle.carId : undefined) : this.tyre);
    const o = OIL_LEVELS.find(([v]) => String(v) === params.get('o'));
    this.oilDeltaL = o ? o[0] : changedEngine ? 0 : this.oilDeltaL;
    this.accumulator = params.get('a') === '1' ? true : params.get('a') === '0' ? false : changedEngine ? false : this.accumulator;
    const factoryPlace = nextSource.kind === 'car' ? nextSource.car.well : 'middle';
    this.place = oneOf(WELL_PLACES, params.get('w')) ?? (changedEngine ? factoryPlace : this.place);
    this.fillCarSelect();
    this.rebuild(changedEngine);
    // A link's moment: the same place of the track (ls=) on this page's own lap, whatever its settings.
    const at = this.trace ? lapMomentTime(this.trace, route.query) : null;
    if (at !== null) this.seek(at);
    if (changedEngine) this.freshBearings();
  }

  leave(): void {
    this.active = false;
    this.playing = false;
    this.generation++;
    this.scene?.dispose();
    this.scene = null;
    this.model = null;
    this.geometryKey = '';
    this.idling = false;
    this.syncPlay();
    if (this.soundOn) {
      this.soundOn = false;
      this.host.sound(null);
    }
    // The lap starts silent when the page is shown again: the sound button says so.
    this.action.setMuted(true);
    this.host.showFailure(null);
    this.host.oilSupply(1);
  }

  private sourceKey(s: Source): string {
    return s.kind === 'car' ? s.car.engineId : `design:${s.code}`;
  }

  private specOf(s: Source) {
    if (s.kind === 'car') return engineById(s.car.engineId)!;
    const d = s.design;
    return designToSpec(d, evaluate(d));
  }

  private designOf(s: Source): Design {
    return s.kind === 'car' ? designFromSpec(engineById(s.car.engineId)!) : s.design;
  }

  private published(s: Source): PublishedFigures | null {
    return s.kind === 'car' ? (engineFacts(s.car.engineId) ?? null) : null;
  }

  private fillCarSelect(): void {
    const options: Array<[string, string]> = SUMP_CARS.map((c) => [c.engineId, sumpCarTitle(c.engineId, c.vehicle.name)]);
    const s = this.source;
    if (s.kind === 'car' && !sumpCarFor(s.car.engineId)) options.push([s.car.engineId, `${s.car.vehicle.name}`]);
    if (s.kind === 'design') options.push([`design/${s.code}`, t('Свій з конструктора: {name}', { name: s.design.name })]);
    this.carSelect.replaceChildren(...options.map(([value, text]) => Object.assign(document.createElement('option'), { value, textContent: text })));
    this.carSelect.value = s.kind === 'car' ? s.car.engineId : `design/${s.code}`;
  }

  private pickCar(value: string): void {
    router.push({ section: 'engines', page: 'sump', path: value.split('/') });
  }

  /** The address for the current choices, without adding history for each click. */
  private writeRoute(): void {
    const s = this.source;
    const path = s.kind === 'car' ? s.car.engineId : `design/${s.code}`;
    router.replaceOwn({ section: 'engines', page: 'sump', path: path.split('/'), query: { k: this.sumpKind, t: this.tyre, o: String(this.oilDeltaL), a: this.accumulator ? '1' : '0', w: this.place } });
  }

  private choose(c: { kind?: SumpKind; tyre?: TyreId; oil?: number; place?: WellPlace; accumulator?: boolean }): void {
    if (c.kind) this.sumpKind = c.kind;
    if (c.tyre) this.tyre = c.tyre;
    if (c.oil !== undefined) this.oilDeltaL = c.oil;
    if (c.place) this.place = c.place;
    if (c.accumulator !== undefined) this.accumulator = c.accumulator;
    this.writeRoute();
    this.rebuild(false);
  }

  private choice(kind = this.sumpKind): OilChoice {
    return { kind, oilDeltaL: this.oilDeltaL, accumulator: this.accumulator && kind !== 'dry', place: this.place };
  }

  /** New engine, sump or tyres: the model, the lap and the oil are worked out again. The lap keeps its place. */
  private rebuild(newEngine: boolean): void {
    const s = this.source;
    const spec = this.specOf(s);
    this.car = s.kind === 'car' ? s.car.vehicle : genericCar(s.design.name, evaluate(s.design).peakPower.powerHp);
    this.baseSystems = systemsOf(spec);
    const systems = systemsWith(this.baseSystems, this.choice(), this.car);
    const geometry = `${this.sourceKey(s)} ${this.sumpKind} ${this.place} ${this.choice().accumulator}`;
    if (newEngine || geometry !== this.geometryKey || !this.engine || !this.scene) {
      const engine = buildEngine({ ...spec, systems });
      this.engine = engine;
      this.scene?.dispose();
      this.model = this.host.showEngine(engine, !newEngine);
      const setup = setupFor(engine, this.baseSystems, this.car, this.choice());
      this.headCapacity = setup.heads[0]?.capacityL ?? 1;
      this.tubeArea = (Math.PI / 4) * setup.tube.d * setup.tube.d;
      this.scene = new SumpScene(engine, systems, this.car.mount, { accumulator: this.choice().accumulator, heads: setup.heads.map((h) => h.alpha), inlet: { y: setup.tube.inletY, z: engine.zMax * 0.01 + 0.12 * engine.spec.bore * 0.01 } });
      this.scene.addTo(this.model.mounted);
      this.geometryKey = geometry;
      // A new model of the same engine still has its spun bearing.
      if (this.broken) this.host.showFailure('bearing');
    }
    const engine = this.engine;
    this.tacho.configure(engine.spec.redlineRpm);
    const factory = systemsOf(spec).sump;
    this.kindField.set(this.sumpKind, factory);
    this.tyreField.set(this.tyre);
    this.oilField.set(String(this.oilDeltaL));
    this.placeField.set(this.place, s.kind === 'car' ? s.car.well : 'middle');
    for (const p of WELL_PLACES) this.placeField.disable(p, this.sumpKind === 'dry');
    this.accToggle.checked = this.accumulator && this.sumpKind !== 'dry';
    this.accToggle.disabled = this.sumpKind === 'dry';
    this.accRow.classList.toggle('dimmed', this.sumpKind === 'dry');
    const title = t('Олива на треку');
    // A car of the selection is named as its option is; any other engine by its own name.
    const engineName = s.kind === 'car' ? (engineFacts(s.car.engineId)?.name ?? spec.example) : s.design.name;
    const name = s.kind === 'car' && sumpCarFor(s.car.engineId) ? sumpCarTitle(s.car.engineId, s.car.vehicle.name) : engineName;
    // A car's record gives its kerb or EU mass and the lap carries one driver more (drivingMassKg), so the overview's
    // figure and this one differ by the driver; a generic car's mass is the model's own and has no such basis.
    const parts = { car: name, sump: SUMP_NAMES[this.sumpKind], mass: fmt(this.car.massKg, 0) };
    this.host.heading(title, s.kind === 'car' && s.car.car ? t('{car} · {sump} · {mass} кг з водієм', parts) : t('{car} · {sump} · {mass} кг', parts), sumpWalk(s.kind === 'car' ? s.car.engineId : null));
    this.trace = lapFor(this.designOf(s), this.published(s), this.car, this.tyre);
    if (newEngine) this.renderGearbox();
    if (newEngine) this.renderOil(systemsOf(spec).oilL);
    this.time = Math.min(this.time, this.trace.lapTime);
    this.gg.clear();
    this.startRun();
  }

  /** The full engine's oil and what of it, and of its pan, is not from a source. */
  private renderOil(litres: number): void {
    const s = this.source;
    const text = { litres: fmt(litres, Number.isInteger(Math.round(litres * 100) / 10) ? 1 : 2) };
    const mark = s.kind === 'car' ? oilMark(s.car.engineId) : s.design.oilL === null ? 'estimate' : 'sourced';
    const oil = mark === 'estimate'
      ? t('Оливи з фільтром {litres} л: оцінка за об’ємом двигуна.', text)
      : mark === 'unverified'
        ? t('Оливи з фільтром {litres} л: цифру не звірено з документом виробника.', text)
        : t('Оливи з фільтром {litres} л.', text);
    const well = s.kind === 'car' && (s.car.unverified.includes('well') || !sumpCarFor(s.car.engineId));
    this.oilNote.textContent = well ? `${oil} ${t('Де в заводському піддоні стоїть колодязь, не звірено.')}` : oil;
  }

  /** The engine's torque map for the lap's sound: the catalogue's, brought to its published figures, or the design's. */
  private torqueMap(): EngineTorqueMap {
    const s = this.source;
    const key = this.sourceKey(s);
    if (this.soundMap?.key !== key) this.soundMap = { key, map: s.kind === 'car' ? catalogueTorqueMap(engineById(s.car.engineId)!) : torqueMapFor(s.design) };
    return this.soundMap.map;
  }

  /**
   * The lap's gearbox under the car's name: a car the gearbox section drives laps on its real gears (stage K7), with
   * the gearbox page's top speed and 0–100; the others on the stand-in box. The 0–100 run comes a task later.
   */
  private renderGearbox(): void {
    const s = this.source;
    const box = lapGearbox(this.designOf(s), this.published(s), this.car);
    const level = lapLevelOf(this.car) === 'L2'
      ? t('Модель кола: точкова маса з перенесенням ваги, шиною Magic Formula й опором руху цього авто, перемикання без втрати часу.')
      : t('Модель кола: точкова маса без перенесення ваги, бо в умовного авто немає центра мас і колії, перемикання без втрати часу.');
    // The stand-in box knows no rev limiter of a governed car and no real gears: its top speed is not offered.
    if (!box.gearbox) {
      this.gearboxFigures.innerHTML = '';
      this.gearboxNote.textContent = `${t('На колі умовна {gears}-ступінчаста коробка з ККД {eff}. Справжню коробку враховано лише для авто, чию трансмісію описано на сайті.', { gears: box.gears, eff: fmt(DRIVELINE.efficiency, 2) })} ${level}`;
      return;
    }
    const [page, ...path] = box.gearbox.split('/');
    // A dual-clutch box shifts with no break in the pull, and its page shows it on the table and in its lab: the car
    // drives it in the overview, not in a car mode of that page.
    const dual = lapCarDrive(this.car.carId!)?.box.spec.kind === 'dct';
    // A car with both axles driven stands with its gearbox on its page of the drivetrains.
    const layout = lapAwdDrive(this.car.carId!) ? layoutPathOf(this.car.carId!) : null;
    const href = layout
      ? addressOf({ section: 'drivetrains', page: 'catalogue', path: layout, query: {} })
      : addressOf({ section: 'gearboxes', page: 'catalogue', path: [page!, ...path], query: dual ? {} : { m: 'drive' } });
    const car = this.car;
    const vmax = t('Максимальна швидкість {kmh} км/год (на {gear}-й передачі).', { kmh: fmt(box.vmaxKmh, 0), gear: box.vmaxGear });
    // The model's figures beside the maker's, with why they differ (widgets/factory-model.ts).
    const published = publishedFigures(carById(car.carId!)!);
    const render = (zeroTo100: number | null | undefined): void => {
      // A published 0–100 stands with the model's in the figures below.
      const start = published.some((p) => p.figure === 'zeroTo100')
        ? ''
        : zeroTo100 === undefined
          ? t('0–100 км/год: рахую…')
          : zeroTo100 === null
            ? ''
            : dual
              ? t('0–100 км/год за {s} с: розгін з місця, як у конструкторі коробки; перемикання тут без розриву тяги.', { s: fmt(zeroTo100, 1) })
              : layout
                ? t('0–100 км/год за {s} с: розгін з місця всіма чотирма колесами, з часом на перемикання.', { s: fmt(zeroTo100, 1) })
                : t('0–100 км/год за {s} с: розгін з місця, як на сторінці коробки, з часом на перемикання.', { s: fmt(zeroTo100, 1) });
      const boxText = layout
        ? t('На колі справжня {gears}-ступінчаста коробка цього авто, {name}, з повним приводом, як на <a href="{href}">сторінці його приводу</a>.', { name: box.name ?? '', gears: box.gears, href })
        : t('На колі справжня {gears}-ступінчаста коробка цього авто, {name}, як на <a href="{href}">сторінці коробки</a>.', { name: box.name ?? '', gears: box.gears, href });
      this.gearboxNote.innerHTML = `${boxText} ${vmax} ${start} ${level}`;
      this.gearboxFigures.innerHTML = factoryModelHtml(
        published.flatMap((p) => (p.figure === 'vmax' ? [{ published: p, model: box.vmaxKmh }] : p.figure === 'zeroTo100' ? [{ published: p, model: zeroTo100 }] : [])),
      );
    };
    render(undefined);
    if (layout) {
      // The site's one 0–100 of a car with both axles driven, which its worker works out.
      siteTimes.get(car.carId!).then(
        (seconds) => {
          if (this.car === car && this.active) render(seconds);
        },
        () => {
          if (this.car === car && this.active) render(null);
        },
      );
      return;
    }
    nextTask(() => {
      if (this.car !== car || !this.active) return;
      render(lapZeroTo100(car));
    });
  }

  private runKey(kind: SumpKind): string {
    const c = this.choice(kind);
    return `${this.sourceKey(this.source)} ${this.tyre} ${c.kind} ${c.oilDeltaL} ${c.accumulator} ${c.place}`;
  }

  /** Works the oil out in slices between frames, then the comparison table, the same way. */
  private startRun(): void {
    const generation = ++this.generation;
    const engine = this.engine!;
    const trace = this.trace!;
    const key = this.runKey(this.sumpKind);
    const cached = this.compare.get(key);
    this.compareQueue = [];
    this.compareRunner = null;
    if (cached) {
      this.useRun(cached);
    } else {
      this.run = null;
      this.runner = oilRunner(engine, this.baseSystems!, this.car, trace, this.choice());
    }
    this.renderTable();
    for (const kind of SUMP_KINDS) {
      const k = this.runKey(kind);
      if (!this.compare.has(k) && k !== key) this.compareQueue.push({ key: k, choice: this.choice(kind) });
    }
    const slice = (): void => {
      if (generation !== this.generation || !this.active) return;
      if (this.runner) {
        if (advanceSlice(this.runner)) {
          const run = this.runner.run;
          this.compare.set(key, run);
          this.runner = null;
          this.useRun(run);
          this.renderTable();
        }
      } else if (this.compareRunner) {
        if (advanceSlice(this.compareRunner.runner)) {
          this.compare.set(this.compareRunner.key, this.compareRunner.runner.run);
          this.compareRunner = null;
          this.renderTable();
        }
      } else if (this.compareQueue.length) {
        const next = this.compareQueue.shift()!;
        this.compareRunner = { key: next.key, runner: oilRunner(engine, this.baseSystems!, this.car, trace, next.choice) };
      } else {
        return;
      }
      nextTask(slice);
    };
    nextTask(slice);
    if (this.compare.size > 64) this.compare.clear();
  }

  private useRun(run: LubeRun): void {
    this.run = run;
    this.moments = worstMoments(run, this.trace!);
    this.map.setLap(this.trace!, run);
    this.renderMoments();
    this.lastText = 0;
  }

  private renderTable(): void {
    const rows = SUMP_KINDS.map((kind) => {
      const run = this.compare.get(this.runKey(kind));
      const factory = this.baseSystems?.sump === kind;
      const name = `${KIND_SHORT[kind]}${factory ? ` <small>${t('заводський')}</small>` : ''}`;
      if (!run) return `<tr${kind === this.sumpKind ? ' class="current"' : ''}><th>${name}</th><td colspan="3">${t('Рахую коло…')}</td></tr>`;
      const s = run.summary;
      const band = s.band === 'none' ? '' : s.band === 'hundreds' ? ' warn' : ' bad';
      return `<tr${kind === this.sumpKind ? ' class="current"' : ''}><th>${name}</th><td>${fmt(s.minPressure)}</td><td>${fmt(s.belowNeedS)}</td><td class="band${band}">${BAND_TEXT[s.band]}</td></tr>`;
    }).join('');
    this.table.innerHTML = `<table><thead><tr><th>${t('Картер')}</th><th>${t('Мін. тиск, бар')}</th><th>${t('Тиск нижчий за потрібний, с')}</th><th>${t('Вкладиші витримають')}</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note small">${t('Шини: {tyre}, олива: {oil}. Скільки кіл лишилося до поломки, модель оцінює лише за порядком величини.', { tyre: TYRE_NAMES[this.tyre].toLowerCase(), oil: OIL_LEVELS.find(([v]) => v === this.oilDeltaL)?.[2] ?? '' })}</p>`;
  }

  private renderMoments(): void {
    if (!this.moments.length) {
      this.momentsList.innerHTML = `<p class="note">${t('Тиск ніде не падає нижче потрібного.')}</p>`;
      return;
    }
    this.momentsList.replaceChildren(
      ...this.moments.map((m) => {
        const row = el('div', 'sump-moment');
        const text = el('span', '', t('{sector}, {phase}: {s} с нижче потрібного, до {p} бар', { sector: m.sector ? sectorName(m.sector) : t('між поворотами'), phase: PHASE_TEXT[m.phase], s: fmt(m.end - m.start + 0.01), p: fmt(m.lowest) }));
        const show = el('button', 'btn', t('Показати'));
        show.type = 'button';
        show.addEventListener('click', () => {
          this.seek(Math.max(0, m.start - 1));
          this.setSpeed(0.25);
          this.playing = true;
          this.syncPlay();
        });
        row.append(text, show);
        return row;
      }),
    );
  }

  private togglePlay(): void {
    if (this.broken) {
      this.repair();
      return;
    }
    this.playing = !this.playing;
    this.syncPlay();
  }

  private syncPlay(): void {
    this.action.setLabel(this.broken ? t('Відремонтувати') : this.playing ? t('Пауза') : t('Поїхали'), this.playing);
  }

  private setSpeed(speed: number): void {
    this.speed = speed;
    this.speedButton.textContent = speed === 1 ? '×1' : '×¼';
    if (speed !== 1 && this.soundOn) this.host.sound(null);
    this.idling = false;
  }

  private showVolume(): void {
    const slider = this.dash.querySelector<HTMLInputElement>('.action-volume');
    if (slider) slider.value = String(this.host.volume.get());
  }

  private setSound(on: boolean): void {
    this.soundOn = on;
    // The button is the page's sound: on, it is heard, whatever mute the catalogue's dash was left with.
    if (on) {
      this.host.volume.unmute();
      this.showVolume();
    }
    if (!this.soundOn) this.host.sound(null);
    this.lastSound = 0;
    this.idling = false;
  }

  seek(time: number): void {
    if (!this.trace) return;
    this.time = Math.max(0, Math.min(this.trace.lapTime - 1e-6, time));
    this.gg.clear();
  }

  private repair(): void {
    this.freshBearings();
  }

  /** New bearings: after a repair, and with another engine. */
  private freshBearings(): void {
    this.broken = false;
    this.health = 1;
    this.failure.hidden = true;
    this.host.showFailure(null);
    this.idling = false;
    this.lastText = 0;
    this.syncPlay();
  }

  /**
   * Space plays and pauses, , and . move by five seconds (← → are the shell's: another engine), M is the sound. True
   * if the key was handled.
   */
  key(event: KeyboardEvent): boolean {
    if (event.code === 'Space') {
      this.togglePlay();
      return true;
    }
    if (event.code === 'Period' || event.code === 'Comma') {
      this.seek(this.time + (event.code === 'Period' ? 5 : -5));
      return true;
    }
    if (event.code === 'KeyM') {
      this.action.toggleMute();
      return true;
    }
    // The layer keys, the gas and the ignition belong to the catalogue; the page drives the engine itself.
    return /^Digit[4-7]$/.test(event.code) || event.code === 'ArrowUp' || event.code === 'KeyS';
  }

  resize(): void {
    const box = (c: HTMLCanvasElement): void => {
      const parent = c.parentElement!;
      const head = parent.querySelector('h4');
      this.gaugeSize(c, parent.clientWidth - 16, parent.clientHeight - (head?.offsetHeight ?? 0) - 18);
    };
    for (const w of [this.gauge, this.gg, this.map, this.strip]) box(w.element);
  }

  private gaugeSize(c: HTMLCanvasElement, w: number, h: number): void {
    const widget = [this.gauge, this.gg, this.map, this.strip].find((x) => x.element === c)!;
    widget.resize(Math.max(40, w), Math.max(40, h));
  }

  frame(dt: number): SumpFrame {
    const trace = this.trace;
    const run = this.run;
    if (!this.active || !trace) return { rpm: 0, throttle: 0, running: false };
    if (this.playing && run && !this.broken) this.time = (this.time + dt * this.speed) % trace.lapTime;
    sampleLap(trace, this.time as Seconds, this.sample);
    const smp = this.sample;
    const i = run ? Math.min(run.count - 1, Math.floor(this.time / run.dt)) : 0;
    if (run && this.scene) {
      const f = this.sceneFrame;
      f.levelOut = run.levelOut[i]!;
      f.levelBox = run.levelBox[i]!;
      f.slopeX = run.slopeX[i]!;
      f.slopeZ = run.slopeZ[i]!;
      f.pickupOil = run.pickupOil[i]!;
      f.pumpSupply = run.pumpSupply[i]!;
      f.boxFlow = run.boxFlow[i]!;
      const heads = f.heads as Float32Array;
      for (let h = 0; h < run.headL.length && h < heads.length; h++) heads[h] = run.headL[h]![i]! / this.headCapacity;
      f.tankShare = this.scene.layout.tank ? Math.min(1, run.tankL[i]! / Math.max(0.5, (Math.PI * this.scene.layout.tank.radius ** 2 * this.scene.layout.tank.height))) : 0;
      f.accumulatorShare = run.accOilL[i]! / (ACCUMULATOR_L - ACCUMULATOR_DEAD_L);
      f.dt = this.playing ? dt * this.speed : 0;
      f.tubeSpeed = run.delivered[i]! / 1000 / this.tubeArea;
      this.scene.update(f);
      this.host.oilSupply(run.pumpSupply[i]!);
      if (this.playing && !this.broken) {
        this.health -= run.wearRate[i]! * dt * this.speed;
        if (this.health <= 0) this.breakDown();
      }
    }
    this.tacho.update(smp.rpm, false);
    const relief = this.engine ? reliefBarOf(this.engine.spec) : RELIEF_BAR;
    if (run) this.gauge.draw(run.pressure[i]! as BarGauge, run.need[i]! as BarGauge, relief, buildersRule(smp.rpm));
    this.gg.draw(smp.axF, smp.ayF, this.tyre, this.playing);
    this.map.draw(smp.index);
    if (run) this.strip.draw(run, trace, this.time);
    if (this.soundOn && this.speed === 1 && !this.broken) {
      if (this.playing) {
        const now = performance.now();
        if (now - this.lastSound > 50) {
          this.lastSound = now;
          this.idling = false;
          lapFollowAt(trace, this.time as Seconds, this.follow);
          this.host.sound({ rpm: this.follow.rpm, rate: this.follow.rate, throttle: this.follow.throttle, map: this.torqueMap() });
        }
      } else if (!this.idling) {
        // Paused, the car stands and the engine idles rather than holding the lap's revs over a still picture.
        this.idling = true;
        this.lastSound = 0;
        this.host.sound('idle');
      }
    }
    const now = performance.now();
    if (now - this.lastText > 200) {
      this.lastText = now;
      this.renderSummary(i);
    }
    return { rpm: smp.rpm, throttle: smp.throttle, running: true };
  }

  private breakDown(): void {
    this.health = 0;
    this.broken = true;
    this.playing = false;
    this.failure.hidden = false;
    this.failure.textContent = `${t('Провернуло шатунний вкладиш: олива не дійшла до підшипника.')} ${t('Інший картер, шини чи олива цьому двигуну вже не допоможуть: спершу ремонт.')}`;
    this.host.showFailure('bearing');
    if (this.soundOn) this.host.sound(null);
    this.idling = false;
    this.live.textContent = this.failure.textContent;
    this.syncPlay();
  }

  private renderSummary(i: number): void {
    const run = this.run;
    const percent = Math.max(0, Math.round(this.health * 100));
    this.bearingBar.style.width = `${percent}%`;
    this.bearingBar.classList.toggle('low', this.health < 0.35);
    this.bearingText.textContent = percentText(percent);
    this.bearingText.parentElement?.setAttribute('aria-valuenow', String(percent));
    const smp = this.sample;
    const sector = smp.sector >= 0 ? sectorName(this.trace!.track.sectors[smp.sector]!.id) : '';
    this.rpmText.textContent = t('{rpm} об/хв на {gear}-й', { rpm: fmt(Math.round(smp.rpm), 0), gear: smp.gear });
    const where = `${sector ? `${sector} · ` : ''}${t('{v} км/год', { v: Math.round(smp.v * 3.6) })}`;
    const lapTarget = suspensionLapTarget(this.car.carId, smp.s, this.tyre);
    this.lapLink.hidden = !lapTarget;
    if (lapTarget) this.lapLink.href = router.href(lapTarget);
    const carLap = carLapTarget(this.car.carId, smp.s);
    this.carLapLink.hidden = !carLap;
    if (carLap) this.carLapLink.href = router.href(carLap);
    if (!run) {
      for (const line of this.lines) line.textContent = '';
      this.flags.textContent = '';
      this.host.status({ title: t('Рахую коло…'), text: where }, this.summary);
      return;
    }
    const p = run.pressure[i]!;
    const need = run.need[i]!;
    const low = p < need;
    const heads = run.headL.reduce((sum, h) => sum + h[i]!, 0);
    this.lines[0]!.textContent = this.sumpKind === 'dry'
      ? t('У баку {tank} л · у головках {heads} · на стінках {walls}', { tank: fmt(run.tankL[i]!), heads: fmt(heads), walls: fmt(run.wallsL[i]!) })
      : t('У піддоні {pan} л · у головках {heads} · на стінках {walls}', { pan: fmt(run.panL[i]!), heads: fmt(heads), walls: fmt(run.wallsL[i]!) });
    const imm = run.immersion[i]!;
    const air = run.pickupOil[i]! < 0.98;
    if (this.sumpKind === 'dry') this.lines[1]!.textContent = t('Насос тиску бере оливу з дна бака');
    else this.lines[1]!.textContent = air ? t('Забірник хапає повітря') : t('Забірник під оливою на {mm} мм', { mm: Math.round(imm) });
    this.lines[1]!.classList.toggle('bad', air);
    const height = this.scene?.shape.crankHeightMm ?? 0;
    this.lines[2]!.textContent = t('Вісь колінвала над дном піддона: {mm} мм', { mm: Math.round(height) });
    const flags: string[] = [];
    if (low) flags.push(t('Тиск нижче потрібного'));
    if (run.reserve[i]! <= 0) flags.push(t('Вкладиші без плівки оливи'));
    if (run.lifters[i]) flags.push(t('До гідрокомпенсаторів дійшла олива з повітрям: на справжньому двигуні вони просідають'));
    if (this.accumulator && run.accOilL[i]! < run.accOilL[Math.max(0, i - 10)]! - 0.005) flags.push(t('Акумулятор віддає оливу'));
    this.flags.textContent = flags.join(' · ');
    this.flags.hidden = !flags.length;
    // The card's title is the pressure, which the phone's strip shows collapsed; its tone says how bad the moment is.
    const tone = this.broken || low ? 'bad' : air || flags.length ? 'warn' : 'info';
    this.host.status({ title: t('Тиск {p} бар · потрібно не менше {need}', { p: fmt(p), need: fmt(need) }), text: where, tone }, this.summary);
    const announce = this.broken ? '' : low ? t('Тиск оливи нижче потрібного') : '';
    if (announce !== this.lastAnnounce) {
      this.lastAnnounce = announce;
      if (announce) this.live.textContent = announce;
    }
  }

  /** For checks in the console and the browser tests. */
  get state(): { time: number; playing: boolean; kind: SumpKind; tyre: TyreId; ready: boolean; health: number } {
    return { time: this.time, playing: this.playing, kind: this.sumpKind, tyre: this.tyre, ready: !!this.run, health: this.health };
  }

  play(on = true): void {
    if (this.broken) return;
    this.playing = on;
    this.syncPlay();
  }
}

/** A designer's engine as a link to this page. */
export const sumpLinkFor = (d: Design): string => `#/sump/design/${encodeDesign(d)}`;

