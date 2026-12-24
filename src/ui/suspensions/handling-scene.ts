// The handling scene, cornering at speed (suspensions plan, the handling scene; stages P12a and P12b): the page's car
// on the skidpad, in the step steer, in the moose test and braking in a turn. The free car (free-car.ts) drives each
// manoeuvre (handling-manoeuvres.ts); the run is computed ahead in portions and played back, so the slow-down shows the
// same run. On the skidpad the chart sets the road-wheel steer against the lateral acceleration (its slope is the
// understeer gradient, its end the limit) and the panel breaks the gradient into its terms (understeer-breakdown.ts);
// the other manoeuvres draw their own chart (manoeuvre-chart.ts). The panel changes the static camber and toe front
// and rear, the anti-roll bars, the tyres and the rear wheels' steer, and the driver of the manoeuvres that have one;
// each change runs the manoeuvre again.
//
// Setup A (step 5): the car as it came from the factory until the visitor remembers another setup as A. A's run stays
// faint on the chart, and once remembered A drives beside the car as a glass ghost with the same inputs, so with the
// same setup it covers the car to the last bit. The moose test (step 6) gives its result only as A against B with the
// same driver: the speed belongs to the driver as much as to the car.
//
// The section owns the stage and the time; this module owns the handling model while its scene is shown and tells
// the section when the model on the stage changes, as the roll scene does.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { DEG_PER_RAD, Degrees, G, MetresPerS2, Milliseconds, Seconds } from '../../shared/units.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { CARS } from '../../data/cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { HandlingModel, newHandlingFrame, type HandlingFrame } from '../../scene/suspension/handling-model.ts';
import type { RollModelOptions } from '../../scene/suspension/roll-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { BrakeTurnRun, BRAKE_READ_S } from '../../suspension/brake-turn.ts';
import { carChassis, type CarChassis } from '../../suspension/car-chassis.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import type { CirclePath, DriverParams } from '../../suspension/driver.ts';
import { COMPLIANCE_ILLUSTRATIVE } from '../../suspension/free-car.ts';
import { MOOSE_START_KMH, MooseRun, MooseSearch } from '../../suspension/moose.ts';
import { newRollState, steadyRoll } from '../../suspension/roll.ts';
import { factorySetup, resolveCorner, type ResolvedCorner } from '../../suspension/setup.ts';
import {
  newSkidpadSample, sampleSkidpad, SAMPLE_EVERY_S, SkidpadRun, SKIDPAD_RADIUS_M, SKIDPAD_SETTLE_S, type SkidpadEnd, type SkidpadSample,
} from '../../suspension/skidpad.ts';
import { StepSteerRun } from '../../suspension/step-steer.ts';
import { CornerSteering } from '../../suspension/steering.ts';
import { GM_DO_BRASIL_1, GM_DO_BRASIL_1_SHARES, UndersteerBreakdown, UNDERSTEER_TERMS, type UndersteerTerm } from '../../suspension/understeer-breakdown.ts';
import { axleRange } from '../../suspension-designer/constraints.ts';
import { axleOf, withAxle, type AxleEnd, type ChassisDesign } from '../../suspension-designer/design.ts';
import { designCorner } from '../../suspension-designer/page-cars.ts';
import { barsStated, handlingBaseDesign, inertiaSource, rollChassis, rollSpec, sceneCarOf, withBars, type BarChoice } from '../../suspension-designer/roll-cars.ts';
import type { TyreChoice } from '../../vehicle/tyre-data.ts';
import { brakeLinkHtml, showBrakeLink } from './brake-link.ts';
import { HANDLING_COLORS, HandlingChart, type SteerSeries } from './handling-chart.ts';
import {
  BRAKE_DECELS_G, chartOf, defaultDriver, DRIVER_RANGES, groundOf, hasDriver, MANOEUVRES, manoeuvreLabel, mooseRunAt, newRun, runDone,
  secondsOf, traceOf, type Manoeuvre, type RunInput, type SceneRun,
} from './handling-manoeuvres.ts';
import { ManoeuvreChart } from './manoeuvre-chart.ts';
import type { PageChoice } from './pages.ts';
import { barSeat, frontRelay } from './scene-axles.ts';
import { inertiaNote } from './inertia-note.ts';
import type { SuspensionCarId } from '../../data/suspension-links.ts';
import { isCarId } from '../../data/ids.ts';

/** Wall time a frame may spend running ahead, ms. */
const RUN_BUDGET_MS = 6;
/** Real seconds between two writes of the numbers while the scene plays. */
const WRITE_EVERY_S = 0.1;
/** How long the end of a run holds before it starts over, s of the run's time. */
const HOLD_S = 3;
/** A change of the panel waits this long for the next before the car is built and run again, ms. */
const REBUILD_AFTER_MS = 150;
/** The rear wheels' steer the slider reaches, as a share of the front's, either way. */
const REAR_STEER_MAX = 0.1;

/** A number in the page's language with a typographic minus; what rounds to nothing shows no sign. */
const fmt = (v: number, digits: number): string =>
  (Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => (Number(v.toFixed(digits)) > 0 ? '+' : '') + fmt(v, digits);

const BAR_CHOICES = ['none', 'factory', 'thick'] as const;
const barLabel = (c: Exclude<BarChoice, number>): string => ({ none: t('Немає'), factory: t('Заводський'), thick: t('Товстий') })[c];
const TYRE_CHOICES: readonly TyreChoice[] = ['classic', 'street', 'semi', 'slick'];
const tyreLabel = (c: TyreChoice): string => (c === 'classic' ? t('Класичні вузькі') : TYRE_NAMES[c]);
type Camera = 'behind' | 'top';
const cameraLabel = (c: Camera): string => ({ behind: t('Позаду'), top: t('Зверху') })[c];
const termLabel = (term: UndersteerTerm): string =>
  ({
    tyres: t('Шини й перенесення ваги'),
    aligning: t('Стабілізувальний момент шин'),
    compliance: t('Податливість (умовна)'),
    camber: t('Розвал на крені'),
    rollSteer: t('Підрулювання на крені'),
  })[term];
const TERM_COLORS: Record<UndersteerTerm, string> = { tyres: '#ff9b3d', aligning: '#e8d27a', compliance: '#7cc4ff', camber: '#b99cff', rollSteer: '#6fd3a6' };

/** What the visitor changed; null keeps the car's own value. */
interface Edits {
  camber: [number | null, number | null];
  toe: [number | null, number | null];
  bars: [BarChoice, BarChoice];
  tyre: TyreChoice | null;
  rearSteer: number;
}

const factoryEdits = (): Edits => ({ camber: [null, null], toe: [null, null], bars: ['factory', 'factory'], tyre: null, rearSteer: 0 });
const copyEdits = (e: Edits): Edits => ({ camber: [...e.camber], toe: [...e.toe], bars: [...e.bars], tyre: e.tyre, rearSteer: e.rearSteer });

const slider = (id: string, label: string, min: number, max: number, step: number): string => `<label class="susp-ctl" for="${id}">
      <span class="susp-ctl-head"><span>${label}</span><output id="${id}-value" for="${id}"></output></span>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" />
    </label>`;

const segmented = (id: string, label: string, options: ReadonlyArray<[string, string]>): string => `<div class="susp-ctl">
      <span class="susp-ctl-head"><span>${label}</span></span>
      <div class="segmented" role="group" aria-label="${label}" id="${id}">
        ${options.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="false">${l}</button>`).join('')}
      </div>
    </div>`;

/** The scene's tool under the stage: where the camera looks from. */
export const handlingToolsHtml = (): string => `<div class="tool susp-only-handling">
      <span class="tool-label">${t('Камера')}</span>
      <div class="segmented" role="group" aria-label="${t('Камера')}" id="susp-handling-camera">
        ${(['behind', 'top'] as const).map((c) => `<button type="button" data-v="${c}" aria-pressed="false">${cameraLabel(c)}</button>`).join('')}
      </div>
    </div>`;

/** The scene's dash: drive or pause, the chart, the numbers. */
export const handlingDashHtml = (): string => `<footer class="susp-dash susp-handling-dash" id="susp-handling-dash" hidden>
      ${actionColumnHtml({ id: 'susp-handling-action', label: t('Поїхали'), primaryId: 'susp-handling-go', more: [{ id: 'susp-handling-pause', label: t('Пауза'), pressed: false }] })}
      <p class="susp-dash-what" id="susp-handling-what" hidden></p>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend" id="susp-handling-legend"></div>
        <canvas id="susp-handling-chart" role="img" aria-label="${t('Графік вибраного маневру: скідпед, ривок керма, лосиний тест або гальмування в повороті')}"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-handling-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-handling-live" aria-live="polite"></p>
    </footer>`;

const article = (m: Manoeuvre): string => {
  if (m === 'skidpad') {
    return `<h3>${t('Скідпед')}</h3>
        <p>${t('Авто їде по колу діаметром 300 футів (91 м), як у тестах Car and Driver, а швидкість повільно росте. Шині, яка не ковзала б, вистачило б сталого кута керма: колесо дивилося б уздовж кола, і цей кут дорівнює базі, поділеній на радіус (дрібний пунктир на графіку). Справжня шина тягне вбік лише тоді, коли трохи ковзає під кутом до свого напрямку, тож що більше бічне прискорення, то більший кут кожна вісь просить.')}</p>
        <p>${t('Коли передні шини просять більшого кута, ніж задні, водієві доводиться докручувати кермо: це недостатня поворотність. Нахил лінії, у градусах на g, — градієнт недостатньої поворотності; його рахують на 0,1–0,4 g, де шина ще майже лінійна. Кінець лінії — межа: передні шини здаються, і авто виїжджає з кола, або здаються задні, і його розвертає.')}</p>
        <p>${t('Розклад на панелі показує, звідки береться градієнт. Модель вимикає складові по одній у тому порядку, у якому їх додавали інженери GM do Brasil (Vilela і Barbosa, 2011), і щоразу знову проїжджає лінійну частину скідпеда, тож частки в сумі дають увесь градієнт. На їхньому авто № 1 сама шина дала лише 0,53°/g із виміряних 3,85°/g, а найбільше дала податливість підвіски й кермування.')}</p>`;
  }
  if (m === 'step') {
    return `<h3>${t('Ривок керма')}</h3>
        <p>${t('За ISO 7401 авто їде прямо на 100 км/год, а кермо різко, швидше ніж за 0,15 с від 10 до 90 %, повертають на кут, який в усталеному повороті дає 4 м/с² бічного прискорення, і тримають. Водія немає: кермо тримає програма. Стандарт визначає, за який час від половини ривка швидкість рискання доходить до 90 % усталеної (час реакції), коли вона досягає піка і наскільки пік перевищує усталене значення.')}</p>
        <p>${t('Короткий час реакції й мале перерегулювання означають авто, яке слухається керма швидко й без розгойдування. Що більша недостатня поворотність, то менше авто повертає за того самого кута керма, зате швидше входить в усталений поворот і більше перерегульовує. Майже нейтральне авто входить у поворот повільніше й майже без перерегулювання.')}</p>`;
  }
  if (m === 'moose') {
    return `<h3>${t('Лосиний тест')}</h3>
        <p>${t('Траса ISO 3888-2: 61 м, різкий об’їзд ліворуч у смугу, зсунуту на метр за край першої, і назад. Ширина смуг залежить від ширини авто. Авто в’їжджає із заданою швидкістю, газ відпускають на вході, і швидкість піднімають щоразу на 2 км/год, доки авто не зачепить конус, не розвернеться чи не перекинеться.')}</p>
        <p>${t('Стандарт сам називає цей тест суб’єктивним: результат залежить від водія не менше, ніж від авто. У симуляції це добре видно: зміни погляд уперед чи швидкість рук водія, і те саме авто пройде на іншій швидкості. Тому сцена показує лише порівняння A з B з тим самим водієм, а не «пройшло на 72 км/год». Водій тут програма, яка повільніша за випробувача з журналу, а ESP немає.')}</p>`;
  }
  return `<h3>${t('Гальмування в повороті')}</h3>
        <p>${t('Як в ISO 7975, без водія: авто їде по колу 100 м із бічним прискоренням 4 м/с², кермо зафіксоване, потім газ скидають і гальмують із заданим уповільненням. Задні колеса розвантажуються, і авто може затягнути всередину повороту; якщо першими здаються передні, воно виїжджає назовні. Через секунду після початку гальмування сцена міряє, на скільки авто зійшло з кола.')}</p>
        <p>${t('Гальмами керує проста модель ABS: колесо, яке ковзає більше, ніж на піку сили шини, гальмується слабше. Справжні закони ABS виробники не публікують.')}</p>`;
};

/** The scene's part of the panel. */
export const handlingPanelHtml = (): string => `<section class="susp-handling-controls susp-only-handling">
      <h3>${t('Поворот на швидкості')}</h3>
      ${segmented('susp-handling-manoeuvre', t('Маневр'), MANOEUVRES.map((m) => [m, manoeuvreLabel(m)]))}
      <p class="susp-caption" id="susp-handling-car"></p>
      <p class="susp-caption" id="susp-handling-result"></p>
      ${brakeLinkHtml('susp-handling-brakes')}
      <div class="susp-handling-breakdown" id="susp-handling-breakdown"></div>
      <dl class="susp-numbers susp-handling-numbers-phone" id="susp-handling-numbers-phone"></dl>
      <div id="susp-handling-decel-box">
        ${segmented('susp-handling-decel', t('Гальмівне уповільнення'), BRAKE_DECELS_G.map((g, i) => [String(g), i === BRAKE_DECELS_G.length - 1 ? t('до упору') : t('{value} g', { value: fmt(g, 1) })]))}
      </div>
      <div class="susp-handling-ab">
        <button type="button" class="btn" id="susp-handling-remember">${t('Запам’ятати як A')}</button>
        <button type="button" class="btn" id="susp-handling-forget" hidden>${t('Забути A')}</button>
      </div>
      <p class="susp-note" id="susp-handling-ab-note"></p>
      <h4>${t('Налаштування авто')}</h4>
      ${slider('susp-handling-camber-F', t('Розвал спереду'), -4, 1, 0.1)}
      ${slider('susp-handling-camber-R', t('Розвал ззаду'), -4, 1, 0.1)}
      ${slider('susp-handling-toe-F', t('Сходження спереду'), -0.6, 0.6, 0.05)}
      ${slider('susp-handling-toe-R', t('Сходження ззаду'), -0.6, 0.6, 0.05)}
      ${segmented('susp-handling-bar-F', t('Стабілізатор спереду'), BAR_CHOICES.map((c) => [c, barLabel(c)]))}
      ${segmented('susp-handling-bar-R', t('Стабілізатор ззаду'), BAR_CHOICES.map((c) => [c, barLabel(c)]))}
      ${segmented('susp-handling-tyre', t('Шини'), TYRE_CHOICES.map((c) => [c, tyreLabel(c)]))}
      ${slider('susp-handling-rear', t('Підрулювання задніх коліс'), -REAR_STEER_MAX * 100, REAR_STEER_MAX * 100, 1)}
      <p class="susp-note">${t('Частка кута передніх коліс: плюс — задні повертають у той самий бік, мінус — у протилежний.')}</p>
      <button type="button" class="btn" id="susp-handling-factory">${t('Як із заводу')}</button>
      <h4>${t('Водій')}</h4>
      <p class="susp-note" id="susp-handling-driver-note"></p>
      <div id="susp-handling-driver">
        ${slider('susp-handling-drv-preview', t('Погляд уперед'), ...DRIVER_RANGES.previewS)}
        ${slider('susp-handling-drv-rate', t('Швидкість рук (кут коліс)'), ...DRIVER_RANGES.steerRateDeg)}
        ${slider('susp-handling-drv-gain', t('Підсилення'), ...DRIVER_RANGES.gain)}
        <button type="button" class="btn" id="susp-handling-drv-reset">${t('Типовий водій')}</button>
      </div>
      <p class="susp-note">${t('Модель: кузов на чотирьох колесах, рух площиною й обертання коліс, шина Magic Formula. Привід спрощено: однаковий момент на ведучі колеса, як у відкритого диференціала. Податливість ілюстративна: кожен кілоньютон бічної сили відвертає переднє колесо назовні повороту на {deg}°, а заднє — ні; число підібрано так, щоб її частка в недостатній поворотності типового авто сторінки Макферсона була такою, як в авто № 1 GM do Brasil.', { deg: fmt(COMPLIANCE_ILLUSTRATIVE.steerPerN[0] * 1000 * DEG_PER_RAD, 2) })}</p>
      <p class="susp-note">${t('Шину взято таку, щоб типове авто з перенесенням ваги тримало μ шини, для дорожньої спортивної — 1,14. Але частина зчеплення тут іде на те, щоб тягти авто по колу проти опору шин, тож межа нижча, ніж дали б самі піки шин. Конструктор рахує той самий поворот і показує ту саму межу. З тестами журналів вона розходиться на 3–12 % в обидва боки: дорожня шина моделі одна на всі авто, а справжні різняться. Порівнюй авто й налаштування між собою, а не з журналом.')}</p>
    </section>`;

/** The manoeuvre's article (filled for the one chosen), in the panel's tab about the suspension. */
export const handlingAboutHtml = (): string => `<div class="susp-handling-article susp-only-handling" id="susp-handling-article"></div>`;

/** What the section lends the scene. */
export interface HandlingHost {
  viewMode(): ViewMode;
  /** The handling model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: HandlingModel, keepCamera: boolean): void;
  camera(view: Camera): void;
  timeFactor(): number;
  frozen(): boolean;
  /** Whether the visitor asks for less motion (TimeControl.calm): the manoeuvre waits for its start and plays once. */
  calm(): boolean;
  clock(seconds: number | null): void;
}

/** One car with its edits, and its runs of the manoeuvres. */
interface Built {
  key: string;
  design: ChassisDesign;
  chassis: Chassis;
  carId: SuspensionCarId | null;
  rearSteer: number;
  runs: Map<string, SceneRun>;
  /** The moose test's ghost runs, by the run's key (its driver) and entry speed. */
  mooseAt: Map<string, MooseRun>;
  breakdown: { key: string; run: UndersteerBreakdown } | null;
}

/** A driver's edit as the panel shows it. */
interface DriverEdit {
  previewS: number;
  steerRateDeg: number;
  gain: number;
}

/** The design's widest tyre section, m: the moose test sizes its lanes on the car's width. */
const tyreWidthOf = (d: ChassisDesign): number => Math.max(axleOf(d, 'F').tyreWidthMm, axleOf(d, 'R').tyreWidthMm) / 1000;

const driverEditOf = (d: DriverParams): DriverEdit => ({ previewS: d.previewS, steerRateDeg: d.steerRateRad * DEG_PER_RAD, gain: d.yawIntegral });

export class HandlingScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: HandlingHost;
  private readonly chart: HandlingChart;
  private readonly mChart: ManoeuvreChart;
  private choice: PageChoice | null = null;
  private edits: Edits = factoryEdits();
  /** Setup A: its edits, and whether the visitor remembered it (until then A is the factory car and has no ghost). */
  private aEdits: Edits = factoryEdits();
  private aRemembered = false;
  private manoeuvre: Manoeuvre = 'skidpad';
  private decelG = 0.5;
  private readonly drivers: Record<'skidpad' | 'moose', DriverParams> = { skidpad: defaultDriver('skidpad'), moose: defaultDriver('moose') };
  private built: Built | null = null;
  private reference: Built | null = null;
  private model: HandlingModel | null = null;
  private modelKey = '';
  private ghostKey = '';
  private groundKey = '';
  /** The braking circle the ground was painted for (it appears once the run has found it). */
  private groundPath: CirclePath | null = null;
  private steering: { sign: number; ratePerM: number } | null = null;
  private ghostSteering: { sign: number; ratePerM: number } | null = null;
  private readonly cache = new Map<string, Built>();
  private readonly sample = newSkidpadSample();
  private readonly ghostSample = newSkidpadSample();
  private readonly drawn = newHandlingFrame(this.sample.roll);
  private readonly ghostDrawn = newHandlingFrame(this.ghostSample.roll);
  private dirty = true;
  /** The chart shows another run than the one built: a run found in the cache has run already, so nothing grows. */
  private chartStale = true;
  private breakdownShown = '';
  private chartDrawn = '';
  /** When the panel last changed, ms (performance.now): the rebuild waits REBUILD_AFTER_MS for the next change. */
  private editedAt = -Infinity;
  private active = false;
  private paused = false;
  private tau = 0;
  private writeAge = Infinity;
  private camera: Camera = 'behind';
  private shownEnd = '';

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: HandlingHost) {
    this.$ = $;
    this.host = host;
    const canvas = $<HTMLCanvasElement>('susp-handling-chart');
    this.chart = new HandlingChart(canvas);
    this.mChart = new ManoeuvreChart(canvas);
    const edit = (change: (e: Edits) => void): void => {
      change(this.edits);
      this.touch();
    };
    for (const [i, end] of [[0, 'F'], [1, 'R']] as const) {
      $<HTMLInputElement>(`susp-handling-camber-${end}`).addEventListener('input', (e) => edit((x) => (x.camber[i] = Number((e.target as HTMLInputElement).value))));
      $<HTMLInputElement>(`susp-handling-toe-${end}`).addEventListener('input', (e) => edit((x) => (x.toe[i] = Number((e.target as HTMLInputElement).value))));
      onSegment($(`susp-handling-bar-${end}`), (v) => edit((x) => (x.bars[i] = v as BarChoice)));
    }
    onSegment($('susp-handling-tyre'), (v) => edit((x) => (x.tyre = v as TyreChoice)));
    $<HTMLInputElement>('susp-handling-rear').addEventListener('input', (e) => edit((x) => (x.rearSteer = Number((e.target as HTMLInputElement).value) / 100)));
    $('susp-handling-factory').addEventListener('click', () => edit((x) => Object.assign(x, factoryEdits())));
    $('susp-handling-go').addEventListener('click', () => this.restart());
    $('susp-handling-pause').addEventListener('click', () => this.setPaused(!this.paused));
    onSegment($('susp-handling-camera'), (v) => this.setCamera(v as Camera));
    onSegment($('susp-handling-manoeuvre'), (v) => this.setManoeuvre(v as Manoeuvre));
    onSegment($('susp-handling-decel'), (v) => {
      this.decelG = Number(v);
      this.touch(0);
    });
    $('susp-handling-remember').addEventListener('click', () => {
      this.aEdits = copyEdits(this.edits);
      this.aRemembered = true;
      this.touch(0);
    });
    $('susp-handling-forget').addEventListener('click', () => {
      this.aEdits = factoryEdits();
      this.aRemembered = false;
      this.touch(0);
    });
    const driverEdit = (change: (d: DriverEdit) => void): void => {
      const m = this.manoeuvre;
      if (!hasDriver(m)) return;
      const d = driverEditOf(this.drivers[m]);
      change(d);
      // The least look-ahead distance goes with the time, or below some 0.4 s it alone would set the look-ahead at the
      // moose test's speeds and the slider would do nothing there.
      const base = defaultDriver(m);
      const previewMinM = (base.previewMinM * d.previewS) / base.previewS;
      this.drivers[m] = { ...this.drivers[m], previewS: d.previewS, previewMinM, steerRateRad: d.steerRateDeg / DEG_PER_RAD, yawIntegral: d.gain };
      this.touch();
    };
    $<HTMLInputElement>('susp-handling-drv-preview').addEventListener('input', (e) => driverEdit((d) => (d.previewS = Number((e.target as HTMLInputElement).value))));
    $<HTMLInputElement>('susp-handling-drv-rate').addEventListener('input', (e) => driverEdit((d) => (d.steerRateDeg = Number((e.target as HTMLInputElement).value))));
    $<HTMLInputElement>('susp-handling-drv-gain').addEventListener('input', (e) => driverEdit((d) => (d.gain = Number((e.target as HTMLInputElement).value))));
    $('susp-handling-drv-reset').addEventListener('click', () => {
      const m = this.manoeuvre;
      if (!hasDriver(m)) return;
      this.drivers[m] = defaultDriver(m);
      this.touch(0);
    });
  }

  /** Something the runs depend on changed: rebuild after `waitMs` (the panel's sliders wait for the next change). */
  private touch(waitMs = REBUILD_AFTER_MS): void {
    this.dirty = true;
    this.editedAt = performance.now() - REBUILD_AFTER_MS + waitMs;
  }

  /** The page and car shown; the scene builds it when it is next shown. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.edits = factoryEdits();
    this.aEdits = factoryEdits();
    this.aRemembered = false;
    this.dirty = true;
    this.editedAt = -Infinity;
  }

  enter(): void {
    this.active = true;
    this.dirty = true;
    this.modelKey = '';
    this.editedAt = -Infinity;
    if (this.host.calm()) this.setPaused(true);
    this.apply();
  }

  leave(): void {
    this.active = false;
    this.model = null;
    this.modelKey = '';
    this.ghostKey = '';
    this.groundKey = '';
    this.host.clock(null);
  }

  get current(): HandlingModel | null {
    return this.model;
  }

  /** For checks in the browser console. */
  get debug(): { built: Built | null; reference: Built | null; tau: number; edits: Edits; paused: boolean; manoeuvre: Manoeuvre; run: SceneRun | null } {
    return { built: this.built, reference: this.reference, tau: this.tau, edits: this.edits, paused: this.paused, manoeuvre: this.manoeuvre, run: this.built ? this.runOf(this.built) : null };
  }

  /** Drives the manoeuvre again from its start. */
  restart(): void {
    this.tau = 0;
    this.setPaused(false);
    this.writeAge = Infinity;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.$('susp-handling-pause').setAttribute('aria-pressed', String(paused));
  }

  private setCamera(view: Camera): void {
    this.camera = view;
    setSegment(this.$('susp-handling-camera'), view);
    this.host.camera(view);
  }

  private setManoeuvre(m: Manoeuvre): void {
    if (m === this.manoeuvre) return;
    this.manoeuvre = m;
    this.tau = 0;
    this.chartStale = true;
    this.breakdownShown = '';
    this.touch(0);
    this.resize();
  }

  /** The design a choice and its edits give, and the car's id. */
  private designOf(edits: Edits): { design: ChassisDesign; carId: SuspensionCarId | null } {
    const shown = this.shownCar();
    const carId = shown.car ? shown.car.link.car : null;
    let design = withBars(shown.design, edits.bars[0], edits.bars[1]);
    for (const [i, end] of [[0, 'F'], [1, 'R']] as const) {
      const patch: { camberDeg?: Degrees; toeDeg?: Degrees } = {};
      const camber = edits.camber[i];
      const toe = edits.toe[i];
      if (camber !== null) patch.camberDeg = Degrees(this.clamp(design, end, 'camberDeg', camber));
      if (toe !== null) patch.toeDeg = Degrees(this.clamp(design, end, 'toeDeg', toe));
      if (Object.keys(patch).length) design = withAxle(design, end, patch);
    }
    if (edits.tyre !== null) design = { ...design, tyre: edits.tyre };
    return { design, carId };
  }

  /** The car on the circle: the chosen one, or the page's typical car with its own corner (the page's base design,
   *  where it has one) when there is no car or the 3D cannot draw it. */
  private shownCar(): ReturnType<typeof sceneCarOf> {
    const choice = this.choice ?? { page: SUSPENSION_PAGES[0]!, car: null };
    return sceneCarOf(choice.page, choice.car, handlingBaseDesign(choice.page));
  }

  private clamp(design: ChassisDesign, end: AxleEnd, key: 'camberDeg' | 'toeDeg', v: number): number {
    const r = axleRange(design, end, key);
    return Math.min(r.max, Math.max(r.min, v));
  }

  /** Builds (or finds) the car of a design. */
  private build(design: ChassisDesign, carId: SuspensionCarId | null, rearSteer: number): Built {
    const key = JSON.stringify([carId, design, rearSteer]);
    const hit = this.cache.get(key);
    if (hit) {
      // Most recently used last, so the eviction below takes the oldest unused car and not B while A is built.
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const chassis = rollChassis(rollSpec(design, carId));
    const built: Built = { key, design, chassis, carId, rearSteer, runs: new Map(), mooseAt: new Map(), breakdown: null };
    if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, built);
    return built;
  }

  /** Builds the car of a set of edits; a design the chassis cannot carry gives null. */
  private buildEdits(edits: Edits): Built | null {
    try {
      const { design, carId } = this.designOf(edits);
      return this.build(design, carId, edits.rearSteer);
    } catch {
      return null;
    }
  }

  /** What a run of a car is built from. */
  private inputOf(b: Built): RunInput {
    const m = this.manoeuvre;
    return {
      chassis: b.chassis,
      car: { rearSteerShare: b.rearSteer },
      driver: hasDriver(m) ? this.drivers[m] : defaultDriver('skidpad'),
      decelG: this.decelG,
      tyreWidthM: tyreWidthOf(b.design),
    };
  }

  /** The key of the manoeuvre's run: what besides the car it depends on. Asked several times a frame, so it is kept
   *  until the manoeuvre, its driver (a new object on every edit) or the deceleration changes. */
  private runKey(): string {
    const m = this.manoeuvre;
    const driver = hasDriver(m) ? this.drivers[m] : null;
    const memo = this.keyMemo;
    if (memo.m !== m || memo.driver !== driver || memo.decelG !== this.decelG) {
      memo.m = m;
      memo.driver = driver;
      memo.decelG = this.decelG;
      memo.key = JSON.stringify([m, driver, m === 'brake' ? this.decelG : null]);
    }
    return memo.key;
  }

  private readonly keyMemo: { m: Manoeuvre | null; driver: DriverParams | null; decelG: number; key: string } = { m: null, driver: null, decelG: Number.NaN, key: '' };

  /** The car's run of the manoeuvre shown, started when first asked. */
  private runOf(b: Built): SceneRun {
    const key = this.runKey();
    let run = b.runs.get(key);
    if (!run) {
      run = newRun(this.manoeuvre, this.inputOf(b));
      b.runs.set(key, run);
    }
    return run;
  }

  /** Setup A's run to set beside the car's: in the moose test the run at the entry speed the car's played run had. */
  private referenceRun(): SceneRun | MooseRun | null {
    const b = this.built;
    const a = this.reference;
    if (!b || !a) return null;
    if (this.manoeuvre !== 'moose') return this.runOf(a);
    const played = (this.runOf(b) as MooseSearch).played;
    if (a === b) return played;
    // Keyed by the driver too: A's ghost must have B's driver, not the one A was last driven by.
    const key = `${this.runKey()} ${played.entryKmh}`;
    let run = a.mooseAt.get(key);
    if (!run) {
      run = mooseRunAt(this.inputOf(a), played.entryKmh);
      a.mooseAt.set(key, run);
    }
    return run;
  }

  /** Rebuilds what the choice or the panel changed. */
  private apply(): void {
    this.dirty = false;
    let built = this.buildEdits(this.edits);
    if (!built) {
      // A design the chassis cannot carry: the car as it was.
      this.edits = factoryEdits();
      built = this.buildEdits(this.edits)!;
    }
    const reference = this.buildEdits(this.aEdits) ?? this.buildEdits(factoryEdits())!;
    const changed = built !== this.built || this.runKey() !== this.lastRunKey;
    if (changed || reference !== this.reference) this.chartStale = true;
    this.built = built;
    this.reference = reference;
    if (changed) this.tau = 0;
    this.lastRunKey = this.runKey();
    const design = built.design;
    const modelKey = JSON.stringify([built.carId, this.choice?.page.id, design]);
    if (modelKey !== this.modelKey || !this.model) {
      const keep = !!this.model && this.modelKey !== '';
      this.modelKey = modelKey;
      this.ghostKey = '';
      this.groundKey = '';
      const options = this.rollOptions(design, built.carId, built.chassis);
      this.steering = options.steering;
      this.model = new HandlingModel({ roll: options.roll });
      this.model.setView(this.host.viewMode());
      this.model.setRest(steadyRoll(built.chassis, MetresPerS2(0)) ?? newRollState());
      if (this.active) {
        this.host.showModel(this.model, keep);
        if (!keep) this.setCamera(this.camera);
      }
    }
    this.updateGhost();
    this.updateGround();
    this.writeControls(design);
    this.writeLegend();
    this.$('susp-handling-car').textContent = this.carLine(built);
    showBrakeLink(this.$<HTMLAnchorElement>('susp-handling-brakes'), 'handling', built.carId);
    this.$('susp-handling-article').innerHTML = article(this.manoeuvre);
    this.writeBreakdown(true);
    this.writeAge = Infinity;
  }

  private lastRunKey = '';

  /** The ghost of setup A, once remembered. */
  private updateGhost(): void {
    const model = this.model;
    const a = this.reference;
    if (!model || !a) return;
    const key = this.aRemembered ? a.key : '';
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    if (!this.aRemembered) {
      model.setGhostCar(null);
      return;
    }
    const options = this.rollOptions(a.design, a.carId, a.chassis);
    this.ghostSteering = options.steering;
    model.setGhostCar(options.roll);
  }

  /** What the manoeuvre paints on the ground (braking paints its circle once the run has found it). */
  private updateGround(): void {
    const b = this.built;
    if (!b || !this.model) return;
    const run = this.runOf(b);
    this.groundPath = run instanceof BrakeTurnRun ? run.path : null;
    const ground = groundOf(this.manoeuvre, b.chassis, run, tyreWidthOf(b.design));
    const key = JSON.stringify([this.manoeuvre, ground]);
    if (key === this.groundKey) return;
    this.groundKey = key;
    this.model.setGround(ground);
  }

  /** The chassis model of a design, and the rack that gives the driver's road-wheel angle, on centre. */
  private rollOptions(design: ChassisDesign, carId: SuspensionCarId | null, chassis: Chassis): {
    roll: Omit<RollModelOptions, 'view' | 'road'>;
    steering: { sign: number; ratePerM: number } | null;
  } {
    const corner = (end: 'F' | 'R'): ResolvedCorner => {
      const c = designCorner(design, end);
      return resolveCorner(c, factorySetup(c));
    };
    const front = corner('F');
    const rear = corner('R');
    let shell: CarChassis | null = null;
    const maker = isCarId(carId) ? CHASSIS_CARS[carId] : undefined;
    if (isCarId(carId) && maker) {
      shell = carChassis(CARS[carId], maker, DRIVE_CARS[carId]?.driveline.diffOutputs ?? {}, { typicalJoints: true });
    }
    let steering: { sign: number; ratePerM: number } | null = null;
    try {
      const s = new CornerSteering(front.axle.spec);
      steering = { sign: s.sign, ratePerM: s.ratePerM };
    } catch {
      // No rack on this axle: the wheels are drawn straight.
    }
    const bar = (end: AxleEnd, at: ResolvedCorner): number => (barSeat(at) ? axleOf(design, end).barMm : 0);
    return {
      roll: {
        chassis,
        axles: [
          { which: 'front', corner: front, barMm: bar('F', front), relay: frontRelay(design, carId) },
          { which: 'rear', corner: rear, barMm: bar('R', rear) },
        ],
        shell,
      },
      steering,
    };
  }

  private writeControls(design: ChassisDesign): void {
    for (const [i, end] of [[0, 'F'], [1, 'R']] as const) {
      const a = axleOf(design, end);
      for (const key of ['camber', 'toe'] as const) {
        const field = this.$<HTMLInputElement>(`susp-handling-${key}-${end}`);
        const r = axleRange(design, end, key === 'camber' ? 'camberDeg' : 'toeDeg');
        field.min = String(r.min);
        field.max = String(r.max);
        field.disabled = r.min === r.max;
        const v = key === 'camber' ? a.camberDeg : a.toeDeg;
        if (document.activeElement !== field) field.value = String(v);
        this.$(`susp-handling-${key}-${end}-value`).textContent = `${signed(v, key === 'camber' ? 1 : 2)}°`;
      }
      const choice = this.edits.bars[i];
      setSegment(this.$(`susp-handling-bar-${end}`), typeof choice === 'number' ? '' : choice);
    }
    setSegment(this.$('susp-handling-tyre'), design.tyre);
    const rear = this.$<HTMLInputElement>('susp-handling-rear');
    if (document.activeElement !== rear) rear.value = String(Math.round(this.edits.rearSteer * 100));
    this.$('susp-handling-rear-value').textContent = percentText(signed(this.edits.rearSteer * 100, 0));
    setSegment(this.$('susp-handling-camera'), this.camera);
    const m = this.manoeuvre;
    setSegment(this.$('susp-handling-manoeuvre'), m);
    this.$('susp-handling-decel-box').hidden = m !== 'brake';
    setSegment(this.$('susp-handling-decel'), String(this.decelG));
    this.$('susp-handling-forget').hidden = !this.aRemembered;
    this.$('susp-handling-ab-note').textContent = this.aRemembered
      ? t('A — запам’ятане налаштування: скляне авто виконує поруч той самий маневр, а його лінія лишається блідою на графіку. За однакових налаштувань вона повністю збігається з авто.')
      : t('A — авто із заводу, його лінія бліда на графіку. Запам’ятай поточне налаштування як A, і скляне авто з ним поїде поруч.');
    // The driver: the same for A and B; the open-loop manoeuvres have none.
    const driven = hasDriver(m);
    this.$('susp-handling-driver').hidden = !driven;
    this.$('susp-handling-driver-note').textContent = driven
      ? t('Водій той самий для A і B. Його параметри — частина маневру, а не авто: інший водій дає інші абсолютні числа.')
      : t('У цьому маневрі водія немає: кермо тримає програма, як вимагає стандарт.');
    if (driven) {
      const d = driverEditOf(this.drivers[m]);
      const set = (id: string, v: number, text: string): void => {
        const field = this.$<HTMLInputElement>(id);
        if (document.activeElement !== field) field.value = String(v);
        this.$(`${id}-value`).textContent = text;
      };
      set('susp-handling-drv-preview', d.previewS, t('{value} с', { value: fmt(d.previewS, 2) }));
      set('susp-handling-drv-rate', d.steerRateDeg, t('{value}°/с', { value: fmt(d.steerRateDeg, 0) }));
      set('susp-handling-drv-gain', d.gain, fmt(d.gain, 2));
    }
  }

  private carLine(b: Built): string {
    const choice = this.choice;
    const shown = this.shownCar();
    const left = shown.substituted
      ? `${t('{car} має міст або балку, яких ця сцена ще не малює, тож по колу їде типове авто цієї сторінки.', { car: shown.substituted.link.name })} `
      : '';
    const page = choice?.page;
    const who = shown.car
      ? barsStated(shown.car)
        ? t('{car}: маса, розподіл ваги, колії й стабілізатори з даних авто, пружини типові.', { car: shown.car.link.name })
        : t('{car}: маса, розподіл ваги й колії з даних авто, пружини й стабілізатори типові.', { car: shown.car.link.name })
      : page?.base.design
        ? t('Типове авто цієї сторінки з її підвіскою (оцінка): {mass} кг, {share} % ваги спереду, центр мас на висоті {cg} м.', {
            mass: fmt(b.design.massKg, 0),
            share: fmt(b.design.frontShare * 100, 0),
            cg: fmt((b.design.cgHeightMm ?? 0) / 1000, 2),
          })
        : choice?.page.id === 'macpherson'
        ? t('Типовий хот-хетч (оцінка): 1250 кг, 62 % ваги спереду, центр мас на висоті 0,55 м, спереду ця стійка JTEKT. Ззаду типова багатоважільна без стабілізатора замість скручуваної балки, якої ця сцена ще не малює.')
        : t('Типове задньопривідне авто (оцінка): 1400 кг, 52 % ваги спереду, подвійні важелі спереду й багатоважільна ззаду.');
    return `${left}${who} ${inertiaNote(inertiaSource(b.chassis.spec))}`;
  }

  private writeLegend(): void {
    const b = this.built;
    const a = this.reference;
    const same = !!b && b === a;
    const name = this.aRemembered ? t('A: запам’ятане') : t('A: із заводу');
    this.$('susp-handling-legend').innerHTML =
      `<span style="--c: ${HANDLING_COLORS.run}">${same && !this.aRemembered ? t('це авто') : t('B: як зараз')}</span>` +
      (same && !this.aRemembered ? '' : `<span class="faint" style="--c: ${HANDLING_COLORS.factory}">${name}</span>`) +
      (this.manoeuvre === 'skidpad' ? `<span class="faint" style="--c: ${HANDLING_COLORS.base}">${t('без ковзання шин, L/R')}</span>` : '');
  }

  /** The skidpad chart's series of a run, as far as it has been run. */
  private series(b: Built, run: SkidpadRun): SteerSeries {
    const r = run.result();
    return {
      ay: run.trace.ay,
      steer: run.trace.steer,
      from: Math.round(SKIDPAD_SETTLE_S / SAMPLE_EVERY_S),
      n: run.trace.n,
      base: b.chassis.wheelbaseM / SKIDPAD_RADIUS_M,
      intercept: r.linear ? r.intercept : Number.NaN,
      gradient: r.linear ? r.gradient : Number.NaN,
      limit: run.done ? r.limitAy : Number.NaN,
      limitAt: run.done ? Math.round(r.limitT / SAMPLE_EVERY_S) : run.trace.n,
    };
  }

  /** The car's understeer breakdown on the skidpad, with the skidpad's driver. */
  private breakdownOf(b: Built): UndersteerBreakdown {
    const key = JSON.stringify(this.drivers.skidpad);
    if (!b.breakdown || b.breakdown.key !== key) {
      b.breakdown = { key, run: new UndersteerBreakdown(b.chassis, { car: { rearSteerShare: b.rearSteer }, driver: this.drivers.skidpad }) };
    }
    return b.breakdown.run;
  }

  /** Runs the car's manoeuvre, then setup A's, then the breakdown, further within the frame's budget. */
  private advanceRuns(): boolean {
    const b = this.built;
    if (!b) return false;
    const until = performance.now() + RUN_BUDGET_MS;
    let grew = false;
    const left = (): number => Math.max(0.5, until - performance.now());
    const run = this.runOf(b);
    if (!runDone(run)) {
      run.advance(Milliseconds(left()));
      grew = true;
    }
    // The moose test compares A's whole search with B's, and its ghost is A's run at the speed B's run shows.
    const a = this.reference;
    if (this.manoeuvre === 'moose' && a && a !== b && runDone(run) && performance.now() < until) {
      const search = this.runOf(a);
      if (!runDone(search)) search.advance(Milliseconds(left()));
    }
    const ref = performance.now() < until && runDone(run) ? this.referenceRun() : null;
    if (ref && !runDone(ref)) {
      ref.advance(Milliseconds(left()));
      grew = true;
    }
    if (this.manoeuvre === 'skidpad' && performance.now() < until && runDone(run) && (!ref || runDone(ref))) {
      const bd = this.breakdownOf(b);
      if (!bd.done) bd.advance(left());
    }
    return grew;
  }

  frame(dt: number): void {
    if (this.dirty && performance.now() - this.editedAt >= REBUILD_AFTER_MS) this.apply();
    const b = this.built;
    if (!b || !this.model) return;
    const grew = this.advanceRuns();
    const run = this.runOf(b);
    const ref = runDone(run) ? this.referenceRun() : null;
    const showRef = !!ref && (this.reference !== b || this.aRemembered);
    // What the chart shows: a run finished elsewhere (in the cache, or by a test) has grown without this frame.
    const drawn = `${traceOf(run).n} ${runDone(run)} ${ref ? traceOf(ref).n : -1} ${showRef}`;
    if (grew || this.chartStale || drawn !== this.chartDrawn) {
      this.chartStale = false;
      this.chartDrawn = drawn;
      if (this.manoeuvre === 'skidpad') {
        this.chart.set(this.series(b, run as SkidpadRun), showRef && ref ? this.series(this.reference!, ref as SkidpadRun) : null);
      } else {
        this.mChart.set(chartOf(this.manoeuvre, run, showRef ? ref : null, b.chassis, tyreWidthOf(b.design)));
      }
    }
    if (this.manoeuvre === 'brake' && run instanceof BrakeTurnRun && run.path !== this.groundPath) this.updateGround();
    const frozen = this.host.frozen();
    if (!this.paused && !frozen) this.tau += dt * this.host.timeFactor();
    // Played no further than computed; past the end the last moment holds, then the run starts over.
    const seconds = secondsOf(run);
    const done = runDone(run);
    if (done && this.tau > seconds + HOLD_S) {
      this.tau = 0;
      if (this.host.calm()) this.setPaused(true);
    } else if (!done) this.tau = Math.min(this.tau, seconds);
    const s = sampleSkidpad(traceOf(run), Seconds(this.tau), this.sample);
    this.frameOf(s, this.steering, this.drawn);
    let ghost: HandlingFrame | null = null;
    if (this.aRemembered && ref && this.model.hasGhost) {
      const g = sampleSkidpad(traceOf(ref), Seconds(Math.min(this.tau, secondsOf(ref))), this.ghostSample);
      ghost = this.frameOf(g, this.ghostSteering, this.ghostDrawn);
    }
    this.model.update(this.drawn, ghost);
    const shownSample = Math.min(this.tau, seconds) / SAMPLE_EVERY_S;
    if (this.manoeuvre === 'skidpad') this.chart.draw(shownSample);
    else this.mChart.draw(shownSample);
    this.host.clock(Math.round(Math.min(this.tau, seconds) * 100) / 100);
    this.writeAge += dt;
    if (this.writeAge >= WRITE_EVERY_S) {
      this.writeAge = 0;
      this.write();
    }
  }

  private frameOf(s: SkidpadSample, steering: { sign: number; ratePerM: number } | null, f: HandlingFrame): HandlingFrame {
    f.x = s.x;
    f.y = s.y;
    f.yaw = s.yaw;
    f.spin = s.spin;
    f.rack = steering ? (steering.sign * s.steer) / steering.ratePerM : 0;
    return f;
  }

  /** The numbers, the line in the dash and the result caption, for the moment shown. */
  private write(): void {
    const b = this.built;
    if (!b) return;
    const s = this.sample;
    const run = this.runOf(b);
    const atEnd = runDone(run) && this.tau >= secondsOf(run);
    const rows: Array<[string, string, string]> = [
      ['speed', t('Швидкість'), t('{value} км/год', { value: fmt(s.u * 3.6, 0) })],
      ['ay', t('Бічне прискорення'), t('{value} g', { value: fmt(s.roll.ay / G, 2) })],
      ['steer', t('Кут передніх коліс'), `${fmt(s.steer * DEG_PER_RAD, 1)}°`],
      ['slip', t('Кут відведення, перед / зад'), `${fmt((-(s.alpha[0]! + s.alpha[1]!) / 2) * DEG_PER_RAD, 1)}° / ${fmt((-(s.alpha[2]! + s.alpha[3]!) / 2) * DEG_PER_RAD, 1)}°`],
      ['roll', t('Крен'), `${fmt(s.roll.roll * DEG_PER_RAD, 1)}°`],
      ...this.manoeuvreRows(run),
    ];
    const html = rows.map(([id, label, value]) => `<div class="susp-number" data-row="${id}"><dt>${label}</dt><dd>${value}</dd></div>`).join('');
    this.$('susp-handling-numbers').innerHTML = html;
    this.$('susp-handling-numbers-phone').innerHTML = html;
    const end = this.endLine(run, atEnd);
    this.$('susp-handling-what').textContent = end || this.whatLine(run);
    this.$('susp-handling-result').textContent = this.resultLine();
    this.writeBreakdown(false);
    if (end && end !== this.shownEnd) this.$('susp-handling-live').textContent = end;
    this.shownEnd = end;
  }

  /** The rows only one manoeuvre has. */
  private manoeuvreRows(run: SceneRun): Array<[string, string, string]> {
    if (run instanceof SkidpadRun) {
      const r = run.result();
      return [
        ['gradient', t('Недостатня поворотність'), r.linear && Number.isFinite(r.gradient) ? t('{value}°/g', { value: fmt(r.gradient * DEG_PER_RAD, 1) }) : '—'],
        ['limit', t('Межа'), run.done ? t('{value} g', { value: fmt(r.limitAy / G, 2) }) : '—'],
      ];
    }
    if (run instanceof StepSteerRun) {
      const r = run.result();
      return [
        ['yaw', t('Швидкість рискання'), t('{value}°/с', { value: fmt(this.sample.r * DEG_PER_RAD, 1) })],
        ['response', t('Час реакції'), r ? t('{value} с', { value: fmt(r.responseTime, 2) }) : '—'],
        ['overshoot', t('Перерегулювання рискання'), r ? percentText(fmt(r.overshoot * 100, 0)) : '—'],
      ];
    }
    if (run instanceof MooseSearch) {
      return [['entry', t('Швидкість на вході'), t('{value} км/год', { value: fmt(run.played.entryKmh, 0) })]];
    }
    const r = run.result();
    return [
      ['decel', t('Гальмівне уповільнення'), r ? t('{value} g', { value: fmt(r.decel / G, 2) }) : '—'],
      ['offset', t('Відхід від кола за 1 с'), r ? t('{value} м', { value: signed(r.offsetM, 2) }) : '—'],
    ];
  }

  /** The line in the dash while the run plays. */
  private whatLine(run: SceneRun): string {
    if (run instanceof SkidpadRun) return t('Скідпед: коло 91 м, ліворуч; швидкість росте, доки шини тримають.');
    if (run instanceof StepSteerRun) return run.done ? t('Ривок керма на 100 км/год до кута, що дає 4 м/с²; кермо далі не рухається.') : t('Шукаю кут керма для 4 м/с²…');
    if (run instanceof MooseSearch) {
      return run.done
        ? t('Лосиний тест на {kmh} км/год: газ відпущено на вході.', { kmh: fmt(run.played.entryKmh, 0) })
        : t('Пробую {kmh} км/год…', { kmh: fmt(run.current.entryKmh, 0) });
    }
    return t('Коло 100 м на 4 м/с², кермо зафіксоване; потім гальма.');
  }

  /** The line at the end of a run, or '' while it plays. */
  private endLine(run: SceneRun, atEnd: boolean): string {
    if (!atEnd) return '';
    if (run instanceof SkidpadRun) return this.skidpadEnd(run.end);
    if (run instanceof MooseSearch) {
      const played = run.played;
      return played.passed
        ? t('Авто пройшло на {kmh} км/год.', { kmh: fmt(played.entryKmh, 0) })
        : {
            cone: t('На {kmh} км/год авто зачепило конус.', { kmh: fmt(played.entryKmh, 0) }),
            spin: t('На {kmh} км/год авто розвернуло.', { kmh: fmt(played.entryKmh, 0) }),
            rollover: t('На {kmh} км/год авто перекинулося.', { kmh: fmt(played.entryKmh, 0) }),
            running: '',
            pass: '',
          }[played.end];
    }
    if (run instanceof BrakeTurnRun) {
      const r = run.result();
      if (!r) return '';
      return r.offsetM < 0
        ? t('Гальмування затягнуло авто всередину повороту на {m} м за секунду.', { m: fmt(-r.offsetM, 2) })
        : t('Гальмування винесло авто назовні на {m} м за секунду.', { m: fmt(r.offsetM, 2) });
    }
    return '';
  }

  private skidpadEnd(end: SkidpadEnd): string {
    return {
      running: '',
      wide: t('Передні шини здалися першими: авто виїхало з кола (недостатня поворотність).'),
      spin: t('Задні шини здалися першими: авто розвернуло (надмірна поворотність).'),
      rollover: t('Авто перекинулося, перш ніж шини здалися.'),
      end: t('Шини втримали коло до кінця розгону.'),
    }[end];
  }

  /** The car's result, and setup A's beside it. */
  private resultLine(): string {
    const b = this.built;
    const a = this.reference;
    if (!b || !a) return '';
    const run = this.runOf(b);
    const ref = runDone(run) ? this.referenceRun() : null;
    const refDone = !!ref && runDone(ref);
    const same = a === b && !this.aRemembered;
    if (run instanceof SkidpadRun) {
      if (!run.done) return t('Рахую скідпед…');
      const line = (x: SkidpadRun): string => {
        const r = x.result();
        return t('{gradient}°/g, межа {limit} g', { gradient: fmt(r.gradient * DEG_PER_RAD, 1), limit: fmt(r.limitAy / G, 2) });
      };
      if (same || !refDone) return t('Недостатня поворотність {value}.', { value: line(run) });
      return t('Недостатня поворотність: B {value}; A {factory}.', { value: line(run), factory: line(ref as SkidpadRun) });
    }
    if (run instanceof StepSteerRun) {
      const r = run.result();
      if (!r) return t('Рахую ривок керма…');
      const line = (x: StepSteerRun): string => {
        const q = x.result()!;
        return t('час реакції {time} с, перерегулювання {over} %', { time: fmt(q.responseTime, 2), over: fmt(q.overshoot * 100, 0) });
      };
      if (same || !refDone) return t('Ривок керма: {value}.', { value: line(run) });
      return t('Ривок керма: B {value}; A {reference}.', { value: line(run), reference: line(ref as StepSteerRun) });
    }
    if (run instanceof MooseSearch) {
      // Only ever A against B: the speed is the driver's as much as the car's.
      const aRun = this.runOf(a) as MooseSearch;
      if (!run.done || !aRun.done) return t('Шукаю, до якої швидкості проходять A і B…');
      const speed = (x: MooseSearch): string => {
        const r = x.result()!;
        return Number.isFinite(r.passKmh) ? t('до {kmh} км/год', { kmh: fmt(r.passKmh, 0) }) : t('не пройшло і на {kmh} км/год', { kmh: fmt(MOOSE_START_KMH, 0) });
      };
      return t('З цим водієм результат A: {a}, B: {b}. Інший водій дав би інші числа, тож порівнюй лише A з B.', { a: speed(aRun), b: speed(run) });
    }
    const r = run.result();
    if (!r) return t('Рахую гальмування в повороті…');
    const line = (x: BrakeTurnRun): string => {
      const q = x.result()!;
      return t('{m} м за {s} с', { m: signed(q.offsetM, 2), s: fmt(BRAKE_READ_S, 0) });
    };
    if (same || !refDone) return t('Відхід від кола: {value} (мінус — всередину).', { value: line(run) });
    return t('Відхід від кола: B {value}; A {reference} (мінус — всередину).', { value: line(run), reference: line(ref as BrakeTurnRun) });
  }

  /** The breakdown of the car's understeer on the skidpad: a bar per term and the total. */
  private writeBreakdown(force: boolean): void {
    const box = this.$('susp-handling-breakdown');
    const b = this.built;
    if (this.manoeuvre !== 'skidpad' || !b) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const bd = this.breakdownOf(b);
    const result = bd.result();
    const key = `${b.key} ${bd.done} ${JSON.stringify(this.drivers.skidpad)}`;
    if (!force && key === this.breakdownShown) return;
    this.breakdownShown = key;
    const head = `<h4>${t('Звідки недостатня поворотність')}</h4>`;
    if (!result) {
      box.innerHTML = `${head}<p class="susp-note">${t('Рахую розклад: вимикаю складові по одній…')}</p>`;
      return;
    }
    const scale = Math.max(...UNDERSTEER_TERMS.map((term) => Math.abs(result.shares[term])), 1e-9);
    const rows = UNDERSTEER_TERMS.map((term) => {
      const v = result.shares[term];
      const width = (Math.abs(v) / scale) * 50;
      const share = Math.abs(result.total) > 1e-9 ? (v / result.total) * 100 : 0;
      return `<div class="susp-bd-row">
          <span class="susp-bd-label">${termLabel(term)}</span>
          <span class="susp-bd-bar"><i style="--c: ${TERM_COLORS[term]}; ${v >= 0 ? 'left: 50%' : `right: 50%`}; width: ${width.toFixed(1)}%"></i></span>
          <span class="susp-bd-value">${t('{value}°/g', { value: signed(v * DEG_PER_RAD, 2) })} <small>${percentText(fmt(share, 0))}</small></span>
        </div>`;
    }).join('');
    box.innerHTML = `${head}${rows}
      <p class="susp-bd-total">${t('Разом {value}°/g', { value: fmt(result.total * DEG_PER_RAD, 2) })}</p>
      <p class="susp-note">${t('Плюс — у бік недостатньої поворотності, мінус — у бік надмірної. Податливість ілюстративна: її частку підібрано під авто № 1 GM do Brasil, у якого шини з перенесенням ваги дали {tyres}, стабілізувальний момент {aligning}, податливість {compliance} і підрулювання на ході {kinematic} з {total}°/g (Vilela і Barbosa, 2011). Решта часток виходить із самого авто. Підрулювання тут дає типова геометрія, а не заводська, тому його частка менша.', {
        tyres: fmt(GM_DO_BRASIL_1_SHARES.tyres * GM_DO_BRASIL_1.kinematic, 2),
        aligning: fmt(GM_DO_BRASIL_1_SHARES.aligning * GM_DO_BRASIL_1.kinematic, 2),
        compliance: fmt(GM_DO_BRASIL_1.compliance - GM_DO_BRASIL_1.transfer, 2),
        kinematic: fmt(GM_DO_BRASIL_1.kinematic - GM_DO_BRASIL_1.compliance, 2),
        total: fmt(GM_DO_BRASIL_1.kinematic, 2),
      })}</p>`;
  }

  resize(): void {
    if (this.manoeuvre === 'skidpad') this.chart.resize();
    else this.mChart.resize();
  }
}
