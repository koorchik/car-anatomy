// The scene 'Who is first' of the pages of a car whose second axle hangs on a coupling (`?s=timeline`, stage V7c): a wheel
// drops onto ice at launch, or the driver brakes, and the charts show what the coupling does over the next tenths of a
// second. Each step is a short run (coupling-timeline.ts), written down whole a piece a frame, for the chart and the
// captions; the car in 3D plays the same script beside it, so the head on the chart and the car agree to the last digit.
//
// The coupling and the masses are the page's own setup: a choice of a step (a control, a mode, a viscous coupling) goes
// through the page's edit() and the panel shows it, and a figure moved in the panel plays the step anew. What a step and
// its choices set they give back when another step takes their place, but not what the visitor has moved in the panel
// since. The dashed line is the step's other choice with
// everything else as it is.

import { centreLevelsOf } from '../../../data/centre-levels.ts';
import { cgHeightOf } from '../../../data/drive-layouts.ts';
import type { FourFlowReadings } from '../../../drive-layout/awd-flow.ts';
import {
  lagMark, TIMELINE_STEPS, timelineFacts, TimelineRecorder, TimelineRun, type TimelineCar, type TimelineRecord, type TimelineScript,
} from '../../../drive-layout/coupling-timeline.ts';
import { hungAxle, newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { fourIsStock, type FourWheelSetup } from '../../../drive-layout/edit-awd.ts';
import { editDriveline, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { AWD_RIG_STEP } from '../../../drivetrain/awd-rig.ts';
import type { AwdDrive } from '../../../drivetrain/awd.ts';
import { twoAxleDrive, type AxleName } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { COUPLING_CHART } from '../../../scene/palette.ts';
import { KMH_PER_MPS, Metres } from '../../../shared/units.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { type ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { lagText, num } from '../words.ts';
import { fourFiguresHtml, writeFourFigures, type FourFigures } from './awd-figures.ts';
import { FIGURES_EVERY, MAX_STEP_S, row } from './flow-scene.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { TimeChart } from './time-chart.ts';
import { choicesOf, chosen, comparedWith, stepName, stepOff, stepResult, stepText, type TimelineChoice } from './timeline-words.ts';
import { voiceColumn } from './voice.ts';

const P = 'dlt';
/** The runs are a second or two long: slower than the other scenes, so that a tenth of a second is seen. */
const READABLE = 0.15;
/** How long a frame may work on the records, ms. */
const WORK_MS = 6;
/** Records kept, the last ones shown: going back and forth between the choices then costs nothing. */
const KEPT = 12;
/** The figures of the coupling a step may set, given back after it. */
const LENT = ['centre', 'couplingNm', 'lagS', 'control', 'overspeed', 'openOnBrake'] as const satisfies ReadonlyArray<keyof FourWheelSetup>;

const couplingFigures = (four: FourWheelSetup): Partial<FourWheelSetup> => Object.fromEntries(LENT.map((key) => [key, four[key]]));

export class TimelineScene implements LayoutScene {
  readonly id = 'timeline' as const;
  private host!: SceneHost;
  private action!: ActionColumn;
  private speeds!: TimeChart;
  private torques!: TimeChart;
  private ad!: AwdDrive;
  private hung: AxleName = 'rear';
  private scripts: readonly TimelineScript[] = [];
  private choices: readonly TimelineChoice[] = [];
  private at = 0;
  /** What stood in the figures the step now shown has set, with the car it belongs to; null while a step's choices are the visitor's own setup. */
  private lent: { readonly of: DrivelineSetup; four: { -readonly [K in keyof FourWheelSetup]?: FourWheelSetup[K] } } | null = null;
  private own = false;
  private present = false;
  private run!: TimelineRun;
  private playing = false;
  private carryS = 0;
  private readonly records = new Map<string, TimelineRecord>();
  private work: { key: string; recorder: TimelineRecorder } | null = null;
  /** The charts still wait for a record of the step as it is set. */
  private due = true;
  /** The records on the charts now, by their keys; the chart is set again only when they change. */
  private drawn = '';
  private result = '';
  private readonly pose = newDrivelineFrame();
  private readings!: FourFlowReadings;
  private readonly slip = [0, 0, 0, 0];
  private figuresOf!: FourFigures;
  private since = Number.POSITIVE_INFINITY;

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Старт'), primaryId: `${P}-go`, more: [{ id: `${P}-restart`, label: t('Спочатку') }], ...voiceColumn() })}
    <section class="dash-col dlt-told" tabindex="0">
      <div class="dlp-presets" id="${P}-steps" role="group" aria-label="${t('Кроки')}"></div>
      <p class="dl-note" id="${P}-off" hidden></p>
      <div class="dlp-presets dlt-choices" id="${P}-choices" role="group" aria-label="${t('Яка муфта')}"></div>
      <p class="dla-result" id="${P}-result" role="status"></p>
      <p class="dla-text" id="${P}-text"></p>
    </section>
    <section class="dash-col dlt-chart">
      <h4>${t('Ободи коліс, км/год')}<span class="dla-speed" id="${P}-clock"></span></h4>
      <canvas id="${P}-speeds" role="img"></canvas>
    </section>
    <section class="dash-col dlt-chart">
      <h4 id="${P}-torque-name"></h4>
      <canvas id="${P}-torques" role="img"></canvas>
    </section>`;
  }

  figures(): string {
    return `${fourFiguresHtml(P)}
    <h3>${t('Муфта між осями')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row(`${P}-hold`, t('диски тримають, Н·м'))}
      ${row(`${P}-aim`, t('керування просить, Н·м'))}
      ${row(`${P}-heat`, t('гріє диски й рідину, кВт'))}
      ${row(`${P}-rise`, t('наскільки рідина тепліша за довкілля, °C'))}
    </dl>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = host.voice.join(host.el(`${P}-action`), { primary: () => this.toggle() });
    host.el(`${P}-restart`).addEventListener('click', () => this.play());
    const pressed = (event: Event): number | null => {
      const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      return v === undefined ? null : Number(v);
    };
    host.el(`${P}-steps`).addEventListener('click', (event) => {
      const step = pressed(event);
      if (step !== null) this.show(step);
    });
    host.el(`${P}-choices`).addEventListener('click', (event) => {
      const choice = pressed(event);
      if (choice === null) return;
      this.set(this.choices[choice]!.change);
      this.play();
    });
    this.speeds = new TimeChart(host.el<HTMLCanvasElement>(`${P}-speeds`));
    this.torques = new TimeChart(host.el<HTMLCanvasElement>(`${P}-torques`));
    for (const [id, chart] of [
      [`${P}-speeds`, this.speeds],
      [`${P}-torques`, this.torques],
    ] as const) {
      new ResizeObserver(() => chart.resize()).observe(host.el(id));
    }
  }

  enter(): void {
    const { host } = this;
    const { records } = host;
    this.present = true;
    this.lent = null;
    this.records.clear();
    this.work = null;
    this.drawn = '';
    this.ad = twoAxleDrive(records);
    this.hung = hungAxle(records.driveline.link)!;
    this.scripts = TIMELINE_STEPS[this.hung];
    host.el(`${P}-steps`).innerHTML = this.scripts.map(({ step }, i) => {
      const off = stepOff(step, records.car.id);
      return `<button type="button" class="chip" ${off === null ? `data-v="${i}" aria-pressed="false"` : `aria-disabled="true" title="${off}"`}>${i + 1}. ${stepName(step)}</button>`;
    }).join('');
    // Said beside the steps too: a phone has no hints.
    const off = this.scripts.map(({ step }) => stepOff(step, records.car.id)).filter((why) => why !== null);
    host.el(`${P}-off`).hidden = off.length === 0;
    host.put(`${P}-off`, off.join(' '));
    host.put(`${P}-torque-name`, this.hung === 'rear' ? t('Диски муфти й вал до задньої осі, Н·м') : t('Диски муфти й вал до передньої осі, Н·м'));
    this.show(0);
    // With less motion asked for, the run waits for 'Start'.
    if (host.ctx.time.calm) this.playing = false;
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    this.work = null;
    this.giveBack();
  }

  /** The run shown, for checks in the browser. */
  get shown(): { run: TimelineRun; record: TimelineRecord | undefined; result: string } {
    return { run: this.run, record: this.records.get(this.key(this.host.setup)), result: this.result };
  }

  edited(was: DrivelineSetup): void {
    if (this.own || !this.present) return;
    const { lent, host } = this;
    if (lent) {
      const four = host.setup.four!;
      // What the visitor moves is the visitor's from here on, and 'As the factory made it' leaves nothing to give back.
      const asMade = fourIsStock(four, host.stock.four!);
      // The panel has no control for the brakes' rule, so that one always stays the step's.
      for (const key of LENT) if (key !== 'openOnBrake' && (asMade || was.four![key] !== four[key])) delete lent.four[key];
    }
    this.play();
  }

  toggle(): void {
    if (this.run.ended) this.play();
    else {
      this.playing = !this.playing;
      this.since = Number.POSITIVE_INFINITY;
    }
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  // ---- The steps ----

  private get script(): TimelineScript {
    return this.scripts[this.at]!;
  }

  private show(step: number): void {
    this.giveBack();
    this.at = step;
    const { script } = this;
    this.choices = choicesOf(script.step, this.ad);
    // A step opens on its first choice, what it is about; the ice opens on the coupling as the panel has it.
    if (script.step !== 'launch') {
      this.lent = { of: this.host.stock, four: {} };
      this.set(this.choices[0]!.change);
    }
    this.play();
  }

  private giveBack(): void {
    const { lent, host } = this;
    this.lent = null;
    // Another car's setup is new already: nothing of this one's goes into it.
    if (!lent || lent.of !== host.stock || Object.keys(lent.four).length === 0) return;
    // Every figure by name: another device between the axles would bring the rest back to stock.
    this.set({ ...couplingFigures(host.setup.four!), ...lent.four });
  }

  /** A change of the scene's own; what stood there before is kept, the first time a figure is touched. */
  private set(change: Partial<FourWheelSetup>): void {
    const { host, lent } = this;
    const was = couplingFigures(host.setup.four!);
    this.own = true;
    host.edit({ four: change });
    this.own = false;
    if (!lent) return;
    const four = host.setup.four!;
    lent.four = { ...Object.fromEntries(LENT.filter((key) => was[key] !== four[key]).map((key) => [key, was[key]])), ...lent.four };
  }

  private car(setup: DrivelineSetup): TimelineCar {
    const { records } = this.host;
    return { records, cgHeightM: Metres(cgHeightOf(records.car).m), levels: centreLevelsOf(records.car.id), setup };
  }

  /** The step from its beginning. */
  private play(): void {
    this.run = new TimelineRun(this.car(this.host.setup), this.script, this.host.stage.props);
    this.readings = this.run.flow.readings();
    this.figuresOf = Object.assign(this.readings, { slip: this.slip, hubRatio: this.host.records.driveline.rear?.hubRatio ?? 1 });
    this.carryS = 0;
    this.due = true;
    this.playing = true;
    this.since = Number.POSITIVE_INFINITY;
  }

  // ---- The records ----

  /** What a record depends on: the step, the coupling, the axles and the masses. */
  private key({ four, cgHeightM, frontShare }: DrivelineSetup): string {
    const { car: _car, ...set } = four!;
    return JSON.stringify([this.script.step, set, cgHeightM, frontShare]);
  }

  /** The setup of the choice it is compared with. */
  private other(): { choice: TimelineChoice; setup: DrivelineSetup } | null {
    const { setup, stock } = this.host;
    const at = chosen(this.choices, setup.four!);
    if (at < 0) return null;
    const choice = this.choices[comparedWith(at)]!;
    return { choice, setup: editDriveline(setup, { four: choice.change }, stock) };
  }

  /** The record of a setup; while there is none yet it is worked on, a few milliseconds a frame. */
  private recordOf(setup: DrivelineSetup, until: number): TimelineRecord | null {
    const key = this.key(setup);
    const known = this.records.get(key);
    if (known) {
      // To the end of the row: the one let go first is the one not shown for longest.
      this.records.delete(key);
      this.records.set(key, known);
      return known;
    }
    if (performance.now() >= until) return null;
    if (this.work?.key !== key) this.work = { key, recorder: new TimelineRecorder(this.car(setup), this.script, this.hung) };
    const record = this.work.recorder.work(() => performance.now() < until);
    if (!record) return null;
    this.work = null;
    this.records.set(key, record);
    if (this.records.size > KEPT) this.records.delete(this.records.keys().next().value!);
    return record;
  }

  frame(dt: number): void {
    const { host, run } = this;
    const { time } = host.ctx;
    const until = performance.now() + WORK_MS;
    const factor = time.mode === 'readable' ? READABLE : time.factor;
    if (!run.ready) run.runIn(() => performance.now() < until);
    else if (this.playing && dt > 0) {
      this.carryS += Math.min(MAX_STEP_S, dt * factor);
      const steps = Math.floor(this.carryS / AWD_RIG_STEP);
      this.carryS -= steps * AWD_RIG_STEP;
      run.advanceSteps(steps);
      host.voice.rig(run.flow.rig.veh, factor);
      if (run.ended) {
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      }
    }
    // Until the run-in is over the picture keeps the car of the run before it.
    if (run.ready) {
      run.flow.frame(this.pose);
      run.flow.overlay(host.stage.overlay);
    }
    host.stage.draw(this.pose);
    this.chart(until);
    this.speeds.draw(run.t);
    this.torques.draw(run.t);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    this.write();
    if (run.ready) this.writeFigures();
  }

  /** Sets the charts and the result once the records they need are whole. */
  private chart(until: number): void {
    if (!this.due) return;
    const { host, hung } = this;
    const own = this.recordOf(host.setup, until);
    if (!own) return;
    const other = this.other();
    const beside = other && this.recordOf(other.setup, until);
    this.due = other !== null && beside === null;
    const key = `${this.key(host.setup)}${beside ? other.choice.id : ''}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const { script } = this;
    const four = host.setup.four!;
    const kmh = (a: Float64Array): Float64Array => a.map((v) => KMH_PER_MPS * v);
    const common = { sampleS: own.sampleS, samples: own.samples, endName: t('{s} с', { s: num(script.endS, 1) }) };
    const what = script.brake ? t('гальмо') : t('лід');
    this.speeds.set({
      ...common,
      mark: { t: script.atS, text: what },
      lines: [
        { name: t('саме авто'), colour: COUPLING_CHART.car, values: kmh(own.v), width: 1.5 },
        { name: t('перед'), colour: COUPLING_CHART.front, values: kmh(own.frontV) },
        { name: t('зад'), colour: COUPLING_CHART.rear, values: kmh(own.rearV) },
      ],
    });
    const lag = lagMark(own, four.lagS);
    const line = COUPLING_CHART[hung];
    this.torques.set({
      ...common,
      mark: { t: script.atS, text: what },
      point: lag && { from: lag.from, t: lag.t, value: lag.nm, colour: COUPLING_CHART.plates, text: t('{n} % за {s} с', { n: num(100 * lag.share), s: lagText(four.lagS) }) },
      lines: [
        ...(beside ? [{ name: other.choice.short(), colour: line, values: beside.hungNm, width: 1.5, dashed: true }] : []),
        { name: t('диски'), colour: COUPLING_CHART.plates, values: own.holdNm },
        { name: hung === 'rear' ? t('зад') : t('перед'), colour: line, values: own.hungNm, width: 2.5 },
      ],
    });
    this.result = stepResult({ script, hung, four, facts: timelineFacts(own), lag, other: beside ? { name: other.choice.label(), facts: timelineFacts(beside) } : null });
    host.put(`${P}-result`, this.result);
    host.el(`${P}-speeds`).setAttribute('aria-label', t('Швидкість авто й ободів передніх і задніх коліс за {s} с', { s: num(script.endS, 1) }));
    host.el(`${P}-torques`).setAttribute('aria-label', this.result);
  }

  // ---- What the page says ----

  private state(): string {
    const { run, script, playing } = this;
    if (!run.ready) return t('Авто набирає швидкість…');
    if (run.ended) return t('Кінець запису');
    if (!playing) return t('Пауза');
    if (!run.happened) return script.brake ? t('Розганяється на сухому') : t('Рушає на сухому');
    if (script.brake) return t('Гальмує на снігу');
    return script.to[0] === 'ice' ? (script.to[1] === 'ice' ? t('Передня вісь на льоду') : t('Переднє ліве на льоду')) : t('Заднє ліве на льоду');
  }

  private write(): void {
    const { host, run, choices } = this;
    const { four } = host.setup;
    host.put(`${P}-text`, stepText(this.script, this.hung, this.ad, host.records.car.id));
    for (const button of host.el(`${P}-steps`).querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String(Number(button.dataset.v) === this.at));
    const box = host.el(`${P}-choices`);
    const html = choices.map((c, i) => `<button type="button" class="chip" data-v="${i}">${c.label()}</button>`).join('');
    if (box.dataset.step !== this.script.step) {
      box.dataset.step = this.script.step;
      box.innerHTML = html;
    }
    const at = chosen(choices, four!);
    for (const button of box.querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String(Number(button.dataset.v) === at));
    this.action.setLabel(this.playing ? t('Пауза') : t('Старт'), this.playing);
    this.action.setStatus(this.state());
    host.put(`${P}-clock`, t('{s} с, {v} км/год', { s: num(run.t, 2), v: num(KMH_PER_MPS * run.flow.rig.chassis.v, 1) }));
  }

  private writeFigures(): void {
    const { host, run } = this;
    const { flow } = run;
    const { rig } = flow;
    const r = flow.readings(this.readings);
    host.stage.caption();
    const { bus } = rig.veh;
    for (let k = 0; k < 4; k++) this.slip[k] = bus.omega[k]! * bus.rEff[k]! - bus.vx[k]!;
    writeFourFigures(host, P, this.figuresOf, rig.mode, host.stage.overlay, this.pose.grounds);
    const { hump } = rig;
    host.put(`${P}-hold`, num(hump ? hump.capacity : r.couplingNm));
    host.put(`${P}-aim`, rig.mode === 'coupling' ? num(rig.couplingAim) : '—');
    host.put(`${P}-heat`, num(flow.flow.centreW / 1000, 1));
    host.put(`${P}-rise`, hump ? num(hump.riseK) : '—');
  }
}
