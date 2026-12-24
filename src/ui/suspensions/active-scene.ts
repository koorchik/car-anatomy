// The active-suspension scene of the suspension page (suspensions plan, the active suspension (`active`), stage P14). The page's
// corner drives a fixed road of swells, a hump and a pothole with the damper the visitor picks, beside the same run
// with the passive damper; the 3D plays the chosen run back. The dash shows the body's height on the road for both
// and the body's response on the shaker's post for every mode, all through the invariant point. The numbers say what
// the mode did to comfort, body motion and grip, and what the actuator spent.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { CornerFrame } from '../../scene/suspension/corner-model.ts';
import {
  ACTIVE_DEFAULT, ACTIVE_MODES, ACTIVE_SETTLE_S, ACTIVE_SPEED_KMH, ActiveRun, activeCurves, clampActive, type ActiveCurves, type ActiveMode,
  type ActiveResult, type ActiveScene as ActiveSceneState,
} from '../../suspension/active-scene.ts';
import { newBumpSample, sampleTrace, traceSeconds } from '../../suspension/bump.ts';
import { ADAPTIVE_SCALES } from '../../suspension/damper-control.ts';
import type { ResolvedCorner } from '../../suspension/setup.ts';
import { ActiveStrip, activeLegendHtml } from './active-strip.ts';
import { FrfChart } from './frf-chart.ts';

/** Real milliseconds a frame may spend on the runs being computed, and steps between looks at the clock. Before the
 *  first pair is shown the dash is empty, so a frame may spend more. */
const BUDGET_MS = 6;
const FIRST_BUDGET_MS = 30;
const CHUNK = 1500;

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const activeModeLabel = (m: ActiveMode): string =>
  ({ passive: t('Пасивна'), adaptive: t('Адаптивна'), magneride: 'MagneRide', active: 'ABC', preview: t('ABC з камерою') })[m];

const settingLabel = (i: number): string => [t('М’яко'), t('Як є'), t('Твердо')][i]!;

const row = (id: string, label: string): string => `<dt>${label}</dt><dd id="${id}"></dd>`;

export const activePanelHtml = (): string => `<section class="susp-bump-controls susp-only-active">
      <h3>${t('Активна підвіска')}</h3>
      <p class="susp-caption">${t('Колесо з підвіскою двічі їде дорогою з довгими хвилями, горбом і ямою: з пасивним амортизатором і з вибраним. Що вміє амортизатор, яким керує комп’ютер, і чого не вміє жоден?')}</p>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Амортизатор')}</span></span>
        <div class="segmented susp-active-mode" role="group" aria-label="${t('Амортизатор')}" id="susp-active-mode">
          ${ACTIVE_MODES.map((m) => `<button type="button" data-v="${m}" aria-pressed="false">${activeModeLabel(m)}</button>`).join('')}
        </div>
      </div>
      <div class="susp-ctl" id="susp-active-setting-box">
        <span class="susp-ctl-head"><span>${t('Режим адаптивного амортизатора')}</span></span>
        <div class="segmented" role="group" aria-label="${t('Режим адаптивного амортизатора')}" id="susp-active-setting">
          ${ADAPTIVE_SCALES.map((_, i) => `<button type="button" data-v="${i}" aria-pressed="false">${settingLabel(i)}</button>`).join('')}
        </div>
      </div>
      <label class="susp-ctl" for="susp-active-speed">
        <span class="susp-ctl-head"><span>${t('Швидкість')}</span><output id="susp-active-speed-value" for="susp-active-speed"></output></span>
        <input type="range" id="susp-active-speed" min="${ACTIVE_SPEED_KMH[0]}" max="${ACTIVE_SPEED_KMH[1]}" step="5" />
      </label>
      <dl class="susp-readout">
        ${row('susp-active-comfort', t('Комфорт'))}
        ${row('susp-active-body', t('Рух кузова'))}
        ${row('susp-active-grip', t('Коливання навантаження шини'))}
        ${row('susp-active-power', t('Потужність актуатора'))}
      </dl>
      <p class="susp-note">${t('Комфорт — прискорення кузова, зважене за ISO 2631-1, як у сцені «Погана дорога». У дужках — зміна проти пасивного амортизатора на тій самій дорозі.')}</p>
      <p class="susp-caption" id="susp-active-caption"></p>
      <p class="susp-note">${t('Пасивна, адаптивна й MagneRide тільки гасять рух, енергії вони не додають. ABC штовхає кузов гідроциліндром під час рухів із частотою до 5 Гц, а камера читає дорогу на 15 м уперед. Виробники не публікують законів керування, тому тут класичний скайхук (Karnopp, 1974): сила, спрямована проти швидкості кузова в просторі. Межі адаптивної підвіски й MagneRide ілюстративні. Нахилу в поворот ця сцена з одним колесом не показує.')}</p>
    </section>`;

export const activeDashHtml = (): string => `<footer class="susp-dash susp-pair-dash" id="susp-active-dash" hidden>
      ${actionColumnHtml({ id: 'susp-active-action', label: t('Спочатку'), primaryId: 'susp-active-again' })}
      <section class="susp-dash-chart">
        ${activeLegendHtml()}
        <canvas id="susp-active-strip" aria-label="${t('Стрічка: дорога під колесом і висота кузова з пасивним і з вибраним амортизатором')}" role="img"></canvas>
      </section>
      <section class="susp-dash-chart">
        <canvas id="susp-active-frf" aria-label="${t('Графік: прискорення кузова на стенді залежно від частоти для кожного амортизатора')}" role="img"></canvas>
      </section>
      <p class="visually-hidden" id="susp-active-live" aria-live="polite"></p>
    </footer>`;

export class ActiveScene {
  private readonly root: HTMLElement;
  private readonly strip: ActiveStrip;
  private readonly frf: FrfChart;
  private readonly sample = newBumpSample();
  private readonly onChange: () => void;
  scene: ActiveSceneState = { ...ACTIVE_DEFAULT };
  private rc: ResolvedCorner | null = null;
  private curves: ActiveCurves | null = null;
  /** The runs being computed and the last finished pair, which plays until the next is ready. */
  private pending: { passive: ActiveRun; mode: ActiveRun } | null = null;
  private shown: { passive: ActiveRun; mode: ActiveRun } | null = null;
  /** The passive run for the corner and speed: kept while only the mode changes. */
  private passiveRun: ActiveRun | null = null;
  private tau = ACTIVE_SETTLE_S;

  constructor(root: HTMLElement, onChange: () => void) {
    this.root = root;
    this.onChange = onChange;
    this.strip = new ActiveStrip(this.$<HTMLCanvasElement>('susp-active-strip'));
    this.frf = new FrfChart(this.$<HTMLCanvasElement>('susp-active-frf'), 'bodyAcc', () => t('пунктир: інші амортизатори'));
    onSegment(this.$('susp-active-mode'), (v) => this.edit({ mode: v as ActiveMode }));
    onSegment(this.$('susp-active-setting'), (v) => this.edit({ adaptive: Number(v) }));
    this.$<HTMLInputElement>('susp-active-speed').addEventListener('input', (e) => this.edit({ speedKmh: Number((e.target as HTMLInputElement).value) }));
    this.writeControls();
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  /** Changes the scene as its controls do (and as checks in the browser may). */
  edit(patch: Partial<ActiveSceneState>): void {
    const before = this.scene;
    const next = clampActive({ ...this.scene, ...patch });
    const speed = next.speedKmh !== before.speedKmh;
    const adaptive = next.adaptive !== before.adaptive;
    if (!speed && !adaptive && next.mode === before.mode) return;
    this.scene = next;
    if (speed) this.passiveRun = null;
    if (adaptive && this.rc) this.curves = activeCurves(this.rc, next.adaptive);
    this.writeControls();
    // The adaptive setting changes only the adaptive run (and its pale curve): with another mode the runs stay.
    if (speed || next.mode !== before.mode || next.mode === 'adaptive') this.start();
    else this.drawCurves();
    this.onChange();
  }

  /** The corner the section resolved for the setup: its curves and both runs again. */
  setCorner(rc: ResolvedCorner): void {
    if (rc === this.rc) return;
    this.rc = rc;
    this.passiveRun = null;
    this.curves = activeCurves(rc, this.scene.adaptive);
    this.start();
  }

  /** The runs shown and whether new ones are being computed, for checks in the browser. */
  get state(): { scene: ActiveSceneState; passive: ActiveResult | null; mode: ActiveResult | null; computing: boolean; curves: ActiveCurves | null } {
    return { scene: this.scene, passive: this.shown?.passive.result ?? null, mode: this.shown?.mode.result ?? null, computing: this.pending !== null, curves: this.curves };
  }

  private start(): void {
    const rc = this.rc;
    if (!rc || !this.curves) return;
    const passive = this.passiveRun ?? new ActiveRun(rc, { ...this.scene, mode: 'passive' });
    this.passiveRun = passive;
    this.pending = { passive, mode: this.scene.mode === 'passive' ? passive : new ActiveRun(rc, this.scene) };
    this.drawCurves();
    this.writeStatus();
  }

  /** The frequency chart: the chosen mode bright, the others pale (the camera has no curve of its own). */
  private drawCurves(): void {
    if (!this.curves) return;
    const mode = this.scene.mode;
    const c = this.curves.curves;
    const others = ACTIVE_MODES.filter((m) => m !== mode && m !== 'preview' && !(mode === 'preview' && m === 'active'));
    this.frf.setCurves({ current: c[mode], references: others.map((m) => c[m]), body: this.curves.body, hop: this.curves.hop, invariant: this.curves.invariant });
    this.$('susp-active-legend-mode').textContent = t('Кузов, {mode}', { mode: activeModeLabel(mode) });
  }

  /** Computes the pending runs for at most a few milliseconds; swaps them in when both are done. */
  compute(): void {
    const p = this.pending;
    if (!p) return;
    const started = performance.now();
    const budget = this.shown ? BUDGET_MS : FIRST_BUDGET_MS;
    while (performance.now() - started < budget) {
      const run = !p.passive.done ? p.passive : p.mode;
      if (run.advance(CHUNK) && run === p.mode) break;
    }
    if (!p.passive.done || !p.mode.done) return;
    this.pending = null;
    this.shown = p;
    if (this.tau > traceSeconds(p.mode.trace)) this.tau = ACTIVE_SETTLE_S;
    this.strip.set(p.passive.trace, p.mode === p.passive ? null : p.mode.trace);
    this.writeNumbers();
    this.writeStatus();
  }

  /** The road the 3D should show (null until the first run is ready). */
  get road(): ActiveRun['road'] | null {
    return this.shown?.mode.road ?? null;
  }

  /** Plays the chosen run: `dt` simulated seconds (null: rest at the start, for a snapshot). False before the first run. */
  frame(dt: number | null, f: CornerFrame): boolean {
    const run = this.shown?.mode;
    if (!run) return false;
    const end = traceSeconds(run.trace);
    if (dt === null) this.tau = ACTIVE_SETTLE_S;
    else {
      this.tau += dt;
      if (this.tau > end) this.tau = ACTIVE_SETTLE_S;
    }
    const s = sampleTrace(run.trace, this.tau, this.sample);
    f.travel = s.travel;
    f.bodyZ = s.bodyZ;
    f.roadX = s.x;
    f.roadLift = 0;
    f.rack = 0;
    f.spin = s.x / run.corner.wheelCentreZM;
    f.springN = s.springN;
    f.damperN = s.damperN;
    f.stopN = s.stopN;
    f.tyreN = s.tyreN;
    this.strip.draw(this.tau);
    return true;
  }

  /** Seconds of the measured part played so far, for the clock. */
  get clockS(): number {
    return Math.max(0, this.tau - ACTIVE_SETTLE_S);
  }

  restart(): void {
    this.tau = ACTIVE_SETTLE_S;
  }

  resize(): void {
    this.strip.resize();
    this.frf.resize();
  }

  private writeControls(): void {
    setSegment(this.$('susp-active-mode'), this.scene.mode);
    setSegment(this.$('susp-active-setting'), String(this.scene.adaptive));
    this.$('susp-active-setting-box').hidden = this.scene.mode !== 'adaptive';
    const speed = this.$<HTMLInputElement>('susp-active-speed');
    if (document.activeElement !== speed) speed.value = String(this.scene.speedKmh);
    this.$('susp-active-speed-value').textContent = t('{value} км/год', { value: fmt(this.scene.speedKmh, 0) });
  }

  private writeStatus(): void {
    this.root.querySelector('#susp-active-dash')?.classList.toggle('stale', this.pending !== null && this.shown !== null);
    // Until the first pair is ready the numbers say so, instead of standing empty.
    if (!this.shown && this.pending) this.$('susp-active-comfort').textContent = t('рахую проїзд…');
  }

  private writeNumbers(): void {
    const p = this.shown?.passive.result;
    const m = this.shown?.mode.result;
    if (!p || !m) return;
    const rel = (a: number, b: number): string => {
      const d = a / b - 1;
      return t('{value} %', { value: `${d >= 0 ? '+' : '−'}${fmt(Math.abs(d) * 100, 0)}` });
    };
    const passive = this.shown!.mode === this.shown!.passive;
    this.$('susp-active-comfort').textContent = passive
      ? t('{value} м/с²', { value: fmt(m.comfortAw, 2) })
      : t('{value} м/с² ({change})', { value: fmt(m.comfortAw, 2), change: rel(m.comfortAw, p.comfortAw) });
    this.$('susp-active-body').textContent = passive
      ? t('{value} мм', { value: fmt(m.bodyRmsM * 1000, 1) })
      : t('{value} мм ({change})', { value: fmt(m.bodyRmsM * 1000, 1), change: rel(m.bodyRmsM, p.bodyRmsM) });
    this.$('susp-active-grip').textContent = passive
      ? t('{value} %', { value: fmt(m.load.dlc * 100, 0) })
      : t('{value} % (пасивна {passive} %)', { value: fmt(m.load.dlc * 100, 0), passive: fmt(p.load.dlc * 100, 0) });
    this.$('susp-active-power').textContent = m.actuatorPeakW > 0
      ? t('у середньому {mean} Вт, пік {peak} Вт', { mean: fmt(m.actuatorMeanW, 0), peak: fmt(m.actuatorPeakW, 0) })
      : t('немає: амортизатор лише гасить');
    this.$('susp-active-caption').textContent = this.caption(p, m);
    const live = this.$('susp-active-live');
    const line = t('{mode}: рух кузова {value} мм.', { mode: activeModeLabel(this.scene.mode), value: fmt(m.bodyRmsM * 1000, 1) });
    if (live.textContent !== line) live.textContent = line;
  }

  private caption(p: ActiveResult, m: ActiveResult): string {
    const c = this.curves!;
    const hop = fmt(c.invariant.hz, 1);
    switch (this.scene.mode) {
      case 'passive':
        return t('Одна характеристика на все: м’якша краще ізолює дрібні нерівності, твердіша тримає кузов на хвилях. Графік праворуч показує ціну: резонанс кузова близько {body} Гц.', { body: fmt(c.body.hz, 1) });
      case 'adaptive': {
        const setting = this.scene.adaptive;
        if (ADAPTIVE_SCALES[setting] === 1) return t('«Як є» — заводська характеристика, тож цифри ті самі, що з пасивним. Адаптивний перемикає характеристику під дорогу, але між перемиканнями працює як звичайний пасивний.');
        const comfier = m.comfortAw < p.comfortAw;
        const calmer = m.bodyRmsM < p.bodyRmsM;
        if (setting === 0) {
          if (comfier && !calmer) return t('М’якший — це та сама характеристика, лише інакше масштабована. Дрібні нерівності він ізолює краще, і комфорт кращий, але кузов на хвилях розгойдується сильніше.');
          if (!comfier && !calmer) return t('М’якший чи твердіший — це та сама характеристика, лише інакше масштабована. На довгих хвилях кузов на м’якому розгойдується сильніше: комфорт тут гірший, ніж із заводським.');
        } else if (calmer && !comfier) {
          return t('Твердіший тримає кузов на хвилях, і рух кузова менший, але дрібні нерівності він передає в салон: комфорт гірший, ніж із заводським.');
        }
        return t('Адаптивний перемикає характеристику під дорогу, але між перемиканнями працює як звичайний пасивний.');
      }
      case 'magneride': {
        const head = m.bodyRmsM < p.bodyRmsM
          ? t('MagneRide міняє опір за мілісекунди й гасить кузов, як «гак у небі», але штовхати не вміє: коли скайхук просить тягнути, він дає найменший опір.')
          : t('MagneRide міняє опір за мілісекунди, як «гак у небі», але штовхати не вміє: коли скайхук просить тягнути, він дає найменший опір. Прискорення кузова менші, тому комфорт кращий, але на цій швидкості висота кузова на хвилях гуляє навіть більше, ніж із пасивним.');
        const wheel = m.load.dlc > p.load.dlc
          ? t('Колесу він не допомагає: на {hop} Гц усі криві графіка проходять через незмінну точку, а з найменшим опором колесо підстрибує ще сильніше, тому навантаження шини коливається більше.', { hop })
          : t('Колесу він не допомагає: на {hop} Гц усі криві графіка проходять через незмінну точку.', { hop });
        return `${head} ${wheel}`;
      }
      case 'active':
        return t('Гідроциліндр штовхає кузов проти його руху, тому кузов спокійніший, ніж з будь-яким амортизатором. Але на {hop} Гц, частоті підскоку колеса, і він нічого не вдіє: це незмінна точка, і зсунути її можуть лише маса колеса й жорсткість шини.', { hop });
      case 'preview':
        return t('Камера бачить хвилю раніше, ніж до неї доїде колесо, і циліндр встигає підняти чи опустити колесо заздалегідь: кузов майже пливе над дорогою. Плата — енергія: пік {peak} Вт на одному колесі.', { peak: fmt(m.actuatorPeakW, 0) });
    }
  }
}
