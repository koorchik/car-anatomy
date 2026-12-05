// The handling scene, cornering at speed (suspensions plan, steps 1–2 and 4; stage P12a): the page's car on the
// skidpad. The free car (free-car.ts) drives Car and Driver's 300 ft circle with its driver while the speed slowly
// rises (skidpad.ts); the run is computed ahead in portions and played back, so the slow-down shows the same run. The
// chart sets the road-wheel steer against the lateral acceleration: its slope is the understeer gradient, its end the
// limit. The panel changes the static camber and toe front and rear, the anti-roll bars, the tyres and the rear
// wheels' steer; each change runs the skidpad again and the factory car's run stays faint on the chart.
//
// The section owns the stage and the time; this module owns the handling model while its scene is shown and tells
// the section when the model on the stage changes, as the roll scene does.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { CARS } from '../../data/cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { HandlingModel, newHandlingFrame } from '../../scene/suspension/handling-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { carChassis, type CarChassis } from '../../suspension/car-chassis.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import { G } from '../../suspension/forces.ts';
import { COMPLIANCE_ILLUSTRATIVE } from '../../suspension/free-car.ts';
import { newRollState, steadyRoll } from '../../suspension/roll.ts';
import { factorySetup, resolveCorner, type ResolvedCorner } from '../../suspension/setup.ts';
import {
  newSkidpadSample, sampleSkidpad, SAMPLE_EVERY_S, SkidpadRun, SKIDPAD_RADIUS_M, SKIDPAD_SETTLE_S, type SkidpadEnd, type SkidpadResult,
} from '../../suspension/skidpad.ts';
import { CornerSteering } from '../../suspension/steering.ts';
import { axleRange } from '../../suspension-designer/constraints.ts';
import { axleOf, withAxle, type AxleEnd, type ChassisDesign } from '../../suspension-designer/design.ts';
import { designCorner } from '../../suspension-designer/page-cars.ts';
import { inertiaSource, rollBaseDesign, rollChassis, rollSpec, sceneCarOf, withBars, type BarChoice } from '../../suspension-designer/roll-cars.ts';
import type { TyreChoice } from '../../vehicle/tyre-data.ts';
import { HANDLING_COLORS, HandlingChart, type SteerSeries } from './handling-chart.ts';
import type { PageChoice } from './pages.ts';
import { barSeat } from './roll-scene.ts';
import { inertiaNote } from './roll-text.ts';

/** Wall time a frame may spend running the skidpad ahead, ms. */
const RUN_BUDGET_MS = 6;
/** Real seconds between two writes of the numbers while the scene plays. */
const WRITE_EVERY_S = 0.1;
/** How long the end of a run holds before it starts over, s of the run's time. */
const HOLD_S = 3;
/** A change of the panel waits this long for the next before the car is built and run again, ms. */
const REBUILD_AFTER_MS = 150;
/** The rear wheels' steer the slider reaches, as a share of the front's, either way. */
const REAR_STEER_MAX = 0.1;
const DEG = 180 / Math.PI;

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => (Number(v.toFixed(digits)) > 0 ? '+' : '') + fmt(v, digits);

const BAR_CHOICES = ['none', 'factory', 'thick'] as const;
const barLabel = (c: Exclude<BarChoice, number>): string => ({ none: t('Немає'), factory: t('Заводський'), thick: t('Товстий') })[c];
const TYRE_CHOICES: readonly TyreChoice[] = ['classic', 'street', 'semi', 'slick'];
const tyreLabel = (c: TyreChoice): string => ({ street: t('Дорожні'), semi: t('Напівсліки'), slick: t('Сліки'), classic: t('Класичні вузькі') })[c];
type Camera = 'behind' | 'top';
const cameraLabel = (c: Camera): string => ({ behind: t('Позаду'), top: t('Зверху') })[c];

/** What the visitor changed; null keeps the car's own value. */
interface Edits {
  camber: [number | null, number | null];
  toe: [number | null, number | null];
  bars: [BarChoice, BarChoice];
  tyre: TyreChoice | null;
  rearSteer: number;
}

const factoryEdits = (): Edits => ({ camber: [null, null], toe: [null, null], bars: ['factory', 'factory'], tyre: null, rearSteer: 0 });

const slider = (id: string, label: string, min: number, max: number, step: number): string => `<label class="susp-ctl">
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
      <section class="susp-dash-event">
        <button type="button" class="btn primary" id="susp-handling-go">${t('Поїхали')}</button>
        <button type="button" class="btn" id="susp-handling-pause" aria-pressed="false">${t('Пауза')}</button>
        <p class="susp-dash-what" id="susp-handling-what"></p>
      </section>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend" id="susp-handling-legend"></div>
        <canvas id="susp-handling-chart" role="img" aria-label="${t('Кут повороту передніх коліс залежно від бокового прискорення на скідпеді')}"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-handling-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-handling-live" aria-live="polite"></p>
    </footer>`;

/** The scene's part of the panel. */
export const handlingPanelHtml = (): string => `<section class="susp-handling-controls susp-only-handling">
      <h3>${t('Поворот на швидкості')}</h3>
      <p class="susp-caption" id="susp-handling-car"></p>
      <p class="susp-caption" id="susp-handling-result"></p>
      <dl class="susp-numbers susp-handling-numbers-phone" id="susp-handling-numbers-phone"></dl>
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
      <div class="susp-handling-article">
        <h3>${t('Скідпед')}</h3>
        <p>${t('Авто їде по колу діаметром 300 футів (91 м), як у тестах Car and Driver, а швидкість повільно росте. Шині, яка не ковзала б, вистачило б сталого кута керма: колесо дивилося б уздовж кола, і цей кут дорівнює базі, поділеній на радіус (риска на графіку). Справжня шина тягне вбік лише тоді, коли трохи ковзає під кутом до свого напрямку, тож що більше бокове прискорення, то більший кут кожна вісь просить.')}</p>
        <p>${t('Коли передні шини просять більшого кута, ніж задні, водієві доводиться докручувати кермо: це недостатня поворотність. Нахил лінії, у градусах на g, — градієнт недостатньої поворотності; його рахують на 0,1–0,4 g, де шина ще майже лінійна. Кінець лінії — межа: передні шини здаються, і авто виїжджає з кола, або здаються задні, і його розвертає.')}</p>
        <p>${t('Модель: кузов на чотирьох колесах, рух площиною й обертання коліс, шина Magic Formula, водій тримає швидкість і коло. Привід — проста заглушка: однаковий момент на ведучі колеса, як у відкритого диференціала. Податливість сайлентблоків ілюстративна: кожне переднє колесо повертає з повороту на {deg}° на кілоньютон бічної сили, ззаду — ні.', { deg: fmt(((COMPLIANCE_ILLUSTRATIVE.steerPerN[0] * 1000) * DEG), 2) })}</p>
        <p class="susp-note">${t('Дорожня шина має μ 1,0, а його взято зі скідпедів цілих авто, де перенесення ваги вже враховане. Модель на чотирьох колесах рахує це перенесення ще раз, тож її межа приблизно на десяту нижча за тести журналів. Порівнюй авто й налаштування між собою, а не з журналом.')}</p>
      </div>
    </section>`;

/** What the section lends the scene. */
export interface HandlingHost {
  viewMode(): ViewMode;
  /** The handling model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: HandlingModel, keepCamera: boolean): void;
  camera(view: Camera): void;
  timeFactor(): number;
  frozen(): boolean;
  clock(seconds: number | null): void;
}

/** One car with its edits, run on the skidpad. */
interface Built {
  key: string;
  design: ChassisDesign;
  chassis: Chassis;
  run: SkidpadRun;
  result: SkidpadResult;
}

export class HandlingScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: HandlingHost;
  private readonly chart: HandlingChart;
  private choice: PageChoice | null = null;
  private edits: Edits = factoryEdits();
  private built: Built | null = null;
  private factory: Built | null = null;
  private model: HandlingModel | null = null;
  private modelKey = '';
  private steering: { sign: number; ratePerM: number } | null = null;
  private readonly cache = new Map<string, Built>();
  private readonly sample = newSkidpadSample();
  private readonly drawn = newHandlingFrame(this.sample.roll);
  private dirty = true;
  /** The chart shows another car than the one built: a car found in the cache has run already, so nothing grows. */
  private chartStale = true;
  /** When the panel last changed, ms (performance.now): the rebuild waits REBUILD_AFTER_MS for the next change. */
  private editedAt = -Infinity;
  private active = false;
  private paused = false;
  private tau = 0;
  private writeAge = Infinity;
  private camera: Camera = 'behind';
  private shownEnd: SkidpadEnd = 'running';

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: HandlingHost) {
    this.$ = $;
    this.host = host;
    this.chart = new HandlingChart($<HTMLCanvasElement>('susp-handling-chart'));
    const edit = (change: (e: Edits) => void): void => {
      change(this.edits);
      this.dirty = true;
      this.editedAt = performance.now();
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
  }

  /** The page and car shown; the scene builds it when it is next shown. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.edits = factoryEdits();
    this.dirty = true;
    this.editedAt = -Infinity;
  }

  enter(): void {
    this.active = true;
    this.dirty = true;
    this.modelKey = '';
    this.editedAt = -Infinity;
    this.apply();
  }

  leave(): void {
    this.active = false;
    this.model = null;
    this.modelKey = '';
    this.host.clock(null);
  }

  get current(): HandlingModel | null {
    return this.model;
  }

  /** For checks in the browser console. */
  get debug(): { built: Built | null; tau: number; edits: Edits; paused: boolean } {
    return { built: this.built, tau: this.tau, edits: this.edits, paused: this.paused };
  }

  /** Drives the skidpad again from its start. */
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

  /** The design a choice and its edits give, and the car's id. */
  private designOf(edits: Edits): { design: ChassisDesign; carId: string | null } {
    const shown = this.shownCar();
    const carId = shown.car ? shown.car.link.car : null;
    let design = withBars(shown.design, edits.bars[0], edits.bars[1]);
    for (const [i, end] of [[0, 'F'], [1, 'R']] as const) {
      const patch: { camberDeg?: number; toeDeg?: number } = {};
      const camber = edits.camber[i];
      const toe = edits.toe[i];
      if (camber !== null) patch.camberDeg = this.clamp(design, end, 'camberDeg', camber);
      if (toe !== null) patch.toeDeg = this.clamp(design, end, 'toeDeg', toe);
      if (Object.keys(patch).length) design = withAxle(design, end, patch);
    }
    if (edits.tyre !== null) design = { ...design, tyre: edits.tyre };
    return { design, carId };
  }

  /** The car on the circle: the chosen one, or the page's typical car with its own corner (the page's base design,
   *  where it has one) when there is no car or the 3D cannot draw it. */
  private shownCar(): ReturnType<typeof sceneCarOf> {
    const choice = this.choice ?? { page: SUSPENSION_PAGES[0]!, car: null };
    return sceneCarOf(choice.page, choice.car, choice.page.base.design?.() ?? rollBaseDesign(choice.page));
  }

  private clamp(design: ChassisDesign, end: AxleEnd, key: 'camberDeg' | 'toeDeg', v: number): number {
    const r = axleRange(design, end, key);
    return Math.min(r.max, Math.max(r.min, v));
  }

  /** Builds (or finds) the car of a design and starts its skidpad. */
  private build(design: ChassisDesign, carId: string | null, rearSteer: number): Built {
    const key = JSON.stringify([carId, design, rearSteer]);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const chassis = rollChassis(rollSpec(design, carId));
    const run = new SkidpadRun(chassis, { car: { rearSteerShare: rearSteer } });
    const built: Built = { key, design, chassis, run, result: run.result() };
    if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, built);
    return built;
  }

  /** Rebuilds what the choice or the panel changed. */
  private apply(): void {
    this.dirty = false;
    const { design: base, carId } = this.designOf(factoryEdits());
    let built: Built;
    let design = base;
    try {
      design = this.designOf(this.edits).design;
      built = this.build(design, carId, this.edits.rearSteer);
    } catch {
      // A design the chassis cannot carry: the car as it was.
      this.edits = factoryEdits();
      design = base;
      built = this.build(base, carId, 0);
    }
    const changed = built.key !== this.built?.key;
    const factory = this.build(base, carId, 0);
    if (changed || factory !== this.factory) this.chartStale = true;
    this.built = built;
    this.factory = factory;
    if (changed) this.tau = 0;
    const modelKey = JSON.stringify([carId, this.choice?.page.id, design]);
    if (modelKey !== this.modelKey || !this.model) {
      const keep = !!this.model && this.modelKey !== '';
      this.modelKey = modelKey;
      this.model = this.newModel(design, carId, built.chassis);
      this.model.setView(this.host.viewMode());
      this.model.setRest(steadyRoll(built.chassis, 0) ?? newRollState());
      if (this.active) {
        this.host.showModel(this.model, keep);
        if (!keep) this.setCamera(this.camera);
      }
    }
    this.writeControls(design);
    this.writeLegend();
    this.$('susp-handling-car').textContent = this.carLine(built);
    this.writeAge = Infinity;
  }

  private newModel(design: ChassisDesign, carId: string | null, chassis: Chassis): HandlingModel {
    const corner = (end: 'F' | 'R'): ResolvedCorner => {
      const c = designCorner(design, end);
      return resolveCorner(c, factorySetup(c));
    };
    const front = corner('F');
    const rear = corner('R');
    let shell: CarChassis | null = null;
    if (carId && Object.hasOwn(CHASSIS_CARS, carId) && Object.hasOwn(CARS, carId)) {
      shell = carChassis(CARS[carId]!, CHASSIS_CARS[carId]!, DRIVE_CARS[carId]?.driveline.diffOutputs ?? {});
    }
    // The rack that gives the driver's road-wheel angle, on centre.
    this.steering = null;
    try {
      const s = new CornerSteering(front.axle.spec);
      this.steering = { sign: s.sign, ratePerM: s.ratePerM };
    } catch {
      // No rack on this axle: the wheels are drawn straight.
    }
    const bar = (end: AxleEnd): boolean => axleOf(design, end).barMm > 0;
    return new HandlingModel({
      roll: {
        chassis,
        axles: [
          { which: 'front', corner: front, antiRollBar: bar('F') && barSeat(front) },
          { which: 'rear', corner: rear, antiRollBar: bar('R') && barSeat(rear) },
        ],
        shell,
      },
      circle: { x: 0, y: SKIDPAD_RADIUS_M, radiusM: SKIDPAD_RADIUS_M },
    });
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
    this.$('susp-handling-rear-value').textContent = `${signed(this.edits.rearSteer * 100, 0)} %`;
    setSegment(this.$('susp-handling-camera'), this.camera);
  }

  private carLine(b: Built): string {
    const choice = this.choice;
    const shown = this.shownCar();
    const left = shown.substituted
      ? `${t('{car} має міст або балку, яких ця сцена ще не малює, тож коло їде типове авто цієї сторінки.', { car: shown.substituted.link.name })} `
      : '';
    const page = choice?.page;
    const who = shown.car
      ? t('{car}: маса, розподіл ваги й колії з даних авто, пружини й стабілізатори типові.', { car: shown.car.link.name })
      : page?.base.design
        ? t('Типове авто цієї сторінки з її підвіскою (оцінка): {mass} кг, {share} % ваги спереду, центр мас на {cg} м.', {
            mass: fmt(b.design.massKg, 0),
            share: fmt(b.design.frontShare * 100, 0),
            cg: fmt((b.design.cgHeightMm ?? 0) / 1000, 2),
          })
        : choice?.page.id === 'macpherson'
        ? t('Типовий хот-хетч (оцінка): 1250 кг, 62 % ваги спереду, центр мас на 0,55 м, спереду ця стійка JTEKT. Ззаду поки типова багаторичажна без стабілізатора; скручувана балка прийде в цю сцену зі своєю сторінкою.')
        : t('Типове задньопривідне авто (оцінка): 1400 кг, 52 % ваги спереду, подвійні важелі спереду й багаторичажна ззаду.');
    return `${left}${who} ${inertiaNote(inertiaSource(b.chassis.spec))}`;
  }

  private writeLegend(): void {
    const changed = this.built && this.factory && this.built.key !== this.factory.key;
    this.$('susp-handling-legend').innerHTML =
      `<span style="--c: ${HANDLING_COLORS.run}">${changed ? t('з твоїми змінами') : t('це авто')}</span>` +
      (changed ? `<span class="faint" style="--c: ${HANDLING_COLORS.factory}">${t('з заводу')}</span>` : '') +
      `<span class="faint" style="--c: ${HANDLING_COLORS.base}">${t('без ковзання шин, L/R')}</span>`;
  }

  /** The chart's series of a built car, as far as it has been run. */
  private series(b: Built): SteerSeries {
    const r = b.result;
    return {
      ay: b.run.trace.ay,
      steer: b.run.trace.steer,
      from: Math.round(SKIDPAD_SETTLE_S / SAMPLE_EVERY_S),
      n: b.run.trace.n,
      base: b.chassis.wheelbaseM / SKIDPAD_RADIUS_M,
      intercept: r.linear ? r.intercept : Number.NaN,
      gradient: r.linear ? r.gradient : Number.NaN,
      limit: b.run.done ? r.limitAy : Number.NaN,
      limitAt: b.run.done ? Math.round(r.limitT / SAMPLE_EVERY_S) : b.run.trace.n,
    };
  }

  /** Runs the shown car (then the factory one) further within the frame's budget. */
  private advanceRuns(): boolean {
    const b = this.built;
    if (!b) return false;
    const until = performance.now() + RUN_BUDGET_MS;
    let grew = false;
    for (const x of [b, this.factory]) {
      if (!x || x.run.done) continue;
      x.run.advance(Math.max(0.5, until - performance.now()));
      x.result = x.run.result();
      grew = true;
      if (performance.now() >= until) break;
    }
    return grew;
  }

  frame(dt: number): void {
    if (this.dirty && performance.now() - this.editedAt >= REBUILD_AFTER_MS) this.apply();
    const b = this.built;
    if (!b || !this.model) return;
    const grew = this.advanceRuns();
    if (grew || this.chartStale) {
      this.chartStale = false;
      this.chart.set(this.series(b), this.factory && b.key !== this.factory.key ? this.series(this.factory) : null);
    }
    const frozen = this.host.frozen();
    if (!this.paused && !frozen) this.tau += dt * this.host.timeFactor();
    // Played no further than computed; past the end the last moment holds, then the run starts over.
    const seconds = b.run.seconds;
    if (b.run.done && this.tau > seconds + HOLD_S) this.tau = 0;
    else if (!b.run.done) this.tau = Math.min(this.tau, seconds);
    const s = sampleSkidpad(b.run.trace, this.tau, this.sample);
    const f = this.drawn;
    f.x = s.x;
    f.y = s.y;
    f.yaw = s.yaw;
    f.spin = s.spin;
    f.rack = this.steering ? (this.steering.sign * s.steer) / this.steering.ratePerM : 0;
    this.model.update(f);
    this.chart.draw(Math.min(this.tau, seconds) / SAMPLE_EVERY_S);
    this.host.clock(Math.round(Math.min(this.tau, seconds) * 100) / 100);
    this.writeAge += dt;
    if (this.writeAge >= WRITE_EVERY_S) {
      this.writeAge = 0;
      this.write();
    }
  }

  /** The numbers, the line in the dash and the result caption, for the moment shown. */
  private write(): void {
    const b = this.built;
    if (!b) return;
    const s = this.sample;
    const r = b.result;
    const atEnd = b.run.done && this.tau >= b.run.seconds;
    const gradient = r.linear && Number.isFinite(r.gradient) ? t('{value}°/g', { value: fmt(r.gradient * DEG, 1) }) : '—';
    const limit = b.run.done ? t('{value} g', { value: fmt(r.limitAy / G, 2) }) : '—';
    const rows: Array<[string, string, string]> = [
      ['speed', t('Швидкість'), t('{value} км/год', { value: fmt(s.u * 3.6, 0) })],
      ['ay', t('Бокове прискорення'), t('{value} g', { value: fmt(s.roll.ay / G, 2) })],
      ['steer', t('Кут передніх коліс'), `${fmt(s.steer * DEG, 1)}°`],
      ['slip', t('Відведення, перед / зад'), `${fmt((-(s.alpha[0]! + s.alpha[1]!) / 2) * DEG, 1)}° / ${fmt((-(s.alpha[2]! + s.alpha[3]!) / 2) * DEG, 1)}°`],
      ['roll', t('Крен'), `${fmt(s.roll.roll * DEG, 1)}°`],
      ['gradient', t('Недостатня поворотність'), gradient],
      ['limit', t('Межа'), limit],
    ];
    const html = rows.map(([id, label, value]) => `<div class="susp-number" data-row="${id}"><dt>${label}</dt><dd>${value}</dd></div>`).join('');
    this.$('susp-handling-numbers').innerHTML = html;
    this.$('susp-handling-numbers-phone').innerHTML = html;
    this.$('susp-handling-what').textContent = atEnd
      ? this.endLine(r.end)
      : t('Скідпед: коло 91 м, ліворуч; швидкість росте, доки шини тримають.');
    this.$('susp-handling-result').textContent = this.resultLine();
    if (atEnd && r.end !== this.shownEnd) this.$('susp-handling-live').textContent = this.endLine(r.end);
    this.shownEnd = atEnd ? r.end : 'running';
  }

  private endLine(end: SkidpadEnd): string {
    return {
      running: '',
      wide: t('Передні шини здалися першими: авто виїхало з кола (недостатня поворотність).'),
      spin: t('Задні шини здалися першими: авто розвернуло (надмірна поворотність).'),
      rollover: t('Авто перекинулося, перш ніж шини здалися.'),
      end: t('Шини втримали коло до кінця розгону.'),
    }[end];
  }

  /** The car's gradient and limit, and the factory car's beside them once the car was changed. */
  private resultLine(): string {
    const b = this.built;
    const f = this.factory;
    if (!b || !b.run.done) return t('Рахую скідпед…');
    const line = (x: Built): string =>
      t('{gradient}°/g, межа {limit} g', { gradient: fmt(x.result.gradient * DEG, 1), limit: fmt(x.result.limitAy / G, 2) });
    if (!f || f.key === b.key) return t('Недостатня поворотність {value}.', { value: line(b) });
    if (!f.run.done) return t('Недостатня поворотність {value}.', { value: line(b) });
    return t('Недостатня поворотність {value}; з заводу {factory}.', { value: line(b), factory: line(f) });
  }

  resize(): void {
    this.chart.resize();
  }
}
