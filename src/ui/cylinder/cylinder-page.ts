// The page «Inside the cylinder» (#/cylinder[/<engine id>]): one cylinder of an engine cut open, the gas and the flame of
// a computed cycle in it, and the pressure on two charts with a dot that moves with the piston. The cycle is worked out
// outside the frame (run.ts): the charge and the best spark in the idle queue, a new one for each move of the spark at
// most ten times a second. A frame only reads the record (scene/cylinder/moment.ts).
//
// The model on stage, the shared regions and the keys are the host's (src/ui/engines/cylinder-host.ts).

import { buildEngine } from '../../engine/kinematics.ts';
import { plural, t } from '../../i18n/t.ts';
import { CylinderModel, type CylinderFrame } from '../../scene/cylinder/cylinder-model.ts';
import { momentAt, newMoment, wrapCycle } from '../../scene/cylinder/moment.ts';
import { GAS_HEAT } from '../../scene/palette.ts';
import type { Route } from '../../shell/routes.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { IdleQueue, TimeCapabilities, TimeControl } from '../../shell/section.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import type { CrankRpm, Degrees } from '../../shared/units.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { cylinderArticleHtml } from './article.ts';
import { CycleChart, type ChartKind } from './charts.ts';
import { cylinderChoice, cylinderWalk, type Refusal } from './choice.ts';
import { clampSpark, CylinderRun, pageRpm } from './run.ts';
import { SparkControl } from './spark-control.ts';
import { angleText, bar, celsius, fmt, strokeAt } from './words.ts';
import './cylinder.css';

export interface CylinderHost {
  readonly idle: IdleQueue;
  readonly time: TimeControl;
  /** Puts this cylinder on the stage; the page's one before, on the stage or waiting off it, is disposed. */
  show(model: CylinderModel, before: CylinderModel | null): void;
  /** Says over the stage why the engine asked for is not the one shown, or null. */
  refused(why: string | null): void;
  heading(title: string, sub: string, walk: { prev: WalkLink; next: WalkLink }): void;
}

/** 'Readable': a cycle, two turns, in this many seconds. */
export const READABLE_CYCLE_S = 6;
/** The factors of the slow-down, all slower than 'readable': from 90° a second at 3000 rpm down to 18. */
export const CYLINDER_SLOWDOWN = [0.005, 0.002, 0.001] as const;
/** The spark reruns the cycle at most this often, and a pause this long ends one move of the slider, ms. */
const RERUN_MS = 100;
const MOVE_ENDS_MS = 800;
/** Where the page opens: on the way up, a second before the spark. */
const OPENING_ANGLE = 610;
/** Where it stands still for a visitor who asked for less motion: the flame half across. */
const STILL_ANGLE = 8;
/** The numbers beside the picture change this often, ms. */
const NUMBERS_MS = 100;

const WHY: Record<Refusal, () => string> = {
  rotary: () => t('Роторний двигун поршня не має, тож тут циліндр BMW M3.'),
  diesel: () => t('Дизеля ця модель ще не рахує, тож тут циліндр BMW M3.'),
  unknown: () => t('Такого двигуна в каталозі немає, тож тут циліндр BMW M3.'),
};

export function cylinderTime(rpm: CrankRpm | null): TimeCapabilities {
  const count = Math.round((rpm ?? 3000) / 120);
  const cycles = plural(count, { one: t('{count} цикл за секунду не роздивитися.', { count }), few: t('{count} цикли за секунду не роздивитися.', { count }), many: t('{count} циклів за секунду не роздивитися.', { count }) });
  return {
    modes: ['readable', 'slowdown'],
    unavailable: { real: cycles, slow: t('Тут повільно й так: «Наочно» показує цикл за шість секунд, а «Уповільнення» ще повільніше.') },
    slowdown: CYLINDER_SLOWDOWN,
  };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  return node;
};

export class CylinderPage {
  /** The right panel's tabs 'Setup' and 'About the cylinder', and the dash. */
  readonly settings = el('div', 'cyl-panel');
  readonly about = el('div', 'cyl-panel cyl-article');
  readonly dash = el('div', 'cyl-dash');
  /** The page's cylinder, made with its engine. */
  model: CylinderModel | null = null;
  /** Crank angle on show, 0 to 720. */
  angle = OPENING_ANGLE;
  private readonly host: CylinderHost;
  private engineId = '';
  private run: CylinderRun | null = null;
  private work: Generator<void, void, void> | null = null;
  private dropWork: (() => void) | null = null;
  private active = false;
  private readonly calm: boolean;
  private playing: boolean;
  private lastMove = 0;
  private lastRun = 0;
  private rerun: ReturnType<typeof setTimeout> | null = null;
  private wanted: { spark: Degrees; fresh: boolean } | null = null;
  private numbersAt = 0;
  private small = false;
  private phoneChart: ChartKind = 'angle';
  private readonly frameOf: CylinderFrame = { moment: newMoment(), spark: 0 as Degrees };
  private readonly charts = { volume: new CycleChart('volume'), angle: new CycleChart('angle') } as const;
  private readonly holders: Record<ChartKind, HTMLElement>;
  private readonly sparks: readonly SparkControl[];
  private readonly action: ActionColumn;
  private readonly now: Record<'angle' | 'pressure' | 'force' | 'gas', HTMLElement>;
  private readonly result: HTMLElement;
  private readonly table: HTMLElement;
  private readonly tabs: HTMLElement;

  constructor(host: CylinderHost, reducedMotion: boolean) {
    this.host = host;
    this.calm = reducedMotion;
    this.playing = !reducedMotion;
    if (reducedMotion) this.angle = STILL_ANGLE;
    const pick = (spark: number): void => this.pickSpark(spark);
    this.sparks = [new SparkControl('cyl-spark', pick), new SparkControl('cyl-spark-dash', pick)];

    // Setup: the spark, what it changed, and the colours of the gas.
    this.table = el('div', 'cyl-table');
    this.settings.append(this.sparks[0]!.element, el('p', 'cyl-hint', t('Посунь повзунок: бліда лінія на графіках лишиться від циклу до зміни.')), this.table, el('h3', '', t('Колір газу')), legend());
    this.about.innerHTML = cylinderArticleHtml();

    // The dash: play, the numbers now, the two charts with one line in words under them.
    const holder = el('div', '', actionColumnHtml({
      id: 'cyl-action',
      label: this.playLabel(),
      extra: `<dl class="cyl-now"><div><dt>${t('Колінвал')}</dt><dd data-now="angle"></dd></div><div><dt>${t('Тиск')}</dt><dd data-now="pressure"></dd></div><div><dt>${t('Сила на поршень')}</dt><dd data-now="force"></dd></div><div><dt>${t('Газ')}</dt><dd data-now="gas"></dd></div></dl>`,
    }));
    const column = holder.firstElementChild as HTMLElement;
    this.action = new ActionColumn(column, { primary: () => this.toggle() });
    this.action.setLabel(this.playLabel(), this.playing);
    const cell = (name: string): HTMLElement => column.querySelector<HTMLElement>(`[data-now="${name}"]`)!;
    this.now = { angle: cell('angle'), pressure: cell('pressure'), force: cell('force'), gas: cell('gas') };
    const phoneSpark = el('section', 'cyl-col cyl-spark-col');
    phoneSpark.append(this.sparks[1]!.element);
    const plots = el('section', 'cyl-col cyl-plots');
    this.tabs = el('div', 'segmented cyl-tabs', `<button type="button" data-v="angle">${t('За кутом')}</button><button type="button" data-v="volume">${t('За об’ємом')}</button>`);
    this.tabs.setAttribute('role', 'group');
    this.tabs.setAttribute('aria-label', t('Графік'));
    this.tabs.addEventListener('click', (event) => {
      const kind = (event.target as HTMLElement).closest<HTMLElement>('button')?.dataset.v;
      if (kind === 'angle' || kind === 'volume') this.showChart(kind);
    });
    const row = el('div', 'cyl-charts');
    this.holders = { volume: el('div', 'cyl-chart'), angle: el('div', 'cyl-chart cyl-chart-angle') };
    this.holders.volume.append(this.charts.volume.element);
    this.holders.angle.append(this.charts.angle.element);
    row.append(this.holders.volume, this.holders.angle);
    this.result = el('p', 'cyl-result');
    this.result.setAttribute('role', 'status');
    this.result.textContent = t('Рахую цикл…');
    plots.append(this.tabs, row, this.result);
    // The words under the charts take a line or two, with the cycle and the font: the charts get what is left.
    new ResizeObserver(() => this.resize(this.small)).observe(row);
    this.dash.append(column, plots, phoneSpark);
    this.scrub(this.charts.angle);
  }

  get rpm(): CrankRpm | null {
    return this.run?.rpm ?? null;
  }

  /** Each address of the page: another engine makes another cylinder, the same one goes on. */
  enter(route: Route): void {
    this.active = true;
    const { id, name, spec, refused } = cylinderChoice(route);
    this.host.refused(refused ? WHY[refused]() : null);
    if (id !== this.engineId) {
      this.engineId = id;
      this.forget();
      const run = new CylinderRun(buildEngine(spec));
      this.run = run;
      this.work = run.prepare();
      const before = this.model;
      this.model = new CylinderModel(run.cylinder, spec.blockMaterial, this.calm);
      this.showCycle();
      this.host.show(this.model, before);
      this.host.time.refresh();
    }
    // A move of the slider that leaving cut short is forgotten: the control goes back to the cycle on show.
    else this.showCycle();
    const { cylinder } = this.run!;
    const size = t('{bore} × {stroke} мм, стиснення {ratio}', { bore: fmt(cylinder.bore * 1e3, 1), stroke: fmt(cylinder.stroke * 1e3, 1), ratio: fmt(cylinder.compression, 1) });
    const point = t('повний газ, {rpm} об/хв', { rpm: fmt(pageRpm(this.run!.engine)) });
    this.host.heading(t('Усередині циліндра'), `${name}: ${size}; ${point}`, cylinderWalk(id));
    this.resume();
  }

  leave(): void {
    this.active = false;
    this.forget();
    this.host.time.clock(null);
  }

  /** The cycle still to be worked out goes on, in the pieces between the frames. */
  private resume(): void {
    const { work } = this;
    if (!work || this.dropWork) return;
    this.dropWork = this.host.idle.add(() => {
      const { shown, best } = this.run!;
      const done = work.next().done === true;
      if (done) {
        this.work = null;
        this.dropWork = null;
      }
      // The first cycle is on show at once, the best spark's when the search is over.
      if (shown !== this.run!.shown || best !== this.run!.best) this.showCycle();
      return done;
    });
  }

  private forget(): void {
    this.dropWork?.();
    this.dropWork = null;
    if (this.rerun !== null) clearTimeout(this.rerun);
    this.rerun = null;
    this.wanted = null;
  }

  /** The visitor moved the spark: the cycle follows outside the frame, at most every RERUN_MS. */
  private pickSpark(value: number): void {
    const run = this.run;
    if (!run) return;
    const now = performance.now();
    const fresh = now - this.lastMove > MOVE_ENDS_MS || (this.wanted?.fresh ?? false);
    this.lastMove = now;
    this.wanted = { spark: clampSpark(value), fresh };
    for (const control of this.sparks) control.set(this.wanted.spark, run.best?.spark ?? null);
    this.rerun ??= setTimeout(() => {
      this.rerun = null;
      const { wanted } = this;
      this.wanted = null;
      if (!wanted || this.run !== run) return;
      this.lastRun = performance.now();
      run.setSpark(wanted.spark, wanted.fresh);
      this.showCycle();
    }, Math.max(0, this.lastRun + RERUN_MS - now));
  }

  /** What stands still until the cycle changes: the curves, the control, the words. */
  private showCycle(): void {
    const run = this.run!;
    const { shown, before } = run;
    const cycle = shown ? { shown, before } : null;
    this.charts.volume.set(cycle);
    this.charts.angle.set(cycle);
    for (const control of this.sparks) control.set(this.wanted?.spark ?? run.spark, run.best?.spark ?? null);
    if (shown) this.model?.setCycle(shown);
    if (!shown) {
      this.result.textContent = t('Рахую цикл…');
      this.table.replaceChildren();
      return;
    }
    const { sums } = shown;
    const share = run.workShare;
    const work = share === null ? '' : `${t('Робота {n} % від найбільшої.', { n: fmt(share * 100) })} `;
    const rest = el('span', 'cyl-result-more');
    rest.textContent = t('Найбільший тиск {p} {angle}, вихлоп {t}.', { p: bar(sums.peakPressure), angle: angleText(sums.peakAngle), t: celsius(sums.exhaustTemperature) });
    this.result.replaceChildren(work, rest);
    const old = before?.sums;
    const best = run.best?.work;
    const rows: Array<[string, string, string]> = [
      [t('Іскра'), old ? angleText(before!.operating.spark) : '', angleText(shown.operating.spark)],
      [t('Робота за цикл'), old && best ? `${fmt((old.netWork / best) * 100)} %` : '', best ? `${fmt((sums.netWork / best) * 100)} %` : '…'],
      [t('Найбільший тиск'), old ? bar(old.peakPressure) : '', bar(sums.peakPressure)],
      [t('Де він'), old ? angleText(old.peakAngle) : '', angleText(sums.peakAngle)],
      [t('Половина згоріла'), old?.ca50 != null ? angleText(old.ca50) : '', sums.ca50 != null ? angleText(sums.ca50) : '—'],
      [t('Вихлоп'), old ? celsius(old.exhaustTemperature) : '', celsius(sums.exhaustTemperature)],
      [t('Тепло в стінки'), old ? `${fmt(old.wallShare * 100)} %` : '', `${fmt(sums.wallShare * 100)} %`],
    ];
    this.table.innerHTML = `<table><thead><tr><td></td>${old ? `<th scope="col">${t('Було')}</th>` : ''}<th scope="col">${old ? t('Стало') : t('Цикл')}</th></tr></thead><tbody>${rows.map(([name, was, is]) => `<tr><th scope="row">${name}</th>${old ? `<td>${was}</td>` : ''}<td>${is}</td></tr>`).join('')}</tbody></table>`;
    this.numbersAt = 0;
  }

  private playLabel(): string {
    return this.playing ? t('Пауза') : t('Крутити далі');
  }

  toggle(): void {
    this.playing = !this.playing;
    this.action.setLabel(this.playLabel(), this.playing);
  }

  /** Stands at an angle, for a look at one moment. */
  private standAt(angle: number): void {
    if (this.playing) this.toggle();
    this.angle = wrapCycle(angle);
    this.numbersAt = 0;
  }

  /** The page's keys: play or pause, and a step of one degree. */
  key(event: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (event.code === 'Space') {
      if (!event.repeat) this.toggle();
      return true;
    }
    const by = event.code === 'Comma' ? -1 : event.code === 'Period' ? 1 : 0;
    if (by === 0) return false;
    this.standAt(Math.round(this.angle) + by);
    return true;
  }

  /** A pointer on the angle chart moves the crank there; a finger only taps, so that the dash still scrolls under it. */
  private scrub(chart: CycleChart): void {
    const { element } = chart;
    const go = (event: PointerEvent): void => this.standAt(chart.angleAt(event.clientX - element.getBoundingClientRect().left));
    element.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      go(event);
    });
    element.addEventListener('pointermove', (event) => {
      if (element.hasPointerCapture(event.pointerId) && event.pointerType !== 'touch') go(event);
    });
    element.addEventListener('click', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') go(event as PointerEvent);
    });
  }

  private showChart(kind: ChartKind): void {
    this.phoneChart = kind;
    this.resize(this.small);
  }

  /** The dash has its place: the charts take theirs. On a phone there is room for one of them. */
  resize(small: boolean): void {
    this.small = small;
    for (const kind of ['volume', 'angle'] as const) this.holders[kind].hidden = small && kind !== this.phoneChart;
    for (const button of this.tabs.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.v === this.phoneChart));
    for (const kind of ['volume', 'angle'] as const) {
      const holder = this.holders[kind];
      if (!holder.hidden) this.charts[kind].resize(holder.clientWidth, holder.clientHeight);
    }
  }

  frame(dt: number, frozen: FreezeOptions | null): void {
    const { run, model, host } = this;
    if (!run || !model) return;
    if (frozen) this.angle = wrapCycle(frozen.theta);
    else if (this.playing) {
      const speed = host.time.mode === 'slowdown' ? run.rpm * 6 * host.time.factor : 720 / READABLE_CYCLE_S;
      this.angle = wrapCycle(this.angle + speed * dt);
    }
    host.time.clock(this.angle / (run.rpm * 6));
    const { shown } = run;
    if (!shown) {
      model.idle(this.angle as Degrees);
      return;
    }
    const m = momentAt(shown, this.angle, this.frameOf.moment);
    this.frameOf.spark = shown.operating.spark;
    model.update(this.frameOf);
    if (!this.holders.volume.hidden) this.charts.volume.draw(m);
    if (!this.holders.angle.hidden) this.charts.angle.draw(m);
    const now = performance.now();
    if (now - this.numbersAt < NUMBERS_MS) return;
    this.numbersAt = now;
    const put = (cell: HTMLElement, text: string): void => {
      if (cell.textContent !== text) cell.textContent = text;
    };
    put(this.now.angle, `${angleText(m.angle)}, ${strokeAt(m.angle).toLocaleLowerCase()}`);
    put(this.now.pressure, bar(m.pressure, 1));
    put(this.now.force, t('{n} кН', { n: fmt(m.force / 1e3, 1) }));
    const burning = m.flameRadius > 0 && m.burnt < 0.99;
    put(this.now.gas, burning ? t('{fresh}, за полум’ям {burnt}', { fresh: celsius(m.freshTemperature), burnt: celsius(m.burntTemperature) }) : celsius(m.flameRadius > 0 ? m.burntTemperature : m.freshTemperature));
  }
}

/** The ramp of the gas's colours with its temperatures, °C. */
function legend(): HTMLElement {
  const from = GAS_HEAT[0]![0];
  const to = GAS_HEAT[GAS_HEAT.length - 1]![0];
  const at = (kelvin: number): string => `${(((kelvin - from) / (to - from)) * 100).toFixed(1)}%`;
  const root = el('div', 'cyl-legend');
  const ramp = el('i');
  ramp.style.background = `linear-gradient(90deg, ${GAS_HEAT.map(([kelvin, color]) => `${color} ${at(kelvin)}`).join(', ')})`;
  const marks = el('div', 'cyl-legend-marks');
  for (const c of [50, 600, 1200, 1800, 2300]) {
    const mark = el('span');
    mark.textContent = c === 2300 ? celsius(c + 273.15) : fmt(c);
    mark.style.left = at(c + 273.15);
    marks.append(mark);
  }
  root.append(ramp, marks);
  return root;
}
