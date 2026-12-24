// What a scene of the brake designer is to its page (stage B8c), and the part the two scenes with a run share: a run is
// worked out once, of the design and of the brakes it is compared with, and then played, so the 3D, the chart and the
// figures read the same numbers at any speed and the slider goes to any moment. A run belongs to the design it was made
// with: after a change it goes away, and the button makes the next one.

import type { BrakeDesign } from '../../../brake-designer/design.ts';
import type { BrakeDonor } from '../../../brake-designer/donor.ts';
import type { DesignRunKind, DesignRunRequest, RecordOf } from '../../../data/brake-design-runs.ts';
import { t } from '../../../i18n/t.ts';
import type { StatusCard, TimeCapabilities, TimeControl, TimeMode } from '../../../shell/section.ts';
import type { SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { TimeChart, type ChartModel } from '../../drivetrains/layout/time-chart.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import type { BrakeRunner } from './runner.ts';
import type { DesignStage, StageKind } from './stage.ts';
import type { DesignerSceneId } from './route.ts';

/** The design on the page and what it stands on. */
export interface Shown {
  design: BrakeDesign;
  donor: BrakeDonor;
  /** The way of its first stop in the table, m. */
  tableM: number;
  tyre: TyreId;
  surface: SurfaceId;
  /** The brakes to compare with, and what the page calls them; null while they are the same. */
  compared: { design: BrakeDesign; name: string } | null;
}

export interface DeckHost {
  readonly time: TimeControl;
  readonly stage: DesignStage;
  readonly runner: BrakeRunner;
  readonly phone: boolean;
  shown(): Shown;
  request<K extends DesignRunKind>(d: BrakeDesign, run: K): DesignRunRequest & { run: K };
  card(id: string): StatusCard;
  el<T extends HTMLElement = HTMLElement>(id: string): T;
  put(id: string, text: string): void;
}

export interface Deck {
  readonly id: DesignerSceneId;
  readonly kind: StageKind;
  readonly opens: TimeMode;
  html(): string;
  mount(host: DeckHost): void;
  /** Another design, donor, tyre or road: what was run before is of another car. */
  design(): void;
  /** The scene comes on, or its 3D is another model. */
  enter(): void;
  built(): void;
  leave(): void;
  frame(dt: number): void;
  toggle(): void;
  /** Space held, for the scene with the foot. */
  press?(on: boolean): void;
  time(): TimeCapabilities;
}

export const row = (id: string, label: string): string => `<div><dt>${label}</dt><dd id="${id}">—</dd></div>`;

/** The longest step of a slow frame, s. */
const MAX_FRAME_S = 1 / 20;
const FIGURES_EVERY = 0.1;
/** Half the thumb of the slider under the chart, px. */
const THUMB_PX = 6;

export abstract class ReplayDeck<K extends DesignRunKind> implements Deck {
  abstract readonly id: DesignerSceneId;
  abstract readonly kind: StageKind;
  abstract readonly opens: TimeMode;
  protected host!: DeckHost;
  protected record: RecordOf<K> | null = null;
  protected made: RecordOf<K> | null = null;
  protected at = 0;
  protected playing = false;
  private action!: ActionColumn;
  private chart!: TimeChart;
  private waiting = false;
  private failed = false;
  private asked: Array<DesignRunRequest & { run: K }> = [];
  /** Counts the requests, so that an answer to an older one is dropped. */
  private ticket = 0;
  private since = Number.POSITIVE_INFINITY;
  /** Seconds of the run by one of the chart's axis. */
  private unitS = 1;

  /** The ids of the deck's elements start with this. */
  protected abstract readonly prefix: string;
  protected abstract readonly go: () => string;
  protected abstract what(): string;
  protected abstract now(): string;
  /** The run the button makes, or why it makes none. */
  protected abstract run(): K;
  protected abstract problem(): string | null;
  protected abstract duration(r: RecordOf<K>): number;
  /** Seconds of the run in a second of the page's. */
  protected abstract rate(): number;
  protected abstract chartOf(own: RecordOf<K>, made: RecordOf<K> | null, unitS: number): ChartModel;
  protected abstract outcome(own: RecordOf<K>, made: RecordOf<K> | null): string;
  /** Puts the moment shown into the 3D; `dt` is the page's step, `run` the run's, s. */
  protected abstract pose(record: RecordOf<K>, dt: number, run: number): void;
  protected abstract rest(): void;
  protected abstract writeWhat(): void;
  protected abstract writeNow(record: RecordOf<K> | null): void;
  abstract time(): TimeCapabilities;

  html(): string {
    const p = this.prefix;
    return `${actionColumnHtml({ id: `${p}-action`, label: this.go(), primaryId: `${p}-go`, more: [{ id: `${p}-restart`, label: t('Спочатку') }] })}
    <section class="dash-col bkd-what">${this.what()}</section>
    <section class="dash-col bkd-chart-col">
      <h4><span id="${p}-title"></span><span class="bkd-clock" id="${p}-clock"></span></h4>
      <p class="bkd-note" id="${p}-idle"></p>
      <canvas id="${p}-chart" role="img"></canvas>
      <input type="range" id="${p}-time" min="0" max="1" step="0.01" aria-label="${t('Мить прогону')}" />
    </section>
    <section class="dash-col bkd-now"><h4>${t('Зараз')}</h4><dl class="bkd-rows">${this.now()}</dl></section>`;
  }

  mount(host: DeckHost): void {
    this.host = host;
    const p = this.prefix;
    this.action = new ActionColumn(host.el(`${p}-action`), { primary: () => this.toggle() });
    host.el(`${p}-restart`).addEventListener('click', () => this.play(0));
    host.el<HTMLInputElement>(`${p}-time`).addEventListener('input', (event) => {
      this.playing = false;
      this.at = Number((event.target as HTMLInputElement).value);
      this.redraw();
    });
    this.chart = new TimeChart(host.el<HTMLCanvasElement>(`${p}-chart`));
    new ResizeObserver(() => {
      this.chart.resize();
      this.redraw();
    }).observe(host.el(`${p}-chart`));
  }

  design(): void {
    this.drop();
    this.write();
  }

  enter(): void {
    this.rest();
    this.write();
  }

  built(): void {
    if (!this.record) this.rest();
  }

  leave(): void {
    this.drop();
  }

  /** The state, for checks in the browser. */
  get shown() {
    return { record: this.record, made: this.made, at: this.at, playing: this.playing, waiting: this.waiting };
  }

  toggle(): void {
    if (this.problem() !== null || this.waiting) return;
    if (!this.record) return void this.load();
    if (this.playing) {
      this.playing = false;
      this.redraw();
    } else this.play(this.at >= this.end ? 0 : this.at);
  }

  protected get end(): number {
    return this.record ? this.duration(this.record) : 0;
  }

  private play(from: number): void {
    if (!this.record) return void this.load();
    if (from === 0) this.rest();
    this.at = from;
    this.playing = true;
    this.redraw();
  }

  protected drop(): void {
    this.ticket++;
    for (const request of this.asked) this.host.runner.drop(request);
    this.asked = [];
    this.record = this.made = null;
    this.at = 0;
    this.playing = this.waiting = this.failed = false;
    this.rest();
  }

  private async load(): Promise<void> {
    if (this.problem() !== null || this.waiting) return;
    const ticket = ++this.ticket;
    const { host } = this;
    const { design, compared } = host.shown();
    const run = this.run();
    this.waiting = true;
    this.failed = false;
    this.write();
    const own = host.request(design, run);
    const other = compared && host.request(compared.design, run);
    this.asked = other ? [own, other] : [own];
    try {
      // The other brakes are only a line to compare with: without it the design still runs.
      const made = other ? host.runner.get(other).catch(() => null) : null;
      const record = await host.runner.get(own);
      const second = await made;
      if (ticket !== this.ticket) return;
      [this.record, this.made] = [record, second];
    } catch (error) {
      if (ticket !== this.ticket) return;
      console.error(error);
      this.failed = true;
    }
    this.asked = [];
    this.waiting = false;
    if (this.record) this.show(this.record);
    this.write();
  }

  private show(record: RecordOf<K>): void {
    this.unitS = this.duration(record) > 600 ? 60 : 1;
    this.chart.set(this.chartOf(record, this.made, this.unitS));
    this.host.el<HTMLInputElement>(`${this.prefix}-time`).max = String(this.end);
    this.play(0);
  }

  protected ink(name: string): string {
    return getComputedStyle(this.host.el(`${this.prefix}-chart`)).getPropertyValue(name).trim();
  }

  private redraw(): void {
    this.since = Number.POSITIVE_INFINITY;
    if (this.action) this.writeAction();
  }

  frame(dt: number): void {
    const { record } = this;
    if (!record) return;
    let run = 0;
    if (this.playing && dt > 0) {
      const from = this.at;
      this.at = Math.min(this.end, this.at + Math.min(MAX_FRAME_S, dt) * this.rate());
      run = this.at - from;
      if (this.at >= this.end) {
        this.playing = false;
        this.redraw();
      }
    }
    this.pose(record, this.playing ? dt : 0, run);
    this.since += dt;
    const due = this.since >= FIGURES_EVERY;
    if (this.playing || due) {
      this.chart.draw(this.at / this.unitS);
      this.placeSlider();
    }
    if (!due) return;
    this.since = 0;
    this.writeNow(record);
  }

  protected write(): void {
    const { host, prefix: p } = this;
    const problem = this.problem();
    this.writeWhat();
    host.put(`${p}-idle`, problem ?? '');
    host.el(`${p}-chart`).parentElement!.classList.toggle('bkd-idle', !this.record);
    host.el<HTMLButtonElement>(`${p}-go`).disabled = problem !== null || this.waiting;
    host.el<HTMLButtonElement>(`${p}-restart`).disabled = !this.record;
    host.el<HTMLInputElement>(`${p}-time`).disabled = !this.record;
    if (!problem && !this.record) host.put(`${p}-idle`, t('Натисніть «{go}», і тут з’явиться графік.', { go: this.go() }));
    if (!this.record) {
      this.writeNow(null);
      host.put(`${p}-clock`, '');
    }
    this.redraw();
  }

  private writeAction(): void {
    const { action, record } = this;
    action.setLabel(this.waiting ? t('Рахую…') : this.playing ? t('Пауза') : this.go(), this.playing);
    action.setStatus(this.waiting ? t('Рахую прогін.') : this.failed ? t('Прогін не вдався. Спробуйте ще раз.') : record && this.at >= this.end ? this.outcome(record, this.made) : '');
  }

  /** The slider's thumb runs along the chart's own axis. */
  private placeSlider(): void {
    const { left, right } = this.chart.plot;
    const slider = this.host.el<HTMLInputElement>(`${this.prefix}-time`);
    if (document.activeElement !== slider || this.playing) slider.value = String(this.at);
    const width = `${Math.round(right - left + 2 * THUMB_PX)}px`;
    if (slider.style.width === width) return;
    slider.style.width = width;
    slider.style.marginLeft = `${left - THUMB_PX}px`;
  }
}
