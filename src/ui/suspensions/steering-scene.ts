// The steering scene (stage P13; suspensions plan, the scenes, steps 1–8): the front axle of the page's car with
// what steers it, turned by a steering-wheel slider. The plan view shows each front wheel's turn centre and circle,
// the chart the Ackermann curve beside the ideal, the torque at the steering wheel with and without assist, or a steered
// axle's bump steer over its heave. The panel changes the gear's ratio (the overall ratio then comes out of the
// mechanism), the assist, on the MacPherson page the knuckle (with the comparison of kingpin offsets at the hub), the
// scrub radius where the layout has it, and on a steered axle the box and the drag link's angle; a split-μ stop shows
// which way the steering pulls. The numbers come from steering-rig.ts on the designer's ChassisSpec of the car.
//
// The section owns the stage; this module owns the steering model while its scene is shown and tells the section when
// the model on the stage changes, as the solid axle's rig does.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { solidWheel } from '../../scene/suspension/solid-rig-model.ts';
import { SteeringModel } from '../../scene/suspension/steering-model.ts';
import { Degrees, Metres, RAD_PER_DEG } from '../../shared/units.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { factorySetup, resolveCorner } from '../../suspension/setup.ts';
import type { ChassisSpec } from '../../suspension/spec.ts';
import { AXLE_STEER_HEAVE_M, STEER_LEVEL_G } from '../../suspension/evaluate-steering.ts';
import { STEERING_ASSISTS, type SteeringAssist } from '../../suspension/steering.ts';
import { ASSIST_THRESHOLD_NM } from '../../suspension/steering-forces.ts';
import { RIG_HEAVE_M, splitMuPull, splitMuWith, SteeringRig, TORQUE_MAX_G } from '../../suspension/steering-rig.ts';
import { axleOf, BOX_GEARS, KNUCKLES, type ChassisDesign } from '../../suspension-designer/design.ts';
import { editChassis } from '../../suspension-designer/edit.ts';
import { specCorner } from '../../suspension-designer/page-cars.ts';
import { publishedSteering } from '../../suspension-designer/car-steering.ts';
import { knuckleRows, steeringCar, type KnuckleRow, type SteeringCar } from '../../suspension-designer/steering-cars.ts';
import { chassisToSpec } from '../../suspension-designer/to-spec.ts';
import type { PageChoice } from './pages.ts';
import { LineChart, PlanView, WHEEL_COLORS, type ChartSpec } from './steering-charts.ts';
import './steering-scene.css';
import { oneOf } from '../../shared/parse.ts';

export { STEERING_PARTS } from '../../scene/suspension/steering-parts.ts';

/** The panel's reach, as the designer's (constraints.ts): rack travel per turn, mm; box ratio; variable gain; drag link,
 *  degrees; scrub radius, mm. */
export const STEER_RACK_MM: readonly [number, number] = [30, 120];
export const STEER_BOX_RATIO: readonly [number, number] = [10, 26];
export const STEER_VARIABLE: readonly [number, number] = [0.6, 1.8];
export const STEER_DRAG_DEG: readonly [number, number] = [-25, 25];
export const STEER_SCRUB_MM: readonly [number, number] = [-40, 80];
/** The assists a box can have: a pump, or a motor on its shaft (no pinion and no rack to put one on). */
const BOX_ASSISTS: readonly SteeringAssist[] = ['none', 'hydraulic', 'electro-hydraulic', 'electric-column'];

export type SteeringChart = 'ackermann' | 'torque' | 'heave';

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};
const deg = (rad: number, digits = 1): string => `${signed(rad / RAD_PER_DEG, digits)}°`;
const nm = (v: number, digits = 1): string => t('{value} Н·м', { value: fmt(v, digits) });

export const assistLabel = (a: SteeringAssist): string =>
  ({
    none: t('Немає'),
    hydraulic: t('Гідравлічний'),
    'electro-hydraulic': t('Електрогідравлічний'),
    'electric-column': t('Електричний на колонці'),
    'electric-pinion': t('Електричний на шестерні'),
    'electric-rack': t('Електричний на рейці'),
    'by-wire': t('Кермо по дроту'),
  })[a];

const gearLabel = (g: ChassisDesign['steeringGearF']): string =>
  ({ rack: t('Рейка'), 'worm-roller': t('Черв’як-ролик'), 'recirculating-ball': t('Кульова гайка') })[g];

const knuckleLabel = (k: KnuckleRow['kind']): string =>
  ({ plain: t('Звичайний'), 'dual-axis': t('На двох осях'), revoknuckle: 'RevoKnuckle', 'double-wishbone': t('Подвійні важелі') })[k];

/** The scene's sliders under the stage. */
export const steeringToolsHtml = (): string => `<label class="tool susp-steer-tool susp-only-steering" for="susp-steer-theta">
      <span class="tool-label">${t('Кермо')}: <output id="susp-steer-theta-value" for="susp-steer-theta"></output></span>
      <input type="range" id="susp-steer-theta" min="-450" max="450" step="1" value="0" />
    </label>
    <label class="tool susp-steer-tool susp-only-steering" id="susp-steer-heave-tool" for="susp-steer-heave">
      <span class="tool-label">${t('Хід моста')}: <output id="susp-steer-heave-value" for="susp-steer-heave"></output></span>
      <input type="range" id="susp-steer-heave" min="${-RIG_HEAVE_M * 1000}" max="${RIG_HEAVE_M * 1000}" step="5" value="0" />
    </label>`;

/** The scene's dash: the plan, the chart and the numbers. */
export const steeringDashHtml = (): string => `<footer class="susp-dash susp-steer-dash" id="susp-steer-dash" hidden>
      <section class="susp-dash-chart susp-steer-plan">
        <canvas id="susp-steer-plan" role="img" aria-label="${t('Авто згори: кути передніх коліс, лінії їхніх осей до лінії заднього моста, спільний центр повороту й кола, якими котяться колеса')}"></canvas>
      </section>
      <section class="susp-dash-chart">
        <div class="segmented susp-steer-chart" role="group" aria-label="${t('Графік')}" id="susp-steer-chart">
          <button type="button" data-v="ackermann" aria-pressed="true">${t('Аккерман')}</button>
          <button type="button" data-v="torque" aria-pressed="false">${t('Зусилля')}</button>
          <button type="button" data-v="heave" aria-pressed="false">${t('Підрулювання')}</button>
        </div>
        <div class="susp-strip-legend" id="susp-steer-legend"></div>
        <canvas id="susp-steer-curve" role="img" aria-label="${t('Графік керма')}"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-steer-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-steer-live" aria-live="polite"></p>
    </footer>`;

const slider = (id: string, label: string, min: number, max: number, step: number): string => `<label class="susp-ctl" id="${id}-ctl" for="${id}">
        <span class="susp-ctl-head"><span>${label}</span><output id="${id}-value" for="${id}"></output></span>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" />
      </label>`;

/** The scene's part of the panel. */
export const steeringPanelHtml = (): string => `<section class="susp-steer-controls susp-only-steering">
      <h3>${t('Кермо')}</h3>
      <p class="susp-caption" id="susp-steer-car"></p>
      <div class="susp-ctl" id="susp-steer-gear-ctl">
        <span class="susp-ctl-head"><span>${t('Рульовий механізм')}</span></span>
        <div class="segmented" role="group" aria-label="${t('Рульовий механізм')}" id="susp-steer-gear">
          ${BOX_GEARS.map((g) => `<button type="button" data-v="${g}" aria-pressed="false">${gearLabel(g)}</button>`).join('')}
        </div>
      </div>
      ${slider('susp-steer-rack', t('Хід рейки за оберт керма'), STEER_RACK_MM[0], STEER_RACK_MM[1], 1)}
      ${slider('susp-steer-box', t('Передатне число механізму'), STEER_BOX_RATIO[0], STEER_BOX_RATIO[1], 0.5)}
      ${slider('susp-steer-variable', t('Змінне передатне число'), STEER_VARIABLE[0], STEER_VARIABLE[1], 0.05)}
      <p class="susp-note" id="susp-steer-ratio-note"></p>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Підсилювач')}</span></span>
        <div class="segmented susp-steer-assist" role="group" aria-label="${t('Підсилювач')}" id="susp-steer-assist">
          ${STEERING_ASSISTS.map((a) => `<button type="button" data-v="${a}" aria-pressed="false">${assistLabel(a)}</button>`).join('')}
        </div>
      </div>
      <div class="susp-ctl" id="susp-steer-knuckle-ctl">
        <span class="susp-ctl-head"><span>${t('Кулак стійки')}</span></span>
        <div class="segmented" role="group" aria-label="${t('Кулак стійки')}" id="susp-steer-knuckle">
          ${KNUCKLES.map((k) => `<button type="button" data-v="${k}" aria-pressed="false">${knuckleLabel(k)}</button>`).join('')}
        </div>
      </div>
      <div class="susp-steer-knuckles" id="susp-steer-knuckles"></div>
      ${slider('susp-steer-drag', t('Нахил поздовжньої тяги'), STEER_DRAG_DEG[0], STEER_DRAG_DEG[1], 1)}
      <p class="susp-note" id="susp-steer-drag-note"></p>
      <h3>${t('Гальмування на різному покритті')}</h3>
      <button type="button" class="btn" id="susp-steer-split" aria-pressed="false">${t('Ліві колеса на льоду: гальмувати')}</button>
      ${slider('susp-steer-scrub', t('Плече обкатки'), STEER_SCRUB_MM[0], STEER_SCRUB_MM[1], 1)}
      <p class="susp-caption" id="susp-steer-split-caption"></p>
      <button type="button" class="btn" id="susp-steer-reset"></button>
      <dl class="susp-numbers susp-steer-numbers-phone" id="susp-steer-numbers-phone"></dl>
      <p><a href="#" id="susp-steer-designer">${t('Відкрити в конструкторі')}</a></p>
    </section>`;

/** The scene's article, in the panel's tab about the suspension. */
export const steeringAboutHtml = (): string => `<section class="susp-only-steering">${steeringArticleHtml()}</section>`;

/** What the scene says about steering in general: gears, assists, their history. */
export const steeringArticleHtml = (): string => `<article class="susp-steer-article">
      <h3>${t('Як колеса слухаються керма')}</h3>
      <p>${t('Внутрішнє колесо на повороті йде меншим колом, тож має повернутися на більший кут. Якщо кожне колесо котиться без бокового ковзання, лінії їхніх осей сходяться в одній точці на лінії заднього моста: це і є умова Аккермана. Рульові важелі, нахилені до середини заднього моста, дають її приблизно, а частку Аккермана сцена міряє на упорі.')}</p>
      <p>${t('Коли лінії осей не сходяться, авто котиться навколо спільного центра між ними, а обидві шини трохи ковзають убік. Тому діаметр розвороту залежить від обох коліс: якщо внутрішнє повернуте менше, ніж треба, коло стає більшим. Модель міряє його по середині зовнішньої передньої шини, а коло «від бордюру до бордюру» на ширину шини більше.')}</p>
      <p>${t('Вісь повороту колеса нахилена назад (кастер) і до середини авто. Тому на повороті зовнішнє колесо нахиляється верхом усередину, а ніс авто трохи піднімається: вага прагне його опустити й повертає кермо до центра.')}</p>
      <p>${t('На кермо тиснуть бічна сила на плечі механічного виносу (кастер виносить вісь уперед плями контакту) і стабілізуючий момент шини, який зручно описати пневматичним виносом: точка прикладання сили в плямі зміщена назад. Біля межі зчеплення пневматичний винос зникає, і кермо легшає.')}</p>
      <h3>${t('Механізми')}</h3>
      <p>${t('Рейка з шестернею проста й точна, тому стоїть майже в усіх легкових авто. Кульова гайка й черв’як-ролик повертають сошку; на незалежній підвісці від неї йде середня тяга до маятникового важеля з другого боку, а на керованому мосту — поздовжня тяга до кулака. Передатне число сцена не задає, а виводить з механізму: множить хід рейки чи кут сошки за оберт керма на кут повороту колеса, що припадає на одиницю ходу тяги.')}</p>
      <h3>${t('Підсилювачі')}</h3>
      <p>${t('Гідравлічний підсилювач качає оливу насосом від двигуна, золотник на валу відкривається під зусиллям водія, а циліндр на рейці штовхає її. Електрогідравлічний має той самий циліндр, але насос з електродвигуном. Електричний ставлять на колонку, на шестерню або на саму рейку: що ближче до коліс, то більшу силу він може дати. Кермо по дроту не має вала до механізму: рейку рухає електродвигун, а відчуття на кермі створює інший.')}</p>
      <p>${t('Крива підсилення в сцені ілюстративна: закони керування виробників не опубліковано. Перший серійний гідропідсилювач серед легкових авто мав Chrysler Imperial 1951 року, перший електропідсилювач — Suzuki Cervo 1988 року. Змінне передатне число з електроприводом першою мала Honda S2000 Type V 2000 року, активне кермо BMW з’явилося 2003 року на 5-й серії, а кермо по дроту без механічного зв’язку має Lexus RZ 450e.')}</p>
      <p class="susp-note">${t('Історію взято з Вікіпедії («Power steering»); з першоджерелами виробників її не звірено.')}</p>
    </article>`;

/** What the section lends the scene. */
export interface SteeringHost {
  viewMode(): ViewMode;
  /** The model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: SteeringModel, keepCamera: boolean): void;
  openDesigner(design: ChassisDesign): void;
}

interface Built {
  key: string;
  design: ChassisDesign;
  spec: ChassisSpec;
  rig: SteeringRig;
}

/** The parts of a design the visitor changes here. */
type Patch = Partial<Pick<ChassisDesign, 'rackMmPerRevF' | 'boxRatioF' | 'variableRatioF' | 'assistF' | 'knuckleF' | 'dragLinkDegF' | 'scrubMmF' | 'steeringGearF'>>;

export class SteeringScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: SteeringHost;
  private readonly plan: PlanView;
  private readonly chart: LineChart;
  private choice: PageChoice | null = null;
  private car: SteeringCar | null = null;
  private patch: Patch = {};
  private theta = 0;
  private heaveM = 0;
  private split = false;
  private chartId: SteeringChart = 'ackermann';
  private built: Built | null = null;
  private knuckles: { design: ChassisDesign; rows: KnuckleRow[] | null } | null = null;
  private model: SteeringModel | null = null;
  private modelKey = '';
  private modelChoice: PageChoice | null = null;
  private chartKey = '';
  private dirty = true;
  private active = false;
  private shownLive = '';

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: SteeringHost) {
    this.$ = $;
    this.host = host;
    this.plan = new PlanView($<HTMLCanvasElement>('susp-steer-plan'));
    this.chart = new LineChart($<HTMLCanvasElement>('susp-steer-curve'));
    $<HTMLInputElement>('susp-steer-theta').addEventListener('input', (e) => this.setTheta(Number((e.target as HTMLInputElement).value) * RAD_PER_DEG));
    $<HTMLInputElement>('susp-steer-heave').addEventListener('input', (e) => this.setHeave(Number((e.target as HTMLInputElement).value) / 1000));
    const num = (id: string, key: keyof Patch): void =>
      $<HTMLInputElement>(id).addEventListener('input', (e) => this.edit({ [key]: Number((e.target as HTMLInputElement).value) } as Patch));
    num('susp-steer-rack', 'rackMmPerRevF');
    num('susp-steer-box', 'boxRatioF');
    num('susp-steer-variable', 'variableRatioF');
    num('susp-steer-drag', 'dragLinkDegF');
    num('susp-steer-scrub', 'scrubMmF');
    onSegment($('susp-steer-gear'), (v) => this.edit({ steeringGearF: v as ChassisDesign['steeringGearF'] }));
    onSegment($('susp-steer-assist'), (v) => this.edit({ assistF: v as SteeringAssist }));
    onSegment($('susp-steer-knuckle'), (v) => this.edit({ knuckleF: v as ChassisDesign['knuckleF'] }));
    onSegment($('susp-steer-chart'), (v) => this.setChart(v as SteeringChart));
    $('susp-steer-split').addEventListener('click', () => this.setSplit(!this.split));
    $('susp-steer-reset').addEventListener('click', () => {
      this.patch = {};
      this.dirty = true;
    });
    $('susp-steer-designer').addEventListener('click', (e) => {
      e.preventDefault();
      if (this.built) this.host.openDesigner(this.built.design);
    });
  }

  /** Whether a page's car has a steering scene (steering-cars.ts). */
  static offered(choice: PageChoice): boolean {
    return steeringCar(choice.page, choice.car) !== null;
  }

  /** The page and car shown; a new one starts from its own steering, straight ahead. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.car = steeringCar(choice.page, choice.car);
    this.patch = {};
    this.theta = 0;
    this.heaveM = 0;
    this.split = false;
    this.knuckles = null;
    if (this.chartId === 'heave') this.chartId = 'ackermann';
    this.dirty = true;
  }

  /** Whether the page shown has the scene. */
  get available(): boolean {
    return this.car !== null;
  }

  enter(): void {
    this.active = true;
    this.modelKey = '';
    this.dirty = true;
    this.apply();
  }

  leave(): void {
    this.active = false;
    this.model = null;
    this.modelKey = '';
  }

  get current(): SteeringModel | null {
    return this.model;
  }

  /** For checks in the browser and the tests. */
  get debug(): { theta: number; heaveM: number; split: boolean; design: ChassisDesign | null; rig: SteeringRig | null } {
    return { theta: this.theta, heaveM: this.heaveM, split: this.split, design: this.built?.design ?? null, rig: this.built?.rig ?? null };
  }

  setTheta(rad: number): void {
    this.theta = rad;
    this.dirty = true;
  }

  setHeave(m: number): void {
    this.heaveM = Math.max(-RIG_HEAVE_M, Math.min(RIG_HEAVE_M, m));
    this.dirty = true;
  }

  setSplit(on: boolean): void {
    this.split = on;
    this.dirty = true;
  }

  setChart(id: SteeringChart): void {
    this.chartId = id;
    this.chartKey = '';
    this.dirty = true;
  }

  edit(patch: Patch): void {
    this.patch = { ...this.patch, ...patch };
    this.dirty = true;
  }

  private apply(): void {
    this.dirty = false;
    const car = this.car;
    if (!car || !this.choice) return;
    let design = Object.keys(this.patch).length ? editChassis(car.design, this.patch) : car.design;
    const key = JSON.stringify(design);
    if (!this.built || this.built.key !== key) {
      let spec: ChassisSpec;
      let rig: SteeringRig;
      try {
        spec = chassisToSpec(design);
        rig = new SteeringRig(spec);
      } catch {
        // A change the linkage cannot take: the last that worked stays.
        if (!this.built) return;
        this.patch = this.patchOf(this.built.design);
        design = this.built.design;
        spec = this.built.spec;
        rig = this.built.rig;
      }
      this.built = { key: JSON.stringify(design), design, spec, rig };
      this.chartKey = '';
    }
    const b = this.built;
    const rig = b.rig;
    this.theta = rig.clamp(this.theta);
    if (!rig.beam) this.heaveM = 0;
    // The model: rebuilt when the axle's geometry, the gear or the assist changed.
    const front = b.spec.front.axle;
    const mkey = JSON.stringify([front.wheelCentre, front.linkage, front.spinAxis, b.spec.steering?.beam ?? null, b.spec.steering?.gear.kind, b.spec.steering?.assist]);
    if (mkey !== this.modelKey || !this.model) {
      const keep = !!this.model && this.modelChoice === this.choice;
      if (this.model && !this.active) this.model.dispose();
      this.modelKey = mkey;
      this.modelChoice = this.choice;
      const corner = rig.beam ? null : specCorner(design, b.spec, 'F');
      this.model = new SteeringModel({
        rig,
        corner: corner ? resolveCorner(corner, factorySetup(corner)) : null,
        wheel: solidWheel(axleOf(design, 'F')),
        assist: b.spec.steering!.assist,
        gear: b.spec.steering!.gear.kind,
      });
      this.model.setView(this.host.viewMode());
      if (this.active) this.host.showModel(this.model, keep);
    }
    this.model.update({ theta: this.theta, heaveM: this.heaveM });
    this.write();
  }

  /** The patch that turns the car's design into `d`, over the fields the scene changes. */
  private patchOf(d: ChassisDesign): Patch {
    const out: Patch = {};
    const base = this.car!.design;
    for (const k of Object.keys(this.patch) as Array<keyof Patch>) if (d[k] !== base[k]) (out as Record<string, unknown>)[k] = d[k];
    return out;
  }

  /** The knuckle comparison of the MacPherson page, for the design shown (kept while only the steering wheel moves). */
  private knuckleRowsOf(design: ChassisDesign): KnuckleRow[] | null {
    if (this.choice?.page.id !== 'macpherson') return null;
    // The comparison changes with the car and its knuckle's own offset, not with the gear or the assist.
    const own = editChassis(design, { assistF: 'none', rackMmPerRevF: this.car!.design.rackMmPerRevF, variableRatioF: this.car!.design.variableRatioF });
    if (!this.knuckles || JSON.stringify(this.knuckles.design) !== JSON.stringify(own)) this.knuckles = { design: own, rows: knuckleRows(own) };
    return this.knuckles.rows;
  }

  private write(): void {
    const b = this.built!;
    const { rig, design, spec } = b;
    const perf = rig.perf;
    const $ = this.$;
    const a = axleOf(design, 'F');
    const beam = !!rig.beam;
    const choice = this.choice!;
    // Sliders under the stage.
    const lockDeg = Math.floor(rig.thetaLock / RAD_PER_DEG);
    const thetaInput = $<HTMLInputElement>('susp-steer-theta');
    thetaInput.min = String(-lockDeg);
    thetaInput.max = String(lockDeg);
    if (document.activeElement !== thetaInput) thetaInput.value = String(Math.round(this.theta / RAD_PER_DEG));
    $('susp-steer-theta-value').textContent = `${signed(this.theta / RAD_PER_DEG, 0)}°`;
    $('susp-steer-heave-tool').hidden = !beam;
    $<HTMLInputElement>('susp-steer-heave').value = String(Math.round(this.heaveM * 1000));
    $('susp-steer-heave-value').textContent = t('{value} мм', { value: signed(this.heaveM * 1000, 0) });
    // The panel.
    const name = choice.car ? choice.car.link.name : t('типова геометрія');
    const what = beam ? t('Керований міст') : t('Незалежна передня підвіска');
    const notes: string[] = [];
    if (this.car!.frontStandIn) notes.push(t('Такої передньої підвіски, як у цього авто, конструктор не має: замість неї стоїть типова, і сцена показує кермо на ній.'));
    if (this.car!.leafSwapped) notes.push(t('Ресори моста тут замінено пружинами з важелями й тягою Панара: ресори разом із тягою Панара модель не розв’язує, а рульовий привід від цього не змінюється.'));
    const example = this.car!.example;
    if (example?.unverified.includes('gear')) notes.push(t('Жодне першоджерело не підтверджує, що механізм у цього авто саме такий; геометрія тяг і сошки типова.'));
    if (choice.car) {
      const { assistBasis: basis, gearSwapped, gearStated } = this.car!;
      const printed = choice.car.steering ? { ratio: choice.car.steering.ratio.toLocaleString(numberLocale), turns: fmt(choice.car.steering.turns, 1) } : null;
      if (gearSwapped && printed) notes.push(t('Справжнє кермо цього авто має черв’як з роликом, а обидві рульові тяги йдуть від його сошки, без середньої тяги й маятникового важеля. З типовою стійкою так не зробити, тож тут рейка. Її підібрано за цифрами з документів: передатне число керма {ratio} : 1 і {turns} оберта від упору до упору.', printed));
      else if (printed) notes.push(t('За документами, передатне число керма цього авто {ratio} : 1, а від упору до упору {turns} оберта. Довжин сошки, важелів і тяг там немає. Тут вони типові, підібрані під це передатне число, тож кількість обертів у моделі наближена.', printed));
      // An era sets only the assist: the gear of a car without its steering example is the designer's typical one.
      if (basis !== 'typical' && !example && !gearStated) notes.push(t('Механізм для цього авто не звірено: стоїть типовий.'));
      notes.push(
        basis === 'document'
          ? axleOf(this.car!.design, 'F').assist === 'none'
            ? t('За документами, підсилювача керма це авто не має.')
            : t('Підсилювач такий, як у документах на це авто.')
          : basis === 'before-power'
            ? t('Без підсилювача: серійних тоді ще не було.')
            : basis === 'before-electric'
              ? t('Підсилювач гідравлічний: електричних тоді ще не було, а чи стояв гідравлічний на цьому авто, не звірено.')
              : gearStated
                ? t('Який саме підсилювач у цього авто, не звірено: показано типовий.')
                : t('Механізм і підсилювач для цього авто не звірено: стоять типові.'),
        printed ? t('Кут повного повороту виведено з опублікованого діаметра розвороту.') : {
          ratio: t('Передатне число керма й діаметр розвороту цього авто опубліковані.'),
          turns: t('Оберти керма від упору до упору й діаметр розвороту цього авто опубліковані, а передатне число виходить із моделі.'),
          circle: t('Діаметр розвороту цього авто опубліковано, а передатне число типове.'),
          none: t('Передатне число й кут повного повороту теж типові, тож справжній діаметр розвороту може бути іншим.'),
        }[publishedSteering(design.car) ?? 'none'],
      );
    }
    $('susp-steer-car').textContent = `${[what, gearLabel(a.steeringGear), name].join(' · ')}.${notes.length ? ` ${notes.join(' ')}` : ''}`;
    const box = a.steeringGear !== 'rack';
    $('susp-steer-gear-ctl').hidden = !box;
    setSegment($('susp-steer-gear'), a.steeringGear);
    const setNum = (id: string, value: number, text: string, shown: boolean): void => {
      $(`${id}-ctl`).hidden = !shown;
      const el = $<HTMLInputElement>(id);
      if (document.activeElement !== el) el.value = String(value);
      $(`${id}-value`).textContent = text;
    };
    setNum('susp-steer-rack', a.rackMmPerRev, t('{value} мм', { value: fmt(a.rackMmPerRev, 0) }), !box);
    setNum('susp-steer-box', a.boxRatio, `${fmt(a.boxRatio, 1)} : 1`, box);
    setNum('susp-steer-variable', a.variableRatio, `×${fmt(a.variableRatio, 2)}`, true);
    $('susp-steer-ratio-note').textContent = t('Звідси передатне число керма {centre} : 1 у центрі й {lock} : 1 на упорі: механізм, помножений на важелі й тяги. Змінне передатне число робить механізм ближче до упору швидшим (значення понад 1) або повільнішим; форма його кривої — вибір моделі.', {
      centre: fmt(perf.ratioCentre, 1),
      lock: fmt(perf.ratioLock, 1),
    });
    // The assists a box can have; on a box shown with another, its own stays pressed.
    const assists = this.$('susp-steer-assist');
    assists.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => (btn.hidden = box && oneOf(BOX_ASSISTS, btn.dataset.v) === null));
    setSegment(assists, a.assist);
    const rows = this.knuckleRowsOf(design);
    $('susp-steer-knuckle-ctl').hidden = !rows;
    setSegment($('susp-steer-knuckle'), a.knuckle);
    $('susp-steer-knuckles').innerHTML = rows ? this.knucklesHtml(rows, a.knuckle) : '';
    setNum('susp-steer-drag', a.dragLinkDeg, `${signed(a.dragLinkDeg, 0)}°${Math.abs(a.dragLinkDeg) < 1e-9 ? ` · ${t('паралельна тязі Панара')}` : ''}`, beam);
    $('susp-steer-drag-note').hidden = !beam;
    $('susp-steer-drag-note').textContent = beam
      ? t('Поздовжня тяга йде від сошки на рамі до кулака, тяга Панара — від рами до моста. На ході моста кожен кінець описує дугу своєї тяги; у вигляді «Механізм» обидві дуги намальовано. Коли тяги паралельні й однакові, дуги збігаються й колеса не підрулюють; нахили поздовжню тягу, і різниця дуг поверне колеса без руху керма.')
      : '';
    // Split μ.
    const splitBtn = $('susp-steer-split');
    splitBtn.setAttribute('aria-pressed', String(this.split));
    splitBtn.textContent = this.split ? t('Відпустити гальма') : t('Ліві колеса на льоду: гальмувати');
    const scrubEditable = a.layout === 'double-wishbone' || a.layout === 'multilink' || a.layout === 'pushrod';
    setNum('susp-steer-scrub', a.scrubMm, t('{value} мм', { value: signed(a.scrubMm, 0) }), scrubEditable);
    const inboard = spec.longitudinal.brakeInboard[0];
    const lever = inboard ? rig.kin.kingpinOffset : rig.kin.scrub;
    const pull = splitMuPull(perf.splitMuKingpinNm);
    const mirrored = splitMuWith(spec, Metres(-lever));
    const sideText = (p: -1 | 0 | 1): string => (p > 0 ? t('вправо') : t('вліво'));
    let splitCaption =
      pull === 0
        ? t('Праві колеса гальмують сильніше, тож авто розвертає вправо. Плеча обкатки немає: гальмівна сила проходить через вісь повороту, і кермо не тягне.')
        : t('Праві колеса гальмують сильніше, тож авто розвертає вправо. Плече обкатки {scrub}: гальмівна сила на ньому повертає колеса {side}, і кермо тягне туди ж із моментом {torque}.', {
            scrub: t('{value} мм', { value: signed(lever * 1000, 0) }),
            side: sideText(pull),
            torque: nm(Math.abs(perf.splitMuTorqueNm)),
          });
    if (pull > 0) splitCaption += ` ${t('Це туди ж, куди розвертають гальма: водію треба втримати кермо.')}`;
    else if (pull < 0) splitCaption += ` ${t('Це проти розвороту: від’ємне плече саме трохи підрулює проти заносу, тому його й роблять.')}`;
    if (!scrubEditable && Math.abs(lever) > 1e-4) {
      splitCaption += ` ${t('З плечем того самого розміру, але іншого знака колеса повернуло б {side}. Тут плече задають точки кріплення стійки чи моста; повзунок є для подвійних важелів, багатоважільної підвіски й підвіски зі штовхачем.', { side: sideText(splitMuPull(mirrored.kingpinNm)) })}`;
    }
    if (inboard) splitCaption += ` ${t('Гальма стоять біля диференціала, тож гальмівна сила діє на маточину, і рахується вже не плече обкатки, а плече на осі колеса.')}`;
    $('susp-steer-split-caption').textContent = splitCaption;
    const reset = $<HTMLButtonElement>('susp-steer-reset');
    reset.textContent = choice.car ? t('Як у цього авто') : t('Як у типового авто');
    reset.disabled = Object.keys(this.patch).length === 0;
    // Numbers.
    const s = rig.at(this.theta);
    const beamAt = beam ? rig.beamAt(this.theta, this.heaveM) : null;
    const left = beamAt ? beamAt.steer[0] : s.left;
    const right = beamAt ? beamAt.steer[1] : s.right;
    const outerCamber = this.theta >= 0 ? s.camberRight : s.camberLeft;
    const lift = (s.dropLeft + s.dropRight) / 2;
    const rows2: Array<{ id: string; label: string; value: string; alarm?: boolean }> = [
      { id: 'theta', label: t('Кермо'), value: `${signed(this.theta / RAD_PER_DEG, 0)}° · ${t('{value} оберта', { value: fmt(Math.abs(this.theta) / (2 * Math.PI), 2) })}` },
      { id: 'wheels', label: t('Колеса, ліве / праве'), value: `${deg(left)} / ${deg(right)}` },
      { id: 'ratio', label: t('Передатне число, центр / упор'), value: `${fmt(perf.ratioCentre, 1)} / ${fmt(perf.ratioLock, 1)}` },
      { id: 'turns', label: t('Обертів від упору до упору'), value: fmt(perf.turnsLockToLock, 2) },
      { id: 'circle', label: t('Діаметр розвороту'), value: t('{value} м', { value: fmt(perf.turningCircleM, 1) }) },
      { id: 'ackermann', label: t('Частка Аккермана на упорі'), value: percentText(fmt(perf.ackermann * 100, 0)) },
      { id: 'camber', label: t('Розвал зовнішнього колеса'), value: deg(outerCamber, 2) },
      { id: 'lift', label: t('Підйом носа'), value: `↑ ${t('{value} мм', { value: fmt(Math.max(0, lift) * 1000, 1) })}` },
      { id: 'torque', label: t('Зусилля при {g} g, з підсилювачем / без', { g: fmt(STEER_LEVEL_G, 1) }), value: `${fmt(perf.torqueNm, 1)} / ${nm(perf.manualTorqueNm)}` },
      { id: 'parking', label: t('На місці, кермо на упорі: з підсилювачем / без'), value: `${fmt(perf.parkingTorqueNm, 1)} / ${nm(perf.parkingManualNm)}` },
    ];
    if (this.split) rows2.push({ id: 'split', label: t('Гальмування, лід зліва'), value: `${pull > 0 ? t('кермо тягне вправо') : pull < 0 ? t('кермо тягне вліво') : t('кермо не тягне')}, ${nm(Math.abs(perf.splitMuTorqueNm))}`, alarm: pull > 0 });
    if (Number.isFinite(perf.spindleNm)) rows2.push({ id: 'spindle', label: t('Момент від тяги на кулаку'), value: nm(perf.spindleNm, 0) });
    if (beam) {
      rows2.push({ id: 'axle-steer', label: t('Підрулювання на ході {mm} мм', { mm: fmt(AXLE_STEER_HEAVE_M * 1000, 0) }), value: deg(perf.axleSteer, 2), alarm: Math.abs(perf.axleSteer) > 0.5 * RAD_PER_DEG });
    }
    const html = rows2.map((r) => `<div class="susp-number${r.alarm ? ' alarm' : ''}" data-row="${r.id}"><dt>${r.label}</dt><dd>${r.value}</dd></div>`).join('');
    $('susp-steer-numbers').innerHTML = html;
    $('susp-steer-numbers-phone').innerHTML = html;
    // The plan and the chart.
    this.plan.set({
      wheelbaseM: spec.body.wheelbaseM,
      halfTrackM: rig.halfTrackM,
      left,
      right,
      splitMu: this.split ? { pull } : null,
    });
    this.writeChart(b);
    const live = this.split ? (pull > 0 ? t('Кермо тягне вправо.') : pull < 0 ? t('Кермо тягне вліво.') : t('Кермо не тягне.')) : '';
    if (live !== this.shownLive) {
      this.shownLive = live;
      $('susp-steer-live').textContent = live;
    }
  }

  private knucklesHtml(rows: KnuckleRow[], own: string): string {
    const head = `<p class="susp-caption">${t('Під газом сила тяги прикладена до маточини, а кулак повертається навколо осі повороту. Плече між ними на висоті осі колеса й дає момент, який смикає кермо, коли колеса тягнуть по-різному. Розщеплена вісь підводить вісь повороту ближче до колеса.')}</p>`;
    const body = rows
      .map(
        (r) =>
          `<tr${r.kind === own ? ' class="current"' : ''}><th scope="row">${knuckleLabel(r.kind)}</th><td>${t('{value} мм', { value: fmt(r.kingpinOffsetM * 1000, 0) })}</td><td>${nm(r.spindleNm, 0)}</td></tr>`,
      )
      .join('');
    const table = `<table class="susp-steer-table"><thead><tr><th scope="col">${t('Кулак')}</th><th scope="col">${t('Плече на осі колеса')}</th><th scope="col">${t('Момент від тяги при {g} g', { g: fmt(STEER_LEVEL_G, 1) })}</th></tr></thead><tbody>${body}</tbody></table>`;
    const note = `<p class="susp-note">${t('За даними Ford, у звичайної стійки Focus і Mondeo плече 50–75 мм, у RevoKnuckle 20–30 мм; JTEKT дає для своєї стійки 68,6 мм. Honda свого числа для Civic Type R не публікує: плече «на двох осях» — оцінка, половина звичайного, у межах 30–40 мм її патенту US8205900B1. Подвійні важелі — типова геометрія конструктора.')} ${t('Шарнір рульової тяги модель лишає там, де його виміряла JTEKT, тож коли вісь повороту ближче до колеса, рульовий важіль стоїть до неї під іншим кутом: частка Аккермана від цього падає, а діаметр розвороту змінюється мало. Це наслідок моделі, а не виміряна властивість цих кулаків.')}</p>`;
    return head + table + note;
  }

  private writeChart(b: Built): void {
    const rig = b.rig;
    const $ = this.$;
    const beam = !!rig.beam;
    $('susp-steer-chart').querySelector<HTMLButtonElement>('button[data-v="heave"]')!.hidden = !beam;
    if (this.chartId === 'heave' && !beam) this.chartId = 'ackermann';
    setSegment($('susp-steer-chart'), this.chartId);
    const key = `${b.key}|${this.chartId}`;
    if (key !== this.chartKey) {
      this.chartKey = key;
      let spec: ChartSpec;
      const legend: Array<[string, string, boolean]> = [];
      if (this.chartId === 'ackermann') {
        const c = rig.ackermannCurve();
        const outer = c.outer.map((v) => v / RAD_PER_DEG);
        spec = {
          title: t('Кут внутрішнього колеса залежно від кута зовнішнього, °'),
          xLabel: t('зовнішнє колесо, до {max}°', { max: fmt(outer.at(-1) ?? 0, 0) }),
          yDigits: 0,
          fromZero: true,
          series: [
            { color: 'rgba(236, 230, 214, 0.55)', faint: true, label: t('паралельно'), x: outer, y: outer },
            { color: 'rgba(236, 230, 214, 0.85)', dashed: true, label: t('повний Аккерман'), x: outer, y: c.ideal.map((v) => v / RAD_PER_DEG) },
            { color: WHEEL_COLORS.left, label: t('це авто'), x: outer, y: c.inner.map((v) => v / RAD_PER_DEG) },
          ],
        };
      } else if (this.chartId === 'torque') {
        const c = rig.torqueCurve();
        const ay = c.map((p) => p.ayG);
        spec = {
          title: t('Зусилля на кермі в повороті, Н·м'),
          xLabel: t('бічне прискорення, до {max} g', { max: fmt(ay.at(-1) ?? TORQUE_MAX_G, 1) }),
          yDigits: 0,
          fromZero: true,
          series: [
            { color: 'rgba(236, 230, 214, 0.85)', dashed: true, label: t('без підсилювача'), x: ay, y: c.map((p) => p.manualNm) },
            { color: 'rgba(236, 230, 214, 0.5)', faint: true, label: t('у тому числі від механічного виносу'), x: ay, y: c.map((p) => (p.mechanicalNm / (p.mechanicalNm + p.pneumaticNm || 1)) * p.manualNm) },
            { color: WHEEL_COLORS.left, label: t('з підсилювачем'), x: ay, y: c.map((p) => p.assistedNm) },
          ],
        };
      } else {
        const c = rig.heaveCurve()!;
        // The same axle with its drag link parallel to the track bar, beside the visitor's.
        const own = axleOf(b.design, 'F').dragLinkDeg;
        let parallel: { heave: number[]; steer: number[] } | null = null;
        if (Math.abs(own) > 1e-9) {
          try {
            parallel = new SteeringRig(chassisToSpec(editChassis(b.design, { dragLinkDegF: Degrees(0) }))).heaveCurve();
          } catch {
            parallel = null;
          }
        }
        spec = {
          title: t('Поворот коліс від ходу моста при нерухомому кермі, °'),
          xLabel: t('хід моста, від −{max} до +{max} мм', { max: fmt(RIG_HEAVE_M * 1000, 0) }),
          yDigits: 2,
          series: [
            parallel
              ? { color: 'rgba(236, 230, 214, 0.85)', dashed: true, label: t('тяга паралельна тязі Панара'), x: parallel.heave.map((h) => h * 1000), y: parallel.steer.map((v) => v / RAD_PER_DEG) }
              : { color: 'rgba(236, 230, 214, 0.55)', faint: true, label: t('без підрулювання'), x: c.heave.map((h) => h * 1000), y: c.heave.map(() => 0) },
            { color: WHEEL_COLORS.left, label: t('ця поздовжня тяга'), x: c.heave.map((h) => h * 1000), y: c.steer.map((v) => v / RAD_PER_DEG) },
          ],
        };
      }
      for (const s of spec.series) legend.push([s.color, s.label, !!(s.faint || s.dashed)]);
      this.chart.set(spec);
      $('susp-steer-legend').innerHTML =
        legend.map(([c, l, faint]) => `<span${faint ? ' class="faint"' : ''} style="--c: ${c}">${l}</span>`).join('') +
        (this.chartId === 'torque' ? `<span class="susp-steer-legend-note">${t('крива підсилювача ілюстративна, поріг {value}', { value: nm(ASSIST_THRESHOLD_NM, 0) })}</span>` : '');
    }
    const s = rig.at(this.theta);
    const cursor = this.chartId === 'ackermann' ? Math.abs(this.theta >= 0 ? s.right : s.left) / RAD_PER_DEG : this.chartId === 'torque' ? STEER_LEVEL_G : this.heaveM * 1000;
    this.chart.setCursor(cursor);
  }

  frame(_dt: number): void {
    if (this.dirty) this.apply();
  }

  resize(): void {
    this.plan.resize();
    this.chart.resize();
  }
}
