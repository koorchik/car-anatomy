// Two cars on the move, #/drivetrains/pair[/<a>/<b>]?s=launch|corner (stage W8): a slippery start and the gas in a turn,
// each car on its own drive over the same road under the same driver. The runs are worked out ahead on the whole car (K2,
// k2-runner.ts) and played back at any pace, so the picture, the charts, the figures and the captions read one pair of
// records. What is said is chosen by rules from them (motion-words.ts).
//
// The cars stand beside each other and the road moves under them (pair-motion-model.ts). On the start one road carries
// both, and the one behind falls back; in the turn each has a circle of its own under it, painted in its colour, and how
// the two ways part is on the map in the dash, from one point. A replay slowed down has no sound.

import { Vector3 } from 'three';
import { carBodyById } from '../../../data/car-bodies.ts';
import { DRIVELINE_PAIRS, PAIR_CARS, pairOf, presetOf } from '../../../data/driveline-pairs.ts';
import { hasK2Car } from '../../../data/k2-car.ts';
import { CORNER_STOCK, CornerPlace, circleStart, editCorner, GAS_S, lateralG, pathOf, topSpeedKmh, type CornerNumber, type CornerSetup, type PlanePose } from '../../../drive-layout/corner.ts';
import { newDrivelineFrame, type DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { carChannel, K2_STRIDE, k2Duration, type K2Record } from '../../../drive-layout/k2-record.ts';
import type { LaunchPose } from '../../../drive-layout/launch-pose.ts';
import { sharedEndS, slipHistory } from '../../../drive-layout/pair-motion.ts';
import { t } from '../../../i18n/t.ts';
import { drawCalls } from '../../../scene/car/detail.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { Strip } from '../../../scene/driveline/launch-lanes.ts';
import type { OverlayGain, OverlayLayer } from '../../../scene/driveline/overlays.ts';
import { PAIR_SIDES, type PairSide } from '../../../scene/driveline/pair-model.ts';
import { PairMotionModel } from '../../../scene/driveline/pair-motion-model.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import { TurnGround, WheelTrails } from '../../../scene/driveline/turn-ground.ts';
import type { ViewMode } from '../../../scene/model-types.ts';
import { POWER } from '../../../scene/palette.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import { parseRoute, type Route } from '../../../shell/routes.ts';
import type { DemoEntry, PanelSizes, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import { SURFACE_MU } from '../../../vehicle/surface.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { ActionColumn } from '../../widgets/action-column.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { demoCardCover, demoSheetCover } from '../../widgets/demo-cover.ts';
import { compareModes, motionSceneOf, type MotionScene } from '../compare-modes.ts';
import { k2Runs } from '../k2-runner.ts';
import { drivetrainKeys, MOTION_KEY_CONTEXTS } from '../keys.ts';
import { TimeChart } from '../layout/time-chart.ts';
import { pairHref } from '../pages.ts';
import { esc, num, pct, signed } from '../words.ts';
import { motionCar, type MotionCar } from './motion-cars.ts';
import { SlipStrip, TrailMap } from './motion-charts.ts';
import { CORNER_NUMBERS, dashHtml, labelsHtml, panelHtml, resultsHtml, SCENE_ATTR, toolsHtml } from './motion-markup.ts';
import { canMove, couplingOf, MOTION_START, motionRequests, motionRuns, playedRuns, recordOf, startOf, tyreSwap, type MotionRuns, type MotionSetup, type PairIds, type StartSurface } from './motion-race.ts';
import { aboutHtml, carName, motionSteps, verdictLine, type MotionStep } from './motion-words.ts';
import { BOTH_PANELS, PairPlaces, PHONE } from './places.ts';
import { pairWalk } from './words.ts';
import '../lanes.css';
import './pair.css';
import './motion.css';

/** From behind and above: both cars look the way they go, and the one that gets ahead goes up the picture. */
const HOME: readonly [number, number, number] = [0.16, 0.62, 1];
const HOME_PHONE: readonly [number, number, number] = [0.1, 1, 1];
const FIT = 1.02;
const FIT_PHONE = 1.02;
/** Beside the steps' card: the cars alone, as large as the place left to them takes. */
const FIT_BESIDE = 0.86;
const FIT_SHEET = 0.8;
const GROUND_Y = -0.02;
/** The readable pace of each scene: an axle lets go within the first half a second, and a turn answers within one. */
const READABLE: Record<MotionScene, number> = { launch: 0.3, corner: 0.3 };
/** The circles are what the scenes are about, and on a slippery road they are small: drawn so many times larger. */
const GAIN: Record<MotionScene, OverlayGain> = { launch: { forces: 6, yaw: 1 }, corner: { forces: 2.5, yaw: 1 } };
/** The line, for a moment before the start, s. */
const LEAD_S = 0.6;
/** A slider being dragged asks for one set of runs, ms. */
const SETTLE_MS = 350;
const FIGURES_EVERY = 0.1;
const TRAIL_M = 0.09;
const NAMES_APART_PX = 6;
/** How far ahead of the middle the leading car goes, m: past that the other one falls back instead. */
const LEAD_ROOM_M = 1.5;
/** The understeer chart ends a line here, degrees: a spin goes on far past it. */
const CHART_DEG = 8;
/** Less thrust than this in all is no thrust to share out, N. */
const PULLS_N = 200;
/** Nearer than this the cars go side by side, m. */
const LEVEL_M = 0.05;
const DEG = 180 / Math.PI;
const KMH = 3.6;
/** On a phone the overlays give way in this order's reverse: loads and circles are what is compared. */
const LAYERS: Readonly<Record<'forces' | 'loads', readonly OverlayLayer[]>> = { forces: ['forces', 'circles'], loads: ['loads'] };
const COLOURS: Record<PairSide, string> = { a: '--pair-a', b: '--pair-b' };

/** A car of the pair as it is played. */
interface Going {
  car: MotionCar;
  record: K2Record;
  pose: LaunchPose;
  /** In a turn: the car's circle, its ground and the trails of its wheels. */
  place: CornerPlace | null;
  ground: TurnGround | null;
  trails: WheelTrails | null;
  at: PlanePose;
}

export class PairMotionPage {
  private ctx!: SectionContext;
  private places!: PairPlaces;
  private present = false;
  private scene: MotionScene = 'launch';
  private ids: PairIds = ['', ''];
  private setup: MotionSetup = MOTION_START;
  private cars: Record<PairSide, MotionCar> | null = null;
  private model: PairMotionModel | null = null;
  /** The pair, its tyres and its scene the model on the stage was made for. */
  private modelKey = '';
  private runs: MotionRuns | null = null;
  private going: Record<PairSide, Going> | null = null;
  private strip: Strip | null = null;
  private groundView: ViewMode | null = null;
  private readonly frames: Record<PairSide, DrivelineFrame> = { a: newDrivelineFrame(), b: newDrivelineFrame() };
  private clock = -LEAD_S;
  private playing = false;
  private asked = 0;
  private askTimer: ReturnType<typeof setTimeout> | undefined;
  private since = Number.POSITIVE_INFINITY;
  private top = false;
  /** The steps, and not the visitor, look from above. */
  private stepTop = false;
  private explode = 0;
  private readonly layers = { forces: true, loads: true };
  private step: MotionStep | null = null;
  /** What the visitor had set before the steps took over. */
  private kept: MotionSetup | null = null;
  private action!: ActionColumn;
  private slips!: SlipStrip;
  private map!: TrailMap;
  private chart!: TimeChart;
  private colours: Record<PairSide, string> | null = null;
  private readonly spot = new Vector3();
  /** Where the title block ends, px: the names over the roofs keep under it. */
  private underTitle = 0;
  private figuresShown = false;
  private readonly shown = new Map<string, string>();
  private readonly found = new Map<string, HTMLElement>();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.places = new PairPlaces(ctx);
    const { slots } = ctx;
    registerParts(DRIVELINE_PARTS);
    registerParts(BODY_PARTS);
    slots.status.add(labelsHtml());
    slots.panel.add(panelHtml());
    slots.results.add(`<div id="dly-figures"></div>`);
    slots.dash.add(dashHtml());
    this.action = new ActionColumn(this.el('dly-action'), { primary: () => this.start(true) });
    this.el('dly-pause').addEventListener('click', () => this.pause());
    this.el('dly-top').addEventListener('click', () => this.lookFrom(!this.top));
    this.slips = new SlipStrip(this.el('dly-strip'));
    this.map = new TrailMap(this.el('dly-map'));
    this.chart = new TimeChart(this.el('dly-chart'));
    for (const [id, picture] of [['dly-strip', this.slips], ['dly-map', this.map], ['dly-chart', this.chart]] as const) {
      new ResizeObserver(() => {
        picture.resize();
        this.since = Number.POSITIVE_INFINITY;
      }).observe(this.el(id));
    }
    PAIR_SIDES.forEach((side, i) =>
      this.el<HTMLSelectElement>(`dly-car-${side}`).addEventListener('change', (event) => {
        const ids: [string, string] = [...this.ids];
        ids[i] = (event.target as HTMLSelectElement).value;
        ctx.router.push(parseRoute(pairHref(...ids, this.scene)));
      }),
    );
    onSegment(this.el('dly-surface'), (surface) => this.edit({ surface: surface as StartSurface }, 0));
    for (const key of CORNER_NUMBERS) this.el<HTMLInputElement>(`dly-${key}`).addEventListener('input', (event) => this.edit({ corner: editCorner(this.setup.corner, { [key]: Number((event.target as HTMLInputElement).value) }) }, SETTLE_MS));
    this.el<HTMLInputElement>('dly-alike').addEventListener('change', (event) => this.edit({ alike: (event.target as HTMLInputElement).checked }, 0));
    this.el('dly-stock').addEventListener('click', () => this.edit(MOTION_START, 0));
    ctx.keys.bind(MOTION_KEY_CONTEXTS[0], drivetrainKeys({ toggle: () => this.pause() }, t('Старт або пауза')));
    ctx.view.onChange((mode) => {
      if (this.present) this.model?.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    const scene = motionSceneOf(route)!;
    const pair = pairOf(route.path);
    if (!canMove(pair) || (route.path.length > 0 && (route.path.length !== 2 || pair[0] !== route.path[0] || pair[1] !== route.path[1]))) {
      // A car without a whole model stands beside the other one; an address nobody can read opens the first pair.
      this.ctx.router.swap(parseRoute(canMove(pair) ? pairHref(...pair, scene) : pairHref(...pair)));
      return;
    }
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    if (arriving || scene !== this.scene || pair[0] !== this.ids[0] || pair[1] !== this.ids[1]) this.open(scene, pair, arriving);
    this.showTitle();
    if (!arriving) return;
    this.ctx.time.refresh();
    this.ctx.time.open('readable');
  }

  leave(): void {
    if (!this.present) return;
    this.present = false;
    this.playing = false;
    this.asked++;
    clearTimeout(this.askTimer);
    const { demos, time, status, stage, keys, slots } = this.ctx;
    demos.offer([]);
    this.step = null;
    this.kept = null;
    time.clock(null);
    status.card('dly-progress').show(false);
    this.clear();
    if (this.model) {
      stage.release(this.model);
      this.model.dispose();
      this.model = null;
      this.modelKey = '';
    }
    keys.use([]);
    slots.partCard.hidden = true;
    this.places.giveBack();
  }

  layout({ width, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const cover = !this.step ? {} : small ? demoSheetCover() : this.besideCard(panels.isOpen('left') ? 320 : 0);
    if (this.present) {
      const beside = 'cover' in cover;
      this.ctx.stage.fitScale = beside ? (small ? FIT_SHEET : FIT_BESIDE) : small ? FIT_PHONE : FIT;
      this.model?.setRoomAhead(!beside);
    }
    return { right: 380, left: 320, dash: this.dashPx(small), rightLabel: t('Про пару'), ...cover };
  }

  /** Right of the steps' card and under the title: there the cars are clear of both. */
  private besideCard(leftW: number): Pick<PanelSizes, 'cover'> {
    const { cover } = demoCardCover(leftW, false);
    return cover ? { cover: { ...cover, top: Math.round(this.titleBottom()) } } : {};
  }

  private titleBottom(): number {
    return document.querySelector('.engine-name')?.getBoundingClientRect().bottom ?? 0;
  }

  laidOut(): void {
    this.underTitle = this.titleBottom();
    if (this.present && this.model && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.25, 0.1, 0.05],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  /** The runs and the moment, for checks in the browser. */
  get state(): { scene: MotionScene; runs: MotionRuns | null; at: number; model: PairMotionModel | null; ready: boolean } {
    return { scene: this.scene, runs: this.runs, at: this.clock, model: this.model, ready: this.going !== null && this.runs !== null };
  }

  /** Stands the replay at a moment, for a snapshot. */
  hold(seconds: number): void {
    this.clock = Math.min(this.endS, Math.max(-LEAD_S, seconds));
    this.playing = false;
    this.since = Number.POSITIVE_INFINITY;
    this.sync();
  }

  // ---- The pair and its runs ----

  private open(scene: MotionScene, ids: PairIds, arriving: boolean): void {
    const { slots, demos } = this.ctx;
    const another = scene !== this.scene;
    // The card of the steps speaks of the last pair and scene.
    demos.open(null);
    this.step = null;
    this.kept = null;
    this.scene = scene;
    this.ids = ids;
    if (!tyreSwap(ids)) this.setup = { ...this.setup, alike: false };
    for (const el of slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== scene;
    if (another || arriving) {
      this.el('dly-figures').innerHTML = resultsHtml(GAIN[scene]);
      for (const el of this.el('dly-figures').querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== scene;
      for (const key of [...this.found.keys()]) if (!this.found.get(key)!.isConnected) this.found.delete(key);
      this.shown.clear();
      this.top = false;
    }
    this.el('dly-top').hidden = false;
    PAIR_SIDES.forEach((side, i) => {
      this.el<HTMLSelectElement>(`dly-car-${side}`).value = ids[i]!;
      this.put(`dly-name-${side}`, carName(ids[i]!));
      this.put(`dly-tag-${side}`, carName(ids[i]!));
    });
    slots.partCard.hidden = true;
    this.el('dly-about').scrollTop = 0;
    this.putModel(arriving || another);
    demos.offer([this.demonstration()]);
    this.ask(0);
  }

  /** The two cars on the tyres they are played on now; the same ones stay. */
  private putModel(home: boolean): void {
    const { ids, setup } = this;
    const { stage, view } = this.ctx;
    const swap = setup.alike ? tyreSwap(ids) : null;
    const key = [this.scene, ...ids, swap ? `${swap.side}${swap.from}` : ''].join();
    if (key !== this.modelKey) {
      const phone = window.innerWidth <= PHONE;
      this.clear();
      const cars = (this.cars = { a: motionCar(ids[0], swap?.side === 0 ? swap.from : null), b: motionCar(ids[1], swap?.side === 1 ? swap.from : null) });
      const before = this.model;
      if (!this.step) stage.fitScale = phone ? FIT_PHONE : FIT;
      this.model = new PairMotionModel({ a: cars.a.inputs, b: cars.b.inputs }, { a: cars.a.overlayCar, b: cars.b.overlayCar }, PAIR_CARS.map((id) => carBodyById(id)!), phone ? 'low' : 'high');
      this.modelKey = key;
      this.model.setRoomAhead(this.step === null);
      stage.setModel(this.model, { home: phone ? HOME_PHONE : HOME, keepCamera: !home && before !== null, keepScale: !home });
      this.model.setGain(GAIN[this.scene]);
      this.model.setView(view.mode);
      this.model.setExplode(this.explode);
      // The layers a scene does not speak of would only crowd two cars.
      for (const layer of ['yaw', 'heat', 'windUp'] as const) this.model.setLayer(layer, false);
      for (const name of ['forces', 'loads'] as const) this.showLayer(name);
    }
    // The shadow falls on the road itself.
    stage.setGround({ y: GROUND_Y });
    if (home) this.lookFrom(false);
  }

  private showLayer(name: 'forces' | 'loads'): void {
    for (const layer of LAYERS[name]) this.model?.setLayer(layer, this.layers[name]);
  }

  private edit(change: Partial<MotionSetup>, delayMs: number): void {
    // What the visitor sets is no longer the step's, and the step's own tyres go with it.
    const alike = this.kept?.alike ?? this.setup.alike;
    this.kept = null;
    if (this.step) this.ctx.demos.open(null);
    this.change({ alike, ...change }, delayMs);
  }

  private change(change: Partial<MotionSetup>, delayMs: number): void {
    const was = this.setup;
    this.setup = { ...was, ...change };
    if (this.setup.alike && !tyreSwap(this.ids)) this.setup = { ...this.setup, alike: false };
    const { surface, corner } = this.setup;
    if (surface === was.surface && corner === was.corner && this.runs) {
      // The runs are here already: only which of them is played changes.
      if (this.setup.alike === was.alike) return;
      this.putModel(false);
      this.play();
      return;
    }
    this.putModel(false);
    this.ask(delayMs);
  }

  /** Asks for the runs of the pair as it is set: the cars wait for them. */
  private ask(delayMs: number): void {
    const asked = ++this.asked;
    const requests = motionRequests(this.scene, this.ids, this.setup);
    this.runs = null;
    this.playing = false;
    this.write();
    this.progress(0, requests.length);
    clearTimeout(this.askTimer);
    this.askTimer = setTimeout(() => {
      k2Runs
        .race(requests, (done) => {
          if (asked === this.asked) this.progress(done, requests.length);
        })
        .then(
          (records) => {
            if (asked !== this.asked) return;
            this.runs = motionRuns(records);
            this.ctx.status.card('dly-progress').show(false);
            this.play();
          },
          () => {
            if (asked !== this.asked) return;
            this.asked++;
            this.ctx.status.card('dly-progress').set({ title: t('Заїзд не порахувався'), text: t('Змініть умови або авто, і розрахунок почнеться знову.'), tone: 'warn' });
          },
        );
    }, delayMs);
  }

  private progress(done: number, of: number): void {
    const card = this.ctx.status.card('dly-progress');
    card.set({ title: t('Рахую заїзди: {n} з {of}', { n: done, of }), text: t('Повна модель кожного авто: коробка, муфта між осями, підвіска, ковзання шин.') });
    card.show(true);
  }

  /** Puts the runs that are played now under the cars on the stage. */
  private play(): void {
    const { runs, cars, model, setup, scene, ctx } = this;
    if (!runs || !cars || !model) return;
    this.clear();
    const played = playedRuns(this.ids, runs, setup.alike);
    this.colours ??= this.readColours();
    const { colours } = this;
    const ground = scene === 'launch' ? { mu: SURFACE_MU[setup.surface], name: setup.surface } : { mu: 1, name: 'dry' as const };
    const { radiusM } = setup.corner;
    const make = (side: PairSide): Going => {
      const car = cars[side];
      const record = played[side === 'a' ? 0 : 1];
      const pose = car.pose(scene === 'launch' ? 'start' : 'turn', record, ground, model.overlayCar(side));
      const at: PlanePose = { x: 0, y: 0, yaw: 0 };
      if (scene === 'launch') return { car, record, pose, place: null, ground: null, trails: null, at };
      const place = new CornerPlace(record, radiusM);
      const { plan } = model.car(side);
      const under = new TurnGround({ radiusM, bare: side === 'b', paint: colours[side], ...(record.steady ? { mark: { angle: -Math.PI / 2, color: POWER } } : {}) });
      const trails = new WheelTrails([...plan.front.wheels, ...plan.rear.wheels].map(([x, y]) => ({ path: pathOf(record, place, x - car.cg[0], y), widthM: TRAIL_M })), { color: colours[side] });
      under.on.add(trails.mesh);
      under.group.position.x = model.middle(side);
      // Two grounds in one plane: the second circle is painted over the first one's pad.
      if (side === 'b') under.group.position.y = 0.01;
      ctx.stage.scene.add(under.group);
      return { car, record, pose, place, ground: under, trails, at };
    };
    this.going = { a: make('a'), b: make('b') };
    if (scene === 'launch') {
      // The noses stand on the line, whichever of them reaches farther from its axle.
      this.strip = new Strip(2, setup.surface, Math.max(...PAIR_SIDES.map((side) => this.noseOf(side))));
      this.strip.group.position.x = model.middle('b');
      ctx.stage.scene.add(this.strip.group);
    }
    this.groundView = null;
    this.chartIt(played);
    this.write();
    this.follow();
    this.start(this.present && !this.reducedMotion);
  }

  /** From the middle of a car's wheelbase to its nose, m. */
  private noseOf(side: PairSide): number {
    return this.cars![side].noseM - this.model!.car(side).plan.midX;
  }

  private readColours(): Record<PairSide, string> {
    const css = getComputedStyle(document.documentElement);
    const of = (side: PairSide): string => css.getPropertyValue(COLOURS[side]).trim();
    return { a: of('a'), b: of('b') };
  }

  /** What the dash draws of the runs played. */
  private chartIt(played: readonly [K2Record, K2Record]): void {
    const { scene, setup, ids } = this;
    const colours = this.colours!;
    if (scene === 'launch') {
      const mu = SURFACE_MU[setup.surface];
      const of = (i: 0 | 1) => {
        const result = startOf(ids[i], played[i], setup.surface);
        return { name: carName(ids[i]), colour: colours[PAIR_SIDES[i]!], slip: slipHistory(played[i], tyreFor(recordOf(ids[i])).set, mu), first: result.slips, halfS: result.halfS };
      };
      this.slips.set({ cars: [of(0), of(1)], endS: this.endS });
      return;
    }
    const [angle, yaw] = [carChannel('understeer'), carChannel('yaw')];
    const end = sharedEndS(played);
    const samples = Math.round(end / played[0].sampleS) + 1;
    this.map.set({
      sampleS: played[0].sampleS, radiusM: setup.corner.radiusM, from: Math.round(GAS_S / played[0].sampleS), to: samples - 1,
      cars: PAIR_SIDES.map((side, i) => {
        const { record, place } = this.going![side];
        const at: PlanePose = { x: 0, y: 0, yaw: 0 };
        return { name: carName(ids[i]!), colour: colours[side], path: pathOf(record, place!, 0, 0), yaw: Float32Array.from({ length: record.samples }, (_, k) => place!.at({ x: 0, y: 0, yaw: record.data[k * K2_STRIDE + yaw]! }, at).yaw) };
      }) as never,
    });
    this.chart.set({
      sampleS: played[0].sampleS, samples, endName: t('с'), mark: { t: GAS_S, text: t('газ') },
      lines: played.map((record, i) => {
        const values = new Float64Array(samples).fill(Number.NaN);
        const before = record.data[Math.round(GAS_S / record.sampleS) * K2_STRIDE + angle]!;
        for (let k = 0; record.steady && k < Math.min(samples, record.samples); k++) {
          const v = (record.data[k * K2_STRIDE + angle]! - before) * DEG;
          if (Math.abs(v) > CHART_DEG) break;
          values[k] = v;
        }
        return { name: carName(ids[i]!), colour: colours[PAIR_SIDES[i]!], values, width: 2.5 };
      }),
    });
  }

  /** Takes away the roads and the trails of the last runs. */
  private clear(): void {
    if (this.going) {
      for (const side of PAIR_SIDES) {
        this.going[side].trails?.dispose();
        this.going[side].ground?.dispose();
      }
      this.going = null;
    }
    this.strip?.dispose();
    this.strip = null;
  }

  // ---- The replay ----

  /** The start is over when the first car is over the line; the turn, when either record is. */
  private get endS(): number {
    if (!this.runs) return 0;
    const played = playedRuns(this.ids, this.runs, this.setup.alike);
    if (this.scene === 'corner') return sharedEndS(played);
    return Math.min(...played.map((r) => r.to100MS ?? k2Duration(r)));
  }

  private get fromS(): number {
    return this.scene === 'launch' ? -LEAD_S : 0;
  }

  private start(play: boolean): void {
    this.clock = this.fromS;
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

  private sync(): void {
    const { runs, playing, clock } = this;
    const over = runs !== null && clock >= this.endS;
    const paused = runs !== null && !playing && clock > this.fromS && !over;
    this.el('dly-pause').setAttribute('aria-pressed', String(paused));
    this.action.setStatus(paused ? t('Пауза') : over ? t('Кінець запису') : !playing || this.scene === 'launch' ? '' : clock < GAS_S ? t('Рівно по колу') : t('Газ є, кермо стоїть'));
  }

  private lookFrom(top: boolean): void {
    this.top = top;
    this.ctx.stage.setCameraPreset(top ? 'top' : 'home', { durationS: this.present && this.going ? undefined : 0 });
    this.el('dly-top').setAttribute('aria-pressed', String(top));
  }

  frame(dt: number): void {
    const { model, going } = this;
    if (!this.present || !model) return;
    const { time, view } = this.ctx;
    if (!going) {
      model.update(this.frames);
      this.placeNames();
      return;
    }
    if (this.playing && dt > 0) {
      const was = this.clock;
      this.clock = Math.min(this.endS, was + dt * (time.mode === 'readable' ? READABLE[this.scene] : time.factor));
      if (this.clock >= this.endS) {
        this.playing = false;
        this.since = Number.POSITIVE_INFINITY;
      } else if (was < GAS_S && this.clock >= GAS_S) this.sync();
    }
    if (this.groundView !== view.mode) {
      this.groundView = view.mode;
      this.showRoads(view.mode);
    }
    for (const side of PAIR_SIDES) {
      const { pose, at, place, ground, trails, record, car } = going[side];
      pose.read(this.clock);
      pose.frame(this.frames[side]);
      pose.overlay(model.overlay(side));
      if (!place || !ground) continue;
      const middle = model.car(side).plan.midX - car.cg[0];
      place.at(pose.moment, at, middle);
      ground.place(at.x, at.y, at.yaw);
      trails!.upTo(this.clock / record.sampleS);
      model.place(side, 0, pose.body(), car.cg);
    }
    if (this.strip) {
      const [xa, xb] = [going.a.pose.moment.x, going.b.pose.moment.x];
      // Both are kept in the picture while they are near; then the one behind falls back out of it.
      const middle = Math.max(xa, xb) - Math.min(LEAD_ROOM_M, Math.abs(xa - xb) / 2);
      const nose = Math.max(this.noseOf('a'), this.noseOf('b'));
      this.strip.setDistance(middle);
      for (const side of PAIR_SIDES) model.place(side, going[side].pose.moment.x - middle + nose - this.noseOf(side), going[side].pose.body(), going[side].car.cg);
    }
    model.update(this.frames);
    this.placeNames();
    this.since += dt;
    time.clock(Math.max(0, this.clock));
    const due = this.since >= (this.playing ? FIGURES_EVERY : Number.POSITIVE_INFINITY);
    if (this.playing || due) this.drawCharts();
    if (!due || !this.runs) return;
    this.since = 0;
    this.writeMoment();
    this.sync();
  }

  private showRoads(mode: ViewMode): void {
    const { going, strip, model } = this;
    let calls = 0;
    if (strip) {
      strip.look.setView(mode);
      calls += drawCalls(strip.group);
    }
    for (const side of PAIR_SIDES) {
      const { ground } = going![side];
      if (!ground) continue;
      ground.setView(mode);
      calls += drawCalls(ground.group);
    }
    if (window.innerWidth <= PHONE) model!.setBeside(calls);
  }

  private drawCharts(): void {
    if (this.scene === 'launch') this.slips.draw(this.clock);
    else {
      this.map.draw(this.clock);
      this.chart.draw(this.clock);
    }
  }

  // ---- What the page says ----

  /** What stays through a replay: the setup, the verdict and the article. */
  private write(): void {
    const { setup, runs, scene, ids } = this;
    const { corner } = setup;
    setSegment(this.el('dly-surface'), setup.surface);
    const texts: Record<CornerNumber, string> = { radiusM: t('{r} м', { r: num(corner.radiusM) }), speedKmh: t('{v} км/год', { v: num(corner.speedKmh) }), pedal: t('{n} %', { n: pct(corner.pedal) }) };
    for (const key of CORNER_NUMBERS) {
      const input = this.el<HTMLInputElement>(`dly-${key}`);
      if (key === 'speedKmh') input.max = String(topSpeedKmh(corner.radiusM));
      if (Number(input.value) !== corner[key]) input.value = String(corner[key]);
      input.setAttribute('aria-valuetext', texts[key]);
      this.put(`dly-${key}-value`, texts[key]);
    }
    this.put('dly-turn-note', t('{g} g убік, найбільше на цьому колі {v} км/год.', { g: num(lateralG(corner), 2), v: num(topSpeedKmh(corner.radiusM)) }));
    const swap = tyreSwap(ids);
    this.el('dly-alike-row').hidden = !swap;
    if (swap) this.put('dly-alike-name', t('{car} на шинах іншого авто', { car: carName(ids[swap.side]) }));
    this.el<HTMLInputElement>('dly-alike').checked = setup.alike;
    this.el('dly-stock').hidden = this.isStock();
    this.put('dly-verdict', runs ? verdictLine(scene, ids, setup, runs) : t('Рахую обидва авто…'));
    if (!runs) this.put('dly-now', '');
    this.el('dly-about').innerHTML = aboutHtml(scene, ids, setup, runs);
    this.action.setLabel(scene === 'launch' ? t('Старт') : t('Поїхали'), false);
  }

  private isStock(): boolean {
    const { surface, corner, alike } = this.setup;
    return surface === MOTION_START.surface && !alike && (Object.keys(CORNER_STOCK) as CornerNumber[]).every((k) => corner[k] === (CORNER_STOCK as CornerSetup)[k]);
  }

  /** The figures of the moment shown. */
  private writeMoment(): void {
    const { going, scene, ids, clock } = this;
    PAIR_SIDES.forEach((side, i) => {
      const { pose, record } = going![side];
      const m = pose.moment;
      const all = m.fx[0]! + m.fx[1]! + m.fx[2]! + m.fx[3]!;
      const pulls = clock > 0 && all > PULLS_N;
      this.put(`dly-speed-${side}`, t('{v} км/год', { v: num(m.v * KMH) }));
      this.put(`dly-front-${side}`, pulls ? t('{n} %', { n: pct(Math.min(1, Math.max(0, (m.fx[0]! + m.fx[1]!) / all))) }) : '—');
      const maxNm = couplingOf(ids[i]!);
      this.put(`dly-clutch-${side}`, maxNm === null ? t('немає') : t('{n} %', { n: pct(m.couplingNm / maxNm) }));
      this.put(`dly-loads-${side}`, t('{f} і {r} кН', { f: num((m.fz[0]! + m.fz[1]!) / 1000, 1), r: num((m.fz[2]! + m.fz[3]!) / 1000, 1) }));
      if (scene === 'launch') this.put(`dly-way-${side}`, t('{m} м', { m: num(m.x, 1) }));
      else {
        this.put(`dly-offset-${side}`, t('{m} м', { m: signed(m.offset, 1) }));
        const before = record.data[Math.round(GAS_S / record.sampleS) * K2_STRIDE + carChannel('understeer')]!;
        this.put(`dly-change-${side}`, circleStart(record) !== 'steady' || clock <= GAS_S ? '—' : t('{n}°', { n: signed((m.understeer - before) * DEG, 1) }));
      }
    });
    const [a, b] = [going!.a.pose.moment, going!.b.pose.moment];
    const lead = Math.abs(a.x - b.x);
    this.put(
      'dly-now',
      scene === 'launch'
        ? clock <= 0
          ? ''
          : lead < LEVEL_M
            ? t('Зараз ідуть поруч.')
            : t('Зараз попереду {car}, на {m} м.', { car: carName(ids[a.x > b.x ? 0 : 1]), m: num(lead, 1) })
        : '',
    );
  }

  private showTitle(): void {
    this.figuresShown = this.wantsFigures();
    const { ids, scene } = this;
    const preset = presetOf(...ids);
    const title = t('Дві схеми поруч');
    this.ctx.title.set({
      title,
      sub: ids.map((id) => esc(`${carName(id)}, ${recordOf(id).years.replace('-', '–')}`)).join(' · '),
      modes: compareModes(scene, { ids, moves: true }),
      walk: pairWalk(preset, scene),
      actions: [
        ...DRIVELINE_PAIRS.filter((p) => hasK2Car(p.a) && hasK2Car(p.b)).map((p) => ({ key: `dly-${p.id}`, label: p.label(), pressed: p === preset, chips: t('Готові пари'), run: () => this.ctx.router.push(parseRoute(pairHref(p.a, p.b, scene))) })),
        ...(this.figuresShown ? [{ key: 'dly-figures-open', label: t('Показники'), run: () => this.toggleFigures() }] : []),
      ],
    });
    document.title = t('{title}. Анатомія авто', { title });
    this.underTitle = this.titleBottom();
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. */
  private wantsFigures(): boolean {
    return window.innerWidth > PHONE && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  /** The names over the roofs. */
  private placeNames(): void {
    const { camera, renderer } = this.ctx.stage;
    const box = this.el('dly-labels').getBoundingClientRect();
    const canvas = renderer.domElement.getBoundingClientRect();
    const [a, b] = PAIR_SIDES.map((side) => {
      const tag = this.el(`dly-tag-${side}`);
      const at = this.model!.group.localToWorld(this.model!.roof(side, this.spot)).project(camera);
      const seen = at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1;
      if (tag.hidden === seen) tag.hidden = !seen;
      return { tag, seen, x: canvas.left - box.left + ((at.x + 1) / 2) * canvas.width, y: canvas.top - box.top + ((1 - at.y) / 2) * canvas.height, w: seen ? tag.offsetWidth : 0 };
    });
    // Small cars stand nearer than their names are long: the names make way for each other.
    const over = a!.seen && b!.seen ? (a!.w + b!.w) / 2 + NAMES_APART_PX - Math.abs(b!.x - a!.x) : 0;
    const way = b!.x < a!.x ? -1 : 1;
    for (const [i, { tag, seen, x: at, y }] of [a!, b!].entries()) {
      if (!seen) continue;
      const under = Math.max(y, this.underTitle - box.top + tag.offsetHeight + NAMES_APART_PX);
      const x = at + (over > 0 ? (way * (i ? 1 : -1) * over) / 2 : 0);
      const to = `translate(${x.toFixed(1)}px, ${under.toFixed(1)}px) translate(-50%, -100%)`;
      if (tag.style.transform !== to) tag.style.transform = to;
    }
  }

  // ---- The steps ----

  private demonstration(): DemoEntry {
    const page = this;
    const steps = motionSteps(this.scene, this.ids);
    return {
      id: this.scene,
      title: this.scene === 'launch' ? t('Слизький старт: котра вісь зривається першою') : t('Газ у повороті: чи видно, котра вісь ведуча'),
      // Read when the card is drawn and again when the runs are here (follow).
      steps: steps.map((step) => ({
        get title(): string {
          return step.words(page.ids, page.setup, page.runs).title;
        },
        get text(): string {
          return step.words(page.ids, page.setup, page.runs).text;
        },
      })),
      run: (i) => {
        const opening = this.step === null;
        this.kept ??= this.setup;
        this.step = steps[i]!;
        if (this.setup.alike !== this.step.alike) this.change({ alike: this.step.alike }, 0);
        else if (this.runs) this.start(!this.reducedMotion);
        // Where the trails go is seen from above; the next step looks as it found the page.
        const top = this.step.id === 'trails';
        if (top !== this.stepTop) this.lookFrom((this.stepTop = top));
        if (opening || window.innerWidth <= PHONE) this.ctx.panels.relayout();
      },
      close: () => {
        const { kept } = this;
        const top = this.stepTop;
        this.step = null;
        this.kept = null;
        this.stepTop = false;
        if (!this.present) return;
        if (top) this.lookFrom(false);
        if (kept) this.change({ alike: kept.alike }, 0);
        this.ctx.panels.relayout();
      },
    };
  }

  /** The runs came while the steps' card was open: its words come with them. */
  private follow(): void {
    const { demos } = this.ctx;
    if (!this.step || demos.current?.id !== this.scene) return;
    demos.follow(demos.current.step);
    // The words are longer than the wait for them was: a phone's sheet leaves the cars less room.
    if (window.innerWidth <= PHONE) this.ctx.panels.relayout();
  }

  // ---- The page's elements and the shell's places ----

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) {
      el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!;
      this.found.set(id, el);
    }
    return el as T;
  }

  private put(id: string, text: string): void {
    if (this.shown.get(id) === text) return;
    this.shown.set(id, text);
    this.el(id).textContent = text;
  }

  private takePlaces(): void {
    this.present = true;
    const { keys, tools } = this.ctx;
    this.places.take(this.dashPx(window.innerWidth <= PHONE));
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    const holder = document.createElement('template');
    holder.innerHTML = toolsHtml();
    const box = holder.content.firstElementChild!;
    for (const check of box.querySelectorAll<HTMLInputElement>('[data-layers]')) {
      const name = check.dataset.layers as 'forces' | 'loads';
      check.checked = this.layers[name];
      check.addEventListener('change', () => {
        this.layers[name] = check.checked;
        this.showLayer(name);
      });
    }
    tools.add(box);
    this.places.onLeave(() => {
      box.remove();
      tools.explode(null);
    });
    keys.use(MOTION_KEY_CONTEXTS);
    this.places.openPanels();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(212, small);
    if (this.present) document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
  }
}
