// The braking and acceleration scene (suspensions plan, the pitch scene, steps 1–7; stage P9). A pedal sets the
// longitudinal acceleration from the tyres' braking limit to their drive limit and the car settles there (pitch.ts on
// statics.ts' settleAt); the body eases from one steady state to the next, which is a picture of the settling, not the
// dynamics. The 3D (pitch-model.ts) shows the car from the side with the side-view instant centres and their lines,
// or from behind for the start. The panel picks the car (the page's own, or the start's two: the Ford Mustang GT on its
// live axle and the Chevrolet Camaro SS with an independent rear, build order A1), the anti-dive (the car's own, 0, 50
// or 100 %) and the rear brakes in the wheels or by the differential; the model's captions say what each did.
//
// The section owns the stage and the time; this module owns the pitch model while its scene is shown and tells the
// section when the model on the stage changes.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { percentText } from '../../i18n/units.ts';
import { G, MetresPerS2, Milliseconds } from '../../shared/units.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { PitchModel, type PitchView } from '../../scene/suspension/pitch-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { antiGeometry, type AntiGeometry } from '../../suspension/anti.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import type { ChassisSim } from '../../suspension/chassis-sim.ts';
import { PrescribedSim } from '../../suspension/prescribed-sim.ts';
import {
  copyPitchState, easePitchState, newPitchState, PitchSweep, pitchLimits, rearSplitN, steadyPitch, textbookTransfer,
  withAntiDive, type PitchState,
} from '../../suspension/pitch.ts';
import { isDriven, type ChassisDesign } from '../../suspension-designer/design.ts';
import { TYPICAL_FINAL_DRIVE } from '../../suspension/templates/typical-chassis.ts';
import type { PageCar } from '../../suspension-designer/page-cars.ts';
import { canInboardRear, hasPropshaft, liveRear, ownInboardRear, pitchCamaro, withRearBrakes } from '../../suspension-designer/pitch-cars.ts';
import { barsStated, inertiaSource, rollChassis, rollDesignOf, rollSpec } from '../../suspension-designer/roll-cars.ts';
import { pageName, type PageChoice } from './pages.ts';
import { PitchChart, type PitchSeries } from './pitch-chart.ts';
import { brakeLinkHtml, showBrakeLink } from './brake-link.ts';
import { antiCaption, inboardCaption, pct, pedalLabel, pitchLegendHtml, pitchRows, shaftCaption, startLine } from './pitch-text.ts';
import { inertiaNote } from './inertia-note.ts';
import { sceneAxles, sceneShell } from './scene-axles.ts';
import { PAGE_COLORS } from './page-colors.ts';
import type { SuspensionCarId } from '../../data/suspension-links.ts';

/** The start's two cars (steps 6 and 7). */
const MUSTANG_ID = 'ford-mustang-gt-s197';
const CAMARO_NAME = 'Chevrolet Camaro SS';
/** The acceleration the start's comparison line is taken at, g: below both cars' drive limits. */
const START_G = 0.4;
/** How fast the shown body follows a new steady state: the time constant of the easing, s. */
const EASE_S = 0.18;
/** Real seconds between two writes of the numbers while the body moves. */
const WRITE_EVERY_S = 0.1;
/** Wall time a frame may spend on the chart's sweeps, ms. */
const SWEEP_BUDGET_MS = 6;
/** Pedal steps of the slider: −100 (the braking limit) … +100 (the drive limit). */
const PEDAL_STEPS = 100;

type CarPick = 'page' | 'mustang' | 'camaro';
type AntiChoice = 'car' | 0 | 50 | 100;
const ANTI_CHOICES: readonly AntiChoice[] = ['car', 0, 50, 100];
const VIEWS: readonly PitchView[] = ['side', 'rear'];

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const viewLabel = (v: PitchView): string => ({ side: t('Збоку'), rear: t('Ззаду') })[v];
const antiLabel = (a: AntiChoice): string => (a === 'car' ? t('Як в авто') : percentText(a));

/** Whether the shown state is as good as the target: well under a pixel and a newton. */
function closeStates(a: PitchState, b: PitchState): boolean {
  if (Math.abs(a.pitch - b.pitch) > 1e-6 || Math.abs(a.roll - b.roll) > 1e-6 || Math.abs(a.z - b.z) > 1e-6 || Math.abs(a.ax - b.ax) > 1e-4) return false;
  for (let i = 0; i < 4; i++) if (Math.abs(a.fz[i]! - b.fz[i]!) > 0.05 || Math.abs(a.travel[i]! - b.travel[i]!) > 1e-6) return false;
  return true;
}

/** The live-axle page's Mustang, the start's live axle. */
function mustang(): PageCar | null {
  return SUSPENSION_PAGES.find((p) => p.id === 'live-axle')?.cars.find((c) => c.link.car === MUSTANG_ID) ?? null;
}

/** The scene's tools under the stage: the pedal, the view, the construction. */
export const pitchToolsHtml = (): string => `<label class="tool susp-ax-tool susp-only-pitch" for="susp-ax">
      <span class="tool-label">${t('Гальмо — газ')}: <output id="susp-ax-value" for="susp-ax"></output></span>
      <input type="range" id="susp-ax" min="${-PEDAL_STEPS}" max="${PEDAL_STEPS}" step="1" value="0" />
    </label>
    <div class="tool susp-only-pitch">
      <span class="tool-label">${t('Камера')}</span>
      <div class="segmented" role="group" aria-label="${t('Камера')}" id="susp-pitch-view">
        ${VIEWS.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${viewLabel(v)}</button>`).join('')}
      </div>
    </div>
    <label class="check susp-only-pitch"><input type="checkbox" id="susp-pitch-centres" checked /> ${t('Миттєві центри')}</label>`;

/** The scene's dash: the pedal's events, the chart, the numbers. */
export const pitchDashHtml = (): string => `<footer class="susp-dash susp-pitch-dash" id="susp-pitch-dash" hidden>
      ${actionColumnHtml({ id: 'susp-pitch-action', label: t('Гальмо в підлогу'), primaryId: 'susp-pitch-brake', more: [{ id: 'susp-pitch-launch', label: t('Газ у підлогу') }, { id: 'susp-pitch-release', label: t('Відпустити') }] })}
      <p class="susp-dash-what" id="susp-pitch-what" hidden></p>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend" id="susp-pitch-legend"></div>
        <canvas id="susp-pitch-chart" role="img" aria-label="${t('Тангаж кузова залежно від поздовжнього прискорення з різним антиклюванням')}"></canvas>
      </section>
      <section class="susp-dash-numbers">
        <dl class="susp-numbers" id="susp-pitch-numbers"></dl>
      </section>
      <p class="visually-hidden" id="susp-pitch-live" aria-live="polite"></p>
    </footer>`;

/** The scene's part of the panel. */
export const pitchPanelHtml = (): string => `<section class="susp-roll-controls susp-pitch-controls susp-only-pitch">
      <h3>${t('Гальмування й розгін')}</h3>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Автомобіль')}</span></span>
        <div class="segmented susp-pitch-cars" role="group" aria-label="${t('Автомобіль')}" id="susp-pitch-car">
          <button type="button" data-v="page" aria-pressed="false" id="susp-pitch-car-page"></button>
          <button type="button" data-v="mustang" aria-pressed="false" id="susp-pitch-car-mustang">Ford Mustang GT</button>
          <button type="button" data-v="camaro" aria-pressed="false">${CAMARO_NAME}</button>
        </div>
      </div>
      <p class="susp-caption" id="susp-pitch-car-line"></p>
      ${brakeLinkHtml('susp-pitch-brakes')}
      <p class="susp-caption" id="susp-pitch-start"></p>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Антиклювання')}</span><output id="susp-pitch-anti-value"></output></span>
        <div class="segmented" role="group" aria-label="${t('Антиклювання')}" id="susp-pitch-anti">
          ${ANTI_CHOICES.map((a) => `<button type="button" data-v="${a}" aria-pressed="false">${antiLabel(a)}</button>`).join('')}
        </div>
      </div>
      <p class="susp-caption" id="susp-pitch-anti-line"></p>
      <label class="check"><input type="checkbox" id="susp-pitch-inboard" /> ${t('Задні гальма біля диференціала')}</label>
      <p class="susp-caption" id="susp-pitch-inboard-line"></p>
      <p class="susp-caption alarm" id="susp-pitch-shaft"></p>
      <dl class="susp-numbers susp-roll-numbers-phone" id="susp-pitch-numbers-phone"></dl>
      ${pitchLegendHtml()}
    </section>`;

/** What the section lends the scene. */
export interface PitchHost {
  viewMode(): ViewMode;
  /** The pitch model changed: the section puts it on the stage, keeping the camera when `keepCamera`. */
  showModel(model: PitchModel, keepCamera: boolean): void;
  timeFactor(): number;
  frozen(): boolean;
  clock(seconds: number | null): void;
}

/** One car of the scene as built: its chassis with the anti-dive chosen and everything read from it at once. */
interface Built {
  key: string;
  design: ChassisDesign;
  carId: SuspensionCarId | null;
  /** The car's own chassis, and the one shown (with the anti-dive chosen). */
  own: Chassis;
  chassis: Chassis;
  anti: AntiGeometry;
  ownAnti: AntiGeometry;
  limits: { brake: number; drive: number };
  sim: ChassisSim;
  /** Whether a propshaft runs along the car (pitch-cars.ts, hasPropshaft): the torque of steps 6 and 7. */
  propshaft: boolean;
  /** The same car with no anti-dive, for the caption of step 3. */
  none: Chassis;
  noneSim: ChassisSim;
  sweeps: Array<{ sweep: PitchSweep; label: string; color: string; faint: boolean }>;
}

export class PitchScene {
  private readonly $: <T extends HTMLElement = HTMLElement>(id: string) => T;
  private readonly host: PitchHost;
  private readonly chart: PitchChart;
  private choice: PageChoice | null = null;
  private car: CarPick = 'page';
  private anti: AntiChoice = 'car';
  /** The rear brakes by the differential; null: as on the car (the Alfa Romeo 75 has them there). */
  private inboard: boolean | null = null;
  private pedal = 0;
  private view: PitchView = 'side';
  private built: Built | null = null;
  private model: PitchModel | null = null;
  private modelKey = '';
  private readonly cache = new Map<string, Built>();
  /** The steady state the pedal asks for, and the state shown, easing towards it. */
  private readonly target = newPitchState();
  private readonly shown = newPitchState();
  private readonly none = newPitchState();
  private dirty = true;
  private targetDirty = true;
  /** The shown state has reached the target: the model, the chart and the numbers stand still until it moves. */
  private settled = false;
  private active = false;
  private writeAge = Infinity;
  private shownShaft = '';
  private startText: string | null = null;

  constructor($: <T extends HTMLElement = HTMLElement>(id: string) => T, host: PitchHost) {
    this.$ = $;
    this.host = host;
    this.chart = new PitchChart($<HTMLCanvasElement>('susp-pitch-chart'));
    $<HTMLInputElement>('susp-ax').addEventListener('input', (e) => this.setPedal(Number((e.target as HTMLInputElement).value) / PEDAL_STEPS));
    onSegment($('susp-pitch-view'), (v) => this.setView(v as PitchView));
    $<HTMLInputElement>('susp-pitch-centres').addEventListener('change', (e) => this.model?.setConstruction((e.target as HTMLInputElement).checked));
    onSegment($('susp-pitch-car'), (v) => this.setCar(v as CarPick));
    onSegment($('susp-pitch-anti'), (v) => this.setAnti(v === 'car' ? 'car' : (Number(v) as AntiChoice)));
    $<HTMLInputElement>('susp-pitch-inboard').addEventListener('change', (e) => {
      this.inboard = (e.target as HTMLInputElement).checked;
      this.dirty = true;
    });
    $('susp-pitch-brake').addEventListener('click', () => this.brake());
    $('susp-pitch-launch').addEventListener('click', () => this.launch());
    $('susp-pitch-release').addEventListener('click', () => this.setPedal(0));
  }

  /** The page and car shown; the scene builds it when it is next shown. */
  setChoice(choice: PageChoice): void {
    if (this.choice && this.choice.page === choice.page && this.choice.car === choice.car) return;
    this.choice = choice;
    this.car = 'page';
    this.setView('side');
    this.anti = 'car';
    this.inboard = null;
    this.pedal = 0;
    this.dirty = true;
  }

  /** The scene is shown: builds what changed and puts the model on the stage. */
  enter(): void {
    this.active = true;
    this.dirty = true;
    this.modelKey = '';
    this.apply();
  }

  /** The scene is no longer shown: the section has freed its model. */
  leave(): void {
    this.active = false;
    this.model = null;
    this.modelKey = '';
    this.host.clock(null);
  }

  /** The model to give back to the stage's keeping, if any. */
  get current(): PitchModel | null {
    return this.model;
  }

  /** For checks in the browser console. */
  get debug(): { target: PitchState; shown: PitchState; built: Built | null; car: CarPick; anti: AntiChoice; inboard: boolean | null; pedal: number; view: PitchView } {
    return { target: this.target, shown: this.shown, built: this.built, car: this.car, anti: this.anti, inboard: this.inboard, pedal: this.pedal, view: this.view };
  }

  /** The pedal from −1 (brake to the tyres' limit) through 0 to +1 (throttle to their limit). */
  setPedal(p: number): void {
    this.pedal = Math.max(-1, Math.min(1, Number.isFinite(p) ? p : 0));
    this.$<HTMLInputElement>('susp-ax').value = String(Math.round(this.pedal * PEDAL_STEPS));
    this.targetDirty = true;
  }

  /** Step 1: the brake pedal to the tyres' limit, the car seen from the side, where its nose dives. */
  brake(): void {
    this.setPedal(-1);
    this.setView('side');
  }

  /** Steps 5 and 6: full throttle from a standstill, the car seen from behind when it is a rear-driven one. */
  launch(): void {
    this.setPedal(1);
    if (this.built && isDriven(this.built.design.drive, 'R')) this.setView('rear');
  }

  setCar(car: CarPick): void {
    if (car === this.car) return;
    this.car = car;
    this.anti = 'car';
    this.inboard = null;
    this.dirty = true;
  }

  setAnti(anti: AntiChoice): void {
    if (anti === this.anti) return;
    this.anti = anti;
    this.dirty = true;
  }

  setInboard(on: boolean): void {
    this.inboard = on;
    this.dirty = true;
  }

  setView(view: PitchView): void {
    if (view === this.view) return;
    this.view = view;
    // The same model from elsewhere: the section frames it again from the new side.
    if (this.model && this.active) this.host.showModel(this.model, false);
    setSegment(this.$('susp-pitch-view'), view);
  }

  get pitchView(): PitchView {
    return this.view;
  }

  /** The design and record id of the car picked, before the rear brakes move. */
  private base(): { design: ChassisDesign; carId: SuspensionCarId | null; name: string; ownBars: boolean; propshaft: boolean } {
    const choice = this.choice ?? { page: SUSPENSION_PAGES[0]!, car: null };
    if (this.car === 'mustang') {
      const m = mustang();
      if (m) return { design: m.design, carId: m.link.car, name: m.link.name, ownBars: barsStated(m), propshaft: true };
    }
    if (this.car === 'camaro') return { design: pitchCamaro(), carId: null, name: CAMARO_NAME, ownBars: false, propshaft: true };
    const design = rollDesignOf(choice.page, choice.car);
    const carId = choice.car ? choice.car.link.car : null;
    return {
      design,
      carId,
      name: choice.car ? choice.car.link.name : pageName(choice.page.id),
      ownBars: !!choice.car && barsStated(choice.car),
      propshaft: hasPropshaft(design, choice.car, choice.car ? null : choice.page.id),
    };
  }

  /** Builds (or finds) a car with its anti-dive and everything the scene reads from it. */
  private build(design: ChassisDesign, carId: SuspensionCarId | null, anti: AntiChoice, propshaft: boolean): Built {
    const key = JSON.stringify([carId, design, anti, propshaft]);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const own = rollChassis(rollSpec(design, carId));
    const chassis = anti === 'car' ? own : withAntiDive(own, anti);
    const sim = new PrescribedSim(chassis);
    const limits = pitchLimits(chassis, sim);
    const none = withAntiDive(own, 0);
    const ownAnti = antiGeometry(own);
    const anti0 = anti === 'car' ? ownAnti.braking[0] : anti;
    // The car's own line takes the colour of the page it is shown on (series()); a cached car may have been built
    // for another page's start comparison.
    const sweeps = [{ sweep: new PitchSweep(chassis, limits), label: t('антиклювання {pct} %', { pct: pct(anti0) }), color: '', faint: false }];
    for (const ref of [0, 100] as const) {
      if (Math.abs(anti0 - ref) < 1) continue;
      sweeps.push({ sweep: new PitchSweep(ref === 0 ? none : withAntiDive(own, ref), limits), label: t('антиклювання {pct} %', { pct: String(ref) }), color: ref === 0 ? '#9aa4a8' : '#ece6d6', faint: true });
    }
    const built: Built = { key, design, carId, own, chassis, anti: antiGeometry(chassis), ownAnti, limits, sim, propshaft, none, noneSim: new PrescribedSim(none), sweeps };
    if (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, built);
    return built;
  }

  /** The acceleration the pedal asks for on the car shown, m/s². */
  private axOf(b: Built): number {
    return this.pedal < 0 ? -this.pedal * b.limits.brake : this.pedal * b.limits.drive;
  }

  /** Rebuilds what the car, the anti-dive or the brakes changed. */
  private apply(): void {
    this.dirty = false;
    const base = this.base();
    const canInboard = canInboardRear(base.design);
    if (this.inboard === null || !canInboard) this.inboard = ownInboardRear(base.design);
    const design = withRearBrakes(base.design, this.inboard);
    const built = this.build(design, base.carId, this.anti, base.propshaft);
    this.built = built;
    const modelKey = JSON.stringify([base.carId, this.car, this.choice?.page.id, this.anti, this.inboard]);
    if (modelKey !== this.modelKey || !this.model) {
      const keep = !!this.model && this.modelKey !== '';
      this.modelKey = modelKey;
      this.model = new PitchModel({ chassis: built.chassis, axles: sceneAxles(design, base.carId), shell: sceneShell(base.carId) });
      this.model.setView(this.host.viewMode());
      this.model.setConstruction(this.$<HTMLInputElement>('susp-pitch-centres').checked);
      if (this.active) this.host.showModel(this.model, keep);
    }
    // Controls.
    setSegment(this.$('susp-pitch-view'), this.view);
    setSegment(this.$('susp-pitch-car'), this.car);
    setSegment(this.$('susp-pitch-anti'), String(this.anti));
    const pageCar = this.$('susp-pitch-car-page');
    const choice = this.choice;
    pageCar.textContent = choice?.car ? choice.car.link.name : t('Авто сторінки');
    // On the live-axle page the Mustang is the page's own car: one button for it.
    this.$('susp-pitch-car-mustang').hidden = choice?.car?.link.car === MUSTANG_ID;
    this.$('susp-pitch-anti-value').textContent = percentText(pct(built.anti.braking[0]));
    const inboard = this.$<HTMLInputElement>('susp-pitch-inboard');
    inboard.checked = this.inboard;
    inboard.disabled = !canInboard;
    this.$('susp-pitch-inboard-line').textContent = canInboard ? this.inboardLine(base.design, base.carId, base.propshaft) : t('Задня вісь не ведуча: диференціала, біля якого стояли б гальма, немає.');
    this.$('susp-pitch-car-line').textContent = this.carLine(base, built);
    showBrakeLink(this.$<HTMLAnchorElement>('susp-pitch-brakes'), 'pitch', base.carId);
    this.startText = null;
    this.$('susp-pitch-start').textContent = this.car !== 'page' || base.carId === MUSTANG_ID ? this.startComparison() : '';
    this.targetDirty = true;
    this.chart.set(this.series());
    // A car built before has its sweeps done, so advanceSweeps will not write its legend.
    this.writeLegend();
  }

  /** What car this is, in one line. */
  private carLine(base: { carId: SuspensionCarId | null; name: string; design: ChassisDesign; ownBars: boolean; propshaft: boolean }, b: Built): string {
    const who = this.car === 'camaro'
      ? t('Chevrolet Camaro SS (2016–2024): маса, розподіл ваги, база, колії й шини з даних авто; спереду стійки, ззаду незалежна п’ятиважільна підвіска з типовою геометрією, пружини й стабілізатори типові.')
      : base.carId
        ? base.ownBars
          ? t('{car}: маса, розподіл ваги, колії й стабілізатори з даних авто, пружини типові.', { car: base.name })
          : t('{car}: маса, розподіл ваги й колії з даних авто, пружини й стабілізатори типові.', { car: base.name })
        : t('Типове авто сторінки «{page}» (оцінка): маса, центр мас і геометрія типові.', { page: base.name });
    const brakes = t('Частка гальм спереду {pct} %: оцінка за навантаженням осей під час гальмування з уповільненням 0,8 g, бо виробники її не публікують.', { pct: fmt(Math.round(b.own.spec.longitudinal.brakeFront * 100), 0) });
    // The propshaft's torque is the drive force over the final drive: say where its ratio comes from.
    const ratio = !base.propshaft
      ? ''
      : this.car === 'camaro'
        ? t('Головна передача {ratio}, як в авто, яке випробовувала EPA.', { ratio: fmt(base.design.finalDrive, 2) })
        : base.design.finalDrive === TYPICAL_FINAL_DRIVE
          ? t('Головна передача {ratio} — типова оцінка, від неї залежить момент карданного вала.', { ratio: fmt(base.design.finalDrive, 2) })
          : '';
    return [who, brakes, ratio, inertiaNote(inertiaSource(b.own.spec))].filter(Boolean).join(' ');
  }

  /** Step 4's caption: the rear anti-lift with the brakes in the wheels and by the differential. */
  private inboardLine(design: ChassisDesign, carId: SuspensionCarId | null, propshaft: boolean): string {
    const out = this.build(withRearBrakes(design, false), carId, this.anti, propshaft);
    const inb = this.build(withRearBrakes(design, true), carId, this.anti, propshaft);
    return inboardCaption({ live: liveRear(design), inboard: !!this.inboard, outboardPct: out.anti.braking[1], inboardPct: inb.anti.braking[1] });
  }

  /** The start's comparison of the Mustang and the Camaro at START_G (steps 6 and 7), built once. */
  private startComparison(): string {
    if (this.startText !== null) return this.startText;
    const m = mustang();
    if (!m) return (this.startText = '');
    const split = (design: ChassisDesign, carId: SuspensionCarId | null): number => {
      const b = this.build(design, carId, 'car', true);
      const s = steadyPitch(b.chassis, MetresPerS2(START_G * G), b.sim);
      return s ? rearSplitN(s) : Number.NaN;
    };
    const liveN = split(m.design, m.link.car);
    const indN = split(pitchCamaro(), null);
    this.startText = Number.isFinite(liveN) && Number.isFinite(indN)
      ? startLine({ g: START_G, live: 'Mustang GT', liveN, independent: 'Camaro SS', independentN: indN })
      : '';
    return this.startText;
  }

  /** The chart's lines: the car shown and its 0 % and 100 % anti-dive twins, as far as they are built. */
  private series(): PitchSeries[] {
    const b = this.built;
    if (!b) return [];
    const own = PAGE_COLORS[this.choice?.page.id ?? 'macpherson'] ?? '#ffd25a';
    return b.sweeps.map((s) => ({ label: s.label, color: s.faint ? s.color : own, faint: s.faint, ax: s.sweep.ax, pitch: s.sweep.pitch }));
  }

  private writeLegend(): void {
    const legend = this.$('susp-pitch-legend');
    legend.innerHTML = this.series()
      .map((s) => `<span${s.faint ? ' class="faint"' : ''} style="--c: ${s.color}">${s.label}</span>`)
      .join('');
  }

  /** Builds more of the chart's sweeps within the frame's budget, redrawing when one grew. */
  private advanceSweeps(): void {
    const b = this.built;
    if (!b || b.sweeps.every((s) => s.sweep.done)) return;
    const until = performance.now() + SWEEP_BUDGET_MS;
    for (const s of b.sweeps) {
      if (s.sweep.done) continue;
      s.sweep.advance(Milliseconds(Math.max(0.5, until - performance.now())));
      if (performance.now() >= until) break;
    }
    this.chart.set(this.series());
    this.writeLegend();
  }

  frame(dt: number): void {
    if (this.dirty) this.apply();
    const b = this.built;
    if (!b || !this.model) return;
    const step = this.host.frozen() ? 0 : dt * this.host.timeFactor();
    if (this.targetDirty) {
      this.targetDirty = false;
      const ax = this.axOf(b);
      if (!steadyPitch(b.chassis, MetresPerS2(ax), b.sim, this.target, b.propshaft)) copyPitchState(this.shown, this.target);
      if (!steadyPitch(b.none, MetresPerS2(ax), b.noneSim, this.none, b.propshaft)) copyPitchState(this.target, this.none);
      this.writeAge = Infinity;
      this.settled = false;
    }
    this.host.clock(null);
    if (!this.settled) {
      // A frozen page shows where the body settles.
      easePitchState(this.shown, this.target, this.host.frozen() ? 1 : 1 - Math.exp(-step / EASE_S));
      if (closeStates(this.shown, this.target)) {
        copyPitchState(this.target, this.shown);
        this.settled = true;
      }
      this.model.update(this.shown);
      this.chart.draw(this.shown.ax);
      this.writeAge += dt;
      if (this.writeAge >= WRITE_EVERY_S || this.settled) {
        this.writeAge = 0;
        this.write();
      }
    }
    this.advanceSweeps();
  }

  /** The numbers, the line in the dash and the captions, for the state the pedal asks for. */
  private write(): void {
    const b = this.built;
    if (!b) return;
    const s = this.target;
    const ax = s.ax;
    const spec = b.chassis.spec;
    const rows = pitchRows(this.shown, {
      textbookN: textbookTransfer(b.chassis, this.shown.ax),
      braking: b.anti.braking,
      drive: b.anti.drive,
      driven: [spec.front.axle.driven, spec.rear.axle.driven],
    });
    const html = rows.map((r) => `<div class="susp-number${r.alarm ? ' alarm' : ''}" data-row="${r.id}"><dt>${r.label}</dt><dd>${r.value}</dd></div>`).join('');
    this.$('susp-pitch-numbers').innerHTML = html;
    this.$('susp-pitch-numbers-phone').innerHTML = html;
    this.$('susp-ax-value').textContent = pedalLabel(ax);
    this.$('susp-pitch-what').textContent =
      ax < -0.005 * G
        ? this.pedal <= -1
          ? t('Гальмо до межі шин: {value} g.', { value: fmt(-ax / G, 2) })
          : t('Гальмування: {value} g.', { value: fmt(-ax / G, 2) })
        : ax > 0.005 * G
          ? this.pedal >= 1
            ? t('Газ до межі зчеплення: {value} g.', { value: fmt(ax / G, 2) })
            : t('Розгін: {value} g.', { value: fmt(ax / G, 2) })
          : t('Авто стоїть. Натисни гальмо або газ.');
    this.$('susp-pitch-anti-line').textContent =
      ax < -0.005 * G
        ? antiCaption({ pct: b.anti.braking[0], pitch: s.pitch, pitchNone: this.none.pitch, transferN: s.transferN, transferNoneN: this.none.transferN })
        : t('Антиклювання діє під час гальмування: натисни гальмо, щоб побачити, що воно змінює тангаж, а перенесення ваги — ні.');
    const shaft = shaftCaption(s, !b.propshaft && spec.rear.axle.driven && !spec.front.axle.driven);
    const el = this.$('susp-pitch-shaft');
    if (el.textContent !== shaft) el.textContent = shaft;
    // A live axle's unloaded wheel is the alarm; the independent rear's cancelling torque is not.
    el.classList.toggle('alarm', s.shaftOnAxle);
    if (shaft !== this.shownShaft) {
      this.shownShaft = shaft;
      this.$('susp-pitch-live').textContent = shaft;
    }
  }

  resize(): void {
    this.chart.resize();
  }
}
