// «Drive» of the drivetrain designer (stage V9b): the design's K2 run and its replay. A worker works the whole car
// out once (k2-runner.ts), of the design and of the donor as made beside it; the page then plays the record, so the 3D,
// the chart and the figures read the same numbers at any speed, and the slider goes to any moment. A run belongs to the
// design it was made with: after a change of the design it goes away, and the button makes the next one.
//
// The rule of one figure per car: this run's own 0–100 is not the site's, so the dash gives only how much sooner or later
// the design gets there than the donor as made, both from the same model.

import type { K2Request } from '../../../data/k2-car.ts';
import { frontDriveShare, replayFrame, replayOverlay, replayWay, wayAt, type ReplayWay } from '../../../drive-layout/design-replay.ts';
import { encodeDriveline } from '../../../drive-layout/designer/codec.ts';
import { factoryDesign, isFactory } from '../../../drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../../../drive-layout/designer/design.ts';
import { donorOf } from '../../../drive-layout/designer/donors.ts';
import { evaluateDriveline } from '../../../drive-layout/designer/evaluate.ts';
import { DESIGN_RUNS, runProblem, type DesignRunKind } from '../../../drive-layout/designer/runnable.ts';
import type { DrivelineGround } from '../../../drive-layout/driveline-frame.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../../../drive-layout/k2-record.ts';
import { slipState } from '../../../drive-layout/overlay-frame.ts';
import { t } from '../../../i18n/t.ts';
import type { TimeCapabilities, TimeControl } from '../../../shell/section.ts';
import { SURFACE_MU, type SurfaceId } from '../../../vehicle/surface.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { k2Singles } from '../k2-runner.ts';
import { TimeChart } from '../layout/time-chart.ts';
import { num, pct, signed, signedGap, surfaceName, TIE_S, unitsWhole } from '../words.ts';
import type { DesignStage } from './stage.ts';
import { PROBLEMS, RUN_NAMES, runNote } from './words.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { DEG_PER_RAD, KmPerH, type Metres, type Radians, Seconds } from '../../../shared/units.ts';

/** The run's own slow speed: a start to 100 km/h in a third of a minute. */
const READABLE = 0.3;
/** The longest step of a slow frame, s. */
const MAX_STEP_S = 1 / 20;
const FIGURES_EVERY = 0.1;
/** Half the thumb of the slider under the chart, px. */
const THUMB_PX = 6;
/** A car that spins goes past any angle worth a scale. */
const CHART_MAX_DEG = 30;
/** A launch that has not come to 100 km/h by now has said what it had to, s; the slowest preset that gets there on snow takes some 31. */
const LAUNCH_MAX_S = Seconds(35);
/** Speed on the 40 m circle, km/h: half a g on a dry road, and what snow, or a car too weak for the other, still holds. */
const CIRCLE_KMH = 50;
const SLOW_CIRCLE_KMH = 30;

export type RunSurface = Extract<SurfaceId, 'dry' | 'snow'>;
export const RUN_SURFACES: readonly RunSurface[] = ['dry', 'snow'];

/** Whether a donor as made comes to 100 km/h on a dry road; asked of the model once a donor. */
const strong = new Map<string, boolean>();

/** The speed a donor's circle starts at: the design's own and the donor's as made alike. */
export function circleKmh(donor: BodyCarId, surface: RunSurface): KmPerH {
  if (surface !== 'dry') return KmPerH(SLOW_CIRCLE_KMH);
  let fast = strong.get(donor);
  if (fast === undefined) strong.set(donor, (fast = evaluateDriveline(factoryDesign(donor)).dry.toHundredS !== null));
  return fast ? KmPerH(CIRCLE_KMH) : KmPerH(SLOW_CIRCLE_KMH);
}

/** The request of a design's run. */
export function runRequest(d: DrivelineDesign, kind: DesignRunKind, surface: RunSurface): K2Request {
  const mu = SURFACE_MU[surface];
  return {
    car: d.donor, lane: 'own', design: encodeDriveline(d), surfaceMu: [mu, mu, mu, mu],
    run: kind === 'circle' ? { kind, speedKmh: circleKmh(d.donor, surface) } : { kind, maxS: LAUNCH_MAX_S },
  };
}

/** What a finished run comes to, against the donor's own. */
export function outcomeText(kind: DesignRunKind, own: K2Record, made: K2Record | null, circle: number): string {
  if (own.overturned) return t('Передні колеса відірвалися від дороги, і авто перекинулося назад.');
  if (kind === 'launch') {
    if (own.spun) return t('Під час розгону авто розвернуло: далі його прогону немає.');
    if (own.to100KmhS === null) return t('Авто не розігналося до 100 км/год за {s} с.', { s: num(LAUNCH_MAX_S) });
    if (!made) return '';
    if (made.spun) return t('Заводський привід на цьому газі розвертає авто, а цей тримає.');
    if (made.to100KmhS === null) return t('Із заводським приводом авто за цей час до 100 км/год не розганяється, а з цим розігналося.');
    const gap = own.to100KmhS - made.to100KmhS;
    if (Math.abs(gap) < TIE_S) return t('До 100 км/год — нарівні із заводським приводом.');
    return t('До 100 км/год: {gap} с проти заводського приводу.', { gap: signedGap(gap) });
  }
  if (!own.steady) return t('На цьому колі {v} км/год авто не тримає: прогін показує, що воно робить замість цього.', { v: num(circle) });
  if (own.spun) return t('Задні шини не втримали тягу: авто розвернуло.');
  if (!made) return '';
  if (made.spun) return t('Заводський привід на цьому газі розвертає авто, а цей тримає.');
  const end = (r: K2Record): string => signed(sampleK2(r, k2Duration(r), newK2Moment()).understeer * DEG_PER_RAD);
  return t('Наприкінці поворотність {own}°, із заводським приводом {made}°.', { own: end(own), made: end(made) });
}

/** What the chart draws of a record: the speed of a launch, km/h, or how the car steers in the turn, degrees. */
export function chartValues(kind: DesignRunKind, r: K2Record, samples: number): Float64Array {
  const m = newK2Moment();
  return Float64Array.from({ length: samples }, (_, i) => {
    if (i >= r.samples) return Number.NaN;
    sampleK2(r, Seconds(i * r.sampleS), m);
    return kind === 'launch' ? m.v * 3.6 : Math.max(-CHART_MAX_DEG, Math.min(CHART_MAX_DEG, m.understeer * DEG_PER_RAD));
  });
}

export interface RunHost {
  readonly time: TimeControl;
  readonly stage: DesignStage;
  el<T extends HTMLElement = HTMLElement>(id: string): T;
}

const row = (id: string, label: string): string => `<div><dt>${label}</dt><dd id="${id}">—</dd></div>`;
const chips = (id: string, label: string, options: ReadonlyArray<readonly [string, string]>): string =>
  `<div class="dld-chips" id="${id}" role="group" aria-label="${label}">${options.map(([v, name]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="false">${name}</button>`).join('')}</div>`;

export class RunDeck {
  private readonly host: RunHost;
  private action!: ActionColumn;
  private chart!: TimeChart;
  private design!: DrivelineDesign;
  private kind: DesignRunKind = 'launch';
  private surface: RunSurface = 'dry';
  private record: K2Record | null = null;
  private made: K2Record | null = null;
  private way: ReplayWay | null = null;
  private at = 0;
  private playing = false;
  private waiting = false;
  private failed = false;
  /** Counts the requests, so that an answer to an older one is dropped. */
  private ticket = 0;
  private since = Number.POSITIVE_INFINITY;
  private readonly moment = newK2Moment();

  constructor(host: RunHost) {
    this.host = host;
  }

  dashHtml(): string {
    return `${actionColumnHtml({ id: 'dld-action', label: t('Проїхати'), primaryId: 'dld-go', more: [{ id: 'dld-restart', label: t('Спочатку') }] })}
    <section class="dash-col dld-what">
      <h4>${t('Прогін')}</h4>
      ${chips('dld-kind', t('Прогін'), DESIGN_RUNS.map((k) => [k, RUN_NAMES[k]()] as const))}
      ${chips('dld-surface', t('Дорога'), RUN_SURFACES.map((s) => [s, surfaceName(s)] as const))}
      <p class="dl-note" id="dld-run-note"></p>
    </section>
    <section class="dash-col dld-chart-col">
      <h4><span id="dld-chart-title"></span><span id="dld-clock"></span></h4>
      <p class="dl-note" id="dld-chart-idle">${t('Натисни «Проїхати», і графік порівняє твій привід із заводським.')}</p>
      <canvas id="dld-chart" role="img"></canvas>
      <input type="range" id="dld-time" min="0" max="1" step="0.01" aria-label="${t('Мить прогону')}" />
    </section>
    <section class="dash-col dld-now">
      <h4>${t('Зараз')}</h4>
      <dl class="dl-speeds">
        ${row('dld-now-v', t('Швидкість'))}
        ${row('dld-now-gear', t('Передача'))}
        ${row('dld-now-front', t('Тяга спереду'))}
        ${row('dld-now-slip', t('Буксують'))}
      </dl>
    </section>`;
  }

  mount(): void {
    const { host } = this;
    this.action = new ActionColumn(host.el('dld-action'), { primary: () => this.toggle() });
    host.el('dld-restart').addEventListener('click', () => this.play(0));
    const pick = (id: string, set: (v: string) => void): void =>
      host.el(id).addEventListener('click', (event) => {
        const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
        if (!v) return;
        set(v);
        this.drop();
        this.write();
      });
    pick('dld-kind', (v) => (this.kind = v as DesignRunKind));
    pick('dld-surface', (v) => (this.surface = v as RunSurface));
    host.el<HTMLInputElement>('dld-time').addEventListener('input', (event) => {
      this.playing = false;
      this.at = Number((event.target as HTMLInputElement).value);
      this.redraw();
    });
    this.chart = new TimeChart(host.el<HTMLCanvasElement>('dld-chart'));
    new ResizeObserver(() => {
      this.chart.resize();
      this.redraw();
    }).observe(host.el('dld-chart'));
  }

  /** Another design, or a change of this one: what was driven before is of another car. */
  setDesign(d: DrivelineDesign): void {
    if (d === this.design) return;
    this.design = d;
    if (this.record || this.waiting || this.failed) this.drop();
    this.write();
  }

  leave(): void {
    this.drop();
  }

  /** The state, for checks in the browser. */
  get shown(): { record: K2Record | null; made: K2Record | null; at: number; playing: boolean } {
    return { record: this.record, made: this.made, at: this.at, playing: this.playing };
  }

  private get problem() {
    return runProblem(this.kind, donorOf(this.design.donor).kind === 'motors');
  }

  private get end(): number {
    return this.record ? k2Duration(this.record) : 0;
  }

  toggle(): void {
    if (this.problem || this.waiting) return;
    if (!this.record) return void this.load();
    if (this.playing) {
      this.playing = false;
      this.redraw();
    } else this.play(this.at >= this.end ? 0 : this.at);
  }

  private play(from: number): void {
    if (!this.record) return void this.load();
    this.at = from;
    this.playing = true;
    this.redraw();
  }

  private drop(): void {
    this.ticket++;
    this.record = this.made = null;
    this.way = null;
    this.at = 0;
    this.playing = this.waiting = this.failed = false;
    this.host.stage.rest(this.surface);
  }

  private async load(): Promise<void> {
    if (this.problem || this.waiting) return;
    const ticket = ++this.ticket;
    const { design, kind, surface } = this;
    this.waiting = true;
    this.failed = false;
    this.write();
    const factory = factoryDesign(design.donor);
    const compared = !isFactory(design) && runProblem(kind, donorOf(design.donor).kind === 'motors') === null;
    try {
      const own = k2Singles.get(runRequest(design, kind, surface));
      // The donor's own run is only a line to compare with: without it the design still drives.
      const made = compared ? k2Singles.get(runRequest(factory, kind, surface)).catch(() => null) : null;
      const [record, other] = [await own, await made];
      if (ticket !== this.ticket) return;
      this.record = record;
      this.made = other;
      this.way = replayWay(record);
    } catch (error) {
      if (ticket !== this.ticket) return;
      console.error(error);
      this.failed = true;
    }
    this.waiting = false;
    if (this.record) this.show(this.record);
    this.write();
  }

  private show(record: K2Record): void {
    const { kind, made, host } = this;
    const css = getComputedStyle(host.el('dld-chart'));
    const ink = (name: string): string => css.getPropertyValue(name).trim();
    this.chart.set({
      sampleS: record.sampleS,
      samples: record.samples,
      lines: [
        ...(made ? [{ name: t('заводський'), colour: ink('--bone-dim'), values: chartValues(kind, made, record.samples), width: 1.5, dashed: true }] : []),
        { name: made ? t('твій') : t('це авто'), colour: ink('--ignition'), values: chartValues(kind, record, record.samples) },
      ],
      endName: t('с'),
      mark: kind === 'launch' && record.to100KmhS !== null ? { t: record.to100KmhS, text: '100' } : kind === 'circle' ? { t: 1, text: t('повний газ') } : null,
    });
    host.el<HTMLInputElement>('dld-time').max = String(this.end);
    host.stage.replay.surfaceMu = SURFACE_MU[this.surface];
    host.stage.setRunning(true);
    this.play(0);
  }

  private redraw(): void {
    this.since = Number.POSITIVE_INFINITY;
    if (this.action) this.writeAction();
  }

  // ---- A frame ----

  /** Puts the moment into the stage's frames; true when the figures were written. */
  frame(dt: number): boolean {
    const { record, way, host, moment: m } = this;
    if (!record || !way) return false;
    const { time, stage } = host;
    if (this.playing && dt > 0) {
      this.at += Math.min(MAX_STEP_S, dt * (time.mode === 'readable' ? READABLE : time.factor));
      if (this.at >= this.end) {
        this.at = this.end;
        this.playing = false;
        this.redraw();
      }
    }
    sampleK2(record, this.at as Seconds, m);
    const grounds = stage.frame.grounds as DrivelineGround[];
    grounds.fill(this.surface);
    replayFrame(m, stage.replay, wayAt(way.turn, record.sampleS, this.at as Seconds) as Radians, wayAt(way.way, record.sampleS, this.at as Seconds) as Metres, stage.frame);
    replayOverlay(m, stage.replay, stage.shafts, stage.clutches, stage.stiffness, stage.overlay);
    this.since += dt;
    const due = this.since >= FIGURES_EVERY;
    if (this.playing || due) {
      this.chart.draw(this.at);
      this.placeSlider();
    }
    if (!due) return false;
    this.since = 0;
    this.writeMoment();
    return true;
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real', 'slowdown'], slowdown: [0.1, 0.05, 0.02], unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') } };
  }

  // ---- The dash ----

  private put(id: string, text: string): void {
    const el = this.host.el(id);
    if (el.textContent !== text) el.textContent = text;
  }

  private write(): void {
    const { host, kind, surface, problem } = this;
    for (const [id, v] of [['dld-kind', kind], ['dld-surface', surface]] as const) for (const b of host.el(id).querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
    this.put('dld-run-note', problem ? PROBLEMS[problem]() : unitsWhole(runNote(this.design, kind, circleKmh(this.design.donor, surface))));
    this.put('dld-chart-title', kind === 'launch' ? t('Швидкість, км/год') : t('Поворотність, °: плюс — назовні'));
    host.el('dld-chart').setAttribute('aria-label', kind === 'launch' ? t('Швидкість від часу') : t('Поворотність від часу'));
    host.el('dld-chart').parentElement!.classList.toggle('dld-idle', !this.record);
    host.el<HTMLButtonElement>('dld-go').disabled = problem !== null || this.waiting;
    host.el<HTMLButtonElement>('dld-restart').disabled = !this.record;
    host.el<HTMLInputElement>('dld-time').disabled = !this.record;
    if (!this.record) {
      for (const id of ['dld-now-v', 'dld-now-gear', 'dld-now-front', 'dld-now-slip']) this.put(id, '—');
      this.put('dld-clock', '');
    }
    this.redraw();
  }

  private writeAction(): void {
    const { action, record } = this;
    action.setLabel(this.waiting ? t('Рахую…') : this.playing ? t('Пауза') : t('Проїхати'), this.playing);
    action.setStatus(
      this.waiting ? t('Рахую прогін цілого авто.') : this.failed ? t('Прогін не вдався. Спробуй ще раз.') : record && this.at >= this.end ? outcomeText(this.kind, record, this.made, circleKmh(this.design.donor, this.surface)) : '',
    );
  }

  private writeMoment(): void {
    const { moment: m, record, host } = this;
    const { overlay, replay } = host.stage;
    this.put('dld-clock', t('{s} с', { s: num(this.at, 2) }));
    this.put('dld-now-v', t('{v} км/год', { v: num(m.v * 3.6) }));
    this.put('dld-now-gear', record!.gears.length === 0 ? t('немає') : m.gear < 0 ? t('перемикає') : t('{gear}, {rpm} об/хв', { gear: record!.gears[m.gear]!, rpm: num(Math.round(m.rpm / 50) * 50) }));
    const front = frontDriveShare(m);
    this.put('dld-now-front', front === null ? '—' : t('{n} %', { n: pct(front) }));
    const spins = (a: 0 | 1): boolean => replay.axles[a] !== null && [2 * a, 2 * a + 1].some((i) => m.kappa[i]! > 0 && slipState(overlay, i) === 'past');
    const [f, r] = [spins(0), spins(1)];
    this.put('dld-now-slip', f && r ? t('усі') : f ? t('передні') : r ? t('задні') : t('жодне'));
  }

  /** The slider's thumb runs along the chart's own axis. */
  private placeSlider(): void {
    const { left, right } = this.chart.plot;
    const slider = this.host.el<HTMLInputElement>('dld-time');
    if (document.activeElement !== slider || this.playing) slider.value = String(this.at);
    const width = `${Math.round(right - left + 2 * THUMB_PX)}px`;
    if (slider.style.width === width) return;
    slider.style.width = width;
    slider.style.marginLeft = `${left - THUMB_PX}px`;
  }
}
