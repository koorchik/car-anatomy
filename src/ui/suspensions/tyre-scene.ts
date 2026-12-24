// The tyre scene of the suspension page (`?s=tyre`, suspensions plan, the tyre scene, stage 11). The sliders set the
// load, the slip angle, the slip along and the camber of one left tyre; the dash shows its contact patch as the brush
// model has it and the side force against slip angle at four loads; the panel adds the force along, the friction
// ellipse, the aligning moment, what camber does in the model's numbers, the sidewall code that builds the 3D wheel,
// the radial or bias carcass of the cut tyre, the static pressure and the article. All the numbers come from the
// Magic Formula of the site (src/vehicle/tyre.ts); none is written by hand.
//
// The pressure is the corner's: the scene writes it through the Setup panel, so the bump scene uses the same tyre
// stiffness (the build order, P1a moved the pressure law there).

import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { paintPatch, SLIDE_COLOR, STICK_COLOR } from '../../scene/suspension/patch-paint.ts';
import { TyreModel, type Carcass } from '../../scene/suspension/tyre-model.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { tyreAt, type Tyre } from '../../vehicle/tyre.ts';
import { aligningCurve, aligningPeak, camberNumbers, frictionEnvelope, lateralCurve, lateralPeak, longitudinalCurve, span, tyrePoint, type CamberNumbers } from '../../vehicle/tyre-curves.ts';
import { verticalStiffness } from '../../vehicle/tyre-data.ts';
import { contactPatch, type ContactPatch } from '../../vehicle/tyre-patch.ts';
import { loadRatio, sizedVertical } from '../../vehicle/tyre-rating.ts';
import { decodeSidewall, isInchSize, type SidewallCode } from '../../vehicle/tyre-sidewall.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { Chart, type Series } from '../widgets/line-chart.ts';
import { tyreArticleHtml } from './tyre-article.ts';

const DEG = Math.PI / 180;

/** The load a tyre of the scene's first size is fitted to (tyreAt), N: a wheel of a 1630 kg car. The slider moves the
 *  load away from it, and another size takes the load it is made for next to this one (tyre-rating.ts). */
export const FIT_LOAD_N = 4000;
/** Ranges of the sliders (suspensions plan, the tyre scene, steps 1, 4 and 7). */
export const TYRE_RANGES = {
  loadKn: [2, 8],
  alphaDeg: [0, 15],
  kappaPct: [-30, 30],
  camberDeg: [-5, 3.5],
  pressurePct: [-30, 30],
} as const;
/** The four loads of the side-force chart, kN. */
const LOADS_KN = [2, 4, 6, 8] as const;
const LOAD_COLORS = ['#7fb3d5', '#93c47d', '#ffd966', '#f6a04d'] as const;
/** Width of the tread on the road as a share of the section width (our estimate, for the picture only). */
const TREAD_SHARE = 0.8;
/** Codes to try, one click each. */
const SAMPLE_CODES = ['245/40 R18 97Y', '205/55 R16 91V', '185/80 R14 90T', '315/30 R21 105Y'] as const;
const DEFAULT_CODE = SAMPLE_CODES[0];
const TYRE_CHOICES: readonly TyreId[] = ['classic', 'street', 'semi', 'slick'];

/** The page's heading while the scene is shown. */
export const TYRE_HEADING = { title: t('Шина'), sub: t('Одна шина на скляній дорозі: сили, пляма контакту й будова') };

const ALPHAS = span(0, 15, 121);
const KAPPAS = span(-0.3, 0.3, 121);

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v: number, digits: number): string => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? `+${fmt(r, digits)}` : r < 0 ? `−${fmt(-r, digits)}` : fmt(0, digits);
};

const tyreLabel = (id: TyreId): string => TYRE_NAMES[id];

export interface TyreState {
  tyre: TyreId;
  loadKn: number;
  alphaDeg: number;
  kappaPct: number;
  camberDeg: number;
  code: string;
  carcass: Carcass;
  /** Pressure as a change from the nominal, %. */
  pressurePct: number;
}

export const TYRE_DEFAULT: TyreState = { tyre: 'street', loadKn: 4, alphaDeg: 4, kappaPct: 0, camberDeg: 0, code: DEFAULT_CODE, carcass: 'radial', pressurePct: 0 };

/**
 * A state after an edit from the panel. Slider values are held inside their ranges, but the pressure only when the edit
 * sets it: the corner's pressure, which the scene takes on show, may lie outside the slider (the Setup panel reaches
 * 1.2–3.5 bar), and another slider must not cut it without writing to the corner.
 */
export function editTyreState(state: TyreState, patch: Partial<TyreState>): TyreState {
  const clamp = (v: number, [a, b]: readonly [number, number]): number => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : a);
  const next = { ...state, ...patch };
  next.loadKn = clamp(next.loadKn, TYRE_RANGES.loadKn);
  next.alphaDeg = clamp(next.alphaDeg, TYRE_RANGES.alphaDeg);
  next.kappaPct = clamp(next.kappaPct, TYRE_RANGES.kappaPct);
  next.camberDeg = clamp(next.camberDeg, TYRE_RANGES.camberDeg);
  if (patch.pressurePct !== undefined) next.pressurePct = clamp(patch.pressurePct, TYRE_RANGES.pressurePct);
  if (!TYRE_CHOICES.includes(next.tyre)) next.tyre = state.tyre;
  return next;
}

/** The caption under the readout, chosen by the shares as the readout rounds them, so the two never disagree. */
export function patchCaption(adhesion: number): string {
  const stick = Math.round(adhesion * 100);
  if (stick <= 0) return t('Ковзає вся пляма: шина на межі, і більший кут уже не дає більшої сили.');
  if (stick >= 98) return t('Протектор майже всюди прилиплий: шина котиться без помітного ковзання.');
  return t('Протектор прилип у передніх {stick} % плями й ковзає в задніх {slide} %. З ростом кута червона зона росте від задньої кромки.', { stick: fmt(stick, 0), slide: fmt(100 - stick, 0) });
}

/** What the panel's numbers and the dash's picture need, for one state of the sliders. */
export interface TyreReading {
  fx: number;
  fy: number;
  mz: number;
  patch: ContactPatch;
  code: SidewallCode;
  ktNm: number;
}

/** The size of a state's code, or the first size where the text is no code. */
const codeOf = (code: string): SidewallCode => decodeSidewall(code) ?? decodeSidewall(DEFAULT_CODE)!;

/** The tyre of a state: its kind, made for the load its size carries next to the scene's first size. */
export const fitTyre = (s: Pick<TyreState, 'tyre' | 'code'>): Tyre =>
  tyreAt(s.tyre, FIT_LOAD_N * loadRatio(codeOf(s.code).size, codeOf(DEFAULT_CODE).size));

/** The scene's numbers for a state, without the page: tested and used by the panel. */
export function readTyre(s: TyreState, fitted: Tyre = fitTyre(s)): TyreReading {
  const code = codeOf(s.code);
  const vertical = sizedVertical(s.tyre, code.size);
  const ktNm = verticalStiffness(vertical, vertical.nominalBar * (1 + s.pressurePct / 100));
  const fz = s.loadKn * 1000;
  const p = tyrePoint(fitted.set, fz, s.alphaDeg * DEG, s.kappaPct / 100, s.camberDeg * DEG);
  const patch = contactPatch({
    set: fitted.set,
    fz,
    alpha: s.alphaDeg * DEG,
    kappa: s.kappaPct / 100,
    camber: s.camberDeg * DEG,
    freeRadiusM: code.outerDiameterMm / 2000,
    ktNm,
    widthM: (code.size.widthMm / 1000) * TREAD_SHARE,
  });
  return { fx: p.fx, fy: p.fy, mz: p.mz, patch, code, ktNm };
}

const slider = (id: string, label: string, min: number, max: number, step: number, value: number): string => `<label class="susp-ctl" for="${id}">
      <span class="susp-ctl-head"><span>${label}</span><output id="${id}-value" for="${id}"></output></span>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" />
    </label>`;

const row = (id: string, label: string): string => `<dt>${label}</dt><dd id="${id}"></dd>`;

export const tyreDashHtml = (): string => `<footer class="susp-dash susp-tyre-dash" id="tyre-dash" hidden>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend">
          <span style="--c: ${STICK_COLOR}">${t('Протектор прилип')}</span>
          <span style="--c: ${SLIDE_COLOR}">${t('Протектор ковзає')}</span>
          <span class="tyre-dash-note" id="tyre-patch-note"></span>
        </div>
        <canvas id="tyre-patch" role="img" aria-label="${t('Пляма контакту згори: рух праворуч, зелена зона зчеплення від передньої кромки, червона зона ковзання від задньої')}"></canvas>
      </section>
      <section class="susp-dash-chart">
        <div class="susp-strip-legend">
          ${LOADS_KN.map((kn, i) => `<span style="--c: ${LOAD_COLORS[i]}">${t('{value} кН', { value: fmt(kn, 0) })}</span>`).join('')}
        </div>
        <canvas id="tyre-lateral" role="img" aria-label="${t('Бічна сила від кута відведення на чотирьох навантаженнях')}"></canvas>
      </section>
    </footer>`;

export const tyrePanelHtml = (): string => `<section class="susp-bump-controls susp-only-tyre" aria-labelledby="tyre-title">
      <h3 id="tyre-title">${t('Шина')}</h3>
      <div class="segmented" role="group" aria-label="${t('Шини')}" id="tyre-choice">
        ${TYRE_CHOICES.map((id) => `<button type="button" data-v="${id}" aria-pressed="false">${tyreLabel(id)}</button>`).join('')}
      </div>
      ${slider('tyre-load', t('Навантаження'), TYRE_RANGES.loadKn[0], TYRE_RANGES.loadKn[1], 0.1, TYRE_DEFAULT.loadKn)}
      ${slider('tyre-alpha', t('Кут відведення'), TYRE_RANGES.alphaDeg[0], TYRE_RANGES.alphaDeg[1], 0.1, TYRE_DEFAULT.alphaDeg)}
      ${slider('tyre-kappa', t('Поздовжнє ковзання'), TYRE_RANGES.kappaPct[0], TYRE_RANGES.kappaPct[1], 0.5, TYRE_DEFAULT.kappaPct)}
      ${slider('tyre-camber', t('Розвал'), TYRE_RANGES.camberDeg[0], TYRE_RANGES.camberDeg[1], 0.1, TYRE_DEFAULT.camberDeg)}
      <dl class="susp-readout" id="tyre-readout">
        ${row('tyre-r-fy', t('Бічна сила'))}
        ${row('tyre-r-fx', t('Поздовжня сила'))}
        ${row('tyre-r-mz', t('Стабілізуючий момент'))}
        ${row('tyre-r-stick', t('Пляма в зчепленні'))}
        ${row('tyre-r-patch', t('Пляма, довжина × ширина'))}
      </dl>
      <p class="susp-caption" id="tyre-caption"></p>
      <p class="susp-note">${t('Коли всі повзунки на нулі, сили не зовсім нульові: справжня шина трохи тягне вбік і рівно, бо так лежать її нитки й так її зроблено.')}</p>
    </section>
    <section class="susp-only-tyre tyre-charts">
      <h3>${t('Сила вздовж і еліпс тертя')}</h3>
      <canvas class="tyre-chart" id="tyre-long" role="img" aria-label="${t('Поздовжня сила від ковзання')}"></canvas>
      <canvas class="tyre-chart tyre-chart-square" id="tyre-ellipse" role="img" aria-label="${t('Еліпс тертя: найбільша сила в кожному напрямку й поточна точка')}"></canvas>
      <p class="susp-note">${t('Еліпс — найбільша сила, яку шина дає в кожному напрямку на цьому навантаженні. Точка — сила зараз: що більше ковзання вздовж, то менше лишається вбік.')}</p>
      <h3>${t('Стабілізуючий момент')}</h3>
      <canvas class="tyre-chart" id="tyre-mz" role="img" aria-label="${t('Стабілізуючий момент від кута відведення')}"></canvas>
      <p class="susp-note" id="tyre-mz-note"></p>
    </section>
    <section class="susp-only-tyre">
      <h3>${t('Розвал у числах моделі')}</h3>
      <p id="tyre-camber-note"></p>
    </section>
    <section class="susp-only-tyre tyre-code">
      <h3>${t('Напис на боковині')}</h3>
      <label class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Розмір і індекси')}</span></span>
        <input type="text" id="tyre-code" value="${DEFAULT_CODE}" spellcheck="false" autocomplete="off" inputmode="text" />
      </label>
      <div class="tyre-code-samples">
        ${SAMPLE_CODES.map((c) => `<button type="button" class="btn" data-code="${c}">${c}</button>`).join('')}
      </div>
      <dl class="susp-readout" id="tyre-decoded"></dl>
      <p class="susp-note">${t('3D-колесо будується саме з цих чисел. Ширина обода й протектора — наша оцінка для малюнка.')}</p>
    </section>
    <section class="susp-only-tyre">
      <h3>${t('Будова шини')}</h3>
      <div class="segmented" role="group" aria-label="${t('Каркас')}" id="tyre-carcass">
        <button type="button" data-v="radial" aria-pressed="true">${t('Радіальна')}</button>
        <button type="button" data-v="bias" aria-pressed="false">${t('Діагональна')}</button>
      </div>
      <p>${t('У «Рентгені» шину розрізано: протектор, сталевий брекер, каркас із нитками, борт із бортовим дротом, боковина й герметичний шар. Клацни шар, щоб дізнатися, що він робить.')}</p>
      <button type="button" class="btn" id="tyre-xray">${t('Показати розріз')}</button>
      <p class="susp-note" id="tyre-carcass-note"></p>
    </section>
    <section class="susp-only-tyre">
      <h3>${t('Тиск у шині')}</h3>
      ${slider('tyre-pressure', t('Тиск'), TYRE_RANGES.pressurePct[0], TYRE_RANGES.pressurePct[1], 1, 0)}
      <dl class="susp-readout">
        ${row('tyre-r-kt', t('Вертикальна жорсткість'))}
        ${row('tyre-r-defl', t('Прогин шини'))}
        ${row('tyre-r-len', t('Довжина плями'))}
      </dl>
      <p class="susp-note">${t('Оцінка: жорсткість росте лінійно з тиском, k = k₀·(1 + 0,8·Δp/p₀), а довжина плями йде за прогином шини δ = F/k за Magic Formula 6.1 з числами однієї виміряної шини. Від розміру шини залежать і її жорсткість, і навантаження, на яке її розраховано. Бічної й поздовжньої сили тиск у цій сцені не змінює, хоча насправді змінює: у тесті на стенді дорожня шина з тиском на 20 % вищим була під великим навантаженням жорсткіша вбік на 10 %, а на межі тримала майже стільки ж. Тиск спільний зі сценою «Перешкода» й панеллю «Налаштувати».')}</p>
    </section>`;

/** The scene's article, in the panel's tab about the suspension. */
export const tyreAboutHtml = (): string => `<div class="susp-only-tyre">${tyreArticleHtml()}</div>`;

/** The scene: its state, its model and its charts. The section shows it and tells it when it is shown or resized. */
export class TyreScene {
  readonly model: TyreModel;
  private readonly root: HTMLElement;
  private readonly pressure: { get(): number; set(pct: number): void };
  private state: TyreState = { ...TYRE_DEFAULT };
  private fitted: Tyre = fitTyre(TYRE_DEFAULT);
  private readonly charts: { patch: HTMLCanvasElement; lateral: Chart; long: Chart; ellipse: Chart; mz: Chart };
  private patchSize = { w: 0, h: 0 };
  private dirty = true;
  private reading!: TyreReading;
  /** Curves and peaks of the current tyre, load and camber: the slip sliders move only the point and its own curves. */
  private curves: Curves | null = null;
  private slipCurves: SlipCurves | null = null;

  /**
   * `root` holds tyrePanelHtml() and tyreDashHtml(); `pressure` reads and writes the corner's pressure as a change
   * from the nominal, %.
   */
  constructor(root: HTMLElement, pressure: { get(): number; set(pct: number): void }, onView: () => void) {
    this.root = root;
    this.pressure = pressure;
    const code = decodeSidewall(DEFAULT_CODE)!;
    this.model = new TyreModel({ size: code.size, carcass: 'radial' });
    // Posed at once, standing on the road at its loaded height: the stage frames a model by its bounds when it gets
    // it, before the scene's first frame, and an unposed wheel has its centre on the road.
    const start = readTyre(TYRE_DEFAULT, this.fitted);
    this.model.update({ alpha: TYRE_DEFAULT.alphaDeg * DEG, camber: TYRE_DEFAULT.camberDeg * DEG, patch: start.patch });
    this.charts = {
      patch: this.$<HTMLCanvasElement>('tyre-patch'),
      lateral: new Chart(this.$<HTMLCanvasElement>('tyre-lateral')),
      long: new Chart(this.$<HTMLCanvasElement>('tyre-long')),
      ellipse: new Chart(this.$<HTMLCanvasElement>('tyre-ellipse')),
      mz: new Chart(this.$<HTMLCanvasElement>('tyre-mz')),
    };
    const input = (id: string, key: 'loadKn' | 'alphaDeg' | 'kappaPct' | 'camberDeg'): void => {
      this.$<HTMLInputElement>(id).addEventListener('input', (e) => this.edit({ [key]: Number((e.target as HTMLInputElement).value) }));
    };
    input('tyre-load', 'loadKn');
    input('tyre-alpha', 'alphaDeg');
    input('tyre-kappa', 'kappaPct');
    input('tyre-camber', 'camberDeg');
    this.$<HTMLInputElement>('tyre-pressure').addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      this.pressure.set(pct);
      this.edit({ pressurePct: pct });
    });
    onSegment(this.$('tyre-choice'), (v) => this.edit({ tyre: v as TyreId }));
    onSegment(this.$('tyre-carcass'), (v) => this.edit({ carcass: v as Carcass }));
    this.$<HTMLInputElement>('tyre-code').addEventListener('input', (e) => this.editCode((e.target as HTMLInputElement).value));
    this.$('tyre-code').closest('section')!.querySelectorAll<HTMLButtonElement>('[data-code]').forEach((b) =>
      b.addEventListener('click', () => {
        this.$<HTMLInputElement>('tyre-code').value = b.dataset.code!;
        this.editCode(b.dataset.code!);
      }),
    );
    this.$('tyre-xray').addEventListener('click', onView);
  }

  /** The state of the sliders, for checks in the browser. */
  get current(): TyreState {
    return { ...this.state };
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  /** Changes the scene as the panel would. Out-of-range numbers are held at the ends. */
  edit(patch: Partial<TyreState>): void {
    const next = editTyreState(this.state, patch);
    if (next.tyre !== this.state.tyre || next.code !== this.state.code) {
      this.fitted = fitTyre(next);
      this.curves = null;
      this.slipCurves = null;
    }
    this.state = next;
    this.dirty = true;
  }

  /**
   * A new sidewall code. Its R or D also turns the cut tyre's carcass, so the 3D does not show a radial tyre for a
   * code that reads «diagonal»; B (bias-belted) keeps the switch as it is, since it has a belt the bias drawing lacks.
   */
  editCode(code: string): void {
    const c = decodeSidewall(code);
    this.edit(c?.construction === 'radial' ? { code, carcass: 'radial' } : c?.construction === 'bias' ? { code, carcass: 'bias' } : { code });
  }

  /**
   * The scene comes on: it takes the corner's pressure, which the Setup panel may have changed meanwhile, as it is,
   * even beyond the scene's slider, so the two never show different pressures.
   */
  show(): void {
    const pct = Math.round(this.pressure.get());
    if (Number.isFinite(pct)) this.state = { ...this.state, pressurePct: pct };
    this.dirty = true;
  }

  /** Takes the canvases' sizes after a layout and draws again. */
  resize(): void {
    const c = this.charts.patch;
    const box = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.patchSize = { w: Math.max(1, Math.round(box.width)), h: Math.max(1, Math.round(box.height)) };
    c.width = Math.round(this.patchSize.w * dpr);
    c.height = Math.round(this.patchSize.h * dpr);
    c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.charts.lateral.resize();
    this.charts.long.resize();
    this.charts.ellipse.resize();
    this.charts.mz.resize();
    this.dirty = true;
  }

  /** Each frame while shown: the scene is still, so it only redraws after a change. */
  frame(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const s = this.state;
    const r = readTyre(s, this.fitted);
    this.reading = r;
    this.model.setLook({ size: r.code.size, carcass: s.carcass });
    this.model.update({ alpha: s.alphaDeg * DEG, camber: s.camberDeg * DEG, patch: r.patch });
    this.writeControls();
    this.writeNumbers();
    this.drawPatch();
    this.drawCharts();
  }

  private writeControls(): void {
    const s = this.state;
    const put = (id: string, value: number, text: string): void => {
      const el = this.$<HTMLInputElement>(id);
      if (document.activeElement !== el && Number(el.value) !== value) el.value = String(value);
      this.$(`${id}-value`).textContent = text;
    };
    put('tyre-load', s.loadKn, t('{value} кН', { value: fmt(s.loadKn, 1) }));
    put('tyre-alpha', s.alphaDeg, `${fmt(s.alphaDeg, 1)}°`);
    put('tyre-kappa', s.kappaPct, `${signed(s.kappaPct, 1)} %`);
    put('tyre-camber', s.camberDeg, `${signed(s.camberDeg, 1)}°`);
    const vertical = sizedVertical(s.tyre, null);
    put('tyre-pressure', s.pressurePct, t('{bar} бар ({pct} %)', { bar: fmt(vertical.nominalBar * (1 + s.pressurePct / 100), 2), pct: signed(s.pressurePct, 0) }));
    setSegment(this.$('tyre-choice'), s.tyre);
    setSegment(this.$('tyre-carcass'), s.carcass);
  }

  private writeNumbers(): void {
    const s = this.state;
    const r = this.reading;
    const p = r.patch;
    const text = (id: string, v: string): void => {
      this.$(id).textContent = v;
    };
    text('tyre-r-fy', t('{value} кН', { value: signed(r.fy / 1000, 2) }));
    text('tyre-r-fx', t('{value} кН', { value: signed(r.fx / 1000, 2) }));
    text('tyre-r-mz', t('{value} Н·м', { value: signed(r.mz, 0) }));
    text('tyre-r-stick', `${fmt(Math.round(p.adhesion * 100), 0)} %`);
    text('tyre-r-patch', t('{length} × {width} мм', { length: fmt(p.lengthM * 1000, 0), width: fmt(p.widthM * 1000, 0) }));
    text('tyre-r-kt', t('{value} кН/м', { value: fmt(r.ktNm / 1000, 0) }));
    text('tyre-r-defl', t('{value} мм', { value: fmt(p.deflectionM * 1000, 1) }));
    text('tyre-r-len', t('{value} мм', { value: fmt(p.lengthM * 1000, 0) }));
    text('tyre-caption', patchCaption(p.adhesion));
    text('tyre-patch-note', t('Ковзає {slide} % плями', { slide: fmt(100 - Math.round(p.adhesion * 100), 0) }));
    // Camber in the model's numbers at this load.
    const cam = this.curvesNow().camber;
    text('tyre-camber-note', t('1° розвалу дає стільки ж бічної сили, скільки {slip}° кута відведення. −2° на зовнішньому колесі, тобто нахил у бік сили: пік бічної сили {gain} %. Ті самі 2° від сили, як у внутрішнього колеса: {loss} %. На {load} кН, шина «{tyre}».', {
      slip: fmt(cam.slipPerCamber, 2),
      gain: signed(cam.gainPct, 1),
      loss: signed(cam.lossPct, 1),
      load: fmt(s.loadKn, 1),
      tyre: tyreLabel(s.tyre),
    }));
    text('tyre-carcass-note', s.carcass === 'radial'
      ? t('Радіальна: нитки каркаса йдуть поперек, під 90° до напрямку кочення, а протектор тримає сталевий брекер. Так зроблено майже всі сучасні легкові шини.')
      : t('Діагональна: два шари ниток перехрещуються під кутом близько {deg}° до напрямку кочення (оцінка, у різних шин 30–40°), брекера немає. Боковина й протектор гнуться разом, тому пляма мнеться більше.', { deg: fmt(35, 0) }));
    const c = r.code;
    const rows: Array<[string, string]> = [
      [t('Ширина профілю'), t('{value} мм', { value: fmt(c.size.widthMm, 0) })],
      [t('Висота боковини'), c.aspectAssumed ? t('близько {value} мм: у написі її немає, старі шини мали 80–82 % ширини', { value: fmt(c.sidewallMm, 0) }) : t('{value} мм ({aspect} % ширини)', { value: fmt(c.sidewallMm, 0), aspect: fmt(c.size.aspect, 0) })],
      [t('Будова каркаса'), c.construction === 'radial' ? t('R — радіальна') : c.construction === 'bias-belted' ? t('B — діагональна з брекером') : t('D — діагональна')],
      [t('Діаметр обода'), t('{inch}″ = {value} мм', { inch: fmt(c.size.rimIn, 0), value: fmt(c.rimMm, 0) })],
      [t('Повний діаметр колеса'), t('{value} мм', { value: fmt(c.outerDiameterMm, 0) })],
      [t('Індекс навантаження'), c.loadIndex === null ? '—' : c.loadKg === null ? String(c.loadIndex) : t('{index}: до {kg} кг на шину', { index: String(c.loadIndex), kg: fmt(c.loadKg, 0) })],
      [t('Індекс швидкості'), c.speedSymbol === null ? '—' : c.speedAbove ? t('{symbol}: понад {kmh} км/год', { symbol: c.speedSymbol, kmh: fmt(c.speedKmh!, 0) }) : t('{symbol}: до {kmh} км/год', { symbol: c.speedSymbol, kmh: fmt(c.speedKmh!, 0) })],
    ];
    const valid = decodeSidewall(s.code) !== null;
    this.$('tyre-decoded').innerHTML =
      (valid ? '' : `<dt class="tyre-code-bad">${isInchSize(s.code) ? t('Це розмір у дюймах, а ми розбираємо метричний напис; показано {code}', { code: DEFAULT_CODE }) : t('Не схоже на розмір шини; показано {code}', { code: DEFAULT_CODE })}</dt><dd></dd>`) +
      rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }

  private drawPatch(): void {
    const c = this.charts.patch;
    const ctx = c.getContext('2d');
    const { w, h } = this.patchSize;
    if (!ctx || w < 20 || h < 20) return;
    ctx.clearRect(0, 0, w, h);
    const p = this.reading.patch;
    // The patch keeps its true proportions, as large as the box allows, with room for the arrow of travel. Seen from
    // above with the travel to the right, up is the wheel's left, as paintPatch draws it; travel to the left would
    // mirror the drag.
    const ratio = p.widthM > 0 && p.lengthM > 0 ? p.widthM / p.lengthM : 1;
    let pw = w - 48;
    let ph = pw * ratio;
    if (ph > h - 16) {
      ph = h - 16;
      pw = ph / ratio;
    }
    const x0 = (w - pw) / 2 - 14;
    const y0 = (h - ph) / 2;
    paintPatch(ctx, { phi: p.phi, across: p.dirY, x0, y0, w: pw, h: ph, leadRight: true, lines: true });
    // The direction of travel: to the right, where the leading edge is.
    ctx.strokeStyle = 'rgba(241, 239, 230, 0.8)';
    ctx.fillStyle = 'rgba(241, 239, 230, 0.8)';
    ctx.lineWidth = 1.5;
    const ay = y0 + ph / 2;
    const x1 = x0 + pw;
    ctx.beginPath();
    ctx.moveTo(x1 + 6, ay);
    ctx.lineTo(x1 + 26, ay);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1 + 30, ay);
    ctx.lineTo(x1 + 22, ay - 4);
    ctx.lineTo(x1 + 22, ay + 4);
    ctx.closePath();
    ctx.fill();
  }

  /** The curves of this tyre, load and camber, computed again only when one of the three changes. */
  private curvesNow(): Curves {
    const s = this.state;
    const key = `${s.tyre}|${s.loadKn}|${s.camberDeg}`;
    if (this.curves?.key === key) return this.curves;
    const set = this.fitted.set;
    const camber = s.camberDeg * DEG;
    const fz = s.loadKn * 1000;
    // Side force at the four loads, rolling without slip along: the load sensitivity of the tyre.
    const lateral: Series[] = LOADS_KN.map((l, i) => ({ xs: ALPHAS, ys: kn(lateralCurve(set, l * 1000, camber, ALPHAS)), color: LOAD_COLORS[i]!, width: 1.6 }));
    this.curves = {
      key,
      lateral,
      envelope: frictionEnvelope(set, fz, camber, 48),
      // The moment's lesson is the cornering wheel's, without slip along: with it the side force has no peak to quote.
      aligning: aligningCurve(set, fz, camber, ALPHAS),
      aligningPeak: aligningPeak(set, fz, camber),
      lateralPeak: lateralPeak(set, fz, camber),
      camber: camberNumbers(set, fz, 2),
    };
    return this.curves;
  }

  /**
   * The curves the readout's point lies on: side force against slip angle at the slip along, force along against slip
   * at the slip angle. With both slips they show what the other slip takes away; each is computed again only when its
   * own key changes.
   */
  private slipCurvesNow(): SlipCurves {
    const s = this.state;
    const base = `${s.tyre}|${s.loadKn}|${s.camberDeg}`;
    const alongKey = `${base}|${s.kappaPct}`;
    const acrossKey = `${base}|${s.alphaDeg}`;
    const c = this.slipCurves;
    if (c?.alongKey === alongKey && c.acrossKey === acrossKey) return c;
    const set = this.fitted.set;
    const camber = s.camberDeg * DEG;
    const fz = s.loadKn * 1000;
    const kappa = s.kappaPct / 100;
    const lateral = c?.alongKey === alongKey ? c.lateral : kn(lateralCurve(set, fz, camber, ALPHAS, kappa));
    const longitudinal = c?.acrossKey === acrossKey ? c.longitudinal : kn(longitudinalCurve(set, fz, camber, KAPPAS, s.alphaDeg * DEG));
    this.slipCurves = { alongKey, acrossKey, lateral, longitudinal };
    return this.slipCurves;
  }

  private drawCharts(): void {
    const s = this.state;
    const r = this.reading;
    const c = this.curvesNow();
    const w = this.slipCurvesNow();
    // Side force at the four loads, the current load (white) at the slip along, and the point the sliders pick.
    const series: Series[] = [...c.lateral, { xs: ALPHAS, ys: w.lateral, color: '#f1efe6', width: 2.2 }];
    const top = Math.max(...series.flatMap((x) => x.ys)) * 1.08;
    this.charts.lateral.draw({
      x: [0, 15],
      y: [0, Math.max(2, top)],
      xTicks: [0, 5, 10, 15],
      yTicks: ticks(Math.max(2, top)),
      xTitle: t('α, °'),
      yTitle: t('F_y, кН'),
      series,
      marks: [{ kind: 'dot', x: s.alphaDeg, y: r.fy / 1000, color: '#f1efe6' }],
    });
    // Force along against slip, at the slip angle.
    const longYs = w.longitudinal;
    const lt = Math.max(...longYs.map(Math.abs)) * 1.1;
    this.charts.long.draw({
      x: [-30, 30],
      y: [-lt, lt],
      xTicks: [-30, -15, 0, 15, 30],
      yTicks: ticks(lt, true),
      xTitle: t('κ, %'),
      yTitle: t('F_x, кН'),
      series: [{ xs: KAPPAS.map((k) => k * 100), ys: longYs, color: '#7fd3ff', width: 2 }],
      marks: [{ kind: 'dot', x: s.kappaPct, y: r.fx / 1000, color: '#f1efe6' }],
    });
    // The friction ellipse with the point of both slips together.
    const env = c.envelope;
    const loop = [...env, env[0]!];
    const et = Math.max(...env.map(([a, b]) => Math.max(Math.abs(a), Math.abs(b)))) / 1000 * 1.1;
    this.charts.ellipse.draw({
      x: [-et, et],
      y: [-et, et],
      xTicks: ticks(et, true),
      yTicks: ticks(et, true),
      xTitle: t('F_x, кН'),
      yTitle: t('F_y, кН'),
      series: [{ xs: loop.map(([a]) => a / 1000), ys: loop.map(([, b]) => b / 1000), color: '#ffd966', width: 2 }],
      marks: [{ kind: 'dot', x: r.fx / 1000, y: r.fy / 1000, color: '#f1efe6' }],
      centred: true,
      square: true,
    });
    // Aligning moment without slip along, with the angles of its peak and of the side force's.
    const mz = c.aligning;
    const mzTop = Math.max(10, Math.max(...mz) * 1.15);
    const mzPeak = c.aligningPeak;
    const fyPeak = c.lateralPeak;
    this.charts.mz.draw({
      x: [0, 15],
      y: [Math.min(0, Math.min(...mz) * 1.1), mzTop],
      xTicks: [0, 5, 10, 15],
      yTicks: ticks(mzTop),
      xTitle: t('α, °'),
      yTitle: t('M_z, Н·м'),
      series: [{ xs: ALPHAS, ys: mz, color: '#c39bd3', width: 2 }],
      marks: [
        { kind: 'vline', x: mzPeak.alphaDeg, y: 0, color: '#c39bd3', label: t('пік моменту'), row: 0 },
        { kind: 'vline', x: Math.min(15, fyPeak.alphaDeg), y: 0, color: '#f1efe6', label: t('пік сили'), row: 1 },
        { kind: 'dot', x: s.alphaDeg, y: tyrePoint(this.fitted.set, s.loadKn * 1000, s.alphaDeg * DEG, 0, s.camberDeg * DEG).mz, color: '#f1efe6' },
      ],
    });
    this.$('tyre-mz-note').textContent = t('Без поздовжнього ковзання момент досягає піку на {mz}°, а бічна сила лише на {fy}°. Далі момент падає, і кермо легшає ще до того, як шина зірветься: так водій відчуває межу.', {
      mz: fmt(mzPeak.alphaDeg, 1),
      fy: fmt(fyPeak.alphaDeg, 1),
    });
  }
}

/** Newtons to kilonewtons, for the charts. */
const kn = (ys: number[]): number[] => ys.map((y) => y / 1000);

/** What the charts and the camber note draw for one tyre, load and camber. */
interface Curves {
  key: string;
  lateral: Series[];
  envelope: Array<[number, number]>;
  aligning: number[];
  aligningPeak: { alphaDeg: number; mz: number };
  lateralPeak: { alphaDeg: number; fy: number };
  camber: CamberNumbers;
}

/** The curves through the readout's point: keyed by the slip along (side force) and by the slip angle (force along). */
interface SlipCurves {
  alongKey: string;
  acrossKey: string;
  lateral: number[];
  longitudinal: number[];
}

/** A few round ticks from 0 (or from −top) to `top`. */
function ticks(top: number, both = false): number[] {
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => top / s <= 4) ?? 500;
  const out: number[] = [];
  for (let v = both ? -Math.floor(top / step) * step : 0; v <= top + 1e-9; v += step) out.push(Number(v.toFixed(3)));
  return out;
}
