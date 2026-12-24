// The scene 'Vector in a turn' (`?s=vector`, stage V8c): the car goes round a circle at a steady speed, the gas goes down
// a little, and the wheels of one axle push unequally. Every device goes round the same circle (vector-race.ts); the
// visitor picks whose forces stand on the car, and the dash has the yaw moments of all of them side by side.
//
// The runs are worked out ahead on the whole car (K2, k2-runner.ts) and played back at any speed: the picture, the time
// chart, the dots of the radius chart and the figures read one set of records. The lines of the radius chart are the
// formula's (drive-layout/vector.ts), so they follow the radius at once, while the runs are still on their way.
//
// The devices leave the circle by a hand's width of each other, so there are no ghosts here as the gas in a turn has:
// they would only fog the car. The replay has no sound, as the launch has none.

import { factorySetup, LAYOUT_CARS } from '../../../data/drive-layouts.ts';
import { fourShaftScales } from '../../../drive-layout/awd-flow.ts';
import { circleStart, CornerPlace, CornerPose, GAS_S, pathOf, type PlanePose } from '../../../drive-layout/corner.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { FOUR_RANGES } from '../../../drive-layout/edit-awd.ts';
import type { DrivelineChange, DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { shaftScales } from '../../../drive-layout/flow-rig.ts';
import { K2_STRIDE, k2Duration, wheelChannel, type K2Record } from '../../../drive-layout/k2-record.ts';
import type { LaunchLane } from '../../../drive-layout/launch-bound.ts';
import { launchCarOf } from '../../../drive-layout/launch-car.ts';
import { editVector, isStockVector, VECTOR_LATERAL_G, VECTOR_RANGES, VECTOR_STOCK, vectorSpeedKmh, type VectorNumber, type VectorSetup } from '../../../drive-layout/vector.ts';
import { oneAxleDrive, twoAxleDrive } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { gainScale, OVERLAY_LEGEND } from '../../../scene/driveline/overlay-legend.ts';
import type { OverlayGain } from '../../../scene/driveline/overlays.ts';
import { TurnGround, WheelTrails } from '../../../scene/driveline/turn-ground.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { POWER } from '../../../scene/palette.ts';
import { DEG_PER_RAD, KMH_PER_MPS, Metres, MetricHp, Radians, type Seconds } from '../../../shared/units.ts';
import { phoneLayout } from '../../../shell/phone.ts';
import type { DemoEntry, TimeCapabilities } from '../../../shell/section.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../../../vehicle/car.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { k2Key, k2Runs } from '../k2-runner.ts';
import { laneColours } from '../race-view.ts';
import { num, pct, signed } from '../words.ts';
import { CIRCLE_HOME, CircleCamera } from './circle-camera.ts';
import { yawText } from './corner-race.ts';
import { RadiusChart, type RadiusDot } from './radius-chart.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import type { CloseUp } from './stage.ts';
import { TimeChart } from './time-chart.ts';
import { figuresOf, limitsText, lockText, radiusText, vectorRace, vectorSteps, vectorTurnText, type VectorLane, type VectorLaneId, type VectorRace, type VectorStep } from './vector-race.ts';
import '../lanes.css';
import './vector.css';

const P = 'dlv';
const READABLE = 0.3;
/** A slider being dragged asks for one set of runs, ms. */
const SETTLE_MS = 350;
/** The figures follow at this pace, s. */
const FIGURES_EVERY = 0.1;
/** Light gas makes a small thrust, and the difference between two of them is what the scene is about: the side forces, several times larger, would hide it. */
const GAIN: OverlayGain = { forces: 30, yaw: 6, thrust: 2 };
/** One car goes round here, so the camera comes nearer than to the four of the gas in a turn. */
const CLOSE = 0.72;
const CLOSE_PHONE = 0.5;
/** The shadow falls on the road itself: the pads the other scenes stand it under are away. */
const GROUND_Y = -0.02;
const TRAIL_M = 0.09;
/** Friction power that lights the inner wheel's disc fully, W: these brakes only hold a little, and for as long as the turn lasts. */
const BRAKE_FULL_W = 15_000;
/** The chart shows a moment averaged over this, s: the tyres' own quiver would hide the difference of the lanes. */
const SMOOTH_S = 0.1;
/** The most lanes a car has. */
const SLOTS = [0, 1, 2, 3] as const;

const NUMBERS = Object.keys(VECTOR_RANGES) as VectorNumber[];
const LABELS: Record<VectorNumber, () => string> = {
  radiusM: () => t('Радіус кола'),
  pullG: () => t('Тяга після газу'),
};
const slider = (key: string, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="dl-ctl" id="${P}-${key}-row">
      <label class="dl-ctl-head" for="${P}-${key}"><span>${label}</span><output id="${P}-${key}-value" for="${P}-${key}"></output></label>
      <span class="dl-track"><input type="range" id="${P}-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="${P}-${key}-note"></p>
    </div>`;

const WHEELS = ['inner', 'outer'] as const;
const bar = (id: string, label: string): string =>
  `<div class="dlp-load" id="${P}-${id}"><span>${label}</span><b id="${P}-${id}-value"></b><span class="dlp-load-bar ${P}-bar" aria-hidden="true"><i id="${P}-${id}-bar"></i></span><small id="${P}-${id}-note"></small></div>`;

/** The change that puts this setup's devices in the car: what the steps speak of, and what the visitor may have set otherwise. */
const devicesOf = ({ four, device, lockDrive, lockCoast, preloadNm, tbr }: DrivelineSetup): DrivelineChange =>
  four ? { four: { lead: four.lead, frontDevice: four.frontDevice } } : { device, lockDrive, lockCoast, preloadNm, tbr };

/** The run shown on the stage. */
interface Going {
  lane: VectorLane;
  record: K2Record;
  pose: CornerPose;
  place: CornerPlace;
  trails: WheelTrails;
  at: PlanePose;
}

export class VectorScene implements LayoutScene {
  readonly id = 'vector' as const;
  /** The car is framed beside the card of the steps while it is open: not while the card is on the screen, it is still there as it closes. */
  get demo(): boolean {
    return this.step !== null;
  }

  private host!: SceneHost;
  private action!: ActionColumn;
  private chart!: TimeChart;
  private radii!: RadiusChart;
  private readonly view = new CircleCamera(CLOSE, CLOSE_PHONE);
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pose = newDrivelineFrame();
  private vector: VectorSetup = VECTOR_STOCK;
  /** Whose forces the car on the stage shows. */
  private lane: VectorLaneId = 'clutches';
  private race!: VectorRace;
  /** Null until the runs of this race are here, a lane each. */
  private runs: K2Record[] | null = null;
  /** The car on the stage: that of the last runs that came, until the next ones are here. */
  private going: Going | null = null;
  /** What the runs gave at every radius asked, by what else was set. */
  private readonly dots = new Map<string, RadiusDot & { lane: VectorLaneId }>();
  private ground: TurnGround | null = null;
  private groundView: ViewMode | null = null;
  private clock = 0;
  private playing = false;
  private present = false;
  private asked = 0;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private since = 0;
  private step: VectorStep | null = null;
  /** What the visitor had before the steps set the circle, the lane and the devices. */
  private kept: { vector: VectorSetup; lane: VectorLaneId; setup: DrivelineSetup } | null = null;
  /** The steps are setting the car, not the visitor. */
  private fitting = false;
  /** Whether the visitor had the friction circles on: at this scale they run into each other, so they rest here. Null while the scene is away. */
  private circlesWere: boolean | null = null;
  private colours: Record<LaunchLane, string> | null = null;
  private cg: Vec3 = [0, 0, 0];

  dash(): string {
    return `${actionColumnHtml({ id: `${P}-action`, label: t('Поїхали'), primaryId: `${P}-go`, more: [{ id: `${P}-pause`, label: t('Пауза'), pressed: false }, { id: `${P}-top`, label: t('Згори'), pressed: false }] })}
    <section class="dash-col ${P}-lanes">
      <h4>${t('Момент рискання, Н·м')}</h4>
      <div role="group" aria-label="${t('Сили якого пристрою показано на авто')}">${SLOTS.map((k) => `<button type="button" class="${P}-lane" id="${P}-lane-${k}" data-k="${k}" aria-pressed="false"><i class="dl-chip" id="${P}-lane-${k}-chip" aria-hidden="true"></i><span id="${P}-lane-${k}-name"></span><b id="${P}-lane-${k}-nm"></b></button>`).join('')}</div>
      <p class="dl-note" id="${P}-now"></p>
    </section>
    <section class="dash-col dl-chart-col ${P}-chart-col" id="${P}-radius-col">
      <h4>${t('Рискання залежно від радіуса')} <small>${t('лінії — за формулою без ковзання шин, крапки — повна модель')}</small></h4>
      <canvas id="${P}-radii" class="dlp-launch-chart" role="img" aria-label="${t('Момент рискання кожного пристрою залежно від радіуса повороту; крапки — з повної моделі')}"></canvas>
    </section>
    <section class="dash-col dl-chart-col ${P}-chart-col">
      <h4>${t('Рискання в часі, Н·м')}</h4>
      <canvas id="${P}-chart" class="dlp-launch-chart" role="img" aria-label="${t('Момент рискання від тяги й гальм кожного пристрою в часі')}"></canvas>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Хто як повертає')}</h3>
    <table class="dl-table dlp-launch-table">
      <thead><tr><th scope="col">${t('Пристрій')}</th><th scope="col">${t('Рискання, Н·м')}</th><th scope="col">${t('Кут, °')}</th></tr></thead>
      <tbody>${SLOTS.map((k) => `<tr id="${P}-row-${k}"><th scope="row"><i class="dl-chip" id="${P}-row-${k}-chip" aria-hidden="true"></i><span id="${P}-row-${k}-name"></span></th><td id="${P}-row-${k}-nm"></td><td id="${P}-row-${k}-deg"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note">${t('Момент рискання: плюс повертає авто в поворот, мінус випрямляє. Кут недостатньої поворотності: на стільки більше доводиться повертати кермо, ніж вимагає саме коло. Обидві цифри — середні за час після газу.')}</p>
    <p class="dl-note" id="${P}-note"></p>
    <h3>${t('Чим за це заплачено')}</h3>
    <div class="dlp-loads">${SLOTS.map((k) => bar(`cost-${k}`, `<span id="${P}-cost-${k}-name"></span>`)).join('')}</div>
    <p class="dl-note">${t('Тепло гальм і муфт після газу на однаковому для всіх шляху, а також швидкість наприкінці.')}</p>
    <h3>${t('Задні колеса зараз')}</h3>
    <div class="dlp-loads">${bar('wheel-inner', t('Внутрішнє, ліве'))}${bar('wheel-outer', t('Зовнішнє, праве'))}</div>
    <dl class="dl-speeds"><div><dt>${t('Момент рискання зараз')}</dt><dd id="${P}-yaw"></dd></div></dl>
    <p class="dl-note">${t('На авто показано лише тягу й гальмування коліс: бічні сили в кілька разів більші й закрили б їх собою.')}</p>
    <h3>${t('Чого модель не знає')}</h3>
    <p class="dl-note" id="${P}-unknown"></p>`;
  }

  panel(): string {
    return `${NUMBERS.map((key) => slider(key, LABELS[key](), VECTOR_RANGES[key])).join('')}
    ${slider('lead', t('Випередження корпусу муфт'), FOUR_RANGES.lead)}
    <div class="dl-ctl" id="${P}-hold-row">
      <span class="dl-ctl-head">${t('Коли колесо переганяє корпус')}</span>
      <div class="segmented dl-surface" id="${P}-hold" role="group" aria-label="${t('Коли колесо переганяє корпус')}"><button type="button" data-v="open" aria-pressed="true">${t('Відпустити')}</button><button type="button" data-v="hold" aria-pressed="false">${t('Тримати')}</button></div>
      <p class="dl-note">${t('Справжня електроніка муфту відпускає. Стиснута, вона гальмувала б колесо, яке має штовхати.')}</p>
    </div>`;
  }

  ownDevices(): string {
    return t('Пристрої між задніми колесами ця сцена порівнює сама, на тому самому авто: вибирай пристрій на панелі приладів.');
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = new ActionColumn(host.el(`${P}-action`), { primary: () => this.start(true) });
    host.el(`${P}-pause`).addEventListener('click', () => this.pause());
    host.el(`${P}-top`).addEventListener('click', () => this.lookFrom(!this.view.top));
    for (const k of SLOTS) {
      host.el(`${P}-lane-${k}`).addEventListener('click', () => {
        this.takeOver();
        this.showLane(this.race.lanes[k]!.id);
      });
    }
    for (const key of NUMBERS) host.el<HTMLInputElement>(`${P}-${key}`).addEventListener('input', (event) => this.setVector({ [key]: Number((event.target as HTMLInputElement).value) }));
    host.el<HTMLInputElement>(`${P}-lead`).addEventListener('input', (event) => host.edit({ four: { lead: Number((event.target as HTMLInputElement).value) } }));
    onSegment(host.el(`${P}-hold`), (value) => this.setVector({ hold: value === 'hold' }));
    const canvas = host.el<HTMLCanvasElement>(`${P}-chart`);
    this.chart = new TimeChart(canvas);
    new ResizeObserver(() => {
      this.chart.resize();
      this.since = Number.POSITIVE_INFINITY;
    }).observe(canvas);
    const radii = host.el<HTMLCanvasElement>(`${P}-radii`);
    this.radii = new RadiusChart(radii);
    new ResizeObserver(() => this.radii.resize()).observe(radii);
  }

  enter(): void {
    const { host } = this;
    const { ctx, stage } = host;
    // Another car's model without a leave() between: what stood round the last one goes.
    this.clear();
    this.dots.clear();
    this.present = true;
    this.step = null;
    this.kept = null;
    this.vector = VECTOR_STOCK;
    this.colours ??= laneColours(host.el(`${P}-chart`));
    this.race = this.raceNow();
    this.lane = this.race.lanes[0]!.id;
    ctx.stage.setGround({ y: GROUND_Y });
    this.enlarge(GAIN);
    stage.setBrakeScale(BRAKE_FULL_W);
    const circles = this.circlesBox();
    this.circlesWere ??= circles.checked;
    if (circles.checked) circles.click();
    this.lookFrom(false);
    this.ask(0);
    ctx.demos.offer([this.demonstration()]);
  }

  closeUp(): CloseUp {
    return { home: CIRCLE_HOME };
  }

  leave(): void {
    const { ctx, stage } = this.host;
    this.present = false;
    this.playing = false;
    this.asked++;
    clearTimeout(this.askTimer);
    ctx.demos.offer([]);
    ctx.time.clock(null);
    ctx.status.card(P).show(false);
    this.clear();
    this.view.leave(ctx.stage);
    this.enlarge(null);
    stage.setBrakeScale(null);
    const circles = this.circlesBox();
    if (this.circlesWere && !circles.checked) circles.click();
    this.circlesWere = null;
    stage.setRoad(null);
    stage.model.setBodyPose(0, 0, [0, 0, 0]);
    stage.model.steerWheels(0);
    stage.overlay.steer.fill(0);
  }

  edited(_was: DrivelineSetup): void {
    // The ground under the wheels, the hill and the clutch are other scenes': the same runs stay.
    if (!this.present) return;
    const next = this.raceNow();
    if (next.lanes.map((l) => k2Key(l.request)).join() === this.race.lanes.map((l) => k2Key(l.request)).join()) return;
    if (!this.fitting) this.takeOver();
    this.ask(SETTLE_MS);
  }

  isStock(): boolean {
    return isStockVector(this.vector);
  }

  toFactory(): void {
    this.takeOver();
    if (!this.isStock()) this.setVector(VECTOR_STOCK);
  }

  toggle(): void {
    this.pause();
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.25, 0.1, 0.05],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  /** The runs and the moment, for checks in the browser. */
  get shown(): { race: VectorRace; runs: readonly K2Record[] | null; lane: VectorLaneId; at: number } {
    return { race: this.race, runs: this.runs, lane: this.lane, at: this.clock };
  }

  private circlesBox(): HTMLInputElement {
    return this.host.el('dlp-legend').querySelector<HTMLInputElement>('[data-layer="circles"]')!;
  }

  // ---- The runs ----

  private raceNow(): VectorRace {
    const { records, setup, stock } = this.host;
    return vectorRace(records, setup, stock, this.vector);
  }

  private setVector(change: Partial<VectorSetup>): void {
    this.takeOver();
    this.vector = editVector(this.vector, change);
    this.host.sceneSet();
    this.ask(SETTLE_MS);
  }

  /** The race of the setup as it is now: the car waits for its runs, the formula does not. */
  private ask(delayMs: number): void {
    const asked = ++this.asked;
    const race = (this.race = this.raceNow());
    const requests = race.lanes.map((l) => l.request);
    this.runs = null;
    this.playing = false;
    this.write();
    this.follow();
    this.progress(0, requests.length);
    clearTimeout(this.askTimer);
    this.askTimer = setTimeout(() => {
      k2Runs
        .race(requests, (done) => {
          if (asked === this.asked) this.progress(done, requests.length);
        })
        .then(
          (done) => {
            if (asked === this.asked) this.arrive(done);
          },
          () => {
            if (asked !== this.asked) return;
            this.asked++;
            this.host.ctx.status.card(P).set({ title: t('Поворот порахувати не вдалося'), text: t('Зміни радіус, тягу або авто, і розрахунок почнеться знову.'), tone: 'warn' });
          },
        );
    }, delayMs);
  }

  private progress(done: number, of: number): void {
    const card = this.host.ctx.status.card(P);
    card.set({ title: t('Рахую поворот: {n} з {of}', { n: done, of }), text: t('Повна модель: коробка, зчеплення, підвіска, ковзання шин.') });
    card.show(true);
  }

  private arrive(records: readonly K2Record[]): void {
    const { host, race } = this;
    this.runs = [...records];
    const { car } = host.records;
    this.cg = [-cgBehindFrontAxleM({ ...car, body: { ...car.body, frontShare: host.setup.frontShare } }), 0, host.setup.cgHeightM];
    host.ctx.status.card(P).show(false);
    this.remember();
    this.stand();
    const samples = Math.max(...records.map((r) => r.samples));
    const lines = race.lanes.map((lane, k) => ({ id: lane.id, name: lane.short, colour: this.colours![lane.color], values: this.yawOver(records[k]!, samples), width: 2 }));
    this.chart.set({ sampleS: records[0]!.sampleS, samples, lines, endName: t('с'), mark: { t: GAS_S, text: t('газ') } });
    this.write();
    this.follow();
    this.start(this.present && !this.reducedMotion);
  }

  /** The yaw moment of the thrust over a record, averaged over a moment, N·m a sample; none past its end. */
  private yawOver(record: K2Record, samples: number): Float64Array {
    const { body } = this.host.records.car;
    const at = (i: number): number => {
      const fx = (k: number): number => record.data[i * K2_STRIDE + wheelChannel('fx', k)]!;
      return ((fx(1) - fx(0)) * body.trackFrontM + (fx(3) - fx(2)) * body.trackRearM) / 2;
    };
    const out = new Float64Array(samples).fill(Number.NaN);
    const half = Math.round(SMOOTH_S / 2 / record.sampleS);
    for (let i = 0; i < record.samples; i++) {
      const [from, to] = [Math.max(0, i - half), Math.min(record.samples - 1, i + half)];
      let sum = 0;
      for (let j = from; j <= to; j++) sum += at(j);
      out[i] = sum / (to - from + 1);
    }
    return out;
  }

  /** Puts the car of the lane chosen on the circle, with its trails. */
  private stand(): void {
    const { host, race, runs } = this;
    this.clear();
    if (!runs) return;
    const { car, driveline } = host.records;
    const k = Math.max(0, race.lanes.findIndex((l) => l.id === this.lane));
    const lane = race.lanes[k]!;
    const record = runs[k]!;
    const { radiusM } = race.vector;
    const { plan } = host.stage.model;
    const scales = driveline.driven === 'both' ? fourShaftScales(twoAxleDrive(host.records)) : shaftScales(oneAxleDrive(host.records));
    const { wheelPowerW } = launchCarOf(car, MetricHp(LAYOUT_CARS[car.id]!.powerHp), factorySetup(car));
    // Another device than the car's own turns the unit's housing with its wheels: only the car's clutches run it ahead.
    const rear = driveline.rear && race.overspeed !== null && lane.id !== 'clutches' ? { ...driveline.rear, device: { kind: 'open' as const } } : driveline.rear;
    const pose = new CornerPose({
      car, tyre: tyreFor(car).set, surfaceMu: 1, ground: 'dry', shafts: host.stage.overlays.labels.map((l) => l.id), clutches: host.stage.clutches, stiffness: scales.stiffness, fullW: wheelPowerW,
      driveline: { ...driveline, rear },
    }, record);
    const place = new CornerPlace(record, radiusM);
    const ground = (this.ground = new TurnGround({ radiusM, mark: { angle: -Math.PI / 2, color: POWER } }));
    const trails = new WheelTrails([...plan.front.wheels, ...plan.rear.wheels].map(([x, y]) => ({ path: pathOf(record, place, Metres(x - this.cg[0]), Metres(y)), widthM: TRAIL_M })), { color: this.colours![lane.color] });
    ground.on.add(trails.mesh);
    this.groundView = null;
    host.ctx.stage.scene.add(ground.group);
    this.going = { lane, record, pose, place, trails, at: { x: Metres(0), y: Metres(0), yaw: Radians(0) } };
  }

  /** Takes away what this scene stood round the car. */
  private clear(): void {
    this.going?.trails.dispose();
    this.going = null;
    this.ground?.dispose();
    this.ground = null;
  }

  private showLane(id: VectorLaneId): void {
    if (id === this.lane) return;
    this.lane = id;
    // The moment stays: the visitor sees what the other device does at the same place of the circle.
    this.stand();
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  /** What the runs gave at this radius, kept as dots while the thrust and the lead stay. */
  private remember(): void {
    const { race, runs } = this;
    if (!runs) return;
    const figures = figuresOf(race, runs);
    race.lanes.forEach((lane, k) => {
      const f = figures[k];
      if (f) this.dots.set(`${this.others()} ${lane.id} ${race.vector.radiusM}`, { lane: lane.id, radiusM: race.vector.radiusM, nm: f.yawNm, colour: this.colours![lane.color], now: false });
    });
  }

  /** What a dot stands for besides its lane and radius: a run with all this the same but another radius joins the picture. */
  private others(): string {
    const { vector, overspeed } = this.race;
    const { setup } = this.host;
    return JSON.stringify([vector.pullG, vector.hold, overspeed, setup.cgHeightM, setup.frontShare, setup.four?.frontDevice]);
  }

  private enlarge(gain: OverlayGain | null): void {
    this.host.stage.setGain(gain);
    for (const { layer, scale } of OVERLAY_LEGEND) {
      const own = gainScale(layer, GAIN);
      if (own) this.host.put(`dlp-scale-${layer}`, gain ? own : scale!);
    }
  }

  private lookFrom(top: boolean): void {
    this.view.lookFrom(this.host.ctx.stage, top, this.step !== null);
    this.host.el(`${P}-top`).setAttribute('aria-pressed', String(top));
  }

  private start(play: boolean): void {
    this.clock = 0;
    this.playing = play && this.runs !== null;
    this.since = Number.POSITIVE_INFINITY;
    this.sync();
  }

  private pause(): void {
    if (!this.runs) return;
    if (!this.playing && this.clock >= this.endS) this.start(true);
    else this.playing = !this.playing;
    this.since = Number.POSITIVE_INFINITY;
    this.sync();
  }

  private get endS(): number {
    return this.runs ? Math.min(...this.runs.map(k2Duration)) : 0;
  }

  private sync(): void {
    const { runs, clock, playing } = this;
    const paused = runs !== null && !playing && clock > 0 && clock < this.endS;
    this.host.el(`${P}-pause`).setAttribute('aria-pressed', String(paused));
    this.action.setStatus(!runs ? '' : paused ? t('Пауза') : clock >= this.endS ? t('Кінець запису') : !playing ? '' : clock < GAS_S ? t('Рівно по колу') : t('Газ є, кермо стоїть'));
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { host, ground, going } = this;
    const { time, view } = host.ctx;
    if (!going || !ground) {
      host.stage.draw(this.pose);
      return;
    }
    if (this.playing && dt > 0) {
      const was = this.clock;
      this.clock = Math.min(this.endS, was + dt * (time.mode === 'readable' ? READABLE : time.factor));
      if (this.clock >= this.endS) {
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      } else if (was < GAS_S && this.clock >= GAS_S) this.sync();
    }
    if (this.groundView !== view.mode) {
      this.groundView = view.mode;
      ground.setView(view.mode);
      host.stage.setRoad(drawCalls(ground.group));
    }
    const { model } = host.stage;
    const { pose, place, at, trails, record } = going;
    place.at(pose.read(this.clock as Seconds), at, model.plan.midX - this.cg[0]);
    trails.upTo(this.clock / record.sampleS);
    // Only the car's own clutches are pressed: another device's lane leaves them as this puts them.
    (this.pose.sideClutches as number[] | undefined)?.fill(0);
    pose.frame(this.pose);
    pose.overlay(host.stage.overlay);
    const lean = pose.body();
    model.setBodyPose(lean.heaveM, lean.pitch, this.cg, lean.roll);
    host.stage.draw(this.pose);
    model.steerWheels(pose.steer);
    ground.place(at.x, at.y, at.yaw);
    this.view.goRound(host.ctx.stage, at, place.radiusM);
    time.clock(this.clock);
    this.since += dt;
    const due = this.since >= (this.playing ? FIGURES_EVERY : Number.POSITIVE_INFINITY);
    if (this.playing || due) this.chart.draw(this.clock);
    // While other runs are on their way, the last ones stand on the stage and their figures are gone.
    if (!due || !this.runs) return;
    this.since = 0;
    this.writeMoment();
  }

  // ---- What the page says ----

  /** What stays through a replay: the setup, the names, the figures of the whole run and the chart of the radii. */
  private write(): void {
    const { host, race, runs, vector } = this;
    const { four } = host.setup;
    const clutches = race.overspeed !== null;
    const figures = runs && figuresOf(race, runs);
    const texts: Record<VectorNumber, [string, string]> = {
      radiusM: [t('{r} м', { r: radiusText(vector.radiusM) }), [t('{v} км/год: на кожному радіусі бічне прискорення те саме, {g} g', { v: num(vectorSpeedKmh(vector.radiusM)), g: num(VECTOR_LATERAL_G, 1) }), lockText(race)].filter(Boolean).join('. ')],
      pullG: [t('{n} g', { n: num(vector.pullG, 2) }), t('сила, з якою колеса штовхають авто, у частках його ваги')],
    };
    for (const key of NUMBERS) {
      const input = host.el<HTMLInputElement>(`${P}-${key}`);
      if (Number(input.value) !== vector[key]) input.value = String(vector[key]);
      input.setAttribute('aria-valuetext', texts[key][0]);
      host.put(`${P}-${key}-value`, texts[key][0]);
      host.put(`${P}-${key}-note`, texts[key][1]);
    }
    for (const row of ['lead-row', 'hold-row', 'radius-col']) host.el(`${P}-${row}`).hidden = !clutches;
    if (clutches && four) {
      const input = host.el<HTMLInputElement>(`${P}-lead`);
      if (Number(input.value) !== four.lead) input.value = String(four.lead);
      const value = t('{n} %', { n: num(100 * four.lead, 1) });
      input.setAttribute('aria-valuetext', value);
      host.put(`${P}-lead-value`, value);
      host.put(`${P}-lead-note`, limitsText(race));
    }
    setSegment(host.el(`${P}-hold`), vector.hold ? 'hold' : 'open');
    const heat = figures ? Math.max(1, ...figures.map((f) => (f ? f.brakeJ + f.clutchJ : 0))) : 1;
    const base = figures?.[race.lanes.findIndex((l) => l.id === 'open')];
    for (const k of SLOTS) {
      const lane = race.lanes[k];
      for (const id of [`lane-${k}`, `row-${k}`, `cost-${k}`]) host.el(`${P}-${id}`).hidden = !lane;
      if (!lane) continue;
      // On a phone the moment must stand beside the name without a scroll of the dash.
      host.put(`${P}-lane-${k}-name`, phoneLayout() ? lane.short : lane.name);
      host.put(`${P}-row-${k}-name`, lane.name);
      for (const id of ['lane', 'row']) {
        host.el(`${P}-${id}-${k}-chip`).dataset.lane = lane.color;
      }
      host.put(`${P}-cost-${k}-name`, lane.name);
      host.el(`${P}-lane-${k}`).setAttribute('aria-pressed', String(lane.id === this.lane));
      const f = figures?.[k];
      const nm = !figures ? '…' : f ? signed(Math.round(f.yawNm / 10) * 10, 0) : '—';
      host.put(`${P}-lane-${k}-nm`, nm);
      host.put(`${P}-row-${k}-nm`, nm);
      host.put(`${P}-row-${k}-deg`, !figures ? '…' : f ? num(f.understeer * DEG_PER_RAD, 1) : '—');
      const joules = f ? f.brakeJ + f.clutchJ : 0;
      host.put(`${P}-cost-${k}-value`, !figures ? '…' : f ? t('{n} кДж', { n: num(joules / 1000, 1) }) : '—');
      host.el(`${P}-cost-${k}-bar`).style.width = `${((100 * joules) / heat).toFixed(1)}%`;
      const lost = f && base ? (base.speedMs - f.speedMs) * KMH_PER_MPS : 0;
      host.put(`${P}-cost-${k}-note`, !f ? '' : lane.id === 'open' || Math.abs(lost) < 0.05 ? t('{v} км/год', { v: num(f.speedMs * KMH_PER_MPS, 1) }) : lost > 0 ? t('{v} км/год, на {d} повільніше', { v: num(f.speedMs * KMH_PER_MPS, 1), d: num(lost, 1) }) : t('{v} км/год, на {d} швидше', { v: num(f.speedMs * KMH_PER_MPS, 1), d: num(-lost, 1) }));
    }
    const uneven = runs?.some((r) => circleStart(r) === 'uneven');
    host.put(`${P}-note`, [vectorTurnText(race), lockText(race), limitsText(race), ...(uneven ? [t('На такому тісному колі не кожне авто встигло поїхати зовсім рівно, тож числа тут коливаються.')] : [])].filter(Boolean).join(' '));
    host.put(
      `${P}-unknown`,
      [
        clutches
          ? t('Порівняння пристроїв — модель: усі вони стоять на шасі того самого авто, без різниці в масі. Закони керування ілюстративні, бо виробники своїх не публікують. Гальма, які справжнє авто додає до муфт, показано окремо. Крапки ступеня й гальма на графіку вищі за лінії, бо електроніка збільшує момент рискання, коли авто повертає слабше, ніж вимагає кермо, а формула без ковзання шин цього не враховує.')
          : t('Закон роботи гальма ілюстративний: Porsche пише лише, що система вибірково пригальмовує внутрішнє заднє колесо.'),
        t('Після газу кермо нерухоме, електронної стабілізації немає, майданчик рівний і сухий.'),
        ...(LAYOUT_CARS[host.records.car.id]!.standInChassis ? [t('Підвіски саме цього авто на сайті ще немає, тут стоїть типова.')] : []),
      ].join(' '),
    );
    this.writeRadii();
  }

  private writeRadii(): void {
    const { race, colours } = this;
    if (race.overspeed === null) return;
    const mine = `${this.others()} `;
    this.radii.set({
      minM: VECTOR_RANGES.radiusM.min, maxM: VECTOR_RANGES.radiusM.max, radiusM: race.vector.radiusM, unit: t('м'),
      // The lane shown over the others.
      lines: race.lanes.filter((l) => l.formula && l.id !== 'open').map((l) => ({ colour: colours![l.color], at: l.formula!, width: l.id === this.lane ? 3 : 1.5 })).sort((a, b) => a.width - b.width),
      dead: race.dead && { ...race.dead, text: t('колесо переганяє корпус') },
      dots: [...this.dots].filter(([key, d]) => key.startsWith(mine) && d.lane !== 'open').map(([, d]) => ({ ...d, now: d.lane === this.lane && d.radiusM === race.vector.radiusM })),
    });
  }

  /** The figures of the moment shown. */
  private writeMoment(): void {
    const { host } = this;
    const { moment } = this.going!.pose;
    // A phone's dash has room for four lanes and one line under them.
    const now = { v: num(moment.v * KMH_PER_MPS), g: num(Math.abs(moment.ay) / 9.81, 2) };
    host.put(`${P}-now`, phoneLayout() ? t('{v} км/год, {g} g убік', now) : t('{v} км/год, {g} g убік, педаль {n} %', { ...now, n: pct(moment.pedal) }));
    const pushes = [moment.fx[2]!, moment.fx[3]!];
    const most = Math.max(1000, ...pushes.map(Math.abs));
    WHEELS.forEach((wheel, k) => {
      const n = pushes[k]!;
      host.put(`${P}-wheel-${wheel}-value`, t('{n} Н', { n: num(Math.round(n / 10) * 10) }));
      const line = host.el(`${P}-wheel-${wheel}-bar`);
      line.style.width = `${((100 * Math.abs(n)) / most).toFixed(1)}%`;
      line.classList.toggle('back', n < 0);
      const side = moment.sideNm[2 + k]!;
      host.put(
        `${P}-wheel-${wheel}-note`,
        moment.brakeNm[2 + k]! > 1 ? t('гальмо тримає {nm} Н·м', { nm: num(moment.brakeNm[2 + k]!) }) : this.going!.lane.id === 'clutches' ? (side < 5 ? t('муфту відпущено') : t('муфта може втримати {nm} Н·м', { nm: num(side) })) : '',
      );
    });
    host.put(`${P}-yaw`, yawText(host.stage.overlay.yawNm));
    host.stage.caption();
    this.sync();
  }

  // ---- The steps ----

  private demonstration(): DemoEntry {
    const scene = this;
    const steps = vectorSteps(this.host.records);
    return {
      id: 'vector',
      title: this.race.overspeed === null ? t('Гальмо, що повертає авто') : t('Як зовнішнє колесо повертає авто'),
      // Read when the card is drawn and again when the runs are here (follow).
      steps: steps.map((step) => ({
        get title(): string {
          return step.words(scene.race, scene.runs).title;
        },
        get text(): string {
          return step.words(scene.race, scene.runs).text;
        },
      })),
      run: (i) => {
        const opening = this.step === null;
        this.kept ??= { vector: this.vector, lane: this.lane, setup: this.host.setup };
        const step = (this.step = steps[i]!);
        this.fit(this.host.stock);
        this.vector = editVector(this.vector, step.vector);
        this.lane = step.lane;
        this.host.sceneSet();
        this.ask(0);
        // The card takes a part of the stage: the car is framed beside it. On a phone it is as tall as its step's words.
        if (opening || phoneLayout()) this.reframe();
      },
      close: () => {
        this.step = null;
        const { kept } = this;
        this.kept = null;
        if (kept) this.fit(kept.setup);
        if (!this.present) return;
        if (kept) {
          this.vector = kept.vector;
          this.lane = kept.lane;
          this.host.sceneSet();
          this.ask(0);
        }
        this.reframe();
      },
    };
  }

  /** The steps' card opened or closed: another part of the stage is free, and the camera stands for it. */
  private reframe(): void {
    this.host.ctx.panels.relayout();
    this.lookFrom(this.view.top);
  }

  /** Puts a setup's devices in the car for the steps, or back after them. */
  private fit(setup: DrivelineSetup): void {
    this.fitting = true;
    this.host.edit(devicesOf(setup));
    this.fitting = false;
  }

  /** The visitor sets something: the card's words are of what the step had set, so it closes, and nothing is put back. */
  private takeOver(): void {
    this.kept = null;
    if (this.host.ctx.demos.current?.id === 'vector') this.host.ctx.demos.open(null);
  }

  private follow(): void {
    const { demos } = this.host.ctx;
    if (!this.step || demos.current?.id !== 'vector') return;
    demos.follow(demos.current.step);
    // The step's words came with the runs, and the sheet of a phone grew with them.
    if (phoneLayout()) this.reframe();
  }
}
