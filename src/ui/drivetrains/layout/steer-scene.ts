// The scene 'Torque steer' of the front-wheel-drive page (`?s=steer`, stage V8a): what pulls at the steering rack while the car
// drives off with full gas. The launch is the race's own recorded run (k2-runs.ts), worked out once in a worker; the
// torques of the two halfshafts and the rack force come from Honda's equations over it (torque-steer.ts), at once after
// every change of the panel. The scene opens stopped at the peak, for that is what it is about; 'Launch' plays the run
// from the start, slowed, and the slider under the chart goes to any moment.
//
// The differential, the masses and the height of the centre of mass are the page's own setup; the halfshafts, the
// intermediate shaft and the kingpin offset are the scene's. It says nothing to the page's
// voice: a slowed recording would sound at the wrong pitch.

import type { K2Request } from '../../../data/k2-car.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { setupBias, setupCoastBias, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { shaftScales } from '../../../drive-layout/flow-rig.ts';
import { newK2Moment, sampleK2, type K2Record } from '../../../drive-layout/k2-record.ts';
import { PeakSlip } from '../../../drive-layout/overlay-frame.ts';
import {
  editSteer, evenDiameterMm, FULL_BIAS_RAD_S, isStockSteer, newSteerMoment, sampleSteer, shaftsOf, STEER_LAUNCH, STEER_RANGES, steerBias, steerRun, stockSteer,
  type SteerAxle, type SteerNumber, type SteerRun, type SteerSetup,
} from '../../../drive-layout/torque-steer.ts';
import { steerFrame, steerOverlay, type SteerReplayCar } from '../../../drive-layout/torque-steer-replay.ts';
import { oneAxleDrive } from '../../../drivetrain/driveline.ts';
import { withDictionaries } from '../../../i18n/dictionaries.ts';
import { t } from '../../../i18n/t.ts';
import { SteerOverlay } from '../../../scene/driveline/steer-overlay.ts';
import { RACK_FORCE } from '../../../scene/palette.ts';
import { phoneLayout } from '../../../shell/phone.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { k2Singles } from '../k2-runner.ts';
import { num, signed } from '../words.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import type { CloseUp } from './stage.ts';
import { TimeChart } from './time-chart.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { DEG_PER_RAD, RPM_PER_RAD_S, type Seconds } from '../../../shared/units.ts';

const READABLE = 0.15;
/** The longest step of a slow frame, s. */
const MAX_STEP_S = 1 / 20;
const FIGURES_EVERY = 0.1;
/** Half the thumb of the slider under the chart, px. */
const THUMB_PX = 6;
/** The model is built anew this long after the last move of the length's slider, ms. */
const REBUILD_MS = 250;
/** Another launch is worked out this long after the last move of the masses' sliders, ms: it takes the worker a third of a second. */
const RERUN_MS = 200;
/** What the camera sees past the track on either side, m: the tyre and some road. */
const TYRE_HALF_M = 0.3;
/** Less than this at the peak is no pull a driver would name, N. */
const NOTHING_N = 25;

const NUMBERS = Object.keys(STEER_RANGES) as SteerNumber[];
const LABELS: Record<SteerNumber, () => string> = {
  leftLengthMm: () => t('Довжина лівої піввісі'),
  leftDiameterMm: () => t('Діаметр лівої піввісі'),
  kingpinOffsetMm: () => t('Плече на осі колеса'),
};

const slider = (key: SteerNumber): string => {
  const { min, max, step } = STEER_RANGES[key];
  return `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dlp-${key}"><span>${LABELS[key]()}</span><output id="dlp-${key}-value" for="dlp-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dlp-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dlp-${key}-note"></p>
    </div>`;
};

const row = (id: string, label: string): string => `<div><dt>${label}</dt><dd id="${id}"></dd></div>`;
const swatch = (color: string, text: string): string => `<li><i class="dlp-swatch" data-shape="arrow" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

/** Newtons to the nearest ten: the model is not worth more. */
const newtons = (n: number): string => num(Math.round(Math.abs(n) / 10) * 10);
const way = (n: number): string => (n < 0 ? t('праворуч') : t('ліворуч'));

export class SteerScene implements LayoutScene {
  readonly id = 'steer' as const;
  private host!: SceneHost;
  private action!: ActionColumn;
  private rackChart!: TimeChart;
  private shaftChart!: TimeChart;
  private present = false;
  private carId: BodyCarId | null = null;
  /** The page's own car as made: another object is another visit, which starts from that car. */
  private visit: DrivelineSetup | null = null;
  private axle: SteerAxle | null = null;
  private stock!: SteerSetup;
  private setup!: SteerSetup;
  private record: K2Record | null = null;
  private stockRecord: K2Record | null = null;
  private run: SteerRun | null = null;
  private stockRun: SteerRun | null = null;
  private car!: SteerReplayCar;
  private failed = false;
  private ticket = 0;
  private rebuild: ReturnType<typeof setTimeout> | undefined;
  private rerun: ReturnType<typeof setTimeout> | undefined;
  /** A launch with other masses is on its way; until it comes the page shows the last one. */
  private waiting = false;
  private overlay: SteerOverlay | null = null;
  private at = 0;
  private playing = false;
  /** Until the visitor plays or moves the head it stays at the peak, wherever the setup takes it. */
  private atPeak = true;
  private readonly pose = newDrivelineFrame();
  private readonly moment = newSteerMoment();
  private readonly k2 = newK2Moment();
  private since = Number.POSITIVE_INFINITY;

  dash(): string {
    return `${actionColumnHtml({ id: 'dlp-steer-action', label: t('Старт'), primaryId: 'dlp-steer-go', more: [{ id: 'dlp-steer-restart', label: t('Спочатку') }, { id: 'dlp-steer-peak', label: t('До піку') }] })}
    <section class="dash-col dlp-steer-shaft">
      <h4>${t('Права піввісь')}</h4>
      <div class="dlp-presets" id="dlp-intermediate" role="group" aria-label="${t('Права піввісь')}">
        <button type="button" class="chip" data-v="1" aria-pressed="false">${t('Через проміжний вал')}</button>
        <button type="button" class="chip" data-v="0" aria-pressed="false">${t('Без нього')}</button>
      </div>
      <p class="dl-note" id="dlp-intermediate-note"></p>
    </section>
    <section class="dash-col dlp-steer-torque">
      <h4>${t('Момент піввісі, Н·м')}</h4>
      <canvas id="dlp-steer-shafts" role="img"></canvas>
    </section>
    <section class="dash-col dlp-steer-rack">
      <h4>${t('Сила на рейці, Н: мінус — праворуч')}<span id="dlp-steer-clock"></span></h4>
      <canvas id="dlp-steer-chart" role="img"></canvas>
      <input type="range" id="dlp-steer-time" min="0" max="${STEER_LAUNCH.maxS}" step="0.01" aria-label="${t('Мить старту')}" />
    </section>`;
  }

  figures(): string {
    const sides = [
      ['nm', t('Момент піввісі, Н·м')],
      ['twist', t('Кут закручування, °')],
      ['bend', t('Нахил у шарнірі, °')],
      ['joint', t('Повертає шарнір, Н·м')],
      ['pull', t('Повертає тяга, Н·м')],
    ] as const;
    return `<h3>${t('Сила на рейці')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row('dlp-steer-now', t('зараз'))}
      ${row('dlp-steer-top', t('найбільша за старт'))}
      ${row('dlp-steer-top-t', t('мить піку'))}
      ${row('dlp-steer-top-pull', t('з неї від різниці тяги'))}
      ${row('dlp-steer-top-joint', t('з неї від шарнірів'))}
    </dl>
    <p class="dl-note" id="dlp-steer-why"></p>
    <h3>${t('Що повертає колеса')}</h3>
    <table class="dl-table dlp-wheel-table">
      <thead><tr><th scope="col"></th><th scope="col">${t('Ліве')}</th><th scope="col">${t('Праве')}</th></tr></thead>
      <tbody>${sides.map(([key, label]) => `<tr><th scope="row">${label}</th><td id="dlp-s-${key}-0"></td><td id="dlp-s-${key}-1"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note">${t('Плюс повертає колесо ліворуч, мінус праворуч. Однакові моменти двох боків гасять одне одного на рейці.')}</p>
    <h3>${t('Диференціал')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row('dlp-steer-wind', t('різниця швидкостей закручування піввісей, об/хв'))}
      ${row('dlp-steer-bias', t('більший момент проти меншого'))}
      ${row('dlp-steer-rise', t('момент росте найдужче'))}
    </dl>
    <h3>${t('Стрілки на рейці')}</h3>
    <div class="dlp-legend"><ul>
      ${swatch(RACK_FORCE.left, t('штовхає ліве колесо'))}
      ${swatch(RACK_FORCE.right, t('штовхає праве колесо'))}
      ${swatch(RACK_FORCE.sum, t('лишається водієві: сума двох'))}
      ${swatch(RACK_FORCE.linkage, t('рейка, тяги й осі повороту коліс'))}
    </ul><p class="dl-note">${t('1 кН = 400 мм, масштаб удесятеро більший, ніж у сил шин')}</p></div>
    <h3>${t('Чого модель не знає')}</h3>
    <p class="dl-note">${t('Руки тримають кермо нерухомо, підсилювач не допомагає. Старт записано з однаковими піввісями, тож стрілки тяги біля шин у лівого й правого колеса рівні: інший поділ моменту рахуємо поверх запису. Запис закінчується перед тим, як замкнеться зчеплення: після цього трансмісія на мить здригається, і цього тут не показано.')}</p>
    <p class="dl-note">${t('Рівняння взято зі статті інженерів Honda 2019 року. Момент шарніра в ній пропорційний синусу кута, а ідеальний шарнір рівних кутових швидкостей дає вдвічі менше, тож частка шарнірів тут радше завищена. Розміри піввісей, проміжний вал і відношення моментів самоблока — оцінки. Різницю обертів, за якої самоблок спрацьовує на повну ({n} об/хв), взято з графіка тієї статті, а він про інше авто.', { n: num(FULL_BIAS_RAD_S * RPM_PER_RAD_S, 1) })}</p>`;
  }

  panel(): string {
    return NUMBERS.map(slider).join('');
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = new ActionColumn(host.el('dlp-steer-action'), { primary: () => this.toggle() });
    host.el('dlp-steer-restart').addEventListener('click', () => this.play(0));
    host.el('dlp-steer-peak').addEventListener('click', () => this.toPeak());
    host.el('dlp-intermediate').addEventListener('click', (event) => {
      const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      if (v) this.change({ intermediate: v === '1' });
    });
    for (const key of NUMBERS) host.el<HTMLInputElement>(`dlp-${key}`).addEventListener('input', (event) => this.change({ [key]: Number((event.target as HTMLInputElement).value) }));
    host.el<HTMLInputElement>('dlp-steer-time').addEventListener('input', (event) => {
      this.playing = false;
      this.atPeak = false;
      this.at = Number((event.target as HTMLInputElement).value);
      this.redraw();
    });
    this.rackChart = new TimeChart(host.el<HTMLCanvasElement>('dlp-steer-chart'));
    this.shaftChart = new TimeChart(host.el<HTMLCanvasElement>('dlp-steer-shafts'));
    for (const [id, chart] of [
      ['dlp-steer-chart', this.rackChart],
      ['dlp-steer-shafts', this.shaftChart],
    ] as const) {
      new ResizeObserver(() => {
        chart.resize();
        this.redraw();
      }).observe(host.el(id));
    }
  }

  closeUp(): CloseUp {
    // From behind and above, as the driver sits: the car's left is the picture's left.
    const half = this.host.records.car.body.trackFrontM / 2 + TYRE_HALF_M;
    return { home: [-0.12, 0.62, 1], from: [-0.3, half, 0], to: [0.45, -half, 0.95] };
  }

  enter(): void {
    const { host } = this;
    const { car } = host.records;
    this.present = true;
    this.playing = false;
    this.atPeak = true;
    this.at = 0;
    this.failed = false;
    if (this.carId !== car.id) {
      this.carId = car.id;
      this.axle = null;
      this.record = this.stockRecord = null;
      this.run = this.stockRun = null;
      const cd = oneAxleDrive(host.records);
      const { teeth } = host.stage.model.plan.front.drive!.final;
      this.car = { finalRatio: teeth[1] / teeth[0], fullNm: shaftScales(cd).fullNm.half, tyre: cd.tyre.set, peak: new PeakSlip(cd.tyre.set) };
    }
    if (this.visit !== host.stock) {
      this.visit = host.stock;
      if (this.axle) this.setup = this.stock;
    }
    this.write();
    void this.load();
  }

  leave(): void {
    this.present = false;
    this.playing = false;
    this.ticket++;
    clearTimeout(this.rebuild);
    clearTimeout(this.rerun);
    this.dropOverlay();
    this.host.ctx.status.card('dlp-steer').show(false);
  }

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    // The masses change the launch itself, the differential only how its torque is shared.
    if (now.cgHeightM === was.cgHeightM && now.frontShare === was.frontShare) return this.solve();
    this.waiting = true;
    clearTimeout(this.rerun);
    this.rerun = setTimeout(() => void this.load(), RERUN_MS);
    this.solve();
  }

  isStock(): boolean {
    return !this.setup || isStockSteer(this.setup, this.stock);
  }

  toFactory(): void {
    if (this.setup) this.change(this.stock);
  }

  toggle(): void {
    if (!this.run) return;
    if (this.playing) {
      this.playing = false;
      this.redraw();
    } else this.play(this.atPeak || this.at >= this.end ? 0 : this.at);
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  /** The run and the setup, for checks in the browser. */
  get shown(): { run: SteerRun | null; setup: SteerSetup; at: number } {
    return { run: this.run, setup: this.setup, at: this.at };
  }

  frame(dt: number): void {
    const { host } = this;
    const { time } = host.ctx;
    if (!this.run || !this.record) {
      host.stage.draw(this.pose);
      return;
    }
    if (this.playing && dt > 0) {
      this.at += Math.min(MAX_STEP_S, dt * (time.mode === 'readable' ? READABLE : time.factor));
      if (this.at >= this.end) {
        this.at = this.end;
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      }
    }
    const { run, moment, k2, pose, car } = this;
    sampleSteer(run, this.at as Seconds, moment);
    sampleK2(this.record, this.at as Seconds, k2);
    steerFrame(k2, moment, car, pose);
    if (pose.devices?.[0] !== host.setup.device) pose.devices = [host.setup.device, null];
    steerOverlay(k2, moment, run.shafts, car, host.stage.overlay);
    host.stage.draw(pose);
    this.overlay?.update(moment);
    this.since += dt;
    const settled = this.since < FIGURES_EVERY;
    if (this.playing || !settled) {
      this.rackChart.draw(this.at);
      this.shaftChart.draw(this.at);
      this.placeSlider();
    }
    if (settled) return;
    this.since = 0;
    this.writeMoment();
  }

  /** The slider's thumb runs along the chart's own axis. */
  private placeSlider(): void {
    const { left, right } = this.rackChart.plot;
    const slider = this.host.el('dlp-steer-time');
    const width = `${Math.round(right - left + 2 * THUMB_PX)}px`;
    if (slider.style.width === width) return;
    slider.style.width = width;
    slider.style.marginLeft = `${left - THUMB_PX}px`;
  }

  // ---- The run ----

  private get end(): number {
    return this.run ? Math.min(STEER_LAUNCH.maxS, (this.run.samples - 1) * this.run.sampleS) : STEER_LAUNCH.maxS;
  }

  private request(cgHeightM: number, frontShare: number): K2Request {
    return { car: this.host.records.car.id, lane: 'own', figures: { cgHeightM, frontShare }, surfaceMu: [1, 1, 1, 1], run: STEER_LAUNCH };
  }

  /** The axle's figures the first time, and the launch of the car as the page has it; the car as made beside it. */
  private async load(): Promise<void> {
    const { records, setup, stock } = this.host;
    const ticket = ++this.ticket;
    this.waiting = true;
    try {
      const [axle, record, stockRecord] = await Promise.all([
        this.axle ?? withDictionaries(['engine-common', 'suspension-common', 'engine-records'], () => import('../../../data/torque-steer-car.ts')).then((m) => m.steerAxleOf(records)),
        k2Singles.get(this.request(setup.cgHeightM, setup.frontShare)),
        k2Singles.get(this.request(stock.cgHeightM, stock.frontShare)),
      ]);
      if (ticket !== this.ticket || !this.present) return;
      if (this.axle !== axle) {
        this.axle = axle;
        this.setup = this.stock = stockSteer(axle);
      }
      this.record = record;
      this.stockRecord = stockRecord;
      this.failed = this.waiting = false;
      this.stockRun = steerRun(stockRecord, axle, this.stock, this.biasOf(stock));
      this.fit();
      this.solve();
    } catch (error) {
      if (ticket !== this.ticket) return;
      this.failed = true;
      this.waiting = false;
      console.error(error);
      this.write();
    }
  }

  private biasOf(setup: DrivelineSetup): SteerRun['bias'] {
    return steerBias(setupBias(setup), setupCoastBias(setup), setup.preloadNm);
  }

  private change(change: Partial<SteerSetup>): void {
    if (!this.axle) return;
    this.setup = editSteer(this.setup, change, this.stock);
    clearTimeout(this.rebuild);
    // A press shows at once; a slider being dragged waits for the hand.
    if (change.intermediate !== undefined) this.fit();
    else this.rebuild = setTimeout(() => this.fit(), REBUILD_MS);
    this.solve();
    this.host.sceneSet();
  }

  /** The model with the halfshafts of the setup, and the scene's own overlay on it. */
  private fit(): void {
    const { axle, setup, stock, host } = this;
    if (!axle || !this.present) return;
    const [left, right] = shaftsOf(axle, setup).innerY;
    const asMade = setup.intermediate === stock.intermediate && setup.leftLengthMm === stock.leftLengthMm;
    host.setInnerJoints(asMade ? null : [[axle.innerX, left, axle.innerZ], [axle.innerX, right, axle.innerZ]]);
    this.dropOverlay();
    this.overlay = new SteerOverlay(axle);
    this.overlay.setOffset(setup.kingpinOffsetMm / 1000);
    host.stage.attach(this.overlay);
    this.redraw();
  }

  private dropOverlay(): void {
    if (!this.overlay) return;
    this.host.stage.attach(null);
    this.overlay.dispose();
    this.overlay = null;
  }

  private solve(): void {
    const { axle, record, host } = this;
    if (!axle || !record) return this.write();
    this.run = steerRun(record, axle, this.setup, this.biasOf(host.setup));
    this.overlay?.setOffset(this.setup.kingpinOffsetMm / 1000);
    if (this.atPeak) this.at = this.run.peak * this.run.sampleS;
    this.at = Math.min(this.at, this.end);
    host.el<HTMLInputElement>('dlp-steer-time').max = String(this.end);
    this.chart();
    this.write();
    this.redraw();
  }

  private play(from: number): void {
    if (!this.run) return;
    this.at = from;
    this.atPeak = false;
    this.playing = true;
    this.redraw();
  }

  private toPeak(): void {
    if (!this.run) return;
    this.playing = false;
    this.atPeak = true;
    this.at = this.run.peak * this.run.sampleS;
    this.redraw();
  }

  private redraw(): void {
    this.since = Number.POSITIVE_INFINITY;
  }

  // ---- What the page says ----

  private get peakN(): number {
    return this.run ? this.run.rackN[this.run.peak]! : 0;
  }

  /** Whether anything differs from the car as made, so that the dashed line says something. */
  private get changed(): boolean {
    const { host } = this;
    const { setup, stock } = host;
    return !this.isStock() || this.record !== this.stockRecord || (['device', 'tbr', 'preloadNm', 'lockDrive', 'lockCoast'] as const).some((k) => setup[k] !== stock[k]);
  }

  private chart(): void {
    const run = this.run!;
    const common = { sampleS: run.sampleS, samples: run.samples, endName: t('{s} с', { s: num(this.end, 1) }) };
    const peakS = run.peak * run.sampleS;
    this.rackChart.set({
      ...common,
      mark: Math.abs(this.peakN) < NOTHING_N ? null : { t: peakS, text: t('пік {n} Н, {s} с', { n: num(Math.round(this.peakN / 10) * 10), s: num(peakS, 2) }) },
      lines: [
        ...(this.changed && this.stockRun ? [{ name: t('із заводу'), colour: RACK_FORCE.linkage, values: this.stockRun.rackN, width: 1.5, dashed: true }] : []),
        { name: t('від тяги'), colour: RACK_FORCE.pull, values: run.pullN, width: 1.5 },
        { name: t('від шарнірів'), colour: RACK_FORCE.joint, values: run.jointN, width: 1.5 },
        { name: t('разом'), colour: RACK_FORCE.sum, values: run.rackN, width: 3 },
      ],
    });
    this.shaftChart.set({
      ...common,
      mark: null,
      lines: [
        { name: t('ліва'), colour: RACK_FORCE.left, values: run.leftNm },
        { name: t('права'), colour: RACK_FORCE.right, values: run.rightNm },
      ],
    });
    this.host.el('dlp-steer-chart').setAttribute('aria-label', t('Сила на рейці за {s} с старту: {verdict}', { s: num(this.end, 1), verdict: this.verdict() }));
    this.host.el('dlp-steer-shafts').setAttribute(
      'aria-label',
      t('Момент у піввісях на піку: ліва {left} Н·м, права {right} Н·м', { left: num(run.leftNm[run.peak]!), right: num(run.rightNm[run.peak]!) }),
    );
  }

  private verdict(): string {
    const { run, peakN } = this;
    if (!run) return '';
    if (Math.abs(peakN) < NOTHING_N) return t('Кермо майже не тягне');
    return t('Кермо тягне {way}: до {n} Н', { way: way(peakN), n: newtons(peakN) });
  }

  private state(): string {
    if (this.failed) return t('Старт порахувати не вдалося');
    if (!this.run || this.waiting) return t('Рахую старт…');
    if (this.playing) return t('Зчеплення ковзає');
    return this.atPeak ? t('Пауза на піку') : this.at >= this.end ? t('Момент сталий') : t('Старт зупинено');
  }

  /** The controls as the setup has them, and the verdict. */
  private write(): void {
    const { host, axle, setup, stock } = this;
    this.action.setLabel(this.playing ? t('Пауза') : t('Старт'), this.playing);
    this.action.setStatus(this.state());
    for (const id of ['dlp-steer-go', 'dlp-steer-restart', 'dlp-steer-peak', 'dlp-steer-time']) host.el<HTMLButtonElement>(id).disabled = !this.run;
    for (const key of NUMBERS) host.el<HTMLInputElement>(`dlp-${key}`).disabled = !axle;
    if (!axle || !setup) return;
    const { spanM, stiffness, intermediateM } = shaftsOf(axle, setup);
    // N·m a degree, as a workshop would turn it.
    const perDeg = (k: number): string => num(k / DEG_PER_RAD);
    const texts: Record<SteerNumber, [string, string]> = {
      leftLengthMm: [t('{n} мм', { n: num(setup.leftLengthMm) }), t('права {n} мм. Коротша стоїть під більшим кутом до колеса, і закрутити її важче', { n: num(spanM[1] * 1000) })],
      leftDiameterMm: [
        t('{n} мм', { n: num(setup.leftDiameterMm, 1) }),
        t('жорсткість {left} Н·м на градус, правого боку {right}. Однакова буде за {even} мм', { left: perDeg(stiffness[0]), right: perDeg(stiffness[1]), even: num(evenDiameterMm(axle, setup), 1) }),
      ],
      kingpinOffsetMm: [
        t('{n} мм', { n: num(setup.kingpinOffsetMm) }),
        setup.kingpinOffsetMm === stock.kingpinOffsetMm
          ? t('оцінка: Honda свого числа не публікує, лише пише, що зменшила його на 19 мм проти звичайного Civic')
          : t('із заводу {n} мм. На цьому плечі тяга повертає колесо', { n: num(stock.kingpinOffsetMm) }),
      ],
    };
    for (const key of NUMBERS) {
      const input = host.el<HTMLInputElement>(`dlp-${key}`);
      if (document.activeElement !== input || Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', texts[key][0]);
      host.put(`dlp-${key}-value`, texts[key][0]);
      host.put(`dlp-${key}-note`, texts[key][1]);
    }
    for (const button of host.el('dlp-intermediate').querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String((button.dataset.v === '1') === setup.intermediate));
    host.put(
      'dlp-intermediate-note',
      setup.intermediate
        ? t('Від диференціала йде вал {between} мм, за ним піввісь {right} мм: така сама, як ліва із заводу.', { between: num(intermediateM * 1000), right: num(spanM[1] * 1000) })
        : stiffness[1] < stiffness[0]
          ? t('Одна піввісь {right} мм через пів авто. Вона м’якша за ліву ({left} мм) і закручується швидше.', { right: num(spanM[1] * 1000), left: num(spanM[0] * 1000) })
          : t('Одна піввісь {right} мм через пів авто. Навіть вона жорсткіша за тонку ліву ({left} мм), і швидше закручується ліва.', { right: num(spanM[1] * 1000), left: num(spanM[0] * 1000) }),
    );
    if (this.run) host.put('dlp-steer-why', this.reason());
    this.writeCard();
  }

  laidOut(): void {
    this.writeCard();
  }

  /**
   * The scene is about the left wheel against the right one, and a card would stand over the right. The open figures say
   * how far the steering is pulled and why, and the label on the rack says which way, so the card is there only without
   * them: with the figures closed, and in a phone's strip.
   */
  private writeCard(): void {
    const { ctx } = this.host;
    const card = ctx.status.card('dlp-steer');
    card.show(this.run !== null && (phoneLayout() || !ctx.panels.isOpen('left')));
    if (this.run) card.set({ title: this.verdict(), text: this.reason() });
  }

  /** Why the rack is pulled, in the terms the panel can change. */
  private reason(): string {
    const run = this.run!;
    if (Math.abs(this.peakN) < NOTHING_N) return t('Два боки майже однакові й гасять один одного.');
    const pull = Math.abs(run.pullN[run.peak]!);
    const joint = Math.abs(run.jointN[run.peak]!);
    const leftStiffer = run.shafts.stiffness[0] > run.shafts.stiffness[1];
    const stiff = leftStiffer ? t('ліва') : t('права');
    if (this.host.setup.device === 'locked') return t('Заблокований диференціал не дає бокам крутитися з різною швидкістю, тож момент ділиться за жорсткістю піввісей: більше бере жорсткіша, {side}, і не лише поки момент росте.', { side: stiff });
    // The peak may come as the torque eases off after its rise, when the split is the other way round.
    if (pull >= joint && run.totalNm[run.peak]! * run.slope[run.peak]! < 0) return t('Момент досяг піку й трохи спадає: м’якша піввісь, {side}, розкручується швидше, і через самоблок на мить бере більше моменту. Поки момент ріс, більше брала жорсткіша, і тяга повертала колеса в інший бік.', { side: leftStiffer ? t('права') : t('ліва') });
    return pull >= joint
      ? t('Поки момент росте, м’якша піввісь закручується швидше, і через самоблок більше моменту бере жорсткіша, {side}. Однакові піввісі зменшують цю різницю тяги, а коротше плече на осі колеса зменшує її важіль.', { side: stiff })
      : t('Найдужче колеса тут повертають шарніри, бо піввісі стоять під різними кутами. Однакові піввісі це прибирають.');
  }

  private writeMoment(): void {
    const { host, run, moment: m } = this;
    if (!run) return;
    const { put } = host;
    host.stage.caption();
    host.stage.captionExtra(Math.abs(m.rackN) < NOTHING_N ? t('на рейці майже нічого') : t('{n} Н {way}', { n: newtons(m.rackN), way: way(m.rackN) }));
    this.action.setLabel(this.playing ? t('Пауза') : t('Старт'), this.playing);
    this.action.setStatus(this.state());
    const time = host.el<HTMLInputElement>('dlp-steer-time');
    if (document.activeElement !== time || Number(time.value) !== this.at) time.value = String(this.at);
    time.setAttribute('aria-valuetext', t('{s} с', { s: num(this.at, 2) }));
    put('dlp-steer-clock', t('{s} с', { s: num(this.at, 2) }));
    const force = (n: number): string => (Math.abs(n) < 5 ? t('0 Н') : t('{n} Н {way}', { n: newtons(n), way: way(n) }));
    put('dlp-steer-now', force(m.rackN));
    put('dlp-steer-top', force(this.peakN));
    put('dlp-steer-top-t', t('{s} с', { s: num(run.peak * run.sampleS, 2) }));
    put('dlp-steer-top-pull', force(run.pullN[run.peak]!));
    put('dlp-steer-top-joint', force(run.jointN[run.peak]!));
    for (const s of [0, 1] as const) {
      put(`dlp-s-nm-${s}`, num(m.nm[s]));
      put(`dlp-s-twist-${s}`, num((m.nm[s] / run.shafts.stiffness[s]) * DEG_PER_RAD, 1));
      put(`dlp-s-bend-${s}`, num(m.bend[s] * DEG_PER_RAD, 1));
      put(`dlp-s-joint-${s}`, signed(m.jointNm[s], 0));
      put(`dlp-s-pull-${s}`, signed(m.pullNm[s], 0));
    }
    put('dlp-steer-wind', t('{n} із {full}', { n: num(Math.abs(m.windRadS) * RPM_PER_RAD_S, 1), full: num(FULL_BIAS_RAD_S * RPM_PER_RAD_S, 1) }));
    put('dlp-steer-bias', t('у {n} раза', { n: num(m.bias, 2) }));
    put('dlp-steer-rise', t('через {s} с', { s: num(run.riseAt * run.sampleS, 2) }));
  }
}
