// The scene 'Launch' of a layout page (`?s=launch`, stage V5c): the page's car beside the same car on other axles, on a
// dry road or on snow. The race is worked out ahead on the whole car (K2, k2-runner.ts) and played back at any speed, so
// the picture, the chart, the strip and the figures read one record. The page's car stands in the middle with its
// overlays; the others go past it on lanes of their own, as ghosts in the colours of their lanes (launch-lanes.ts).
//
// The one time on the page is the site's own 0–100 of the car (site-time.ts); the variants say only how much sooner or
// later they are. The replay has no sound: a recording slowed down would hum at a pitch the engine never has (decision 16).
//
// The demonstration's steps set the road and play; what they say is in launch-race.ts.

import * as THREE from 'three';
import { LAYOUT_CARS, outlineOf } from '../../../data/drive-layouts.ts';
import { newDrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { FOUR_CLUTCHES, fourShaftScales } from '../../../drive-layout/awd-flow.ts';
import { electricShaftScales } from '../../../drive-layout/electric-flow.ts';
import { FLOW_CLUTCHES, shaftScales } from '../../../drive-layout/flow-rig.ts';
import { newLaunchMoment, type LaunchLane, type LaunchMoment } from '../../../drive-layout/launch-bound.ts';
import { LaunchPose } from '../../../drive-layout/launch-pose.ts';
import type { RaceRuns } from '../../../drive-layout/launch-replay.ts';
import type { K2Record } from '../../../drive-layout/k2-record.ts';
import { oneAxleDrive, twoAxleDrive } from '../../../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../../../drivetrain/electric.ts';
import { t } from '../../../i18n/t.ts';
import { LAUNCH_HOME, launchFrame, LaunchLanes, type GhostPose } from '../../../scene/driveline/launch-lanes.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import type { DemoEntry, TimeCapabilities } from '../../../shell/section.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../../../vehicle/car.ts';
import { G } from '../../../vehicle/constants.ts';
import { SURFACE_MU } from '../../../vehicle/surface.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { AccelChart } from '../accel-chart.ts';
import { boundRuns, k2RaceRequests, k2RaceRuns } from '../k2-race.ts';
import { k2Runs } from '../k2-runner.ts';
import type { Race } from '../race.ts';
import { laneColours } from '../race-view.ts';
import { SiteTimes } from '../site-time.ts';
import { deltaText, num, pct, signed, signedGap, surfaceName } from '../words.ts';
import { crossoverSpeeds, launchRaceOf, launchSteps, motorLimits, motorRace, variantName, variantsToM, type LaunchStep, type LaunchSurface } from './launch-race.ts';
import type { LayoutScene, SceneHost } from './scene.ts';
import type { CloseUp } from './stage.ts';
import '../lanes.css';

/** The readable time: the wheels' first turns and the body going back can be followed, and the race still ends. */
const READABLE = 0.5;
/** The cars stand on the line this long before they go, s of the race. */
const LEAD_S = 0.5;
/** A slider being dragged asks for one race, ms. */
const SETTLE_MS = 350;
/** The figures follow at this pace, s. */
const FIGURES_EVERY = 0.1;
/** The strip of the dash, m. */
const STRIP_M = 100;
const KMH = 3.6;
/** A ghost's label keeps this far from the edge of the free area, and is about this high, px. */
const EDGE_PX = 8;
const LABEL_PX = 26;
/** The most lanes a page has: an all-wheel drive's own and the three variants. */
const SLOTS = [0, 1, 2, 3] as const;
const SURFACES: readonly LaunchSurface[] = ['dry', 'snow'];

const loadRow = (axle: 'front' | 'rear', label: string): string =>
  `<div class="dlp-load"><span>${label}</span><b id="dlp-launch-${axle}"></b><span class="dlp-load-bar" aria-hidden="true"><i id="dlp-launch-${axle}-bar"></i><i class="dlp-load-tick" id="dlp-launch-${axle}-tick"></i></span><small id="dlp-launch-${axle}-note"></small></div>`;

interface Ghost {
  pose: LaunchPose;
  label: HTMLElement;
  text: string;
  /** Half the label's width as last written; 0 until it was on the screen. */
  halfPx: number;
}

export class LaunchScene implements LayoutScene {
  readonly id = 'launch' as const;
  /** The K2 runs take the motors and their program from the record: the panel's masses alone reach them. */
  readonly motorControls = [] as const;
  private host!: SceneHost;
  private action!: ActionColumn;
  private chart!: AccelChart;
  private readonly times = new SiteTimes();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pose = newDrivelineFrame();
  private surface: LaunchSurface = 'dry';
  private race!: Race;
  /** Null until the runs of this race are here. */
  private runs: RaceRuns | null = null;
  private own: LaunchPose | null = null;
  private ghosts: Ghost[] = [];
  private ghostPoses: GhostPose[] = [];
  private lanes: LaunchLanes | null = null;
  private lanesView: ViewMode | null = null;
  private moments: LaunchMoment[] = [];
  private clock = -LEAD_S;
  private playing = false;
  private present = false;
  private asked = 0;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private siteS: number | null | undefined;
  private since = 0;
  private measured = 0;
  private step: LaunchStep | null = null;
  /** Stands on the stage unseen, for the camera to frame. */
  private room: THREE.Mesh | null = null;
  private readonly at = new THREE.Vector3();
  /** The centre of mass the bodies of this race lean about, in the car's frame. */
  private cg: Vec3 = [0, 0, 0];
  /** Where the page's title and its buttons stand, measured as often as the figures are written. */
  private titleBoxes: DOMRect[] = [];
  /** The shell's title block and its row of tools. */
  private title: HTMLElement | null = null;
  private tools: HTMLElement | null = null;
  private colours: Record<LaunchLane, string> | null = null;

  dash(): string {
    return `${actionColumnHtml({ id: 'dlp-launch-action', label: t('Старт'), primaryId: 'dlp-launch-go', more: [{ id: 'dlp-launch-pause', label: t('Пауза'), pressed: false }] })}
    <section class="dash-col dlp-launch-road">
      <h4>${t('Дорога')}</h4>
      <div class="segmented dl-surface" id="dlp-launch-surface" role="group" aria-label="${t('Дорога')}">${SURFACES.map((s) => `<button type="button" data-v="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
      <p class="dl-note">${t('Без звуку: сповільнений запис мав би чужий тон.')}</p>
    </section>
    <section class="dash-col dlp-launch-lanes" id="dlp-launch-lanes">
      <h4>${t('Перші 100 м')}</h4>
      ${SLOTS.map((k) => `<div class="dlp-lane" id="dlp-lane-${k}"><i class="dl-chip" id="dlp-lane-${k}-chip" aria-hidden="true"></i><span id="dlp-lane-${k}-name"></span><span class="dlp-lane-track" aria-hidden="true"><i id="dlp-lane-${k}-car"></i></span><b id="dlp-lane-${k}-v"></b><span class="dlp-lane-gap" id="dlp-lane-${k}-gap"></span></div>`).join('')}
    </section>
    <section class="dash-col dl-chart-col dlp-launch-chart-col">
      <h4>${t('Прискорення, тонкі лінії — межа')}</h4>
      <canvas id="dlp-launch-chart" class="dlp-launch-chart" role="img" aria-label="${t('Прискорення кожного приводу в заїзді залежно від швидкості, тонкими лініями межа шин і потужності')}"></canvas>
    </section>`;
  }

  figures(): string {
    return `<h3>${t('Розгін 0–100 км/год')}</h3>
    <table class="dl-table dlp-launch-table">
      <thead><tr><th scope="col">${t('Привід')}</th><th scope="col">${t('0–100')}</th><th scope="col">${t('100 м')}</th></tr></thead>
      <tbody>${SLOTS.map((k) => `<tr id="dlp-row-${k}"><th scope="row"><i class="dl-chip" id="dlp-row-${k}-chip" aria-hidden="true"></i><span id="dlp-row-${k}-name"></span></th><td id="dlp-row-${k}-time"></td><td id="dlp-row-${k}-way"></td></tr>`).join('')}</tbody>
    </table>
    <p class="dl-note" id="dlp-launch-note"></p>
    <h3>${t('Навантаження на осі')}</h3>
    <div class="dlp-loads">${loadRow('front', t('Передня'))}${loadRow('rear', t('Задня'))}</div>
    <p class="dl-note" id="dlp-launch-body"></p>
    <div id="dlp-launch-lead">
    <h3>${t('Доки веде повний')}</h3>
    <dl class="dl-speeds">
      <div><dt>${t('повний виходить на межу потужності')}</dt><dd id="dlp-launch-v-awd"></dd></div>
      <div><dt>${t('свій привід виходить на неї, і перевага зникає')}</dt><dd id="dlp-launch-v-own"></dd></div>
    </dl>
    <p class="dl-note">${t('Пристрій між ведучими колесами тут нічого не міняє: на прямій обидва колеса осі навантажені однаково.')}</p>
    </div>
    <div id="dlp-launch-motors" hidden>
    <h3>${t('Що обмежує тягу')}</h3>
    <dl class="dl-speeds">
      <div><dt>${t('шини тримають')}</dt><dd id="dlp-launch-tyres-g"></dd></div>
      <div><dt>${t('обидва мотори разом дають')}</dt><dd id="dlp-launch-motors-g"></dd></div>
      <div><dt>${t('далі обмежує потужність, від')}</dt><dd id="dlp-launch-power-v"></dd></div>
    </dl>
    </div>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    this.action = new ActionColumn(host.el('dlp-launch-action'), { primary: () => this.start(true) });
    host.el('dlp-launch-pause').addEventListener('click', () => this.pause());
    onSegment(host.el('dlp-launch-surface'), (value) => {
      this.surface = value as LaunchSurface;
      // The step open beside it speaks of one road: the card goes to the step of the road chosen.
      const steps = launchSteps(host.car.id);
      if (this.step && this.step.surface !== this.surface && host.ctx.demos.current?.id === 'launch') {
        this.step = steps.find((s) => s.surface === this.surface)!;
        host.ctx.demos.follow(steps.indexOf(this.step));
      }
      this.ask(0);
    });
    const canvas = host.el<HTMLCanvasElement>('dlp-launch-chart');
    this.chart = new AccelChart(canvas);
    new ResizeObserver(() => {
      this.chart.resize();
      this.since = Number.POSITIVE_INFINITY;
    }).observe(canvas);
  }

  enter(): void {
    const { host } = this;
    const { ctx } = host;
    // Another car's model without a leave() between: what stood round the last one goes, and the new frame is this one's.
    this.clear();
    this.present = true;
    this.surface = 'dry';
    this.step = null;
    this.colours ??= laneColours(host.el('dlp-launch-chart'));
    this.siteS = undefined;
    const { id } = host.car;
    const time = (seconds: number | null): void => {
      if (host.car.id !== id) return;
      this.siteS = seconds;
      this.writeTable();
    };
    // The gearboxes' section has no time of a car without a gearbox: the own lane's run is its only one.
    if (!host.electric) void this.times.get(id).then(time, () => time(null));
    this.ask(0);
    this.frameMore(launchFrame(this.race.lanes.length - 1, window.innerWidth <= 860));
    ctx.demos.offer([this.demonstration()]);
  }

  closeUp(): CloseUp {
    return { home: LAUNCH_HOME };
  }

  leave(): void {
    const { ctx } = this.host;
    this.present = false;
    this.playing = false;
    this.asked++;
    clearTimeout(this.askTimer);
    ctx.demos.offer([]);
    ctx.time.clock(null);
    ctx.status.card('dlp-launch').show(false);
    this.clear();
  }

  edited(was: DrivelineSetup): void {
    const now = this.host.setup;
    if (now.cgHeightM !== was.cgHeightM || now.frontShare !== was.frontShare) this.ask(SETTLE_MS);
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

  // ---- The race ----

  /** The race of the setup and the road as they are now: the cars go back to the line and wait for its runs. */
  private ask(delayMs: number): void {
    const { host } = this;
    const { ctx, setup } = host;
    const asked = ++this.asked;
    const race = (this.race = launchRaceOf(host.car.id, this.surface, setup));
    const requests = k2RaceRequests(race, variantsToM(race));
    this.runs = null;
    this.start(false);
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
            if (asked !== this.asked) return;
            this.arrive(done);
          },
          () => {
            if (asked !== this.asked) return;
            // The lanes still coming in are no progress any more.
            this.asked++;
            ctx.status.card('dlp-launch').set({ title: t('Заїзд не порахувався'), text: t('Змініть дорогу або авто, і розрахунок почнеться знову.'), tone: 'warn' });
          },
        );
    }, delayMs);
  }

  private progress(done: number, of: number): void {
    const card = this.host.ctx.status.card('dlp-launch');
    card.set({ title: t('Рахую заїзд: {n} з {of}', { n: done, of }), text: this.host.electric ? t('Повна модель: мотори, програма, підвіска, ковзання шин.') : t('Повна модель: коробка, зчеплення, підвіска, ковзання шин.') });
    card.show(true);
  }

  private arrive(records: readonly K2Record[]): void {
    const { host, race } = this;
    const { car, electric } = host;
    const { driveline } = electric ?? host.records;
    const both = driveline.driven === 'both';
    const scales = electric ? electricShaftScales(electricDriveOf(electricBodyOf(electric.car), driveline)) : both ? fourShaftScales(twoAxleDrive(host.records)) : shaftScales(oneAxleDrive(host.records));
    const mu = SURFACE_MU[this.surface];
    const base = {
      car, tyre: tyreFor(car).set, surfaceMu: mu, ground: this.surface, shafts: host.stage.overlays.labels.map((l) => l.id), clutches: electric ? [] : both ? FOUR_CLUTCHES : FLOW_CLUTCHES, stiffness: scales.stiffness, fullW: race.car.wheelPowerW,
    } as const;
    this.runs = k2RaceRuns(race, records);
    this.moments = race.lanes.map(() => newLaunchMoment());
    this.own = new LaunchPose({ ...base, driveline, ...('motors' in driveline.power ? { motorKw: [driveline.power.motors.front?.maxKw ?? 0, driveline.power.motors.rear?.maxKw ?? 0] } : {}) }, records[0]!);
    // The requests go in the scene's own order of lanes: the own drive, then the variants.
    this.dropGhosts();
    this.ghosts = race.lanes.slice(1).map(({ lane }, k) => {
      const label = document.createElement('span');
      label.className = 'dlp-shaft dlp-ghost';
      label.dataset.lane = lane;
      host.el('dlp-shafts').append(label);
      return { pose: new LaunchPose({ ...base, driveline: { front: null, rear: null } }, records[k + 1]!), label, text: '', halfPx: 0 };
    });
    this.ghostPoses = this.ghosts.map(({ pose }) => ({ aheadM: 0, angle: pose.moment.angle, heaveM: 0, pitch: 0 }));
    this.placeLanes();
    host.ctx.status.card('dlp-launch').show(false);
    this.write();
    this.follow();
    this.start(this.present && !this.reducedMotion);
  }

  /** The strip and the ghosts of this race round the page's car. */
  private placeLanes(): void {
    const { host, race } = this;
    const { plan } = host.stage.model;
    this.lanes?.dispose();
    this.cg = this.cgNow();
    const { colours } = this;
    const lanes = race.lanes.slice(1).map(({ lane }) => ({ color: colours![lane], drivesFront: lane !== 'rwd', drivesRear: lane !== 'fwd' }));
    const drawn = new LaunchLanes(plan, lanes, { snow: this.surface === 'snow', noseM: outlineOf(race.record).frontOverhangM, cg: this.cg });
    this.lanes = drawn;
    this.lanesView = null;
    host.ctx.stage.scene.add(drawn.group);
  }

  /** The centre of mass the visitor set, in the car's frame. */
  private cgNow(): Vec3 {
    const { car, setup } = this.host;
    return [-cgBehindFrontAxleM({ ...car, body: { ...car.body, frontShare: setup.frontShare } }), 0, setup.cgHeightM];
  }

  private dropGhosts(): void {
    for (const { label } of this.ghosts) label.remove();
    this.ghosts = [];
  }

  /** Takes away all this scene stood round the car, and frames the car as the page does. */
  private clear(): void {
    const { host } = this;
    this.dropGhosts();
    this.own = null;
    this.runs = null;
    if (this.lanes) {
      this.lanes.dispose();
      this.lanes = null;
    }
    host.stage.setRoad(null);
    host.stage.model.setBodyPose(0, 0, [0, 0, 0]);
    this.frameMore(null);
  }

  /** Has the camera frame this much, through every resize; null: the car alone, as the page does. */
  private frameMore(box: THREE.Box3 | null): void {
    const { stage } = this.host.ctx;
    if (this.room) {
      this.room.removeFromParent();
      this.room.geometry.dispose();
      (this.room.material as THREE.Material).dispose();
      this.room = null;
      if (!box) stage.fit(true);
    }
    if (!box) return;
    const size = box.getSize(this.at);
    this.room = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }));
    this.room.raycast = () => {};
    box.getCenter(this.room.position);
    stage.extras.add(this.room);
    stage.fit(true);
  }

  private start(play: boolean): void {
    this.clock = -LEAD_S;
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

  /** The race is over when the page's car crosses the strip's end: the others stand as far from it as they got. */
  private get endS(): number {
    const own = this.runs?.runs[0];
    return own ? (own.to100MS ?? own.endS) : 0;
  }

  private sync(): void {
    const paused = this.runs !== null && !this.playing && this.clock > -LEAD_S && this.clock < this.endS;
    this.host.el('dlp-launch-pause').setAttribute('aria-pressed', String(paused));
    const over = this.runs !== null && this.clock >= this.endS;
    const own = this.moments[0];
    this.action.setStatus(
      paused ? t('Пауза') : over ? t('Ваше авто на 100 м') : this.playing && own && this.clock > 0 ? (own.onLimit ? t('Тягу тримають шини') : this.host.electric ? t('Мотори дають усе, шини мають запас') : t('Тягу дає двигун: шини мають запас')) : '',
    );
  }

  // ---- The frame ----

  frame(dt: number): void {
    const { host, own, runs, lanes } = this;
    const { time, view } = host.ctx;
    if (!own || !lanes) {
      // The first race is still being worked out: the car stands on its pads with nothing in its shafts. Before a later
      // one the cars of the last stand on its line again.
      host.stage.draw(this.pose);
      if (this.since === Number.POSITIVE_INFINITY) this.writeWaiting();
      this.since = 0;
      return;
    }
    if (this.playing && dt > 0) {
      this.clock = Math.min(this.endS, this.clock + dt * (time.mode === 'readable' ? READABLE : time.factor));
      if (this.clock >= this.endS) {
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      }
    }
    if (this.lanesView !== view.mode) {
      this.lanesView = view.mode;
      lanes.setView(view.mode);
      host.stage.setRoad(lanes.calls);
    }
    own.read(this.clock);
    own.frame(this.pose);
    own.overlay(host.stage.overlay);
    const lean = own.body();
    host.stage.model.setBodyPose(lean.heaveM, lean.pitch, this.cg);
    host.stage.draw(this.pose);
    this.ghosts.forEach(({ pose }, k) => {
      const m = pose.read(this.clock);
      const out = this.ghostPoses[k]!;
      const { heaveM, pitch } = pose.body();
      out.aheadM = m.x - own.moment.x;
      out.heaveM = heaveM;
      out.pitch = pitch;
    });
    lanes.update(own.moment.x, this.ghostPoses);
    this.since += dt;
    // Standing still, the figures are written once: whatever stops the race or changes them asks for it.
    const due = this.since >= (this.playing ? FIGURES_EVERY : Number.POSITIVE_INFINITY);
    this.measured += dt;
    if (due || this.measured >= FIGURES_EVERY) {
      this.measured = 0;
      this.measureTitle();
    }
    this.labels();
    time.clock(Math.max(0, this.clock));
    if (!due) return;
    this.since = 0;
    if (runs) this.writeMoment();
    else this.writeWaiting();
  }

  /**
   * Every ghost names itself over its roof: which drive it has and how far off it is. One that has left the picture says
   * so at the edge it went over, or the winner would be gone from sight without a word.
   */
  private labels(): void {
    const { host, lanes } = this;
    const { camera, renderer } = host.ctx.stage;
    const canvas = renderer.domElement.getBoundingClientRect();
    // The labels' box is the free part of the stage, between the panels; the row of tools stands at its bottom.
    const box = host.el('dlp-shafts').getBoundingClientRect();
    this.tools ??= host.ctx.slots.root.querySelector<HTMLElement>('.tool-row')!;
    const tools = this.tools.getBoundingClientRect();
    const floor = (tools.height > 0 ? tools.top : box.bottom) - EDGE_PX;
    this.ghosts.forEach((ghost, k) => {
      const at = lanes!.roof(k, this.at).project(camera);
      // Behind the camera the picture turns over.
      const flip = at.z > 1 ? -1 : 1;
      const x = canvas.left + ((flip * at.x + 1) / 2) * canvas.width;
      const y = canvas.top + ((1 - flip * at.y) / 2) * canvas.height;
      const arrow = x > box.right ? ' →' : x < box.left ? ' ←' : '';
      const ahead = this.ghostPoses[k]!.aheadM;
      const text = `${variantName(this.race.lanes[k + 1]!.lane, this.race.own)}${Math.abs(ahead) < 0.05 ? '' : ` ${t('{d} м', { d: signed(ahead, 1) })}`}${arrow}`;
      const { label } = ghost;
      if (text !== ghost.text) {
        label.textContent = ghost.text = text;
        if (!label.hidden) ghost.halfPx = label.offsetWidth / 2;
      }
      const left = Math.min(box.right - EDGE_PX - ghost.halfPx, Math.max(box.left + EDGE_PX + ghost.halfPx, x));
      const bottom = Math.min(floor, Math.max(box.top + LABEL_PX, y));
      // Not over the page's title and its buttons: there it would be read as part of them.
      const seen = !this.titleBoxes.some((r) => r.width > 0 && bottom > r.top && bottom - LABEL_PX < r.bottom && left - ghost.halfPx < r.right && left + ghost.halfPx > r.left);
      if (label.hidden === seen) label.hidden = !seen;
      if (!seen) return;
      ghost.halfPx ||= label.offsetWidth / 2;
      label.style.transform = `translate(${(left - box.left).toFixed(1)}px, ${(bottom - box.top).toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  private measureTitle(): void {
    this.title ??= this.host.ctx.slots.root.querySelector<HTMLElement>('.engine-name')!;
    this.titleBoxes = Array.from(this.title.querySelectorAll('h1, a, button'), (el) => el.getBoundingClientRect());
  }

  // ---- What the page says ----

  /** Until the runs are here: the cars on the line, their weight as at rest, and the chart with the limits alone. */
  private writeWaiting(): void {
    const { host, race } = this;
    race.lanes.forEach((_, k) => (host.el(`dlp-lane-${k}-car`).style.left = '0'));
    const weight = race.car.massKg * G;
    this.writeLoads(race.car.frontShare * weight, (1 - race.car.frontShare) * weight);
    host.put('dlp-launch-body', t('Кузов стоїть рівно.'));
    host.stage.caption();
    this.chart.draw(race, race.lanes.map(() => newLaunchMoment()), { ...boundRuns(race), full: true }, 0);
  }

  /** What stays through a race: the road, the lanes' names, the times and the crossover. */
  private write(): void {
    const { host, race } = this;
    setSegment(host.el('dlp-launch-surface'), this.surface);
    for (const k of SLOTS) {
      const lane = race.lanes[k]?.lane;
      host.el(`dlp-lane-${k}`).hidden = host.el(`dlp-row-${k}`).hidden = !lane;
      if (!lane) continue;
      const drive = variantName(lane, race.own);
      const name = k === 0 ? t('{drive}, свій', { drive }) : drive;
      host.put(`dlp-lane-${k}-name`, name);
      host.put(`dlp-row-${k}-name`, name);
      host.el(`dlp-lane-${k}-chip`).dataset.lane = host.el(`dlp-row-${k}-chip`).dataset.lane = host.el(`dlp-lane-${k}-car`).dataset.lane = lane;
      if (!this.runs) for (const cell of ['v', 'gap']) host.put(`dlp-lane-${k}-${cell}`, '');
    }
    this.writeTable();
    const motors = motorRace(race);
    host.el('dlp-launch-lead').hidden = motors;
    host.el('dlp-launch-motors').hidden = !motors;
    if (motors) {
      const { tyresG, motorsG, powerKmh } = motorLimits(race);
      host.put('dlp-launch-tyres-g', t('{g} g', { g: num(tyresG, 2) }));
      host.put('dlp-launch-motors-g', t('{g} g', { g: num(motorsG, 2) }));
      host.put('dlp-launch-power-v', t('{v} км/год', { v: num(powerKmh) }));
    }
    const { awd, own } = crossoverSpeeds(race);
    const speed = (v: number | null): string => (v === null ? t('не буває') : t('{v} км/год', { v: num(v) }));
    host.put('dlp-launch-v-awd', speed(awd));
    host.put('dlp-launch-v-own', speed(own));
  }

  private writeTable(): void {
    const { host, race, runs } = this;
    const { car } = host;
    const boxed = race.own !== 'split';
    const motors = motorRace(race);
    if (motors) this.siteS = runs ? runs.runs[0]!.to100KmhS : undefined;
    race.lanes.forEach((_, k) => {
      host.put(`dlp-row-${k}-time`, k === 0 ? (this.siteS === undefined ? t('рахую…') : this.siteS === null ? '—' : t('{s} с', { s: num(this.siteS, 1) })) : runs ? deltaText(runs, k) : '…');
      const own = runs?.runs[0]!.to100MS ?? null;
      const it = runs?.runs[k]!.to100MS ?? null;
      host.put(`dlp-row-${k}-way`, k === 0 || own === null || it === null ? '' : t('{d} с', { d: signedGap(it - own) }));
    });
    const stock = this.surface === 'dry' && host.setup.cgHeightM === host.stock.cgHeightM && host.setup.frontShare === host.stock.frontShare;
    host.put(
      'dlp-launch-note',
      [
        ...(motors
          ? [
              t('Час — розрахунок цієї моделі для вибраних умов, а не цифра Tesla.'),
              ...(stock && car.published.zeroTo100S ? [t('Tesla 2019 року називала {s} с: модель не рахує меж батареї, тому може бути швидша.', { s: num(car.published.zeroTo100S, 1) })] : []),
              t('Інші авто — модель: той самий кузов лише з переднім або лише із заднім мотором і його власною потужністю. Вагу знятого мотора не віднято.'),
            ]
          : [
              boxed ? t('Час свого приводу той самий, що в розділі коробок.') : t('Час свого приводу дає повний заїзд моделі з коробкою.'),
              ...(stock ? [] : [t('Це час заводського авто на сухому, а різниці пораховано для вибраних умов.')]),
              t('Інші приводи — модель: те саме авто з іншим приводом, без ваги зайвої осі й валів. Повний тут із заблокованим міжосьовим: на прямій поділ сам іде за навантаженням.'),
            ]),
        ...(LAYOUT_CARS[car.id]!.standInChassis ? [t('Своєї підвіски цього авто на сайті ще немає, тут типова.')] : []),
        ...(runs?.runs.some((r) => r.overturned) ? [t('З таким центром мас одне з авто перекидається назад: далі його заїзду немає.')] : []),
      ].join(' '),
    );
  }

  /** The figures of the moment shown. */
  private writeMoment(): void {
    const { host, race, runs, own } = this;
    runs!.runs.forEach((run, i) => run.at(Math.min(this.clock, run.endS), this.moments[i]!));
    const ahead = this.moments[0]!.x;
    this.moments.forEach((m, k) => {
      host.el(`dlp-lane-${k}-car`).style.left = `${Math.min(100, (100 * m.x) / STRIP_M).toFixed(2)}%`;
      host.put(`dlp-lane-${k}-v`, t('{v} км/год', { v: num(KMH * m.v) }));
      host.put(`dlp-lane-${k}-gap`, k === 0 || Math.abs(m.x - ahead) < 0.05 ? '' : t('{d} м', { d: signed(m.x - ahead, 1) }));
    });
    this.writeLoads(this.moments[0]!.loadF, this.moments[0]!.loadR);
    const lean = (-own!.body().pitch * 180) / Math.PI;
    host.put('dlp-launch-body', Math.abs(lean) < 0.05 ? t('Кузов стоїть рівно.') : lean > 0 ? t('Ніс піднявся на {n}°, хвіст присів.', { n: num(lean, 1) }) : host.electric ? t('Ніс опустився на {n}°.', { n: num(-lean, 1) }) : t('Ніс опустився на {n}°: між передачами тяги немає.', { n: num(-lean, 1) }));
    host.stage.caption();
    this.chart.draw(race, this.moments, runs!, this.clock);
    this.sync();
  }

  /** The axles' loads now, N, with a tick where each stands at rest. */
  private writeLoads(front: number, rear: number): void {
    const { host, race } = this;
    const weight = race.car.massKg * G;
    const scaleN = 1.1 * weight;
    for (const [axle, now, rest] of [
      ['front', front, race.car.frontShare * weight],
      ['rear', rear, (1 - race.car.frontShare) * weight],
    ] as const) {
      host.put(`dlp-launch-${axle}`, t('{n} кН', { n: num(now / 1000, 1) }));
      host.el(`dlp-launch-${axle}-bar`).style.width = `${Math.min(100, (100 * now) / scaleN).toFixed(1)}%`;
      host.el(`dlp-launch-${axle}-tick`).style.left = `${((100 * rest) / scaleN).toFixed(1)}%`;
      host.put(`dlp-launch-${axle}-note`, t('{n} % ваги, у спокої {rest} %', { n: pct(now / (front + rear)), rest: pct(rest / weight) }));
    }
  }

  // ---- The demonstration ----

  private demonstration(): DemoEntry {
    const scene = this;
    const steps = launchSteps(this.host.car.id);
    return {
      id: 'launch',
      title: this.host.electric ? t('Старт: два мотори проти одного') : t('Старт: який привід рушить першим'),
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
        const step = (this.step = steps[i]!);
        // The runs of a road already seen come from the runner's store in a moment.
        this.surface = step.surface;
        this.ask(0);
      },
      close: () => (this.step = null),
    };
  }

  /** The runs a step may speak of: those of its own road. */
  private stepRuns(step: LaunchStep): RaceRuns | null {
    return this.surface === step.surface ? this.runs : null;
  }

  private follow(): void {
    const { demos } = this.host.ctx;
    if (this.step && demos.current?.id === 'launch') demos.follow(demos.current.step);
  }
}
