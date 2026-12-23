// The scene 'Gas in a turn' of a layout page (`?s=corner`, stage V5d): the page's car goes round a circle at a steady
// speed, the gas goes down, and the steering stays where it was. The same car with another drive, or with another
// differential, goes round beside it as a ghost from the same place (corner-race.ts). The runs are worked out ahead on
// the whole car (K2, k2-runner.ts) and played back at any speed: the picture, the chart and the figures read one record.
//
// The page's car stays in the middle with its overlays; the ground with the circle, the trails and the ghosts moves and
// turns under it (scene/driveline/turn-ground.ts). The replay has no sound, as the launch has none.

import * as THREE from 'three';
import { factorySetup, LAYOUT_CARS } from '../../../data/drive-layouts.ts';
import { FOUR_CLUTCHES, fourShaftScales } from '../../../drive-layout/awd-flow.ts';
import {
  axleGrip, circleStart, CORNER_RANGES, CORNER_STOCK, CornerPlace, CornerPose, editCorner, GAS_S, isStockCorner, lateralG, newAxleGrip, pathOf, topSpeedKmh, understeerChange,
  type CornerNumber, type CornerSetup, type PlanePose,
} from '../../../drive-layout/corner.ts';
import { newDrivelineFrame, type DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { FLOW_CLUTCHES, shaftScales } from '../../../drive-layout/flow-rig.ts';
import { carChannel, K2_STRIDE, k2Duration, type K2Record } from '../../../drive-layout/k2-record.ts';
import type { LaunchLane } from '../../../drive-layout/launch-bound.ts';
import { launchCarOf } from '../../../drive-layout/launch-car.ts';
import type { OverlayFrame } from '../../../drive-layout/overlay-frame.ts';
import { oneAxleDrive, twoAxleDrive } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { GhostCars, type GhostPlace } from '../../../scene/driveline/ghost-cars.ts';
import { onGround, TurnGround, WheelTrails } from '../../../scene/driveline/turn-ground.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { gainScale, OVERLAY_LEGEND } from '../../../scene/driveline/overlay-legend.ts';
import type { OverlayGain } from '../../../scene/driveline/overlays.ts';
import { M } from '../../../scene/driveline/train.ts';
import { POWER } from '../../../scene/palette.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import type { DemoEntry, TimeCapabilities } from '../../../shell/section.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../../../vehicle/car.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { k2Key, k2Runs } from '../k2-runner.ts';
import { laneColours } from '../race-view.ts';
import { num, pct, signed } from '../words.ts';
import { answerOf, answerWord, cornerRace, cornerSteps, turnText, yawOf, yawText, type CornerCompare, type CornerLane, type CornerRace, type CornerStep } from './corner-race.ts';
import { GhostLabels } from './ghost-labels.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import { StageRoom } from './stage-room.ts';
import type { CloseUp } from './stage.ts';
import { TimeChart, type ChartLine } from './time-chart.ts';
import '../lanes.css';
import './corner.css';

/** The readable time: a car takes two or three seconds to answer the gas, and a spin less. */
const READABLE = 0.3;
/** A slider being dragged asks for one set of runs, ms. */
const SETTLE_MS = 350;
/** The figures follow at this pace, s. */
const FIGURES_EVERY = 0.1;
/** The friction circles and the yaw arc are what this scene is about, and the car stands farther off than elsewhere: the
 *  largest circle comes to some 1.3 m across, which still keeps clear of the next wheel's. */
const GAIN: OverlayGain = { forces: 2.5, yaw: 3 };
/** The most cars round one circle. */
const SLOTS = [0, 1, 2] as const;
/** From behind the car and the outside of the turn, high: the circle runs up the picture past the page's title. */
const HOME = [0.6, 0.62, 1] as const;
/** From above the way ahead goes up and to the right by this, rad, for the same reason. */
const TOP_TURN = 0.5;
/** What the camera frames, scene units: the car and the ground round it, more of it ahead, where the page's title stands.
 *  Beside the steps' card half the stage is left, and over their sheet on a phone a low band; the steps speak of the
 *  friction circles: there it is nearer. */
const ROOM = { home: [[-30, 0, -58], [30, 10, 36]], beside: [[-15, 0, -30], [15, 10, 27]], sheet: [[-11, 0, -22], [11, 10, 28]], topSheet: [[-20, 0, -38], [20, 10, 42]], top: [[-62, 0, -100], [62, 10, 62]], topNear: [[-40, 0, -70], [40, 10, 46]] } as const;
/** The shadow falls on the road itself: the pads the other scenes stand it under are away. */
const GROUND_Y = -0.02;
/** A ghost is drawn once it has parted from the page's car by this, m, or this, rad: before that it would only fog it. */
const PARTED_M = 0.12;
const PARTED_RAD = 0.02;
/** Width of a wheel's trail and of the one a ghost's rear axle leaves, m. */
const TRAIL_M = 0.09;
const GHOST_TRAIL_M = 0.16;
/** The chart ends a line here, degrees: a spin goes on far past it and would flatten the others. */
const CHART_DEG = 8;
const DEG = 180 / Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
/** A ghost's name hangs over its nose, m from the middle of its wheelbase: the page's car has its own labels aft. */
const NAME_AHEAD_M = 2.4;
const KMH = 3.6;
/** The shell's own width of a phone, px (base.css). */
const PHONE = 860;

const NUMBERS = Object.keys(CORNER_RANGES) as CornerNumber[];
const LABELS: Record<CornerNumber, () => string> = {
  radiusM: () => t('Радіус кола'),
  speedKmh: () => t('Швидкість перед газом'),
  pedal: () => t('Крок газу'),
};
const slider = (key: CornerNumber): string => {
  const { min, max, step } = CORNER_RANGES[key];
  return `<div class="dl-ctl">
      <label class="dl-ctl-head" for="dlp-corner-${key}"><span>${LABELS[key]()}</span><output id="dlp-corner-${key}-value" for="dlp-corner-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dlp-corner-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dlp-corner-${key}-note"></p>
    </div>`;
};

const AXLES = ['front', 'rear'] as const;
const gripRow = (axle: (typeof AXLES)[number], label: string): string =>
  `<div class="dlp-load"><span>${label}</span><b id="dlp-corner-${axle}"></b><span class="dlp-load-bar dlp-grip" aria-hidden="true"><i id="dlp-corner-${axle}-bar"></i><i class="dlp-grip-taken" id="dlp-corner-${axle}-taken"></i></span><small id="dlp-corner-${axle}-note"></small></div>`;

const newPlane = (): PlanePose => ({ x: 0, y: 0, yaw: 0 });

/** A car of the race as it is played. */
interface Going {
  lane: CornerLane;
  pose: CornerPose;
  place: CornerPlace;
  record: K2Record;
  trails: WheelTrails;
  /** The understeer angle just before the gas, rad. */
  before: number;
  /** Where the middle of its wheelbase is on the plane. */
  at: PlanePose;
}

export class CornerScene implements LayoutScene {
  readonly id = 'corner' as const;
  /** The car is framed beside the card of the steps while it is open. */
  /** Not simply whether the card is on the screen: it is still there while it closes. */
  get demo(): boolean {
    return this.step !== null;
  }

  private host!: SceneHost;
  private action!: ActionColumn;
  private chart!: TimeChart;
  private labels!: GhostLabels;
  private readonly room = new StageRoom();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pose = newDrivelineFrame();
  private corner: CornerSetup = CORNER_STOCK;
  private compare: CornerCompare = 'drives';
  private race!: CornerRace;
  /** Null until the runs of this race are here; the page's car first. */
  private runs: K2Record[] | null = null;
  /** The cars on the stage: those of the last runs that came, until the next ones are here. */
  private going: Going[] = [];
  private ghosts: GhostCars | null = null;
  private places: GhostPlace[] = [];
  private ground: TurnGround | null = null;
  private groundView: ViewMode | null = null;
  private clock = 0;
  private playing = false;
  private present = false;
  private top = false;
  /** How far the camera is turned from the car's own heading now, rad. */
  private turned = 0;
  private asked = 0;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private since = 0;
  private measured = 0;
  private step: CornerStep | null = null;
  /** What the visitor had before the steps set the gas and the comparison. */
  private kept: { corner: CornerSetup; compare: CornerCompare } | null = null;
  private colours: Record<LaunchLane, string> | null = null;
  private cg: Vec3 = [0, 0, 0];
  private readonly spot = new THREE.Vector3();
  /** What the camera frames the scene about, before it turns with the circle. */
  private readonly centre = new THREE.Vector3();
  private readonly grips = [newAxleGrip(), newAxleGrip()] as const;

  dash(): string {
    return `${actionColumnHtml({ id: 'dlp-corner-action', label: t('Поїхали'), primaryId: 'dlp-corner-go', more: [{ id: 'dlp-corner-pause', label: t('Пауза'), pressed: false }, { id: 'dlp-corner-top', label: t('Згори'), pressed: false }] })}
    <section class="dash-col dlp-corner-lanes">
      <h4>${t('Куди веде газ')}</h4>
      <div class="segmented dl-surface" id="dlp-corner-compare" role="group" aria-label="${t('З чим порівняти')}"><button type="button" data-v="drives" aria-pressed="true">${t('Інші приводи')}</button><button type="button" data-v="device" aria-pressed="false">${t('Інший диференціал')}</button></div>
      ${SLOTS.map((k) => `<div class="dlp-corner-lane" id="dlp-turn-${k}"><i class="dl-chip" id="dlp-turn-${k}-chip" aria-hidden="true"></i><span id="dlp-turn-${k}-name"></span><b id="dlp-turn-${k}-deg"></b><span class="dlp-corner-word" id="dlp-turn-${k}-word"></span></div>`).join('')}
      <p class="dl-note" id="dlp-corner-now"></p>
    </section>
    <section class="dash-col dl-chart-col dlp-corner-chart-col">
      <h4>${t('Виносить (+) чи закручує (−), °')}</h4>
      <canvas id="dlp-corner-chart" class="dlp-launch-chart" role="img" aria-label="${t('На скільки градусів кожне авто повертає слабше або сильніше, ніж перед газом, за часом')}"></canvas>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('За півсекунди після газу')}</h3>
    <table class="dl-table dlp-launch-table">
      <thead><tr><th scope="col">${t('Авто')}</th><th scope="col">${t('Кут, °')}</th><th scope="col">${t('Дуга, Н·м')}</th></tr></thead>
      <tbody>${SLOTS.map((k) => `<tr id="dlp-turn-row-${k}"><th scope="row"><i class="dl-chip" id="dlp-turn-row-${k}-chip" aria-hidden="true"></i><span id="dlp-turn-row-${k}-name"></span></th><td id="dlp-turn-row-${k}-deg"></td><td id="dlp-turn-row-${k}-nm"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note">${t('Кут каже, як змінився поворот, доки кермо стоїть: плюс — ніби передні колеса випрямили, авто виносить; мінус — ніби довернули, авто закручує. Дуга — як різна тяга лівих і правих коліс повертає авто: плюс у поворот, мінус із нього.')}</p>
    <p class="dl-note" id="dlp-corner-note"></p>
    <h3>${t('Що тяга лишила осям убік')}</h3>
    <div class="dlp-loads">${gripRow('front', t('Передня'))}${gripRow('rear', t('Задня'))}</div>
    <div class="dlp-legend"><ul>
      <li><i class="dlp-swatch" style="--c:var(--intake)" aria-hidden="true"></i>${t('шини тримають убік')}</li>
      <li><i class="dlp-swatch" style="--c:var(--ignition)" aria-hidden="true"></i>${t('забрала тяга')}</li>
    </ul></div>
    <h3>${t('Дуга рискання від тяги')}</h3>
    <dl class="dl-speeds"><div><dt>${t('зараз')}</dt><dd id="dlp-corner-yaw"></dd></div></dl>
    <h3>${t('Що модель не знає')}</h3>
    <p class="dl-note">${t('Руки тримають кермо нерухомо, і електронної стабілізації немає: справжній водій прибрав би газ або довернув кермо, а ESP пригальмувала б колесо. Інші приводи — модель: те саме авто без ваги зайвої осі й валів. Майданчик рівний і сухий.')}</p>`;
  }

  panel(): string {
    return NUMBERS.map(slider).join('');
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.labels = new GhostLabels(host);
    this.action = new ActionColumn(host.el('dlp-corner-action'), { primary: () => this.start(true) });
    host.el('dlp-corner-pause').addEventListener('click', () => this.pause());
    host.el('dlp-corner-top').addEventListener('click', () => this.lookFrom(!this.top));
    onSegment(host.el('dlp-corner-compare'), (value) => {
      this.compare = value as CornerCompare;
      this.kept = null;
      this.closeSteps();
      this.ask(0);
    });
    for (const key of NUMBERS) {
      host.el<HTMLInputElement>(`dlp-corner-${key}`).addEventListener('input', (event) => {
        this.kept = null;
        this.setCorner(editCorner(this.corner, { [key]: Number((event.target as HTMLInputElement).value) }));
      });
    }
    const canvas = host.el<HTMLCanvasElement>('dlp-corner-chart');
    this.chart = new TimeChart(canvas);
    new ResizeObserver(() => {
      this.chart.resize();
      this.since = Number.POSITIVE_INFINITY;
    }).observe(canvas);
  }

  enter(): void {
    const { host } = this;
    const { ctx } = host;
    // Another car's model without a leave() between: what stood round the last one goes.
    this.clear();
    this.present = true;
    this.step = null;
    this.kept = null;
    this.corner = CORNER_STOCK;
    this.compare = 'drives';
    this.colours ??= laneColours(host.el('dlp-corner-chart'));
    ctx.stage.setGround({ y: GROUND_Y });
    this.enlarge(GAIN);
    this.top = false;
    this.lookFrom(false);
    this.ask(0);
    ctx.demos.offer([this.demonstration()]);
  }

  closeUp(): CloseUp {
    return { home: HOME };
  }

  leave(): void {
    const { ctx, stage } = this.host;
    this.present = false;
    this.playing = false;
    this.asked++;
    clearTimeout(this.askTimer);
    ctx.demos.offer([]);
    ctx.time.clock(null);
    ctx.status.card('dlp-corner').show(false);
    this.clear();
    this.room.frame(ctx.stage, null);
    this.enlarge(null);
    stage.setRoad(null);
    stage.model.setBodyPose(0, 0, [0, 0, 0]);
    stage.model.steerWheels(0);
    stage.overlay.steer.fill(0);
  }

  edited(_was: DrivelineSetup): void {
    // The ground under the wheels, the hill and the clutch are other scenes': the same runs stay.
    const next = this.raceNow().lanes.map((l) => k2Key(l.request)).join();
    if (next !== this.race.lanes.map((l) => k2Key(l.request)).join()) this.ask(SETTLE_MS);
  }

  isStock(): boolean {
    return isStockCorner(this.corner);
  }

  toFactory(): void {
    this.kept = null;
    if (!this.isStock()) this.setCorner(CORNER_STOCK);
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
  get shown(): { race: CornerRace; runs: readonly K2Record[] | null; at: number } {
    return { race: this.race, runs: this.runs, at: this.clock };
  }

  // ---- The runs ----

  private raceNow(): CornerRace {
    const { records, setup, stock } = this.host;
    return cornerRace(records, setup, stock, this.corner, this.compare);
  }

  private setCorner(corner: CornerSetup): void {
    this.corner = corner;
    this.host.sceneSet();
    this.ask(SETTLE_MS);
  }

  /** The race of the setup as it is now: the cars wait for its runs. */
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
            this.host.ctx.status.card('dlp-corner').set({ title: t('Поворот не порахувався'), text: t('Змініть радіус, швидкість або авто, і розрахунок почнеться знову.'), tone: 'warn' });
          },
        );
    }, delayMs);
  }

  private progress(done: number, of: number): void {
    const card = this.host.ctx.status.card('dlp-corner');
    card.set({ title: t('Рахую поворот: {n} з {of}', { n: done, of }), text: t('Повна модель: коробка, зчеплення, підвіска, ковзання шин.') });
    card.show(true);
  }

  private arrive(records: readonly K2Record[]): void {
    const { host, race } = this;
    const { car, driveline } = host.records;
    const both = driveline.driven === 'both';
    const scales = both ? fourShaftScales(twoAxleDrive(host.records)) : shaftScales(oneAxleDrive(host.records));
    const { wheelPowerW } = launchCarOf(car, LAYOUT_CARS[car.id]!.powerHp, factorySetup(car));
    const base = {
      car, tyre: tyreFor(car).set, surfaceMu: 1, ground: 'dry', shafts: host.stage.overlays.labels.map((l) => l.id), clutches: both ? FOUR_CLUTCHES : FLOW_CLUTCHES, stiffness: scales.stiffness, fullW: wheelPowerW,
    } as const;
    this.clear();
    this.runs = [...records];
    this.cg = [-cgBehindFrontAxleM({ ...car, body: { ...car.body, frontShare: host.setup.frontShare } }), 0, host.setup.cgHeightM];
    const { plan } = host.stage.model;
    const { radiusM } = race.corner;
    const wheels = [...plan.front.wheels, ...plan.rear.wheels];
    const steady = records[0]!.steady;
    // The gas goes down where the circle heads along x (CornerPlace), under the car's middle.
    const ground = (this.ground = new TurnGround({ radiusM, ...(steady ? { mark: { angle: -Math.PI / 2, color: POWER } } : {}) }));
    this.going = race.lanes.map((lane, k) => {
      const record = records[k]!;
      const place = new CornerPlace(record, radiusM);
      const color = this.colours![lane.color];
      const trails =
        k === 0
          ? new WheelTrails(wheels.map(([x, y]) => ({ path: pathOf(record, place, x - this.cg[0], y), widthM: TRAIL_M })), { color })
          : new WheelTrails([{ path: pathOf(record, place, plan.rear.wheels[0][0] - this.cg[0], 0), widthM: GHOST_TRAIL_M }], { color, from: Math.round(GAS_S / record.sampleS) });
      ground.on.add(trails.mesh);
      const pose = new CornerPose({ ...base, driveline: k === 0 ? driveline : { front: null, rear: null } }, record);
      return { lane, record, place, trails, pose, before: pose.read(GAS_S).understeer, at: newPlane() };
    });
    const others = race.lanes.slice(1);
    this.ghosts = new GhostCars(plan, others.map(({ drive, color }) => ({ color: this.colours![color], drivesFront: drive !== 'rwd', drivesRear: drive !== 'fwd' })), this.cg);
    this.places = others.map((_, k) => ({ x: 0, z: 0, yaw: 0, angle: this.going[k + 1]!.pose.moment.angle, heaveM: 0, pitch: 0, hidden: true }));
    // Glass in every view: painted bodies would hide the page's car, which they start inside of.
    this.ghosts.setView('xray');
    ground.on.add(this.ghosts.group);
    this.labels.set(others.map((l) => l.color));
    this.groundView = null;
    host.ctx.stage.scene.add(ground.group);
    host.ctx.status.card('dlp-corner').show(false);
    this.chartOf(records);
    this.write();
    this.follow();
    this.start(this.present && !this.reducedMotion);
  }

  /** Takes away what this scene stood round the car. */
  private clear(): void {
    this.labels.set([]);
    for (const { trails } of this.going) trails.dispose();
    this.going = [];
    this.places = [];
    this.ghosts?.dispose();
    this.ghosts = null;
    this.ground?.dispose();
    this.ground = null;
    this.runs = null;
  }

  /** How each car's turn changed from the moment of the gas, degrees over the time; no line for one that had no steady turn to change. */
  private chartOf(records: readonly K2Record[]): void {
    const samples = Math.max(...records.map((r) => r.samples));
    const at = carChannel('understeer');
    const lines = this.going.map(({ lane, record, before }, k): ChartLine => {
      const values = new Float64Array(samples).fill(Number.NaN);
      for (let i = 0; record.steady && i < record.samples; i++) {
        const v = (record.data[i * K2_STRIDE + at]! - before) * DEG;
        // Past the chart the line ends: a spinning car's angle goes on without a meaning.
        if (Math.abs(v) > CHART_DEG) break;
        values[i] = v;
      }
      return { name: lane.short, colour: this.colours![lane.color], values, width: k === 0 ? 3 : 2 };
    });
    // The page's car over the others.
    this.chart.set({ sampleS: records[0]!.sampleS, samples, lines: [...lines.slice(1), lines[0]!], endName: t('с'), mark: { t: GAS_S, text: t('газ') } });
  }

  /** Draws the forces larger, and has the legend say on what scale; null: as the other scenes do. */
  private enlarge(gain: OverlayGain | null): void {
    this.host.stage.setGain(gain);
    for (const { layer, scale } of OVERLAY_LEGEND) {
      const own = gainScale(layer, GAIN);
      if (own) this.host.put(`dlp-scale-${layer}`, gain ? own : scale!);
    }
  }

  private lookFrom(top: boolean): void {
    const { stage } = this.host.ctx;
    this.top = top;
    const phone = window.innerWidth <= PHONE;
    const beside = this.step !== null;
    const [from, to] = ROOM[beside && phone ? (top ? 'topSheet' : 'sheet') : top ? (phone || beside ? 'topNear' : 'top') : beside ? 'beside' : 'home'];
    this.room.frame(stage, new THREE.Box3(new THREE.Vector3(...from), new THREE.Vector3(...to)));
    // At once: on the way there the camera would not keep to the circle.
    stage.setCameraPreset(top ? 'top' : 'home', { durationS: 0 });
    this.turned = 0;
    this.centre.copy(stage.controls.target);
    this.host.el('dlp-corner-top').setAttribute('aria-pressed', String(top));
  }

  /**
   * The camera goes round the circle beside the car and does not turn with its body: a car that runs wide or swings its
   * tail is seen to do so. The model stands still at the scene's origin, so it is the camera that turns about it, and the
   * visitor's own view with it.
   */
  private goRound(at: PlanePose): void {
    const course = Math.atan2(at.x, this.going[0]!.place.radiusM - at.y);
    const want = course - at.yaw + (this.top ? TOP_TURN : 0);
    const by = Math.atan2(Math.sin(want - this.turned), Math.cos(want - this.turned));
    const { camera, controls } = this.host.ctx.stage;
    // Where the target stands with the turn: a new size of the stage puts it back to where the frame began.
    this.spot.copy(this.centre).applyAxisAngle(UP, this.turned + by);
    if (Math.abs(by) < 1e-5 && this.spot.distanceToSquared(controls.target) < 1e-6) return;
    this.turned += by;
    camera.position.sub(controls.target).applyAxisAngle(UP, by).add(this.spot);
    controls.target.copy(this.spot);
    camera.lookAt(controls.target);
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

  /** The replay ends with the page's car: a ghost that spun before it stays where it stood sideways. */
  private get endS(): number {
    return this.runs ? k2Duration(this.runs[0]!) : 0;
  }

  private sync(): void {
    const { runs, clock, playing } = this;
    const paused = runs !== null && !playing && clock > 0 && clock < this.endS;
    this.host.el('dlp-corner-pause').setAttribute('aria-pressed', String(paused));
    const own = runs?.[0];
    const over = own !== undefined && clock >= this.endS;
    this.action.setStatus(
      !own ? '' : paused ? t('Пауза') : over ? (own.spun ? t('Авто розвернуло') : own.overturned ? t('Авто перекинулося') : t('Кінець запису')) : !own.steady ? t('Не рівно по колу') : !playing ? '' : clock < GAS_S ? t('Рівно по колу') : t('Газ є, кермо стоїть'),
    );
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { host, ground, ghosts, going } = this;
    const { time, view } = host.ctx;
    const [own] = going;
    if (!own || !ground || !ghosts) {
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
    const middle = model.plan.midX - this.cg[0];
    for (const { pose, place, at, trails, record } of going) {
      place.at(pose.read(this.clock), at, middle);
      trails.upTo(this.clock / record.sampleS);
    }
    own.pose.frame(this.pose);
    this.devicesOf(this.pose);
    own.pose.overlay(host.stage.overlay);
    const lean = own.pose.body();
    model.setBodyPose(lean.heaveM, lean.pitch, this.cg, lean.roll);
    host.stage.draw(this.pose);
    model.steerWheels(own.pose.steer);
    ground.place(own.at.x, own.at.y, own.at.yaw);
    this.goRound(own.at);
    this.places.forEach((out, k) => this.placeGhost(out, going[k + 1]!, own.at));
    ghosts.update(this.places);
    this.since += dt;
    this.measured += dt;
    const due = this.since >= (this.playing ? FIGURES_EVERY : Number.POSITIVE_INFINITY);
    if (due || this.measured >= FIGURES_EVERY) {
      this.measured = 0;
      this.labels.measure();
    }
    this.name();
    time.clock(this.clock);
    if (this.playing || due) this.chart.draw(this.clock);
    // While other runs are on their way, the last ones stand on the stage and their figures are gone.
    if (!due || !this.runs) return;
    this.since = 0;
    this.writeMoment(host.stage.overlay);
  }

  /** The differentials the visitor put in, drawn in place of the car's own. */
  private devicesOf(out: DrivelineFrame): void {
    const { setup, records } = this.host;
    const { four } = setup;
    if (four) {
      out.devices = [four.frontDevice, four.rearDevice];
      out.mode = four.centre;
      out.locked = this.going[0]!.lane.request.lockCentre === true;
    } else out.devices = records.driveline.driven === 'front' ? [setup.device, null] : [null, setup.device];
  }

  private placeGhost(out: GhostPlace, { pose, at, lane, trails }: Going, own: PlanePose): void {
    const parted = Math.hypot(at.x - own.x, at.y - own.y) > PARTED_M || Math.abs(at.yaw - own.yaw) > PARTED_RAD;
    const wanted = !this.step?.only || this.step.only === lane.id;
    trails.mesh.visible = wanted;
    out.hidden = !wanted || this.clock <= GAS_S || !parted;
    onGround(at.x, at.y, this.spot);
    out.x = this.spot.x;
    out.z = this.spot.z;
    out.yaw = at.yaw;
    out.steer = pose.steer;
    const { heaveM, pitch, roll } = pose.body();
    out.heaveM = heaveM;
    out.pitch = pitch;
    out.roll = roll;
  }

  /** Every ghost in the picture names itself over its roof. */
  private name(): void {
    this.labels.draw(({ k, at }) => {
      if (this.places[k]!.hidden) return null;
      const { yaw } = this.places[k]!;
      this.ghosts!.roof(k, at).y *= 0.6;
      at.x -= NAME_AHEAD_M * M * Math.sin(yaw);
      at.z -= NAME_AHEAD_M * M * Math.cos(yaw);
      this.ground!.on.localToWorld(at);
      return this.going[k + 1]!.lane.name;
    });
  }

  // ---- What the page says ----

  /** What stays through a replay: the setup, the names and the answers of the first half a second. */
  private write(): void {
    const { host, race, runs, corner } = this;
    const oneAxle = race.device !== null;
    host.el('dlp-corner-compare').hidden = !oneAxle;
    setSegment(host.el('dlp-corner-compare'), race.compare);
    const texts: Record<CornerNumber, [string, string]> = {
      radiusM: [t('{r} м', { r: num(corner.radiusM) }), t('з іншим радіусом бічне прискорення лишається тим самим')],
      speedKmh: [t('{v} км/год', { v: num(corner.speedKmh) }), t('{g} g убік; найбільше на цьому колі {v} км/год', { g: num(lateralG(corner), 2), v: num(topSpeedKmh(corner.radiusM)) })],
      pedal: [t('{n} %', { n: pct(corner.pedal) }), corner.pedal === 1 ? t('педаль до підлоги') : t('на стільки натиснуто педаль, а не скільки дає двигун')],
    };
    for (const key of NUMBERS) {
      const input = host.el<HTMLInputElement>(`dlp-corner-${key}`);
      if (key === 'speedKmh') input.max = String(topSpeedKmh(corner.radiusM));
      if (Number(input.value) !== corner[key]) input.value = String(corner[key]);
      input.setAttribute('aria-valuetext', texts[key][0]);
      host.put(`dlp-corner-${key}-value`, texts[key][0]);
      host.put(`dlp-corner-${key}-note`, texts[key][1]);
    }
    for (const k of SLOTS) {
      const lane = race.lanes[k];
      host.el(`dlp-turn-${k}`).hidden = host.el(`dlp-turn-row-${k}`).hidden = !lane;
      if (!lane) continue;
      for (const at of ['', 'row-']) {
        host.put(`dlp-turn-${at}${k}-name`, lane.name);
        host.el(`dlp-turn-${at}${k}-chip`).dataset.lane = lane.color;
      }
      const run = runs?.[k];
      host.put(`dlp-turn-row-${k}-deg`, !run ? '…' : run.steady ? signed(understeerChange(run) * DEG, 1) : '—');
      host.put(`dlp-turn-row-${k}-nm`, !run ? '…' : run.steady ? signed(Math.round(yawOf(race, run) / 10) * 10, 0) : '—');
      if (!run) for (const cell of ['deg', 'word']) host.put(`dlp-turn-${k}-${cell}`, '');
    }
    host.put(
      'dlp-corner-note',
      [
        turnText(corner),
        ...(runs?.some((r) => !r.steady) ? [t('Риска замість числа: на цьому колі авто не пішло рівно з такою швидкістю, тож газ порівняти ні з чим.')] : []),
        ...(LAYOUT_CARS[host.records.car.id]!.standInChassis ? [t('Своєї підвіски цього авто на сайті ще немає, тут типова.')] : []),
      ].join(' '),
    );
  }

  /** The figures of the moment shown. */
  private writeMoment(overlay: OverlayFrame): void {
    const { host, going } = this;
    going.forEach(({ pose, before, record }, k) => {
      const change = pose.moment.understeer - before;
      const answered = this.clock > GAS_S;
      const spun = record.spun && this.clock >= k2Duration(record);
      host.put(`dlp-turn-${k}-deg`, !answered || spun || !record.steady ? '' : t('{n}°', { n: signed(change * DEG, 1) }));
      host.put(`dlp-turn-${k}-word`, !record.steady ? (circleStart(record) === 'left' ? t('зійшло з кола') : t('не рівно')) : !answered ? t('по колу') : spun ? t('розвернуло') : answerWord(answerOf(change)));
    });
    const { moment } = going[0]!.pose;
    host.put('dlp-corner-now', t('{v} км/год, {g} g убік, педаль {n} %', { v: num(moment.v * KMH), g: num(Math.abs(moment.ay) / 9.81, 2), n: pct(moment.pedal) }));
    AXLES.forEach((axle, a) => {
      const g = axleGrip(overlay, a as 0 | 1, this.grips[a]!);
      const share = (n: number): string => `${(g.mostN > 0 ? Math.min(100, (100 * n) / g.mostN) : 0).toFixed(1)}%`;
      host.put(`dlp-corner-${axle}`, t('{n} кН', { n: num(g.sideN / 1000, 1) }));
      host.el(`dlp-corner-${axle}-bar`).style.width = share(g.sideN);
      host.el(`dlp-corner-${axle}-taken`).style.width = share(g.mostN - g.leftN);
      host.put(`dlp-corner-${axle}-note`, t('із {most} кН; тяга забрала {n} %', { most: num(g.mostN / 1000, 1), n: pct(g.mostN > 0 ? 1 - g.leftN / g.mostN : 0) }));
    });
    host.put('dlp-corner-yaw', yawText(overlay.yawNm));
    host.stage.caption();
    this.chart.draw(this.clock);
    this.sync();
  }

  // ---- The steps ----

  private demonstration(): DemoEntry {
    const scene = this;
    const steps = cornerSteps(this.host.records);
    return {
      id: 'corner',
      title: t('Газ у повороті: куди веде кожен привід'),
      // Read when the card is drawn and again when the runs are here (follow).
      steps: steps.map((step) => ({
        get title(): string {
          return step.words(scene.race, scene.stepRuns(step)).title;
        },
        get text(): string {
          return step.words(scene.race, scene.stepRuns(step)).text;
        },
      })),
      run: (i) => {
        const opening = this.step === null;
        this.kept ??= { corner: this.corner, compare: this.compare };
        const step = (this.step = steps[i]!);
        this.corner = editCorner(this.corner, { pedal: step.pedal });
        this.compare = step.compare;
        this.host.sceneSet();
        this.ask(0);
        // The card takes a part of the stage: the car is framed beside it. On a phone it is as tall as its step's words.
        if (opening || window.innerWidth <= PHONE) this.reframe();
      },
      close: () => {
        this.step = null;
        const { kept } = this;
        this.kept = null;
        if (!this.present) return;
        if (kept) {
          this.corner = kept.corner;
          this.compare = kept.compare;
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
    this.lookFrom(this.top);
  }

  private closeSteps(): void {
    if (this.host.ctx.demos.current?.id === 'corner') this.host.ctx.demos.open(null);
  }

  /** The runs a step may speak of: those of its own comparison. */
  private stepRuns(step: CornerStep): readonly K2Record[] | null {
    return this.race.compare === step.compare ? this.runs : null;
  }

  private follow(): void {
    const { demos } = this.host.ctx;
    if (!this.step || demos.current?.id !== 'corner') return;
    demos.follow(demos.current.step);
    // The step's words came with the runs, and the sheet of a phone grew with them.
    if (window.innerWidth <= PHONE) this.reframe();
  }
}
