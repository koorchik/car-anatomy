// The suspensions section (`#/suspensions/<page>/<car>`): the corner of a suspension page (macpherson, double-wishbone,
// multilink; stage P4) or of one of its real cars, in its scenes. The bump scene (stage P1d) is the section's own: it rolls
// the corner over an obstacle and plays the run back with its strip chart and numbers. Every other scene comes with its
// own code the first time it is opened (scene-chunks.ts, scene-parts.ts): the rough road and the shaker (stage P3) drive
// the page's corner along an ISO 8608 road and shake it on a stand, the springs and the active suspension (stage P14) load
// it, the travel scene (stages P1b and P4) holds the wheel on a rig at the travel a slider picks. The roll, pitch, lap,
// handling and steering scenes and a solid axle's rig put a model of their own on the stage with their own panels; a
// solid-axle page (live axle, de Dion; stage P6b) has no corner to drive, and the corner it keeps is only its comparison.
// The Setup panel (build order, A3) edits the corner's setup in the corner's scenes, and every change shows at once on the
// arrows, the lasers, the tyre and the numbers. There is no engine here, so the sound is suspended while the section is
// shown (the plan of the whole car, its amendments to the suspensions plan, item 9).
//
// Things the section borrows from the shared page (the tab's title, the panel's heading, the stage's orbit and fit)
// it gives back exactly on leaving; what it put into the shared places the shell hides itself (section-dom.ts).

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { SceneModel } from '../../scene/model-types.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { CornerModel, cornerFrame, cornerGeometryKey } from '../../scene/suspension/corner-model.ts';
import { SUSPENSION_REGISTERED } from '../../scene/suspension/parts.ts';
import { rigFrame, rigTravelRange } from '../../scene/suspension/rig-frame.ts';
import type { Stage } from '../../scene/stage.ts';
import { DEG_PER_RAD, Degrees, Metres } from '../../shared/units.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { narrowStage } from '../../shell/phone.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { KeyBinding, PanelSizes, Route, Section, SectionContext, TimeCapabilities, TimeMode, Viewport } from '../../shell/section.ts';
import {
  BUMP_DEFAULT, BUMP_PUNCH, clampScene, newBumpSample, resolveBumpCorner, runBump, sampleTrace, traceSeconds, type BumpRun,
  type BumpScene, type ObstacleId, type WheelId,
} from '../../suspension/bump.ts';
import { newCornerSample } from '../../suspension/kinematics.ts';
import { EventRoad } from '../../suspension/road.ts';
import { factorySetup, resolveCorner, type CornerSetup, type ResolvedCorner } from '../../suspension/setup.ts';
import { POSE_SIZE } from '../../suspension/solve.ts';
import type { CornerSpec } from '../../suspension/spec.ts';
import { withInnerToeShift } from '../../suspension/travel-curves.ts';
import type { ChassisDesign } from '../../suspension-designer/design.ts';
import { encodeChassis } from '../../suspension-designer/codec.ts';
import { carriedNote, designWithSetup, handNote, pageDesign } from '../../suspension-designer/from-setup.ts';
import { pageCorner } from '../../suspension-designer/page-cars.ts';
import { steeringCar } from '../../suspension-designer/steering-cars.ts';
import { designSweep, morphCorner, rollCentreBySweep } from '../../suspension-designer/pivot-morph.ts';
import { pageArticleHtml } from './article.ts';
import { bumpCaption, bumpRows } from './bump-text.ts';
import { SUSPENSION_KEY_CONTEXTS, sceneEventLabel, suspensionKeys } from './keys.ts';
import { dashHtml, obstacleSize, panelHtml, toolsHtml } from './markup.ts';
import { axleActions } from './axle.ts';
import { pageTitle, sceneModes, sceneTarget } from './page-title.ts';
import { PhoneNumbers } from './phone-numbers.ts';
import { sceneDashHeight, sceneExplodes, sceneHasNumbers, sceneHasTools, sceneTime } from './scene-regions.ts';
import { chunkOf, loadScene, sceneCode, type SceneChunkId } from './scene-chunks.ts';
import { isOwnScene, OWN_SCENES, placeScene, SCENE_DASHES, sceneMarkup, type OwnScene, type OwnSceneHost, type OwnSceneId, type OwnScenes } from './scene-parts.ts';
import { SceneStatus } from './scene-status.ts';
import { choiceOf, type PageChoice } from './pages.ts';
import type { RoadScene } from './road-scene.ts';
import { DEFAULT_SCENE, isRideScene, pageScenesOf, sceneOf, sceneOn, SCENES, type SceneId } from './scenes.ts';
import type { BeamScene } from './beam-scene.ts';
import type { TwistBeamModel } from '../../scene/suspension/twist-beam-model.ts';
import type { ShakerScene } from './shaker-scene.ts';
import type { SpringsScene } from './springs-scene.ts';
import type { ActiveScene } from './active-scene.ts';
import type { TravelScene } from './travel-scene.ts';
import { SetupPanel } from './setup-panel.ts';
import { ThirdSpringPanel } from './third-spring-panel.ts';
import { StripChart } from './strip-chart.ts';
// The host of the section's two pages, which load.ts takes with it.
export { SuspensionsHost } from './host.ts';
import './suspensions.css';
import './scene-regions.css';
import { isBodyCarId } from '../../data/ids.ts';
import type { QueryTo } from '../../shell/routes.ts';

/** The corner seen from the inboard side and a little from the front: the strut, the arm, the rack and the shaft. */
const HOME: readonly [number, number, number] = [-0.72, 0.42, 0.8];
/** A twist beam from behind, above and to its left: the arms reach forward to their bushes beyond the beam. */
const BEAM_HOME: readonly [number, number, number] = [-0.7, 0.5, -0.9];
/** A whole axle is three times a corner's width: on a phone the camera stands farther back to keep both wheels. */
const BEAM_FRAME = { wide: 1, small: 1.45 };
/** The class on <body> that the section's styles live under (suspensions plan, what the section needs of the shell). */
const BODY_CLASS = 'section-suspensions';
/** The shell's class for a closed right panel, which its layout keeps on <body> whatever the section. */
const PANEL_CLOSED = 'panel-closed';
/** The slow-down's factor the page opens at (step 1), one of SLOWDOWN (scene-regions.ts). */
const OPENING_FACTOR = 0.1;
/** Simulated seconds the wheel rolls on after a run before the next one starts over. */
const HOLD_S = 0.6;
/** The class on <body> of a solid-axle page: its scene switch offers the rig and the roll scene only. */
const SOLID_PAGE_CLASS = 'susp-solid-page';
/** The class on <body> of a page whose car has no steering scene (steering-cars.ts): the switch leaves it out. */
const NO_STEERING_CLASS = 'susp-no-steering';
/** Real seconds between two writes of the clock. */
const CLOCK_EVERY_S = 0.1;
/** Frames the frame-time figure averages over (window.__suspension.section.frameStats). */
const FRAME_WINDOW = 240;

declare global {
  interface Window {
    /** For checks in the browser console, like window.__engine. */
    __suspension?: { stage: Stage; section: SuspensionSection };
  }
}

/** A number with its sign, in the visitor's locale. */
const signed = (value: number, digits: number): string => {
  const rounded = Number(value.toFixed(digits));
  const text = Math.abs(rounded).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return rounded > 0 ? `+${text}` : rounded < 0 ? `−${text}` : text;
};

const plain = (value: number, digits: number): string => value.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

export class SuspensionSection implements Section {
  readonly id = 'suspensions' as const;
  readonly solidLabel = t('Підвіска');
  private ctx!: SectionContext;
  private corner!: CornerSpec;
  /** The page and car shown, and the corner they give before the tie-rod pad moves it. */
  private choice!: PageChoice;
  private pageCorner!: CornerSpec;
  /** The travel scene's state: the inner tie-rod joint's height shift (m), the rack (m), the links taken away. */
  private tieDzM = 0;
  private rack = 0;
  private removed: string[] = [];
  private travelScene: TravelScene | null = null;
  /** A pivot page's design and the angle its axis slider holds (pivot-morph.ts); null on any other corner. */
  private sweep: { design: ChassisDesign; deg: number } | null = null;
  /** The scenes with a model of their own whose code is here (scene-chunks.ts). */
  private readonly own: Partial<OwnScenes> = {};
  /** A twist-beam page's travel scene (stage P6a): the beam on the stage in place of the corner. */
  private beamScene: BeamScene | null = null;
  /** Whether the page's car has a steering scene (steering-cars.ts). */
  private steers = false;
  /** Which model the stage holds while a scene is shown. */
  private onStage: 'corner' | 'beam' | OwnSceneId | null = null;
  /** Whether a scene is shown: not between the section's enter and the coming of its first scene's code. */
  private on = false;
  /** The chunks whose markup is in the page, and the one the address waits for. */
  private readonly placed = new Set<SceneChunkId>();
  private wanted: SceneChunkId | null = null;
  /** Whether the shell last laid the page out for a phone. */
  private small = false;
  /** Space, named after the scene shown in the help and the hint (sceneEventLabel). */
  private eventKey: KeyBinding | null = null;
  /** The geometry of the model on the stage, and the choice it was made for. */
  private modelKey = '';
  private modelPage: PageChoice | null = null;
  private readonly wobble = new Float64Array(6);
  /** The pose and the angles of the readout on a steered wheel. */
  private readonly rackPose = new Float64Array(POSE_SIZE);
  private readonly rackSample = newCornerSample();
  private clock = 0;
  private resolved!: ResolvedCorner;
  private model!: CornerModel;
  private setupPanel!: SetupPanel;
  private thirdSpring!: ThirdSpringPanel;
  private strip!: StripChart;
  /** The rough road and the shaker (stage P3): each resolves its own corner on the wheel the shared mass control picks. */
  private road: RoadScene | null = null;
  private shaker: ShakerScene | null = null;
  /** The springs on a loaded rig and the active suspension (stage P14): both on the page's own corner. */
  private springs: SpringsScene | null = null;
  private active: ActiveScene | null = null;
  /** The active suspension's run whose road the model shows. */
  private activeRoadShown: ActiveScene['road'] = null;
  private readonly frameData = cornerFrame();
  private readonly sample = newBumpSample();
  private scene: SceneId = DEFAULT_SCENE;
  private bump: BumpScene = { ...BUMP_DEFAULT };
  private run!: BumpRun;
  /** Playback time of the run, simulated seconds; past its end the wheel rolls on for HOLD_S, then it starts over. */
  private tau = 0;
  private paused = false;
  /** With reduced motion the rough road and the active suspension stand at their start until the visitor plays them. */
  private waiting = false;
  /** The setup or the bump scene changed: resolved and run again on the next frame, so a dragged slider costs one run a frame. */
  private dirty = false;
  /** Wheel travel the rig holds, m. */
  private travel = 0;
  private shown = false;
  /** The page has opened its first bump scene in the slow-down ×0.1 (step 1); later the visitor's choice stands. */
  private openedSlow = false;
  /** The time the bump scene ran in when the visitor went to a scene that offers only true time, to come back to. */
  private bumpTime: { mode: TimeMode; factor: number } | null = null;
  /** What the section changed on the shared page while shown, each giving it back. */
  private borrowed: Array<() => void> = [];
  /** The freeze the camera has gone home for (TimeControl.frozen). */
  private homedFor: FreezeOptions | null = null;
  private clockShown = Number.NaN;
  /** How far the shell's 'Take apart' has taken the corner or the beam apart (0 assembled). */
  private explodeX = 0;
  /** The scenes' switches in the ToolRow, hidden where the scene shown has none. */
  private toolsBox!: HTMLElement;
  /** The scenes' lines of state as status cards, and their numbers in 'Performance' on a phone. */
  private sceneStatus!: SceneStatus;
  private numbers!: PhoneNumbers;
  /** The rough road's run whose road the model shows. */
  private roadShown: RoadScene['road'] = null;
  /** Real seconds since the clock was last written. */
  private clockAge = Infinity;
  private readonly frameMs = new Float64Array(FRAME_WINDOW);
  private frames = 0;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    // The corner's and the axle's cards in one dictionary: both name the rack.
    registerParts(SUSPENSION_REGISTERED);
    this.choice = choiceOf([]);
    this.pageCorner = pageCorner(this.choice.page, null);
    this.corner = this.pageCorner;
    const factory = factorySetup(this.corner);
    this.resolved = resolveBumpCorner(this.corner, factory, this.bump.wheel);
    this.model = new CornerModel(this.resolved);
    this.modelKey = cornerGeometryKey(this.resolved);
    this.modelPage = this.choice;
    const range = rigTravelRange(this.resolved);
    const { slots } = ctx;
    ctx.tools.add(toolsHtml(Math.round(range.min * 1000), Math.round(range.max * 1000)));
    this.toolsBox = this.$('susp-tools');
    // Shown again with the section's first scene: until then the designer's page, or another section, has the row.
    this.toolsBox.hidden = true;
    slots.panel.add(panelHtml());
    slots.afterDash.add(dashHtml());
    const numbersBox = document.createElement('div');
    numbersBox.className = 'panel-scroll susp-results';
    slots.results.add(numbersBox);
    this.numbers = new PhoneNumbers(numbersBox);
    this.numbers.add(this.$('susp-dash'));
    this.sceneStatus = new SceneStatus(ctx.status, (id) => this.$(id));
    this.strip = new StripChart(this.$<HTMLCanvasElement>('susp-strip'));
    this.setupPanel = new SetupPanel(this.$('susp-panel'), factory, () => (this.dirty = true));
    this.thirdSpring = new ThirdSpringPanel(this.$('susp-panel'));
    this.thirdSpring.setCorner(this.pageCorner);
    this.listen();
    const keyBindings = suspensionKeys({
      event: () => {
        if (isOwnScene(this.scene)) return this.ownEvent(this.scene);
        if (this.scene === 'road') {
          this.playRide(this.road!);
          return true;
        }
        if (this.scene === 'active') {
          this.playRide(this.active!);
          return true;
        }
        if (this.scene !== 'bump') return false;
        this.restart();
        return true;
      },
    });
    this.eventKey = keyBindings.find((b) => b.codes.includes('Space')) ?? null;
    ctx.keys.bind(SUSPENSION_KEY_CONTEXTS[0], keyBindings);
    this.apply();
    this.readout();
    window.__suspension = { stage: ctx.stage, section: this };
  }

  // ---- The scenes' code

  /** Whether a chunk's code is here; the first time it is, its markup and its scenes take their places in the page. */
  private ready(id: SceneChunkId): boolean {
    if (this.placed.has(id)) return true;
    const code = sceneCode(id);
    if (!code) return false;
    this.placed.add(id);
    placeScene(this.ctx.slots.root, id, sceneMarkup(id, code));
    for (const dash of SCENE_DASHES) if (dash.chunk === id) this.numbers.add(this.$(dash.id));
    this.build(id);
    return true;
  }

  private build(id: SceneChunkId): void {
    const { root } = this.ctx.slots;
    const $ = <T extends HTMLElement>(of: string): T => this.$<T>(of);
    switch (id) {
      case 'travel': {
        const { TravelScene: Travel, LOWER_M } = sceneCode(id)!;
        this.travelScene = new Travel($, {
          lower: (on) => this.setupPanel.edit({ rideHeightM: Metres(on ? -LOWER_M : 0) }),
          tie: (dz) => {
            this.tieDzM = dz;
            this.dirty = true;
          },
          rack: (m) => {
            this.rack = m;
            this.readout();
          },
          links: (removed) => this.setLinks(removed),
          sweep: (deg) => this.setSweep(deg),
        });
        this.travelScene.setCorner(this.choice, this.resolved, null, this.tieDzM, this.removed);
        this.writeSweep();
        return;
      }
      case 'ride': {
        const { RoadScene: Road, ShakerScene: Shaker } = sceneCode(id)!;
        const road = (this.road = new Road(root, this.pageCorner, () => (this.dirty = true)));
        this.shaker = new Shaker(root, this.pageCorner, road.scene.unsprungKg, () => (this.dirty = true));
        setSegment(this.$('susp-ride-mass'), String(road.scene.unsprungKg));
        onSegment(this.$('susp-ride-mass'), (v) => this.setRideMass(Number(v)));
        this.$('susp-road-again').addEventListener('click', () => this.playRide(road));
        return;
      }
      case 'stands': {
        const { SpringsScene: Springs, ActiveScene: Active } = sceneCode(id)!;
        // Their own controls redraw them: the corner is resolved again only for the setup.
        this.springs = new Springs(root, () => {});
        const active = (this.active = new Active(root, () => {}));
        this.$('susp-active-again').addEventListener('click', () => this.playRide(active));
        return;
      }
      case 'beam':
        this.beamScene = new (sceneCode(id)!.BeamScene)($, {
          showModel: (model, keep) => this.showBeamModel(model, keep),
          openDesigner: (design) => this.handToDesigner(design),
        });
        return;
      case 'steering':
        registerParts(sceneCode(id)!.STEERING_PARTS);
        this.buildOwn(id);
        return;
      case 'axle':
      case 'roll':
      case 'pitch':
      case 'lap':
      case 'handling':
        this.buildOwn(id);
    }
  }

  private buildOwn<Id extends OwnSceneId>(id: Id): void {
    const time = this.ctx.time;
    const host: OwnSceneHost = {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => {
        if (!this.shown || this.onStage !== id) return;
        const { home, frameScale = 1 } = OWN_SCENES[id].camera(this.own[id]!, { narrow: narrowStage(), beamFrame: this.isBeam ? this.beamFrame : 1 });
        this.ctx.stage.setModel(model, { home, keepCamera: keep, keepScale: keep, frameScale });
        model.setView(this.ctx.view.mode);
      },
      camera: (view) => {
        if (this.shown && this.onStage === id) this.ctx.stage.setCameraPreset(view === 'top' ? 'top' : 'home');
      },
      timeFactor: () => (time.mode === 'slowdown' ? time.factor : 1),
      frozen: () => !!time.frozen,
      calm: () => time.calm,
      clock: (seconds) => time.clock(seconds),
      slowDown: (factor) => time.open('slowdown', factor),
      href: (target) => this.ctx.router.href(target),
      // Other tyres are the lap's own keys in its scene link too: the title is drawn again from the new address.
      record: (query) => {
        this.ctx.router.replace({ query: { ...sceneTarget(this.choice, id).query, ...query } });
        if (this.shown) this.writeHeading();
      },
      openDesigner: (design) => this.handToDesigner(design),
    };
    this.own[id] = OWN_SCENES[id].make(sceneCode(id)!, <T extends HTMLElement>(of: string): T => this.$<T>(of), host);
  }

  /** Space in a scene with a model of its own; false where it has no event. */
  private ownEvent<Id extends OwnSceneId>(id: Id): boolean {
    const scene = this.own[id];
    if (!scene || !OWN_SCENES[id].event) return false;
    OWN_SCENES[id].event(scene);
    return true;
  }

  private get ownScenes(): OwnScene[] {
    return Object.values(this.own);
  }

  /**
   * The address asks for a scene whose code is not here: the scene shown stays until it comes, and the shell says what
   * is on the way and, if it does not come, offers to ask again.
   */
  private wait(chunk: SceneChunkId, choice: PageChoice): void {
    const code = loadScene(chunk);
    if (this.on && choice.page === this.choice.page && choice.car === this.choice.car) this.ctx.loading.part(code, this.again);
    else this.ctx.loading.page(code);
    this.wanted = chunk;
    code.then(
      () => {
        if (this.shown && this.wanted === chunk) this.again();
      },
      // The shell has said so (ctx.loading).
      () => undefined,
    );
  }

  private readonly again = (): void => this.enter(this.ctx.router.current, null);

  private handToDesigner(design: ChassisDesign): void {
    handNote('');
    this.ctx.router.push({ section: 'suspensions', page: 'designer', path: [encodeChassis(design)], query: {} });
  }

  /** Shows a page or one of its cars: its corner at the factory setup, its name, its cars and its article. */
  private setChoice(choice: PageChoice): void {
    const same = this.choice && choice.page === this.choice.page && choice.car === this.choice.car;
    this.choice = choice;
    this.$('susp-article').innerHTML = pageArticleHtml(choice);
    this.steers = steeringCar(choice.page, choice.car) !== null;
    for (const scene of this.ownScenes) scene.setChoice?.(choice);
    document.body.classList.toggle(SOLID_PAGE_CLASS, !!choice.page.solid && this.shown);
    document.body.classList.toggle(NO_STEERING_CLASS, !this.steers && this.shown);
    if (choice.page.beam) this.beamScene?.setChoice(choice);
    // A twist-beam or solid-axle page has its own scenes (scenes.ts): the TitleBlock lists them.
    this.writeHeading();
    if (same) return;
    this.pageCorner = pageCorner(choice.page, choice.car);
    const design = choice.car?.design ?? choice.page.base.design?.() ?? null;
    const own = design ? designSweep(design, choice.car?.link.end ?? choice.page.base.end) : null;
    this.sweep = design && own !== null ? { design, deg: own } : null;
    this.writeSweep();
    const spec = this.pageCorner.axle;
    this.setupPanel.setFactory(factorySetup(this.pageCorner));
    this.setupPanel.setWheel({ type: this.pageCorner.tyre, size: this.pageCorner.tyreSize, car: isBodyCarId(choice.car?.link.car) ? choice.car.link.car : null, axle: this.end === 'F' ? 0 : 1 });
    this.setupPanel.setAdjusters({ camber: !!spec.linkage.strut, toe: spec.linkage.rods.some((r) => r.steer) });
    this.tieDzM = 0;
    this.rack = 0;
    // The rough road and the shaker resolve the page's corner on their own wheel.
    this.road?.setCorner(this.pageCorner);
    this.shaker?.setCorner(this.pageCorner);
    this.thirdSpring.setCorner(this.pageCorner);
    // Another corner has all its links: the model too, when it is kept for the same geometry.
    if (this.removed.length) this.setLinks([]);
    this.travelScene?.newCorner();
    this.travel = 0;
    this.apply();
  }

  /** Whether the page shown is a twist beam's (its travel scene drives the beam, not a corner). */
  private get isBeam(): boolean {
    // The shell may ask for the time before the first page is chosen.
    return !!this.choice?.page.beam;
  }

  /** The end of the axle the page shows. */
  private get end(): 'F' | 'R' {
    return this.choice.car?.link.end ?? this.choice.page.base.end;
  }

  /** Turns a pivot page's axis to `deg` (the travel scene's slider): the corner of that angle, at its factory setup. */
  private setSweep(deg: number): void {
    if (!this.sweep || deg === this.sweep.deg) return;
    this.sweep.deg = deg;
    this.pageCorner = morphCorner(this.sweep.design, this.end, Degrees(deg));
    this.setupPanel.setFactory(factorySetup(this.pageCorner));
    this.road?.setCorner(this.pageCorner);
    this.shaker?.setCorner(this.pageCorner);
    this.writeSweep();
    this.dirty = true;
  }

  private writeSweep(): void {
    if (!this.sweep) {
      this.travelScene?.setSweep(null);
      return;
    }
    const [row] = rollCentreBySweep(this.sweep.design, this.end, [Degrees(this.sweep.deg)]);
    this.travelScene?.setSweep(this.sweep.deg, row!.rcMm, row!.pivotMm);
  }

  /** Takes links away from the travel scene's corner, or puts them back with an empty list. */
  private setLinks(removed: readonly string[]): void {
    this.removed = [...removed];
    this.model.setLinksRemoved(this.removed);
    // The force arrows stand for a linkage that holds: with links gone they would show forces nothing carries.
    this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked });
    this.$<HTMLInputElement>('susp-forces').disabled = this.removed.length > 0;
    if (!this.removed.length) this.model.setWobble(null);
    this.travelScene?.setCorner(this.choice, this.resolved, null, this.tieDzM, this.removed);
  }

  /** Moves the wheel to `mm` of travel, as the slider does. */
  setTravel(mm: number): void {
    if (this.isBeam) {
      this.beamScene!.setTravel(mm);
      this.syncTravelSlider();
      return;
    }
    const range = rigTravelRange(this.resolved);
    this.travel = Math.min(range.max, Math.max(range.min, mm / 1000));
    const slider = this.$<HTMLInputElement>('susp-travel');
    if (Number(slider.value) !== mm) slider.value = String(mm);
    this.readout();
  }

  /** The travel slider's range, value and label for what the stage holds: the beam's or the corner's. */
  private syncTravelSlider(): void {
    const beam = this.isBeam ? this.beamScene : null;
    // The beam's own scene comes with its first show: the slider is out of sight until then.
    if (this.isBeam && !beam) return;
    const slider = this.$<HTMLInputElement>('susp-travel');
    const corner = rigTravelRange(this.resolved);
    const range = beam ? beam.rangeMm : { min: Math.round(corner.min * 1000), max: Math.round(corner.max * 1000) };
    slider.min = String(range.min);
    slider.max = String(range.max);
    const mm = beam ? beam.travelMm : Math.round(this.travel * 1000);
    if (Number(slider.value) !== mm) slider.value = String(mm);
    if (beam) this.$('susp-travel-value').textContent = t('{value} мм', { value: signed(mm, 0) });
  }

  /** The scenes whose code is here, for checks in the browser. */
  get scenes(): Readonly<Partial<OwnScenes>> & { travel: TravelScene | null; beam: BeamScene | null; road: RoadScene | null; shaker: ShakerScene | null; springs: SpringsScene | null; active: ActiveScene | null } {
    const { travelScene: travel, beamScene: beam, road, shaker, springs, active } = this;
    return { ...this.own, travel, beam, road, shaker, springs, active };
  }

  /** The run shown now and where its playback is: for checks in the browser. */
  get state(): { scene: SceneId; tau: number; paused: boolean; run: BumpRun; resolved: ResolvedCorner; setup: CornerSetup } {
    return { scene: this.scene, tau: this.tau, paused: this.paused, run: this.run, resolved: this.resolved, setup: this.setupPanel.current };
  }

  /** The section's own frame time over the last frames, ms (not the drawing: the stage's render is the shell's). */
  frameStats(): { mean: number; max: number; frames: number } {
    const n = Math.min(this.frames, FRAME_WINDOW);
    let sum = 0;
    let max = 0;
    for (let i = 0; i < n; i++) {
      sum += this.frameMs[i]!;
      max = Math.max(max, this.frameMs[i]!);
    }
    return { mean: n ? sum / n : 0, max, frames: n };
  }

  /** Sets the setup as the panel would, for checks in the browser. */
  setSetup(patch: Partial<CornerSetup>): void {
    this.setupPanel.edit(patch);
  }

  private $<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.ctx.slots.root.querySelector<T>(`#${id}`)!;
  }

  /** The page's car with the visitor's setup of the corner shown, in the designer (build order, A3). */
  private openDesigner(): void {
    const { page, car } = this.choice;
    const end = car ? car.link.end : page.base.end;
    const carried = designWithSetup(pageDesign(page, car), end, this.setupPanel.current, factorySetup(this.pageCorner));
    handNote(carriedNote(carried.dropped));
    this.ctx.router.push({ section: 'suspensions', page: 'designer', path: [encodeChassis(carried.design)], query: {} });
  }

  private listen(): void {
    const { view } = this.ctx;
    this.$('susp-setup-designer').addEventListener('click', (event) => {
      event.preventDefault();
      this.openDesigner();
    });
    this.$<HTMLInputElement>('susp-travel').addEventListener('input', (event) => this.setTravel(Number((event.target as HTMLInputElement).value)));
    const overlays = (): void => this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked, laser: this.$<HTMLInputElement>('susp-laser').checked });
    this.$('susp-forces').addEventListener('change', overlays);
    this.$('susp-laser').addEventListener('change', overlays);
    onSegment(this.$('susp-obstacle'), (v) => this.editBump({ obstacle: v as ObstacleId }));
    onSegment(this.$('susp-wheel'), (v) => this.editBump({ wheel: v as WheelId }));
    this.$<HTMLInputElement>('susp-speed').addEventListener('input', (event) => this.editBump({ speedKmh: Number((event.target as HTMLInputElement).value) }));
    this.$('susp-punch').addEventListener('click', () => {
      this.editBump({ obstacle: BUMP_PUNCH.obstacle, speedKmh: BUMP_PUNCH.speedKmh });
      this.restart();
    });
    this.$('susp-go').addEventListener('click', () => this.restart());
    this.$('susp-pause').addEventListener('click', () => this.setPaused(!this.paused));
    // The view is the shell's and outlives this section: another section's choice is not drawn here until it is back.
    view.onChange((mode) => {
      if (!this.shown) return;
      this.stagedModel()?.setView(mode);
    });
  }

  /** The wheel's mass of the rough road and the shaker (their step 4). */
  setRideMass(kg: number): void {
    const { road, shaker } = this;
    if (!road || !shaker) return;
    road.edit({ unsprungKg: kg });
    shaker.setUnsprung(road.scene.unsprungKg);
    setSegment(this.$('susp-ride-mass'), String(road.scene.unsprungKg));
    this.dirty = true;
  }

  private editBump(patch: Partial<BumpScene>): void {
    this.bump = clampScene({ ...this.bump, ...patch });
    this.dirty = true;
  }

  /** Drives over the obstacle again from rest. */
  private restart(): void {
    this.tau = 0;
    this.clockAge = Infinity;
    this.setPaused(false);
  }

  /** Plays the rough road's or the active suspension's run from its start. */
  private playRide(scene: { restart(): void }): void {
    scene.restart();
    this.waiting = false;
  }

  private setPaused(on: boolean): void {
    this.paused = on;
    this.clockAge = Infinity;
    const button = this.$('susp-pause');
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? t('Продовжити') : t('Пауза');
  }

  /**
   * Resolves the corner for the setup and the wheels, runs it over the obstacle, and puts both everywhere they show:
   * the model, the road, the strip chart, the numbers and the panel. Playback keeps its time, so a change shows on the
   * same moment of the run.
   */
  private apply(): void {
    this.dirty = false;
    // The rig and the steering drive axles of their own: the comparison corner waits, unrun.
    if (this.scene === 'axle' || this.scene === 'steering') return;
    if (isRideScene(this.scene)) {
      this.applyRide(this.scene);
      return;
    }
    if (this.scene === 'springs' || this.scene === 'active') {
      this.applyStand(this.scene);
      return;
    }
    let resolved: ResolvedCorner;
    let untouched: ResolvedCorner | null = null;
    const corner = this.tieDzM === 0 ? this.pageCorner : { ...this.pageCorner, axle: withInnerToeShift(this.pageCorner.axle, this.tieDzM) };
    try {
      resolved = resolveBumpCorner(corner, this.setupPanel.current, this.bump.wheel);
      // The toe curve as it was before the pad moved the joint, for the chart.
      if (this.tieDzM !== 0) untouched = resolveBumpCorner(this.pageCorner, this.setupPanel.current, this.bump.wheel);
    } catch {
      // A setup the linkage cannot reach (the core says so) leaves the corner as it was.
      this.setupPanel.show(this.resolved);
      return;
    }
    this.corner = corner;
    this.resolved = resolved;
    if (cornerGeometryKey(resolved) === this.modelKey) this.model.setCorner(resolved);
    else this.newModel(resolved);
    const run = runBump(resolved, this.bump);
    this.run = run;
    if (this.scene === 'bump') this.model.setRoad(new EventRoad(run.trace.events));
    this.strip.setRun(run);
    this.setupPanel.show(resolved);
    this.writeBump();
    this.travelScene?.setCorner(this.choice, resolved, untouched?.axle ?? null, this.tieDzM, this.removed);
    if (this.scene === 'travel' && !this.isBeam) this.setTravel(Math.round(this.travel * 1000));
  }

  /** A corner of another geometry: a new model in place of the old one, with the view, overlays and links of the page. */
  private newModel(resolved: ResolvedCorner): void {
    const old = this.model;
    this.model = new CornerModel(resolved);
    this.modelKey = cornerGeometryKey(resolved);
    if (!this.isBeam) {
      const range = rigTravelRange(resolved);
      const slider = this.$<HTMLInputElement>('susp-travel');
      slider.min = String(Math.round(range.min * 1000));
      slider.max = String(Math.round(range.max * 1000));
    }
    if (this.shown && this.onStage === 'corner') {
      // The same page with its tie rod moved keeps the camera; another page is framed afresh.
      const samePage = this.modelPage === this.choice;
      this.ctx.stage.setModel(this.model, { home: HOME, keepCamera: samePage, keepScale: samePage });
      this.modelPage = this.choice;
      this.model.setView(this.ctx.view.mode);
    } else old.dispose();
    this.model.setExplode(this.explodeX);
    this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked, laser: this.$<HTMLInputElement>('susp-laser').checked });
    this.model.setLinksRemoved(this.removed);
    if (this.scene === 'bump') this.model.setRoad(new EventRoad(this.run?.trace.events ?? []));
    // The rough road's run goes onto the new model on the next frame.
    this.roadShown = null;
  }

  /** The rough road or the shaker resolves the corner on its own wheel; the model and the panel show that corner. */
  private applyRide(scene: 'road' | 'shaker'): void {
    const ride = scene === 'road' ? this.road! : this.shaker!;
    const setup = this.setupPanel.current;
    // Only the scene shown resolves now; each compares the setup with its own last one, so coming back costs nothing.
    const resolved = ride.apply(setup);
    if (!resolved) {
      this.setupPanel.show(this.resolved);
      return;
    }
    this.resolved = resolved;
    if (cornerGeometryKey(resolved) === this.modelKey) this.model.setCorner(resolved);
    else this.newModel(resolved);
    this.setupPanel.show(resolved);
  }

  /** The springs and the active suspension take the page's corner at the setup as it is; the model shows it. */
  private applyStand(scene: 'springs' | 'active'): void {
    let resolved: ResolvedCorner;
    try {
      resolved = resolveCorner(this.pageCorner, this.setupPanel.current);
    } catch {
      this.setupPanel.show(this.resolved);
      return;
    }
    this.resolved = resolved;
    if (cornerGeometryKey(resolved) === this.modelKey) this.model.setCorner(resolved);
    else this.newModel(resolved);
    this.setupPanel.show(resolved);
    if (scene === 'springs') this.springs!.setCorner(resolved);
    else this.active!.setCorner(resolved);
  }

  /** The scene's controls, the line in the dash, the numbers and the caption for the current run. */
  private writeBump(): void {
    const { scene, stats } = this.run;
    setSegment(this.$('susp-obstacle'), scene.obstacle === 'kerb-hard' ? '' : scene.obstacle);
    setSegment(this.$('susp-wheel'), scene.wheel);
    const speed = this.$<HTMLInputElement>('susp-speed');
    if (document.activeElement !== speed) speed.value = String(scene.speedKmh);
    const kmh = t('{value} км/год', { value: plain(scene.speedKmh, 0) });
    this.$('susp-speed-value').textContent = kmh;
    this.$('susp-what').textContent = `${obstacleSize(scene.obstacle)}, ${kmh}`;
    this.$('susp-numbers').innerHTML = bumpRows(stats)
      .map((r) => `<div class="susp-number${r.alarm ? ' alarm' : ''}" data-row="${r.id}"><dt>${r.label}</dt><dd>${r.value}</dd></div>`)
      .join('');
    this.$('susp-caption').textContent = bumpCaption(stats);
    // Events, not numbers, for a screen reader (suspensions plan, the interface).
    const events = [stats.airS > 0 ? t('Колесо відривається від дороги.') : '', stats.stopHit ? t('Удар у відбійник.') : ''].join(' ').trim();
    const live = this.$('susp-live');
    if (live.textContent !== events) live.textContent = events;
  }

  enter(route: Route, _from: Route | null): void {
    const choice = choiceOf(route.path, route.query);
    const asked = sceneOf(route.query);
    const scene = sceneOn(asked, pageScenesOf(choice.page), steeringCar(choice.page, choice.car) !== null);
    // A scene this page does not have (a corner scene on a twist-beam or solid-axle page) leaves the address for the
    // page's own.
    const fix = scene !== asked && 's' in route.query;
    if (!this.shown) this.takePlaces();
    const chunk = chunkOf(scene, !!choice.page.beam);
    if (chunk && !this.ready(chunk)) {
      this.wait(chunk, choice);
      return;
    }
    this.wanted = null;
    this.setChoice(choice);
    // The lap scene takes the page's car when it is one of the oil page's, and a link's tyres and place on the lap.
    const { lap } = this.own;
    if (scene === 'lap' && lap) {
      lap.open(this.choice.car?.link.car ?? null, route.query);
      // The tyres the scene kept from before stay in the address, whatever link brought the visitor here.
      this.ctx.router.amend('suspensions', lap.addressKeys());
    }
    this.setScene(scene, fix);
  }

  /** Takes the shared places of the shell, before any scene is shown. */
  private takePlaces(): void {
    this.shown = true;
    this.on = false;
    const { stage, slots, audio, keys } = this.ctx;
    audio.suspend();
    // The dash of the scene shown last waits with it: the address may ask for one whose code is still on its way.
    for (const id of ['susp-dash', ...SCENE_DASHES.map((d) => d.id)]) this.$(id).hidden = true;
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    const attribute = (el: Element | null, name: string, value: string): (() => void) | null =>
      el && this.borrow(() => el.getAttribute(name), (v) => (v === null ? el.removeAttribute(name) : el.setAttribute(name, v)), value);
    this.borrowed = [
      this.borrow(() => canvas.getAttribute('aria-label'), (v) => (v === null ? canvas.removeAttribute('aria-label') : canvas.setAttribute('aria-label', v)), t('Тривимірна модель підвіски. Перетягуй, щоб обертати, коліщатком наближай.')),
      // The left panel holds the scenes' numbers on a phone only (layout): hidden until then.
      this.borrow(() => results.hidden, (v) => (results.hidden = v), true),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), 0.68),
      // A corner is studied, not shown off: it stands still unless the visitor turns it.
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
    ];
    // The skeleton's scale bar speaks of engines.
    for (const giveBack of [
      attribute(slots.root.querySelector('.scale-bar'), 'title', t('Справжня довжина цього відрізка')),
    ]) {
      if (giveBack) this.borrowed.push(giveBack);
    }
    // The body's classes are another section's modes (the engine designer's, the dyno's) but for the shell's own.
    const body = document.body;
    const own = [BODY_CLASS, ...[PANEL_CLOSED].filter((c) => body.classList.contains(c))].join(' ');
    this.borrowed.push(this.borrow(() => body.className, (v) => (body.className = v), own));
    // The shared first-visit hint stands above the tools row by --tools-h, which the engine pages measure for theirs.
    const rootStyle = document.documentElement.style;
    this.borrowed.push(this.borrow(() => rootStyle.getPropertyValue('--tools-h'), (v) => (v ? rootStyle.setProperty('--tools-h', v) : rootStyle.removeProperty('--tools-h')), ''));
    slots.partCard.hidden = true;
    keys.use(SUSPENSION_KEY_CONTEXTS);
    // The right panel in the shared frame: 'About the suspension' and 'Setup' (panels.ts), and on a phone 'Performance'
    // with the scene's numbers.
    this.ctx.panels.frame({ kind: 'catalogue', settings: true, left: 'phone' });
  }

  /** Shows a scene: its controls, its dash and its choice of time; `record` writes it into the address. */
  private setScene(scene: SceneId, record = true): void {
    const beam = this.isBeam;
    const want = isOwnScene(scene) ? scene : scene === 'travel' && beam ? 'beam' : 'corner';
    const changed = !this.on || scene !== this.scene || want !== this.onStage;
    const time = this.ctx.time;
    if (this.on && this.scene === 'bump' && scene !== 'bump') this.bumpTime = { mode: time.mode, factor: time.factor };
    this.scene = scene;
    this.on = true;
    const body = document.body;
    for (const id of SCENES) body.classList.toggle(`susp-scene-${id}`, id === scene);
    body.classList.toggle('susp-beam', beam);
    this.$('susp-dash').hidden = scene !== 'bump';
    const chunk = chunkOf(scene, beam);
    for (const dash of SCENE_DASHES) this.$(dash.id).hidden = dash.scene !== scene || dash.chunk !== chunk;
    this.numbers.sync();
    this.toolsBox.hidden = !sceneHasTools(scene);
    this.offerExplode(changed);
    if (record) this.ctx.router.replace({ query: sceneTarget(this.choice, scene, scene === 'lap' ? this.lapKeys() : {}).query });
    // The help and the hint are drawn again with the title (ShellNav.render), Space named after this scene.
    if (this.eventKey) this.eventKey.label = sceneEventLabel(scene);
    this.writeHeading();
    this.syncTravelSlider();
    // Another page keeps the scene and the dash but not always the tools row (a solid-axle page's steering scene has
    // one line, a corner page's three): the hint above the row is placed again even when no size changes, once the
    // scene has written its tools (its next frame).
    requestAnimationFrame(() => this.measureTools());
    if (!changed) return;
    // Each scene resolves the corner its own way (the bump's wheels, the ride scenes' mass): again on the next frame.
    this.dirty = true;
    // The roll, pitch, lap, handling and steering scenes, the solid axle's rig and the twist beam have models of their own:
    // the corner waits off the stage, not disposed.
    this.putOnStage(want);
    this.syncTravelSlider();
    // The links taken away belong to the travel scene: the obstacle, the rough road and the shaker need the whole linkage.
    if (scene !== 'travel' && this.removed.length) this.setLinks([]);
    if (isOwnScene(scene)) {
      // The roll, pitch, lap and handling scenes play in true time and may be slowed down. The rig and the steering
      // stand still.
    } else if (scene === 'bump') {
      this.model.setRoad(new EventRoad(this.run.trace.events));
      this.restart();
      if (time.calm) this.setPaused(true);
    } else if (scene === 'road') {
      this.model.setRoad(this.road!.road);
      this.playRide(this.road!);
      this.waiting = time.calm;
    } else if (scene === 'shaker' || scene === 'springs') {
      this.model.setRoad(null);
      if (scene === 'shaker' && time.calm) this.shaker!.setShaking(false);
    } else if (scene === 'active') {
      // The run's road goes onto the model when it is ready.
      this.activeRoadShown = null;
      this.model.setRoad(null);
      this.playRide(this.active!);
      this.waiting = time.calm;
    } else {
      this.model.setRoad(null);
      this.readout();
    }
    time.refresh();
    // The first bump scene opens slowed down ten times (step 1); after that the visitor's choice of time stands, and
    // the rig's true time, which the rig alone forced, does not replace it.
    if (scene === 'bump' && !this.openedSlow) {
      this.openedSlow = true;
      time.open('slowdown', OPENING_FACTOR);
    } else if (scene === 'bump' && this.bumpTime) {
      time.open(this.bumpTime.mode, this.bumpTime.factor);
      this.bumpTime = null;
    }
    // The dash comes or goes and the tools row changes: the corner is framed again above them.
    this.ctx.panels.relayout();
  }

  /**
   * The shell's 'Take apart' on a scene whose model comes apart (scene-regions.ts), none on another. One slider serves the
   * corner and the beam: a new scene (`reset`) starts both assembled, so the slider never shows what the
   * model on the stage does not.
   */
  private offerExplode(reset: boolean): void {
    const tools = this.ctx.tools;
    const explodes = sceneExplodes(this.scene);
    if (reset || !explodes) {
      tools.explode(null);
      this.setExplode(0);
    }
    if (explodes) tools.explode((x) => this.setExplode(x));
  }

  private setExplode(x: number): void {
    this.explodeX = x;
    this.model.setExplode(x);
    this.beamScene?.model?.setExplode(x);
  }

  /** Sets a shared value for as long as the section is shown, and gives back what restores it. */
  private borrow<T>(get: () => T, set: (value: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  /** The page's name, its line and its scenes, for the shell's TitleBlock, which adds the neighbours and the cars. */
  private writeHeading(): void {
    const { router } = this.ctx;
    const modes = sceneModes(this.choice, this.scene, this.steers, (target) => router.href(target), (scene) => (scene === 'lap' ? this.lapKeys() : {}));
    this.ctx.title.set(pageTitle(this.choice, modes, axleActions(this.choice.car, this.scene, (target) => router.push(target))));
  }

  /** The lap's own keys in its address: the tyres it kept, once it has been opened. */
  private lapKeys(): QueryTo<'suspensions'> {
    return this.own.lap?.addressKeys() ?? {};
  }

  /** The model of the scene shown. */
  private stagedModel(): SceneModel<unknown> | null {
    const on = this.onStage;
    if (on === null) return null;
    if (on === 'corner') return this.model;
    return on === 'beam' ? this.beamScene!.model : this.own[on]!.current;
  }

  /** Gives the stage to the page's corner, the twist beam or a scene with a model of its own. */
  private putOnStage(want: 'corner' | 'beam' | OwnSceneId): void {
    if (want === this.onStage) return;
    const { stage, view, slots } = this.ctx;
    this.takeOffStage();
    slots.partCard.hidden = true;
    this.onStage = want;
    if (want !== 'corner' && want !== 'beam') {
      this.own[want]!.enter();
      return;
    }
    const model = this.stagedModel();
    if (!model) return;
    stage.setModel(model, want === 'beam' ? { home: BEAM_HOME, frameScale: this.beamFrame } : { home: HOME });
    model.setView(view.mode);
  }

  /** Takes the model off the stage: the corner and the beam wait for the next visit, the others are freed. */
  private takeOffStage(): void {
    const on = this.onStage;
    const model = this.stagedModel();
    if (model) this.ctx.stage.release(model);
    this.onStage = null;
    if (on === null || on === 'corner' || on === 'beam') return;
    model?.dispose();
    this.own[on]!.leave();
  }

  private get beamFrame(): number {
    return this.small ? BEAM_FRAME.small : BEAM_FRAME.wide;
  }

  /** Puts a new model of the beam on the stage in place of the last one, if the beam is shown; false otherwise. */
  private showBeamModel(model: TwistBeamModel, keep: boolean): boolean {
    if (!this.shown || this.onStage !== 'beam') return false;
    this.ctx.stage.setModel(model, { home: BEAM_HOME, keepCamera: keep, keepScale: keep, frameScale: this.beamFrame });
    model.setView(this.ctx.view.mode);
    model.setExplode(this.explodeX);
    return true;
  }

  leave(_to: Route): void {
    if (!this.shown) return;
    this.shown = false;
    this.wanted = null;
    const { slots, time } = this.ctx;
    // The speed of the bump waits here for the visitor's return: the next section does not take it over.
    if (this.on && this.scene === 'bump') this.bumpTime = { mode: time.mode, factor: time.factor };
    this.takeOffStage();
    this.on = false;
    slots.partCard.hidden = true;
    time.clock(null);
    this.clockShown = Number.NaN;
    // The ToolRow and the cards are the next page's: the designer's under the same section too.
    this.toolsBox.hidden = true;
    this.ctx.tools.explode(null);
    this.setExplode(0);
    this.sceneStatus.update(null);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  frame(dt: number): void {
    // The first scene's code is still on its way.
    if (!this.on) return;
    const started = performance.now();
    if (this.dirty) this.apply();
    const time = this.ctx.time;
    const frozen = time.frozen;
    if (this.scene === 'bump') this.bumpFrame(frozen ? null : dt);
    else if (isOwnScene(this.scene)) this.own[this.scene]!.frame(frozen ? 0 : dt);
    else if (isRideScene(this.scene)) this.rideFrame(this.scene, frozen ? null : dt);
    else if (this.scene === 'springs') {
      if (!this.springs!.frame(this.frameData)) rigFrame(this.resolved, this.resolved.staticTravelM, this.frameData);
      this.model.update(this.frameData);
    } else if (this.scene === 'active') this.activeFrame(frozen ? null : dt);
    else if (this.isBeam) this.beamScene!.frame();
    else {
      rigFrame(this.resolved, this.travel, this.frameData);
      this.frameData.rack = this.rack;
      this.clock += frozen ? 0 : dt;
      this.model.setWobble(this.travelScene!.wobble(this.travel, this.clock, this.wobble));
      this.model.update(this.frameData);
      this.travelScene!.frame(this.travel, this.rack);
    }
    this.sceneStatus.update(this.scene);
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      this.ctx.stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    this.frameMs[this.frames++ % FRAME_WINDOW] = performance.now() - started;
  }

  /** The rough road plays its run, the shaker shakes its corner: `dt` real seconds, slowed by the factor. */
  private rideFrame(scene: 'road' | 'shaker', dt: number | null): void {
    const time = this.ctx.time;
    const road = this.road!;
    const shaker = this.shaker!;
    const sim = dt === null ? null : dt * (time.mode === 'slowdown' ? time.factor : 1);
    let shown: boolean;
    let clock: number;
    if (scene === 'road') {
      road.compute();
      // A new run swaps its road in when it is ready.
      if (road.road !== this.roadShown) {
        this.roadShown = road.road;
        this.model.setRoad(this.roadShown);
      }
      const before = road.clockS;
      shown = road.frame(sim === null ? null : this.waiting ? 0 : sim, this.frameData);
      clock = road.clockS;
      this.waiting ||= time.calm && clock < before;
    } else {
      shaker.compute();
      shown = shaker.frame(sim, this.frameData);
      clock = shaker.clockS;
    }
    if (!shown) {
      rigFrame(this.resolved, this.resolved.staticTravelM, this.frameData);
      this.frameData.roadLift = 0;
    }
    this.model.update(this.frameData);
    this.clockAge += dt ?? CLOCK_EVERY_S;
    const shownAt = Math.round(clock * 1000);
    if (this.clockAge >= CLOCK_EVERY_S && shownAt !== this.clockShown) {
      this.clockAge = 0;
      this.clockShown = shownAt;
      time.clock(shownAt / 1000);
    }
  }

  /** The active suspension plays its chosen run: `dt` real seconds, slowed by the factor (null: rest for a snapshot). */
  private activeFrame(dt: number | null): void {
    const time = this.ctx.time;
    const active = this.active!;
    active.compute();
    if (active.road !== this.activeRoadShown) {
      this.activeRoadShown = active.road;
      this.model.setRoad(this.activeRoadShown);
    }
    const before = active.clockS;
    if (!active.frame(dt === null ? null : this.waiting ? 0 : dt * (time.mode === 'slowdown' ? time.factor : 1), this.frameData)) {
      rigFrame(this.resolved, this.resolved.staticTravelM, this.frameData);
      this.frameData.roadLift = 0;
    }
    this.model.update(this.frameData);
    this.waiting ||= time.calm && active.clockS < before;
    this.clockAge += dt ?? CLOCK_EVERY_S;
    const shownAt = Math.round(active.clockS * 1000);
    if (this.clockAge >= CLOCK_EVERY_S && shownAt !== this.clockShown) {
      this.clockAge = 0;
      this.clockShown = shownAt;
      time.clock(shownAt / 1000);
    }
  }

  /** Plays the run: `dt` real seconds, slowed by the factor; null holds the page at rest for a snapshot. */
  private bumpFrame(dt: number | null): void {
    const time = this.ctx.time;
    const run = this.run;
    const end = traceSeconds(run.trace);
    if (dt === null) this.tau = 0;
    else if (!this.paused) {
      this.tau += dt * (time.mode === 'slowdown' ? time.factor : 1);
      if (this.tau > end + HOLD_S) {
        this.tau = 0;
        if (time.calm) this.setPaused(true);
      }
    }
    const s = sampleTrace(run.trace, this.tau, this.sample);
    const f = this.frameData;
    // Past the end the corner has settled (or the run is cut) and the wheel rolls on along a level road.
    const x = s.x + Math.max(0, this.tau - end) * (run.scene.speedKmh / 3.6);
    f.travel = s.travel;
    f.bodyZ = s.bodyZ;
    f.roadX = x;
    f.roadLift = 0;
    f.rack = 0;
    f.spin = x / this.resolved.wheelCentreZM;
    f.springN = s.springN;
    f.damperN = s.damperN;
    f.stopN = s.stopN;
    f.tyreN = s.tyreN;
    this.model.update(f);
    this.strip.draw(this.tau);
    // The clock to the millisecond, ten times a second: formatting a number in the locale is too slow for every frame.
    this.clockAge += dt ?? CLOCK_EVERY_S;
    const shownAt = Math.round(this.tau * 1000);
    if (this.clockAge >= CLOCK_EVERY_S && shownAt !== this.clockShown) {
      this.clockAge = 0;
      this.clockShown = shownAt;
      time.clock(shownAt / 1000);
    }
  }

  layout(viewport: Viewport): PanelSizes {
    const dash = sceneDashHeight(this.scene, viewport.small);
    this.small = viewport.small;
    // The scene's numbers leave the dash for 'Performance' on a phone, where the dash keeps one low height.
    const left = viewport.small && sceneHasNumbers(this.scene);
    if (this.shown) this.ctx.slots.results.parent.hidden = !left;
    this.numbers?.place(viewport.small);
    return { right: 380, left: left ? 320 : 0, dash, rightLabel: t('Про підвіску') };
  }

  laidOut(): void {
    this.strip.resize();
    for (const scene of [this.travelScene, this.road, this.shaker, this.springs, this.active, this.beamScene, ...this.ownScenes]) scene?.resize();
    this.measureTools();
  }

  /**
   * How high the tools row reaches above the dash, as --tools-h: this page's row has two or three lines where an
   * engine page's has one, and the shell's hint would cover them.
   */
  private measureTools(): void {
    if (!this.shown) return;
    const { root, tools } = this.ctx.slots;
    const row = tools.parent;
    const hint = root.querySelector<HTMLElement>('#parts-callout');
    if (!hint || row.offsetParent === null) return;
    const dash = parseFloat(getComputedStyle(hint).getPropertyValue('--dash-h')) || 0;
    const above = root.getBoundingClientRect().bottom - row.getBoundingClientRect().top - dash;
    if (above > 0) document.documentElement.style.setProperty('--tools-h', `${Math.round(above)}px`);
  }

  time(): TimeCapabilities {
    // A scene that plays in time has the real time and the slow-down ×k with its clock; a rig that holds still has the
    // real time only. Each says why it lacks the others (scene-regions.ts).
    return sceneTime(this.scene, this.isBeam);
  }

  /** The numbers under the panel's heading and beside the slider, for the travel the rig holds. */
  private readout(): void {
    const q = this.travel;
    const axle = this.resolved.axle;
    rigFrame(this.resolved, q, this.frameData);
    const mm = t('{value} мм', { value: signed(q * 1000, 0) });
    this.$('susp-travel-value').textContent = mm;
    this.$('susp-r-travel').textContent = mm;
    let camber = axle.value('camber', Metres(q));
    let toe = axle.value('toe', Metres(q));
    if (this.rack !== 0 && this.scene === 'travel') {
      // The steering turns the wheel off the table's rack-0 values: the numbers say what the lasers show.
      axle.tablePose(Metres(q), this.rackPose);
      if (axle.solver.solve(this.rackPose, q, this.rack, 30).ok) {
        axle.measure(this.rackPose, Metres(q), Metres(this.rack), this.rackSample);
        camber = this.rackSample.camber;
        toe = this.rackSample.toe;
      }
    }
    this.$('susp-r-camber').textContent = `${signed(camber * DEG_PER_RAD, 2)}°`;
    this.$('susp-r-toe').textContent = `${signed(toe * DEG_PER_RAD, 2)}°`;
    this.$('susp-r-spring-len').textContent = t('{value} мм', { value: plain(axle.value('springLen', Metres(q)) * 1000, 0) });
    this.$('susp-r-spring').textContent = t('{value} кН', { value: plain(this.frameData.springN / 1000, 2) });
  }
}
