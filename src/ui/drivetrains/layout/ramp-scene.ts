// The scene «Wheel on a ramp» of the pages of a car with both axles driven (`?s=air`, stage V8b): the car creeps onto a
// 20° ramp under its front left wheel, its springs move the load off the rear left one, and the step's device between the
// axles does or does not take it further (src/drive-layout/ramp.ts). What one wheel in the air does to the axle it stands
// on is the differential page's, and is not said again here.
//
// Every step is a K2 run worked out ahead (k2-runner.ts) and played back at any speed, so the picture, the bars and the
// words read one record. The replay has no sound, as in the launch (decision 16). A step sets everything itself, the
// car's devices too, so the page's own panel stands aside.

import { cgHeightOf, LAYOUT_CARS } from '../../../data/drive-layouts.ts';
import type { K2Request } from '../../../data/k2-car.ts';
import { FOUR_CLUTCHES, fourShaftScales } from '../../../drive-layout/awd-flow.ts';
import { newDrivelineFrame, type DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import type { K2Record } from '../../../drive-layout/k2-record.ts';
import { onOwnLock, ownLink, RAMP_FOOT_M, RAMP_STEPS, rampSetting, type RampStep } from '../../../drive-layout/ramp.ts';
import { RampPose, type RampPush } from '../../../drive-layout/ramp-pose.ts';
import { AWD_RIG_RPM, ownShareRange, type CentreMode } from '../../../drivetrain/awd-rig.ts';
import { twoAxleDrive, type TwoAxleDrive } from '../../../drivetrain/driveline.ts';
import { mapValue } from '../../../engine/torque-map.ts';
import { t } from '../../../i18n/t.ts';
import { RampRoad, WheelBars } from '../../../scene/driveline/ramp-road.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { KMH_PER_MPS, type Metres, Newtons, RAD_S_PER_RPM, type Seconds, Watts } from '../../../shared/units.ts';
import { addressOf } from '../../../shell/routes.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../../../vehicle/car.ts';
import { LOW_SPEED_MS, tyreFor } from '../../../vehicle/tyre.ts';
import { FR, RL, WHEELS } from '../../../vehicle/wheel-bus.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { K2Dropped, k2Runs } from '../k2-runner.ts';
import { num } from '../words.ts';
import { fourFiguresHtml, writeFourFigures, type FourFigures } from './awd-figures.ts';
import { FIGURES_EVERY, row, WHEEL_NAMES, WHEEL_SHORT } from './flow-scene.ts';
import { GOES_MS, rampCaption, rampOutcome, rampResult, type RampWordsCar } from './ramp-words.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import type { CloseUp } from './stage.ts';

/** The readable time: the wheel's turns can be followed, and the car still gets up the ramp. */
const READABLE = 0.3;
/** From the left and a little ahead: the wheel on the ramp and the one in the air are both on this side. */
const HOME = [-1, 0.42, -0.62] as const;
const DIFFERENTIAL = addressOf({ section: 'gearboxes', page: 'catalogue', path: ['differential'], query: {} });
/** A bar of the dash is this many times the wheel's load at rest at full width. */
const BAR_FULL = 2.6;

/** A shaft with less torque than this carries only what it drags with, N·m. */
const DRAG_NM = 2;

/** Every step has open axles (ramp.ts). */
const OPEN_AXLES: DrivelineFrame['devices'] = ['open', 'open'];

/** What stands between the axles as the picture and the figures name it. */
const modeOf = (step: RampStep, { link, ownLockFront }: RampWordsCar): CentreMode =>
  step === 'open' ? 'open' : step === 'lock' ? (link === 'coupling' ? 'coupling' : 'locked') : ownLockFront === undefined ? 'torsen' : 'self-locking';
const wheelBar = (k: number): string =>
  `<div class="dlp-load"><span title="${WHEEL_NAMES[k]!()}">${WHEEL_SHORT[k]!()}</span><b id="dlr-wheel-${k}"></b><span class="dlp-load-bar" aria-hidden="true"><i id="dlr-wheel-${k}-bar"></i><i class="dlp-load-tick" style="left:${(100 / BAR_FULL).toFixed(1)}%"></i></span></div>`;

export class RampScene implements LayoutScene {
  readonly id = 'air' as const;
  /** A run lasts ten seconds or so of the car's time. */
  readonly opens = 'real' as const;
  readonly bySteps = true;
  private host!: SceneHost;
  private action!: ActionColumn;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pose = newDrivelineFrame();
  private poses = new Map<RampStep, RampPose>();
  private step: RampStep = 'open';
  private drive!: TwoAxleDrive;
  private words!: RampWordsCar;
  private road: RampRoad | null = null;
  private bars: WheelBars | null = null;
  private roadView: ViewMode | null = null;
  private cg: Vec3 = [0, 0, 0];
  private at = 0;
  private playing = false;
  private present = false;
  /** Another car or another visit: what comes back from an earlier one is not shown. */
  private visit = 0;
  private failed = false;
  private since = Number.POSITIVE_INFINITY;
  private readonly rims = new Float64Array(WHEELS);
  private readonly push: RampPush = { slopeN: Newtons(0), pullN: Newtons(0) };
  private readonly lifts = new Float64Array(WHEELS);
  private readonly figuresOf: FourFigures = { frontN: 0, rearN: 0, restFrontN: 1, restRearN: 1, frontNm: 0, rearNm: 0, frontOmega: 0, rearOmega: 0, couplingNm: 0, slip: this.rims, hubRatio: 1 };

  dash(): string {
    return `${actionColumnHtml({ id: 'dlr-action', label: t('Їхати'), primaryId: 'dlr-go', more: [{ id: 'dlr-restart', label: t('Спочатку') }] })}
    <section class="dash-col dla-steps dlr-steps">
      <h4>${t('Кроки')}</h4>
      <div class="dla-step-list" id="dlr-steps" role="group" aria-label="${t('Кроки')}"></div>
      <p class="dl-note">${t('Без звуку: сповільнений запис мав би чужий тон.')}</p>
    </section>
    <section class="dash-col dla-told" tabindex="0">
      <h4><span id="dlr-title"></span><span class="dla-speed" id="dlr-speed"></span></h4>
      <p class="dla-text" id="dlr-text"></p>
      <p class="dla-result" id="dlr-result"></p>
      <p class="dla-text" id="dlr-outcome" role="status"></p>
    </section>
    <section class="dash-col dlr-wheels">
      <h4>${t('Несе колесо, кН')}</h4>
      <div class="dlr-wheel-grid">${[0, 1, 2, 3].map(wheelBar).join('')}</div>
      <p class="dl-note">${t('Риска: у спокої на рівному.')}</p>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Рампа проти приводу')}</h3>
    <dl class="dl-speeds dlp-power">
      ${row('dlr-slope', t('рампа штовхає назад, Н'))}
      ${row('dlr-pull', t('привід дає вперед, Н'))}
      ${row('dlr-lean', t('кузов нахилився вбік'))}
    </dl>
    <h3>${t('Хід підвіски: RTI')}</h3>
    <p class="dl-note"><b class="dlr-rti" id="dlr-rti"></b> ${t('Стільки тисячних колісної бази переднє колесо проїжджає вгору по рампі з нахилом 20°, доки якесь колесо не відірветься. Білі риски на рампі позначають кожну сотню. Число дає модель підвіски.')} <span id="dlr-stand-in"></span></p>
    ${fourFiguresHtml('dlr')}
    <h3>${t('Чого модель не знає')}</h3>
    <p class="dl-note">${t('Водій відпускає зчеплення, щойно колесо зірвалося, і тримає двигун трохи вище холостих обертів. Коли авто починає сповзати, передні гальма втримують його, доки привід не потягне сам. Диференціали осей в усіх кроках вільні: порівнюємо те, що стоїть між осями.')}</p>
    <p class="dl-note">${t('Модель розраховано на малі кути нахилу кузова, тож у найвищій точці рампи навантаження на колеса неточні на кілька відсотків.')} <a href="${DIFFERENTIAL}">${t('Одне колесо в повітрі на одній осі')}</a></p>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = new ActionColumn(host.el('dlr-action'), { primary: () => this.toggle() });
    host.el('dlr-restart').addEventListener('click', () => this.play());
    host.el('dlr-steps').addEventListener('click', (event) => {
      const step = (event.target as HTMLElement).closest<HTMLElement>('button[data-step]')?.dataset.step;
      if (step) this.show(step as RampStep);
    });
  }

  closeUp(): CloseUp {
    return { home: HOME };
  }

  enter(): void {
    const { host } = this;
    // Another car without a leave() between: what stood round the last one goes.
    this.clear();
    this.present = true;
    this.failed = false;
    this.poses = new Map();
    const { records } = host;
    this.drive = twoAxleDrive(records);
    const { centre, front, rear } = this.drive.awd;
    this.words = { link: ownLink(centre), slipLimited: [front, rear].some((axle) => axle.differential.kind !== 'open'), ...(onOwnLock(centre) ? { ownLockFront: ownShareRange(centre)[1] } : {}) };
    this.cg = [-cgBehindFrontAxleM(records.car), 0, cgHeightOf(records.car).m];
    host.el('dlr-steps').innerHTML = RAMP_STEPS.map((s, i) => `<button type="button" class="chip" data-step="${s}" aria-pressed="false">${i + 1}. ${rampCaption(s, this.words).title}</button>`).join('');
    const { rti, standInChassis } = LAYOUT_CARS[records.car.id]!;
    host.put('dlr-rti', rti === undefined ? '' : num(rti));
    host.put('dlr-stand-in', standInChassis ? t('Підвіски саме цього авто на сайті ще немає, тут стоїть типова.') : '');
    this.show('open');
    this.ask();
  }

  leave(): void {
    const { ctx } = this.host;
    this.present = this.playing = false;
    this.visit++;
    ctx.time.clock(null);
    ctx.status.card('dlr').show(false);
    this.clear();
  }

  /** The page's panel sets nothing here. */
  edited(): void {}

  toggle(): void {
    if (!this.run) return;
    if (this.playing) this.playing = false;
    else if (this.over) return this.play();
    else this.playing = true;
    this.since = Number.POSITIVE_INFINITY;
  }

  time(): TimeCapabilities {
    return {
      modes: ['real', 'readable', 'slowdown'],
      slowdown: [0.25, 0.1, 0.05],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  /** The run on the screen, for checks in the browser. */
  get shown(): { step: RampStep; at: number; run: RampPose | null } {
    return { step: this.step, at: this.at, run: this.run };
  }

  // ---- The runs ----

  private request(step: RampStep): K2Request {
    const { car } = this.host.records;
    return { car: car.id, lane: 'own', figures: { cgHeightM: cgHeightOf(car).m }, surfaceMu: [1, 1, 1, 1], ...rampSetting(this.drive.awd.centre, step) };
  }

  private get run(): RampPose | null {
    return this.poses.get(this.step) ?? null;
  }

  private get over(): boolean {
    const { run } = this;
    return run !== null && this.at >= run.endS;
  }

  /** All four runs, the first step's first; each is shown as soon as it is here. */
  private ask(): void {
    const { host } = this;
    const visit = ++this.visit;
    const scales = fourShaftScales(this.drive);
    const requests = RAMP_STEPS.map((step) => this.request(step));
    const card = host.ctx.status.card('dlr');
    card.set({ title: t('Рахую заїзд на рампу'), text: t('Повна модель: коробка, зчеплення, підвіска, ковзання шин.') });
    // The queue is this scene's now; what a scene before it still waited for is dropped.
    k2Runs.race(requests).catch(() => {});
    RAMP_STEPS.forEach((step, i) => {
      k2Runs.get(requests[i]!).then(
        (record) => {
          if (visit === this.visit) this.arrive(step, record, scales);
        },
        (error: unknown) => {
          if (visit !== this.visit || error instanceof K2Dropped) return;
          this.failed = true;
          this.cardFor();
        },
      );
    });
    this.cardFor();
  }

  private arrive(step: RampStep, record: K2Record, scales: ReturnType<typeof fourShaftScales>): void {
    const { host } = this;
    const { car, driveline } = host.records;
    const { drive } = this;
    const centre = rampSetting(drive.awd.centre, step).devices.centre;
    this.poses.set(
      step,
      new RampPose(
        {
          car,
          driveline,
          tyre: tyreFor(car).set,
          surfaceMu: 1,
          ground: 'dry',
          shafts: host.stage.overlays.labels.map((l) => l.id),
          clutches: FOUR_CLUTCHES,
          stiffness: scales.stiffness,
          fullW: Watts(mapValue(drive.map, drive.map.wotNm, AWD_RIG_RPM) * AWD_RIG_RPM * RAD_S_PER_RPM),
          frontShare: centre?.frontShare ?? drive.awd.centre.frontShare,
        },
        record,
      ),
    );
    if (step === this.step) this.play();
    this.since = Number.POSITIVE_INFINITY;
  }

  /** Says that the step's run is being worked out, or that it could not be. */
  private cardFor(): void {
    const card = this.host.ctx.status.card('dlr');
    if (this.failed && !this.run) card.set({ title: t('Заїзд порахувати не вдалося'), text: t('Відкрий сцену ще раз, і розрахунок почнеться знову.'), tone: 'warn' });
    card.show(this.present && !this.run);
  }

  private show(step: RampStep): void {
    this.step = step;
    this.play();
  }

  private play(): void {
    this.at = 0;
    this.playing = this.run !== null && !this.reducedMotion;
    this.since = Number.POSITIVE_INFINITY;
    this.write();
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { host, run, pose } = this;
    const { ctx, stage } = host;
    if (!this.present) return;
    this.stand();
    if (!run) {
      stage.lean(null);
      this.road!.setDistance(0);
      pose.groundM = [0, 0, 0, 0] as Metres[];
      stage.overlay.fz.fill(0);
      stage.draw(pose);
      if (this.since === Number.POSITIVE_INFINITY) this.write();
      this.since = 0;
      return;
    }
    const was = this.over;
    if (this.playing && dt > 0) {
      this.at += dt * (ctx.time.mode === 'readable' ? READABLE : ctx.time.factor);
      // A car that stands goes on standing, its wheel turning; one that climbs has shown what it can.
      if (this.over && !run.stands) {
        this.at = run.endS;
        this.playing = false;
      }
      if (this.over !== was) this.since = Number.POSITIVE_INFINITY;
    }
    const m = run.read(this.at as Seconds);
    run.frame(pose);
    run.overlay(stage.overlay);
    const mode = modeOf(this.step, this.words);
    pose.mode = mode;
    pose.locked = mode === 'locked';
    pose.coupling = mode === 'coupling' ? 1 : 0;
    pose.devices = OPEN_AXLES;
    stage.lean(run.body(), this.cg);
    this.road!.setDistance(m.x);
    for (let k = 0; k < WHEELS; k++) {
      this.lifts[k] = pose.groundM![k]!;
      // The rim over the road at the wheel's own rolling radius.
      this.rims[k] = m.kappa[k]! * Math.max(LOW_SPEED_MS, Math.abs(m.vx[k]!));
    }
    this.bars!.update(m.fz, run.rest.fz, this.lifts, RL);
    stage.draw(pose);
    this.since += dt;
    if (this.since < FIGURES_EVERY) return;
    this.since = 0;
    ctx.time.clock(this.at);
    this.write();
    this.writeFigures(run, mode);
  }

  /** The road under the car and the bars over its wheels, on the model the page has now. */
  private stand(): void {
    const { host } = this;
    const { stage, ctx } = host;
    if (!this.road) {
      this.road = new RampRoad(stage.model.plan, RAMP_FOOT_M);
      ctx.stage.scene.add(this.road.group);
      this.bars = new WheelBars(stage.model.plan);
      stage.attach(this.bars);
      this.roadView = null;
    }
    if (this.roadView === ctx.view.mode) return;
    this.roadView = ctx.view.mode;
    this.road.setView(ctx.view.mode);
    stage.setRoad(this.road.calls + 1);
  }

  private clear(): void {
    const { stage } = this.host;
    if (this.bars) {
      stage.attach(null);
      this.bars.dispose();
      this.bars = null;
    }
    this.road?.dispose();
    this.road = null;
    stage.setRoad(null);
    stage.lean(null);
  }

  // ---- What the page says ----

  private write(): void {
    const { host, run, step } = this;
    const { title, text } = rampCaption(step, this.words, run?.stands);
    host.put('dlr-title', title);
    // Whether the last two steps get this car over is the run's to say.
    host.put('dlr-text', run || step === 'open' || step === 'torsen' ? text : '');
    for (const button of host.el('dlr-steps').querySelectorAll<HTMLElement>('button[data-step]')) button.setAttribute('aria-pressed', String(button.dataset.step === step));
    this.cardFor();
    this.action.setLabel(this.playing ? t('Пауза') : this.over ? t('Ще раз') : t('Їхати'), this.playing);
    if (!run) {
      for (const id of ['result', 'outcome', 'speed']) host.put(`dlr-${id}`, '');
      this.action.setStatus('');
      return;
    }
    const m = run.moment;
    // A car that stands may rock in place by millimetres, and that is no speed.
    host.put('dlr-speed', t('{v} км/год', { v: num(Math.abs(m.v) < GOES_MS ? 0 : KMH_PER_MPS * m.v, 1) }));
    host.put('dlr-result', rampResult(m, run.push(this.push), this.rims[RL]!, RAMP_FOOT_M, run.rest.fz[RL]!, this.rims[FR]!));
    const open = this.poses.get('open');
    host.put('dlr-outcome', this.over ? rampOutcome(run.stands, step, open ? run.endX - open.endX : null, m.brakeNm[RL]!) : '');
    this.action.setStatus(m.brakeNm[RL]! > 0 ? t('Ручне гальмо: {nm} Н·м на колесо', { nm: num(m.brakeNm[RL]!) }) : m.brakeNm[0]! > 0 ? t('Передні гальма не дають сповзти') : '');
  }

  private writeFigures(run: RampPose, mode: CentreMode): void {
    const { host, figuresOf: f } = this;
    const { moment: m, rest } = run;
    host.stage.caption();
    host.stage.captionExtra(t('{n} кН', { n: num(Math.max(0, m.fz[RL]!) / 1000, 1) }));
    for (let k = 0; k < WHEELS; k++) {
      host.put(`dlr-wheel-${k}`, num(Math.max(0, m.fz[k]!) / 1000, 1));
      host.el(`dlr-wheel-${k}-bar`).style.width = `${Math.min(100, Math.max(0, (100 * m.fz[k]!) / (BAR_FULL * rest.fz[k]!))).toFixed(1)}%`;
    }
    // As the line under the steps has them: write() has just read them.
    host.put('dlr-slope', num(Math.round(this.push.slopeN / 10) * 10));
    host.put('dlr-pull', num(Math.round(this.push.pullN / 10) * 10));
    host.put('dlr-lean', `${num((run.body().roll * 180) / Math.PI, 1)}°`);
    f.hubRatio = host.records.driveline.rear?.hubRatio ?? 1;
    f.frontN = m.fz[0]! + m.fz[1]!;
    f.rearN = m.fz[2]! + m.fz[3]!;
    f.restFrontN = rest.fz[0]! + rest.fz[1]!;
    f.restRearN = rest.fz[2]! + rest.fz[3]!;
    // What a free shaft drags with is not a pull the other way.
    f.frontNm = Math.abs(m.shaftFrontNm) < DRAG_NM ? 0 : m.shaftFrontNm;
    f.rearNm = Math.abs(m.shaftRearNm) < DRAG_NM ? 0 : m.shaftRearNm;
    f.frontOmega = m.shaftFrontRad;
    f.rearOmega = m.shaftRearRad;
    // The clamp of the coupling is not in the record: like a lock, it lets the tyres share.
    writeFourFigures(host, 'dlr', f, mode === 'coupling' ? 'locked' : mode, host.stage.overlay, this.pose.grounds);
  }
}
