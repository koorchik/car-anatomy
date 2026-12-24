// The springs scene of the suspension page (suspensions plan, the springs (`springs`), steps 1–3, stage P14). The page's corner
// stands on a rig with a load on it and one of five springs in its place; the 3D shows the corner sinking (or held at
// its height by levelling), the dash the chart «frequency from load» and a drawing of the element at that load. The
// 3D keeps the corner's own coil whatever the kind: the drawing shows the element itself.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { G } from '../../shared/units.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { CornerFrame } from '../../scene/suspension/corner-model.ts';
import { rigFrame } from '../../scene/suspension/rig-frame.ts';
import type { ResolvedCorner } from '../../suspension/setup.ts';
import {
  ELEMENTS, LOAD_KG, lawOf, loadCurve, loadState, poseHz, standPose, standSpring, standStopKg, type ElementId, type LoadCurve,
  type StandPose, type StandSpring,
} from '../../suspension/springs-scene.ts';
import { ElementDrawing, SpringsChart } from './springs-chart.ts';

const fmt = (v: number, digits: number): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export const elementLabel = (id: ElementId): string =>
  ({ coil: t('Пружина'), torsion: t('Торсіон'), leaf: t('Ресора'), air: t('Пневмоподушка'), hydro: t('Гідропневматика') })[id];

const row = (id: string, label: string): string => `<dt>${label}</dt><dd id="${id}"></dd>`;

export const springsPanelHtml = (): string => `<section class="susp-bump-controls susp-only-springs">
      <h3>${t('Пружини')}</h3>
      <p class="susp-caption">${t('Колесо з підвіскою стоїть на стенді, а на кузов кладуть вантаж. Вибери, на чому тримається кузов. Що стається з його висотою й частотою гойдання, коли вантаж росте?')}</p>
      <div class="susp-ctl">
        <span class="susp-ctl-head"><span>${t('Пружний елемент')}</span></span>
        <div class="segmented susp-springs-type" role="group" aria-label="${t('Пружний елемент')}" id="susp-springs-type">
          ${ELEMENTS.map((e) => `<button type="button" data-v="${e}" aria-pressed="false">${elementLabel(e)}</button>`).join('')}
        </div>
      </div>
      <label class="susp-ctl" for="susp-springs-load">
        <span class="susp-ctl-head"><span>${t('Вантаж на колесо')}</span><output id="susp-springs-load-value" for="susp-springs-load"></output></span>
        <input type="range" id="susp-springs-load" min="${LOAD_KG[0]}" max="${LOAD_KG[1]}" step="10" value="0" />
      </label>
      <label class="check"><input type="checkbox" id="susp-springs-level" checked /> ${t('Вирівнювання висоти')}</label>
      <dl class="susp-readout">
        ${row('susp-springs-hz', t('Частота кузова'))}
        ${row('susp-springs-sag', t('Просідання'))}
        ${row('susp-springs-p', t('Тиск'))}
      </dl>
      <p class="susp-caption" id="susp-springs-caption"></p>
      <p class="susp-note">${t('Торсіон і ресора підкоряються тому самому лінійному закону, що й пружина, лише стоять інакше, тому крива в них спільна. Кожен елемент підібрано під вагу, що вже припадає на це колесо, і під жорсткість його підвіски, тож без вантажу всі п’ять дають ту саму частоту. Тиск газу в спокої — оцінка: близько 6 бар у пневмоподушці й 50 бар у сфері. У 3D підвіска лишається зі своєю пружиною, а сам елемент показує малюнок унизу.')}</p>
    </section>`;

export const springsDashHtml = (): string => `<footer class="susp-dash susp-pair-dash" id="susp-springs-dash" hidden>
      <section class="susp-dash-chart">
        <canvas id="susp-springs-chart" aria-label="${t('Графік: частота кузова залежно від вантажу на колесо для сталевої пружини, пневмоподушки й гідропневматики')}" role="img"></canvas>
      </section>
      <section class="susp-dash-chart">
        <canvas id="susp-springs-drawing" aria-label="${t('Малюнок пружного елемента під вантажем')}" role="img"></canvas>
      </section>
    </footer>`;

export class SpringsScene {
  private readonly root: HTMLElement;
  private readonly chart: SpringsChart;
  private readonly drawing: ElementDrawing;
  private readonly onChange: () => void;
  element: ElementId = 'coil';
  loadKg = 0;
  levelled = true;
  private rc: ResolvedCorner | null = null;
  private stand: StandSpring | null = null;
  private pose: StandPose | null = null;
  /** The corner's curves: they follow the corner and the levelling, not the load, so the slider only moves the dot. */
  private curves: { coil: LoadCurve; air: LoadCurve; hydro: LoadCurve; unlevelled: Partial<Record<'air' | 'hydro', LoadCurve>> } | null = null;

  constructor(root: HTMLElement, onChange: () => void) {
    this.root = root;
    this.onChange = onChange;
    this.chart = new SpringsChart(this.$<HTMLCanvasElement>('susp-springs-chart'));
    this.drawing = new ElementDrawing(this.$<HTMLCanvasElement>('susp-springs-drawing'));
    onSegment(this.$('susp-springs-type'), (v) => this.edit({ element: v as ElementId }));
    this.$<HTMLInputElement>('susp-springs-load').addEventListener('input', (e) => this.edit({ loadKg: Number((e.target as HTMLInputElement).value) }));
    this.$<HTMLInputElement>('susp-springs-level').addEventListener('change', (e) => this.edit({ levelled: (e.target as HTMLInputElement).checked }));
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector<T>(`#${id}`)!;
  }

  /** Changes the stand as its controls do (and as checks in the browser may). */
  edit(patch: { element?: ElementId; loadKg?: number; levelled?: boolean }): void {
    if (patch.element && ELEMENTS.includes(patch.element)) this.element = patch.element;
    if (patch.loadKg !== undefined && Number.isFinite(patch.loadKg)) this.loadKg = Math.min(LOAD_KG[1], Math.max(LOAD_KG[0], patch.loadKg));
    if (patch.levelled !== undefined) this.levelled = patch.levelled;
    this.write();
    this.onChange();
  }

  /** The corner the section resolved for the setup: the curves follow its rate, mass and tyre. */
  setCorner(rc: ResolvedCorner): void {
    if (rc === this.rc) return;
    this.rc = rc;
    const s = standSpring(rc);
    this.stand = s;
    // The steel curve is dotted from the load the real tables put the body on its bump stop at, where the readouts
    // say so too; the linear sag of loadState finds it a little earlier where the motion ratio grows with travel.
    this.curves = {
      coil: { ...loadCurve(s, 'coil', true), stopKg: standStopKg(rc, 'coil', false) },
      air: loadCurve(s, 'air', true),
      hydro: loadCurve(s, 'hydro', true),
      unlevelled: {},
    };
    this.write();
  }

  /** What the stand shows now, for checks in the browser: `hz` the frequency the readout gives (the bump stop's
   *  included), `springHz` the spring's own curve at this load. */
  get state(): { element: ElementId; loadKg: number; levelled: boolean; hz: number; springHz: number; sagM: number; onStop: boolean } {
    const levelled = lawOf(this.element) !== 'coil' && this.levelled;
    const st = this.stand ? loadState(this.stand, this.element, levelled, this.loadKg) : null;
    return {
      element: this.element, loadKg: this.loadKg, levelled: this.levelled, hz: this.shownHz(st?.hz ?? Number.NaN), springHz: st?.hz ?? Number.NaN,
      sagM: this.pose && this.rc ? this.pose.travel - this.rc.staticTravelM : Number.NaN, onStop: this.pose?.onStop ?? false,
    };
  }

  /** The frequency the readout gives: the spring's curve, or on the bump stop what the stop and the spring give. */
  private shownHz(springHz: number): number {
    const rc = this.rc;
    if (!rc || !this.pose?.onStop) return springHz;
    return poseHz(rc, this.element, lawOf(this.element) !== 'coil' && this.levelled, this.loadKg);
  }

  /** The corner on the stand: the travel the load sinks it to, its forces. False before a corner. */
  frame(f: CornerFrame): boolean {
    const rc = this.rc;
    const pose = this.pose;
    if (!rc || !pose) return false;
    rigFrame(rc, pose.travel, f);
    // The body sinks onto the wheel, which stands on the floor.
    const sag = pose.travel - rc.staticTravelM;
    f.bodyZ = rc.bodyStaticM - sag;
    f.roadLift = 0;
    f.springN = pose.springN;
    f.stopN = pose.stopN;
    f.tyreN = (rc.sprungKg + this.loadKg + rc.unsprungKg) * G;
    f.rack = 0;
    f.spin = 0;
    return true;
  }

  resize(): void {
    this.chart.resize();
    this.drawing.resize();
  }

  private write(): void {
    const gas = lawOf(this.element) !== 'coil';
    setSegment(this.$('susp-springs-type'), this.element);
    const slider = this.$<HTMLInputElement>('susp-springs-load');
    if (document.activeElement !== slider) slider.value = String(this.loadKg);
    this.$('susp-springs-load-value').textContent = t('{value} кг', { value: fmt(this.loadKg, 0) });
    const level = this.$<HTMLInputElement>('susp-springs-level');
    level.disabled = !gas;
    level.checked = gas && this.levelled;
    const s = this.stand;
    const rc = this.rc;
    const curves = this.curves;
    if (!s || !rc || !curves) return;
    const levelled = gas && this.levelled;
    const st = loadState(s, this.element, levelled, this.loadKg);
    this.pose = standPose(rc, this.element, levelled, this.loadKg);
    const sagM = this.pose.travel - rc.staticTravelM;
    const law = lawOf(this.element);
    let unlevelled: { id: 'air' | 'hydro'; curve: LoadCurve } | null = null;
    if (law !== 'coil' && !levelled) {
      curves.unlevelled[law] ??= { ...loadCurve(s, law, false), stopKg: standStopKg(rc, law, false) };
      unlevelled = { id: law, curve: curves.unlevelled[law]! };
    }
    const hz = this.shownHz(st.hz);
    this.chart.set({ coil: curves.coil, air: curves.air, hydro: curves.hydro, unlevelled, now: st, nowLaw: law, stopHz: this.pose.onStop ? hz : null });
    this.drawing.set({ id: this.element, levelled, state: st, sagM, onStop: this.pose.onStop });
    const empty = loadState(s, this.element, levelled, 0);
    const change = hz / empty.hz - 1;
    this.$('susp-springs-hz').textContent = t('{value} Гц ({change} проти порожнього)', {
      value: fmt(hz, 2),
      // Through the dictionary: Ukrainian keeps a space before the sign, English none.
      change: t('{value} %', { value: `${change >= 0 ? '+' : '−'}${fmt(Math.abs(change) * 100, 0)}` }),
    });
    this.$('susp-springs-sag').textContent = this.pose.onStop
      ? t('{value} мм, на відбійнику', { value: fmt(sagM * 1000, 0) })
      : t('{value} мм', { value: fmt(sagM * 1000, 0) });
    this.$('susp-springs-p').textContent = gas
      ? law === 'hydro' && levelled
        ? t('{value} бар, газу {gas} %, долито оливи {oil} %', { value: fmt(st.gaugePa / 1e5, 0), gas: fmt(st.gasShare * 100, 0), oil: fmt(st.oilShare * 100, 0) })
        : t('{value} бар, газу {gas} %', { value: fmt(st.gaugePa / 1e5, law === 'air' ? 1 : 0), gas: fmt(st.gasShare * 100, 0) })
      : '—';
    this.$('susp-springs-caption').textContent = this.caption(law, levelled, change, st.hz / empty.hz - 1, hz);
  }

  /** `change` is the readout's change of frequency, `springChange` the spring curve's, `hz` the readout's frequency. */
  private caption(law: 'coil' | 'air' | 'hydro', levelled: boolean, change: number, springChange: number, hz: number): string {
    if (this.loadKg === 0) return t('Посунь «Вантаж на колесо»: точка на графіку піде по кривій вибраного елемента, а дві інші криві покажуть, що було б з іншими елементами.');
    const onStop = this.pose?.onStop ?? false;
    if (law === 'coil') {
      return onStop
        ? t('Жорсткість сталевого елемента не змінюється: просідання дорівнює вантажу, поділеному на жорсткість, і тут кузов уже сів на відбійник. Сама пружина опустила б частоту на {change} % (пунктир), але гума відбійника набагато жорсткіша: частота підскочила до {hz} Гц, і кузов відчуває кожну нерівність.', { change: fmt(Math.abs(springChange) * 100, 0), hz: fmt(hz, 2) })
        : t('Жорсткість сталевого елемента не змінюється: просідання дорівнює вантажу, поділеному на жорсткість, а частота падає як 1/√m: на {change} %.', { change: fmt(Math.abs(change) * 100, 0) });
    }
    if (!levelled) {
      return onStop
        ? t('Без вирівнювання газ стискається, кузов просідає й тут уже сів на відбійник: тепер частоту задає гума відбійника, {hz} Гц.', { hz: fmt(hz, 2) })
        : t('Без вирівнювання газ стискається, кузов просідає, а жорсткість росте швидше за вантаж: частота навіть підіймається на {change} %.', { change: fmt(Math.abs(change) * 100, 0) });
    }
    if (law === 'air') return t('Компресор підкачує подушку: висота та сама, тиск росте разом із вантажем, а з ним і жорсткість. Частота майже не змінилася: лише на {change} %.', { change: fmt(Math.abs(change) * 100, 0) });
    return t('Насос доливає оливу під мембрану: висота та сама, але газ у сфері стискається, і жорсткість росте швидше за вантаж. Частота росте як m^0,36: на {change} %.', { change: fmt(Math.abs(change) * 100, 0) });
  }
}
