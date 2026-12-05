// The suspensions section (`#/suspensions/<page>/<car>`): the corner of a suspension page (macpherson, double-wishbone,
// multilink; stage P4) or of one of its real cars, in six scenes. The bump scene (stage P1d) rolls the corner over an
// obstacle and plays the run back with its strip chart and numbers; the rough road and the shaker (stage P3,
// road-scene.ts and shaker-scene.ts) drive it along an ISO 8608 road and shake it on a stand; the travel scene (stages
// P1b and P4) holds the wheel on a rig at the travel a slider picks, with the corner's curves, its front view, the
// lowering, the tie-rod pad and the five links taken away (travel-scene.ts). The Setup panel (build order, A3) edits
// the corner's setup in all of them, and every change shows at once on the arrows, the lasers, the tyre and the numbers. The
// roll scene (stage P7, roll-scene.ts) turns the page's whole car on its own model with its own panel, and the
// handling scene (stage P12a, handling-scene.ts) drives it on the skidpad the same way; the tyre scene (stage P11,
// tyre-scene.ts) puts one tyre on the stage in place of the corner. A solid-axle page (live axle, de Dion; stage P6b)
// has no corner to drive: it shows its axle's rig (solid-scene.ts) and the roll scene, each on its own model, and the
// corner it keeps is only its comparison. The braking and acceleration scene (stage P9, pitch-scene.ts) brakes and
// accelerates the page's whole car on every page, on its own model like the roll scene. There
// is no engine here, so the sound is suspended while the section is shown (the plan of the whole car, its amendments to
// the suspensions plan, item 9).
//
// Things the section borrows from the shared page (the tab's title, the panel's heading, the stage's orbit and fit)
// it gives back exactly on leaving; what it put into the shared places the shell hides itself (section-dom.ts).

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { CornerModel, cornerFrame, cornerGeometryKey } from '../../scene/suspension/corner-model.ts';
import { SUSPENSION_REGISTERED } from '../../scene/suspension/parts.ts';
import { TYRE_PARTS } from '../../scene/suspension/tyre-parts.ts';
import { rigFrame, rigTravelRange } from '../../scene/suspension/rig-frame.ts';
import type { Stage } from '../../scene/stage.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, TimeMode, Viewport } from '../../shell/section.ts';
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
import { designSweep, morphCorner, rollCentreBySweep } from '../../suspension-designer/pivot-morph.ts';
import { allTableHeadHtml, allTableHtml, suspensionCount } from './all-table.ts';
import { catalogueButtonHtml } from '../../shell/catalogue-button.ts';
import { pageArticleHtml } from './article.ts';
import { bumpCaption, bumpRows } from './bump-text.ts';
import { SUSPENSION_KEY_CONTEXTS, suspensionKeys } from './keys.ts';
import { dashHtml, obstacleSize, panelHtml, titleHtml, toolsHtml } from './markup.ts';
import { carsHtml, choiceOf, stepPage, titleOf, type PageChoice } from './pages.ts';
import { RoadScene } from './road-scene.ts';
import { DEFAULT_SCENE, defaultSceneOf, isRideScene, pageScenesOf, sceneOf, sceneOn, scenesOf, stepScene, type PageScenes, type SceneId } from './scenes.ts';
import { BeamScene, beamDashHtml } from './beam-scene.ts';
import type { TwistBeamModel } from '../../scene/suspension/twist-beam-model.ts';
import { ShakerScene } from './shaker-scene.ts';
import { SpringsScene } from './springs-scene.ts';
import { ActiveScene } from './active-scene.ts';
import { LOWER_M, TravelScene, travelDashHtml } from './travel-scene.ts';
import { RollScene, rollDashHtml } from './roll-scene.ts';
import { PitchScene, pitchDashHtml } from './pitch-scene.ts';
import type { PitchModel, PitchView } from '../../scene/suspension/pitch-model.ts';
import { LapScene, lapDashHtml } from './lap-scene.ts';
import type { LapModel } from '../../scene/suspension/lap-model.ts';
import { SolidScene, solidDashHtml } from './solid-scene.ts';
import { SteeringScene, steeringDashHtml } from './steering-scene.ts';
import type { SteeringModel } from '../../scene/suspension/steering-model.ts';
import { STEERING_PARTS } from '../../scene/suspension/steering-parts.ts';
import type { SolidRigModel } from '../../scene/suspension/solid-rig-model.ts';
import type { RollModel, RollView } from '../../scene/suspension/roll-model.ts';
import { HandlingScene, handlingDashHtml } from './handling-scene.ts';
import type { HandlingModel } from '../../scene/suspension/handling-model.ts';
import { SetupPanel } from './setup-panel.ts';
import { ThirdSpringPanel } from './third-spring-panel.ts';
import { StripChart } from './strip-chart.ts';
import { TYRE_HEADING, TyreScene, tyreDashHtml } from './tyre-scene.ts';
import './suspensions.css';

/** The corner seen from the inboard side and a little from the front: the strut, the arm, the rack and the shaft. */
const HOME: readonly [number, number, number] = [-0.72, 0.42, 0.8];
/** A twist beam from behind, above and to its left: the arms reach forward to their bushes beyond the beam. */
const BEAM_HOME: readonly [number, number, number] = [-0.7, 0.5, -0.9];
/** A whole axle is three times a corner's width: on a phone the camera stands farther back to keep both wheels. */
const BEAM_FRAME = { wide: 1, small: 1.45 };
/** The tyre from its outboard side, a little from the front and from below the glass road, where the patch shows. */
const TYRE_HOME: readonly [number, number, number] = [0.62, -0.5, 0.6];
/** The class on <body> that the section's styles live under (suspensions plan, what the section needs of the shell). */
const BODY_CLASS = 'section-suspensions';
/** The shell's class for a closed right panel, which its layout keeps on <body> whatever the section. */
const PANEL_CLOSED = 'panel-closed';
const DEG = 180 / Math.PI;
/** The factors of the slow-down ×k (suspensions plan, the speed control: ×0.02…×0.5); the page opens at ×0.1 (step 1). */
const SLOWDOWN: readonly number[] = [0.02, 0.05, 0.1, 0.25, 0.5];
const OPENING_FACTOR = 0.1;
/** Simulated seconds the wheel rolls on after a run before the next one starts over. */
const HOLD_S = 0.6;
/** Height of each scene's dash, px; suspensions.css gives --dash-h the same. */
const DASH_PX = { wide: 156, small: 188 };
const TRAVEL_DASH_PX = { wide: 188, small: 210 };
const RIDE_DASH_PX = { road: { wide: 176, small: 300 }, shaker: { wide: 200, small: 230 } };
/** Height of the springs' and the active suspension's dashes, px (stage P14); suspensions.css gives --dash-h the same. */
const STAND_DASH_PX = { springs: { wide: 200, small: 330 }, active: { wide: 200, small: 330 } };
/** Height of the roll scene's dash, px; suspensions.css gives --dash-h the same. */
const ROLL_DASH_PX = { wide: 188, small: 196 };
/** Height of the tyre scene's dash, px; suspensions.css gives --dash-h the same. */
const TYRE_DASH_PX = { wide: 190, small: 200 };
/** Height of the solid axle's rig dash, px; solid-scene.css gives --dash-h the same. */
const SOLID_DASH_PX = { wide: 196, small: 200 };
/** Where the camera looks at a solid axle's rig from: behind the axle, a little from above and the side. */
const SOLID_HOME: readonly [number, number, number] = [-0.45, 0.4, -1];
/** The class on <body> of a solid-axle page: its scene switch offers the rig and the roll scene only. */
const SOLID_PAGE_CLASS = 'susp-solid-page';
/** The class on <body> of a page whose car has no steering scene (steering-cars.ts): the switch leaves it out. */
const NO_STEERING_CLASS = 'susp-no-steering';
/** The steering scene's dash, px (steering-scene.css gives --dash-h the same), and its front axle seen from ahead and
 *  above, a little from the driver's side. */
const STEER_DASH_PX = { wide: 210, small: 230 };
const STEER_HOME: readonly [number, number, number] = [0.35, 0.8, 1];
/** Where the camera looks at the roll scene's model from: an axle head-on, a little from above; the chassis from ahead. */
const ROLL_HOME: Record<RollView, readonly [number, number, number]> = { front: [0, 0.2, 1], rear: [0, 0.2, -1], car: [0.8, 0.5, 1] };
/** The pitch scene's dash, px (suspensions.css gives --dash-h the same), and the car seen from its left side, or from
 *  behind and a little to the left for the start. */
const PITCH_DASH_PX = { wide: 188, small: 196 };
const PITCH_HOME: Record<PitchView, readonly [number, number, number]> = { side: [1, 0.16, 0.06], rear: [0.5, 0.3, -1] };
/** The lap scene's dash, px (suspensions.css gives --dash-h the same), and the car seen from behind and above. */
const LAP_DASH_PX = { wide: 188, small: 196 };
const LAP_HOME: readonly [number, number, number] = [0.3, 0.42, -1];
/** Height of the handling scene's dash, px (suspensions.css), and where the camera follows its car from: behind and
 *  outside the turn, a little from above, so the body's lean shows. */
const HANDLING_DASH_PX = { wide: 188, small: 196 };
const HANDLING_HOME: readonly [number, number, number] = [-0.45, 0.42, -1];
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
  private travelScene!: TravelScene;
  /** A pivot page's design and the angle its axis slider holds (pivot-morph.ts); null on any other corner. */
  private sweep: { design: ChassisDesign; deg: number } | null = null;
  private rollScene!: RollScene;
  private pitchScene!: PitchScene;
  private lapScene!: LapScene;
  private solidScene!: SolidScene;
  private handlingScene!: HandlingScene;
  /** A twist-beam page's travel scene (stage P6a): the beam on the stage in place of the corner. */
  private beamScene!: BeamScene;
  /** The steering scene (stage P13): the front axle of the page's car with what steers it. */
  private steeringScene!: SteeringScene;
  /** Which model the stage holds while the section is shown. */
  private onStage: 'corner' | 'roll' | 'pitch' | 'tyre' | 'lap' | 'axle' | 'handling' | 'beam' | 'steering' = 'corner';
  /** Whether the shell last laid the page out for a phone. */
  private small = false;
  /** The tyre scene (stage P11): its own tyre model, panel and dash. */
  private tyre!: TyreScene;
  /** The page's heading as the corner's scenes have it; the tyre scene names its tyre instead. */
  private heading = { title: '', sub: '' };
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
  private road!: RoadScene;
  private shaker!: ShakerScene;
  /** The springs on a loaded rig and the active suspension (stage P14): both on the page's own corner. */
  private springs!: SpringsScene;
  private active!: ActiveScene;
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
    slots.actions.add(`${catalogueButtonHtml('susp-open-table', t('Усі підвіски'), suspensionCount())}
    `);
    slots.title.add(titleHtml());
    slots.tools.add(toolsHtml(Math.round(range.min * 1000), Math.round(range.max * 1000)));
    slots.panel.add(panelHtml());
    slots.afterDash.add(dashHtml() + travelDashHtml() + beamDashHtml() + rollDashHtml() + pitchDashHtml() + tyreDashHtml() + lapDashHtml() + solidDashHtml() + handlingDashHtml() + steeringDashHtml());
    slots.table.head.add(allTableHeadHtml());
    this.strip = new StripChart(this.$<HTMLCanvasElement>('susp-strip'));
    this.setupPanel = new SetupPanel(this.$('susp-panel'), factory, () => (this.dirty = true));
    this.thirdSpring = new ThirdSpringPanel(this.$('susp-panel'));
    this.thirdSpring.setCorner(this.pageCorner);
    this.travelScene = new TravelScene((id) => this.$(id), {
      lower: (on) => this.setupPanel.edit({ rideHeightM: on ? -LOWER_M : 0 }),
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
    this.beamScene = new BeamScene((id) => this.$(id), {
      showModel: (model, keep) => this.showBeamModel(model, keep),
      openDesigner: (design) => this.ctx.router.push({ section: 'suspensions', page: 'designer', path: [encodeChassis(design)], query: {} }),
    });
    this.road = new RoadScene(slots.root, this.pageCorner, () => (this.dirty = true));
    this.shaker = new ShakerScene(slots.root, this.pageCorner, this.road.scene.unsprungKg, () => (this.dirty = true));
    setSegment(this.$('susp-ride-mass'), String(this.road.scene.unsprungKg));
    // Their own controls redraw them: the corner is resolved again only for the setup.
    this.springs = new SpringsScene(slots.root, () => {});
    this.active = new ActiveScene(slots.root, () => {});
    this.rollScene = new RollScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showRollModel(model, keep),
      timeFactor: () => (this.ctx.time.mode === 'slowdown' ? this.ctx.time.factor : 1),
      frozen: () => !!this.ctx.time.frozen,
      clock: (seconds) => this.ctx.time.clock(seconds),
    });
    this.pitchScene = new PitchScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showPitchModel(model, keep),
      timeFactor: () => (this.ctx.time.mode === 'slowdown' ? this.ctx.time.factor : 1),
      frozen: () => !!this.ctx.time.frozen,
      clock: (seconds) => this.ctx.time.clock(seconds),
    });
    registerParts(TYRE_PARTS);
    // The tyre scene's pressure is the corner's, as a change from the nominal of the page's tyre.
    const nominalBar = (): number => factorySetup(this.pageCorner).pressureBar;
    this.tyre = new TyreScene(
      slots.root,
      {
        get: () => (this.setupPanel.current.pressureBar / nominalBar() - 1) * 100,
        set: (pct) => this.setupPanel.edit({ pressureBar: nominalBar() * (1 + pct / 100) }),
      },
      () => ctx.view.set('xray'),
    );
    this.lapScene = new LapScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showLapModel(model, keep),
      timeFactor: () => (this.ctx.time.mode === 'slowdown' ? this.ctx.time.factor : 1),
      frozen: () => !!this.ctx.time.frozen,
      clock: (seconds) => this.ctx.time.clock(seconds),
      slowDown: (factor) => this.ctx.time.set('slowdown', factor),
      href: (target) => this.ctx.router.href(target),
      record: (query) => this.ctx.router.replace({ query }),
    });
    this.solidScene = new SolidScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showSolidModel(model, keep),
      openDesigner: (design) => {
        handNote('');
        this.ctx.router.push({ section: 'suspensions', page: 'designer', path: [encodeChassis(design)], query: {} });
      },
    });
    this.handlingScene = new HandlingScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showHandlingModel(model, keep),
      camera: (view) => {
        if (this.shown && this.onStage === 'handling') this.ctx.stage.setCameraPreset(view === 'top' ? 'top' : 'home');
      },
      timeFactor: () => (this.ctx.time.mode === 'slowdown' ? this.ctx.time.factor : 1),
      frozen: () => !!this.ctx.time.frozen,
      clock: (seconds) => this.ctx.time.clock(seconds),
    });
    registerParts(STEERING_PARTS);
    this.steeringScene = new SteeringScene((id) => this.$(id), {
      viewMode: () => this.ctx.view.mode,
      showModel: (model, keep) => this.showSteeringModel(model, keep),
      openDesigner: (design) => {
        handNote('');
        this.ctx.router.push({ section: 'suspensions', page: 'designer', path: [encodeChassis(design)], query: {} });
      },
    });
    this.listen();
    ctx.keys.bind(
      SUSPENSION_KEY_CONTEXTS[0],
      suspensionKeys({
        event: () => {
          if (this.scene === 'roll') {
            this.rollScene.swerve();
            return true;
          }
          if (this.scene === 'lap') {
            this.lapScene.go();
            return true;
          }
          if (this.scene === 'handling') {
            this.handlingScene.restart();
            return true;
          }
          if (this.scene === 'pitch') {
            this.pitchScene.brake();
            return true;
          }
          if (this.scene === 'road') {
            this.road.restart();
            return true;
          }
          if (this.scene === 'active') {
            this.active.restart();
            return true;
          }
          if (this.scene !== 'bump') return false;
          this.restart();
          return true;
        },
        scene: (direction) => this.setScene(stepScene(this.scene, direction, scenesOf(this.pageScenes, this.steeringScene.available))),
        page: (direction) => this.ctx.router.push({ section: 'suspensions', page: 'catalogue', path: [stepPage(this.choice.page.id, direction).id], query: this.sceneQuery() }),
        table: () => this.openTable(),
      }),
    );
    this.apply();
    this.readout();
    window.__suspension = { stage: ctx.stage, section: this };
  }

  /** Shows a page or one of its cars: its corner at the factory setup, its name, its cars and its article. */
  private setChoice(choice: PageChoice): void {
    const same = this.choice && choice.page === this.choice.page && choice.car === this.choice.car;
    this.choice = choice;
    this.heading = titleOf(choice);
    this.writeHeading();
    const cars = this.$('susp-cars');
    cars.innerHTML = carsHtml(choice);
    // On a phone the list scrolls sideways: the car shown is brought into it.
    const current = cars.querySelector<HTMLElement>('.current');
    if (current && cars.scrollWidth > cars.clientWidth) cars.scrollLeft = Math.max(0, current.offsetLeft - cars.offsetLeft - 8);
    this.$('susp-article').innerHTML = pageArticleHtml(choice);
    this.rollScene.setChoice(choice);
    this.pitchScene.setChoice(choice);
    this.solidScene.setChoice(choice);
    this.steeringScene.setChoice(choice);
    document.body.classList.toggle(SOLID_PAGE_CLASS, !!choice.page.solid && this.shown);
    this.handlingScene.setChoice(choice);
    document.body.classList.toggle(NO_STEERING_CLASS, !this.steeringScene.available && this.shown);
    if (this.ctx.slots.table.isOpen) this.ctx.slots.table.body.innerHTML = allTableHtml(choice);
    if (choice.page.beam) this.beamScene.setChoice(choice);
    // A twist-beam or solid-axle page has its own scenes (scenes.ts): the others' buttons hide.
    const scenes = scenesOf(this.pageScenes, this.steeringScene.available);
    for (const b of this.$('susp-scene').querySelectorAll<HTMLButtonElement>('button')) b.hidden = !scenes.includes(b.dataset.v as SceneId);
    if (same) return;
    this.pageCorner = pageCorner(choice.page, choice.car);
    const design = choice.car?.design ?? choice.page.base.design?.() ?? null;
    const own = design ? designSweep(design, choice.car?.link.end ?? choice.page.base.end) : null;
    this.sweep = design && own !== null ? { design, deg: own } : null;
    this.writeSweep();
    const spec = this.pageCorner.axle;
    this.setupPanel.setFactory(factorySetup(this.pageCorner));
    this.setupPanel.setAdjusters({ camber: !!spec.linkage.strut, toe: spec.linkage.rods.some((r) => r.steer) });
    this.tieDzM = 0;
    this.rack = 0;
    this.$<HTMLInputElement>('susp-rack').value = '0';
    // The rough road and the shaker resolve the page's corner on their own wheel.
    this.road.setCorner(this.pageCorner);
    this.shaker.setCorner(this.pageCorner);
    this.thirdSpring.setCorner(this.pageCorner);
    // Another corner has all its links: the model too, when it is kept for the same geometry.
    if (this.removed.length) this.setLinks([]);
    this.travelScene.resetLinks();
    this.travel = 0;
    this.apply();
  }

  /** Whether the page shown is a twist beam's (its travel scene drives the beam, not a corner). */
  private get isBeam(): boolean {
    return !!this.choice.page.beam;
  }

  /** Which scenes the page has: a corner's, a twist beam's or a solid axle's. */
  private get pageScenes(): PageScenes {
    return pageScenesOf(this.choice.page);
  }

  /** The end of the axle the page shows. */
  private get end(): 'F' | 'R' {
    return this.choice.car?.link.end ?? this.choice.page.base.end;
  }

  /** Turns a pivot page's axis to `deg` (the travel scene's slider): the corner of that angle, at its factory setup. */
  private setSweep(deg: number): void {
    if (!this.sweep || deg === this.sweep.deg) return;
    this.sweep.deg = deg;
    this.pageCorner = morphCorner(this.sweep.design, this.end, deg);
    this.setupPanel.setFactory(factorySetup(this.pageCorner));
    this.road.setCorner(this.pageCorner);
    this.shaker.setCorner(this.pageCorner);
    this.writeSweep();
    this.dirty = true;
  }

  private writeSweep(): void {
    if (!this.sweep) {
      this.travelScene.setSweep(null);
      return;
    }
    const [row] = rollCentreBySweep(this.sweep.design, this.end, [this.sweep.deg]);
    this.travelScene.setSweep(this.sweep.deg, row!.rcMm, row!.pivotMm);
  }

  /** Takes links away from the travel scene's corner, or puts them back with an empty list. */
  private setLinks(removed: readonly string[]): void {
    this.removed = [...removed];
    this.model.setLinksRemoved(this.removed);
    // The force arrows stand for a linkage that holds: with links gone they would show forces nothing carries.
    this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked });
    this.$<HTMLInputElement>('susp-forces').disabled = this.removed.length > 0;
    if (!this.removed.length) this.model.setWobble(null);
    this.travelScene.setCorner(this.choice, this.resolved, null, this.tieDzM, this.removed);
  }

  /** Moves the wheel to `mm` of travel, as the slider does. */
  setTravel(mm: number): void {
    if (this.isBeam) {
      this.beamScene.setTravel(mm);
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
    const slider = this.$<HTMLInputElement>('susp-travel');
    const beam = this.isBeam;
    const corner = rigTravelRange(this.resolved);
    const range = beam ? this.beamScene.rangeMm : { min: Math.round(corner.min * 1000), max: Math.round(corner.max * 1000) };
    slider.min = String(range.min);
    slider.max = String(range.max);
    const mm = beam ? this.beamScene.travelMm : Math.round(this.travel * 1000);
    if (Number(slider.value) !== mm) slider.value = String(mm);
    if (beam) this.$('susp-travel-value').textContent = t('{value} мм', { value: signed(mm, 0) });
  }

  /** The twist-beam scene, for checks in the browser. */
  get beam(): BeamScene {
    return this.beamScene;
  }

  /** The rough road and the shaker, for checks in the browser. */
  get ride(): { road: RoadScene; shaker: ShakerScene } {
    return { road: this.road, shaker: this.shaker };
  }

  /** The springs and the active suspension (stage P14), for checks in the browser. */
  get stands(): { springs: SpringsScene; active: ActiveScene } {
    return { springs: this.springs, active: this.active };
  }

  /** The run shown now and where its playback is: for checks in the browser. */
  get state(): { scene: SceneId; tau: number; paused: boolean; run: BumpRun; resolved: ResolvedCorner; setup: CornerSetup } {
    return { scene: this.scene, tau: this.tau, paused: this.paused, run: this.run, resolved: this.resolved, setup: this.setupPanel.current };
  }

  /** The tyre scene, for checks in the browser (its `current` state and `edit`). */
  get tyreScene(): TyreScene {
    return this.tyre;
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
    this.$<HTMLInputElement>('susp-explode').addEventListener('input', (event) => this.stagedModel()?.setExplode(Number((event.target as HTMLInputElement).value)));
    const overlays = (): void => this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked, laser: this.$<HTMLInputElement>('susp-laser').checked });
    this.$('susp-forces').addEventListener('change', overlays);
    this.$('susp-laser').addEventListener('change', overlays);
    onSegment(this.$('susp-scene'), (v) => this.setScene(v as SceneId));
    onSegment(this.$('susp-obstacle'), (v) => this.editBump({ obstacle: v as ObstacleId }));
    onSegment(this.$('susp-wheel'), (v) => this.editBump({ wheel: v as WheelId }));
    onSegment(this.$('susp-ride-mass'), (v) => this.setRideMass(Number(v)));
    this.$<HTMLInputElement>('susp-speed').addEventListener('input', (event) => this.editBump({ speedKmh: Number((event.target as HTMLInputElement).value) }));
    this.$('susp-punch').addEventListener('click', () => {
      this.editBump({ obstacle: BUMP_PUNCH.obstacle, speedKmh: BUMP_PUNCH.speedKmh });
      this.restart();
    });
    this.$('susp-go').addEventListener('click', () => this.restart());
    this.$('susp-pause').addEventListener('click', () => this.setPaused(!this.paused));
    const go = (direction: -1 | 1): void =>
      this.ctx.router.push({ section: 'suspensions', page: 'catalogue', path: [stepPage(this.choice.page.id, direction).id], query: this.sceneQuery() });
    this.$('susp-prev').addEventListener('click', () => go(-1));
    this.$('susp-next').addEventListener('click', () => go(1));
    this.$('susp-open-table').addEventListener('click', () => this.openTable());
    // The view is the shell's and outlives this section: another section's choice is not drawn here until it is back.
    view.onChange((mode) => {
      if (!this.shown) return;
      if (this.onStage === 'roll') this.rollScene.current?.setView(mode);
      else if (this.onStage === 'pitch') this.pitchScene.current?.setView(mode);
      else if (this.onStage === 'lap') this.lapScene.current?.setView(mode);
      else if (this.onStage === 'axle') this.solidScene.current?.setView(mode);
      else if (this.onStage === 'handling') this.handlingScene.current?.setView(mode);
      else if (this.onStage === 'steering') this.steeringScene.current?.setView(mode);
      else this.stagedModel()?.setView(mode);
    });
  }

  /** The scene in the address of another page: none when it is this page's default. */
  private sceneQuery(): Record<string, string> {
    return this.scene === defaultSceneOf(this.pageScenes) ? {} : { s: this.scene };
  }

  /** The solid axle's rig, for checks in the browser. */
  get solid(): SolidScene {
    return this.solidScene;
  }

  /** The wheel's mass of the rough road and the shaker (their step 4). */
  setRideMass(kg: number): void {
    this.road.edit({ unsprungKg: kg });
    this.shaker.setUnsprung(this.road.scene.unsprungKg);
    setSegment(this.$('susp-ride-mass'), String(this.road.scene.unsprungKg));
    this.dirty = true;
  }

  private editBump(patch: Partial<BumpScene>): void {
    this.bump = clampScene({ ...this.bump, ...patch });
    this.dirty = true;
  }

  /** Drives over the obstacle again from rest. */
  /** The table of all the suspensions, the page and car shown marked. */
  private openTable(): void {
    this.ctx.slots.table.show(t('Усі підвіски'), allTableHtml(this.choice));
  }

  private restart(): void {
    this.tau = 0;
    this.clockAge = Infinity;
    this.setPaused(false);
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
    this.travelScene.setCorner(this.choice, resolved, untouched?.axle ?? null, this.tieDzM, this.removed);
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
    this.model.setExplode(Number(this.$<HTMLInputElement>('susp-explode').value));
    this.model.setOverlays({ forces: !this.removed.length && this.$<HTMLInputElement>('susp-forces').checked, laser: this.$<HTMLInputElement>('susp-laser').checked });
    this.model.setLinksRemoved(this.removed);
    if (this.scene === 'bump') this.model.setRoad(new EventRoad(this.run?.trace.events ?? []));
    // The rough road's run goes onto the new model on the next frame.
    this.roadShown = null;
  }

  /** The rough road or the shaker resolves the corner on its own wheel; the model and the panel show that corner. */
  private applyRide(scene: 'road' | 'shaker'): void {
    const ride = scene === 'road' ? this.road : this.shaker;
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
    if (scene === 'springs') this.springs.setCorner(resolved);
    else this.active.setCorner(resolved);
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
    const choice = choiceOf(route.path);
    const asked = sceneOf(route.query);
    const scene = sceneOn(asked, pageScenesOf(choice.page), SteeringScene.offered(choice));
    // A scene this page does not have (a corner scene on a twist-beam or solid-axle page) leaves the address for the
    // page's own.
    const fix = scene !== asked && 's' in route.query;
    this.setChoice(choice);
    // The lap scene takes the page's car when it is one of the oil page's, and a link's tyres and place on the lap.
    if (scene === 'lap') {
      this.lapScene.open(this.choice.car?.link.car ?? null, route.query);
      // The tyres the scene kept from before stay in the address, whatever link brought the visitor here.
      this.ctx.router.replace({ query: { ...route.query, ...this.lapScene.addressKeys() } });
    }
    if (this.shown) {
      this.setScene(scene, fix);
      return;
    }
    this.shown = true;
    document.body.classList.toggle(SOLID_PAGE_CLASS, !!choice.page.solid);
    document.body.classList.toggle(NO_STEERING_CLASS, !this.steeringScene.available);
    const { stage, slots, audio, keys, view } = this.ctx;
    audio.suspend();
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    const attribute = (el: Element | null, name: string, value: string): (() => void) | null =>
      el && this.borrow(() => el.getAttribute(name), (v) => (v === null ? el.removeAttribute(name) : el.setAttribute(name, v)), value);
    const panelToggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    this.borrowed = [
      this.borrow(() => document.title, (v) => (document.title = v), t('Підвіски. Анатомія авто')),
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Налаштувати')),
      this.borrow(() => canvas.getAttribute('aria-label'), (v) => (v === null ? canvas.removeAttribute('aria-label') : canvas.setAttribute('aria-label', v)), t('Тривимірна модель підвіски. Перетягуй, щоб обертати, коліщатком наближай.')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), true),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), 0.68),
      // A corner is studied, not shown off: it stands still unless the visitor turns it.
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
    ];
    // The skeleton names the right panel and its button after the engine, and the scale bar speaks of engines.
    if (panelToggle) this.borrowed.push(this.borrow(() => panelToggle.textContent ?? '', (v) => (panelToggle.textContent = v), t('Налаштувати')));
    for (const giveBack of [
      attribute(slots.root.querySelector('#panel'), 'aria-label', t('Налаштувати')),
      attribute(slots.root.querySelector('.scale-bar'), 'title', t('Довжина цього відрізка в натурі')),
    ]) {
      if (giveBack) this.borrowed.push(giveBack);
    }
    // The body's classes are another section's modes (the engine designer's, the dyno's) but for the shell's own.
    const body = document.body;
    const own = [BODY_CLASS, ...[PANEL_CLOSED, SOLID_PAGE_CLASS, NO_STEERING_CLASS].filter((c) => body.classList.contains(c))].join(' ');
    this.borrowed.push(this.borrow(() => body.className, (v) => (body.className = v), own));
    // The shared first-visit hint stands above the tools row by --tools-h, which the engine pages measure for theirs.
    const rootStyle = document.documentElement.style;
    this.borrowed.push(this.borrow(() => rootStyle.getPropertyValue('--tools-h'), (v) => (v ? rootStyle.setProperty('--tools-h', v) : rootStyle.removeProperty('--tools-h')), ''));
    slots.partCard.hidden = true;
    stage.setModel(this.model, { home: HOME });
    this.onStage = 'corner';
    this.model.setView(view.mode);
    keys.use(SUSPENSION_KEY_CONTEXTS);
    this.setScene(scene, fix);
  }

  /** Shows a scene: its controls, its dash and its choice of time; `record` writes it into the address. */
  private setScene(scene: SceneId, record = true): void {
    const beam = this.isBeam;
    const want =
      scene === 'roll' || scene === 'pitch' || scene === 'tyre' || scene === 'lap' || scene === 'axle' || scene === 'handling' || scene === 'steering'
        ? scene
        : scene === 'travel' && beam
          ? 'beam'
          : 'corner';
    const changed = scene !== this.scene || !document.body.classList.contains(`susp-scene-${scene}`) || want !== this.onStage;
    const time = this.ctx.time;
    if (changed && this.scene === 'bump' && scene !== 'bump') this.bumpTime = { mode: time.mode, factor: time.factor };
    this.scene = scene;
    const body = document.body;
    body.classList.toggle('susp-scene-bump', scene === 'bump');
    body.classList.toggle('susp-scene-road', scene === 'road');
    body.classList.toggle('susp-scene-shaker', scene === 'shaker');
    body.classList.toggle('susp-scene-travel', scene === 'travel');
    body.classList.toggle('susp-scene-roll', scene === 'roll');
    body.classList.toggle('susp-scene-pitch', scene === 'pitch');
    body.classList.toggle('susp-scene-tyre', scene === 'tyre');
    body.classList.toggle('susp-scene-lap', scene === 'lap');
    body.classList.toggle('susp-scene-springs', scene === 'springs');
    body.classList.toggle('susp-scene-active', scene === 'active');
    body.classList.toggle('susp-scene-axle', scene === 'axle');
    body.classList.toggle('susp-scene-handling', scene === 'handling');
    body.classList.toggle('susp-beam', beam);
    body.classList.toggle('susp-scene-steering', scene === 'steering');
    setSegment(this.$('susp-scene'), scene);
    // On a phone the switch scrolls sideways: the scene shown is brought into it.
    const switcher = this.$('susp-scene');
    const pressed = switcher.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (pressed && switcher.scrollWidth > switcher.clientWidth) switcher.scrollLeft = Math.max(0, pressed.offsetLeft - switcher.offsetLeft - 8);
    this.$('susp-dash').hidden = scene !== 'bump';
    this.$('susp-travel-dash').hidden = scene !== 'travel' || beam;
    this.$('susp-beam-dash').hidden = scene !== 'travel' || !beam;
    this.$('susp-roll-dash').hidden = scene !== 'roll';
    this.$('susp-pitch-dash').hidden = scene !== 'pitch';
    this.$('susp-lap-dash').hidden = scene !== 'lap';
    this.$('susp-solid-dash').hidden = scene !== 'axle';
    this.$('susp-handling-dash').hidden = scene !== 'handling';
    this.$('susp-road-dash').hidden = scene !== 'road';
    this.$('susp-shaker-dash').hidden = scene !== 'shaker';
    this.$('tyre-dash').hidden = scene !== 'tyre';
    this.$('susp-springs-dash').hidden = scene !== 'springs';
    this.$('susp-active-dash').hidden = scene !== 'active';
    this.$('susp-steer-dash').hidden = scene !== 'steering';
    this.writeHeading();
    if (record) {
      const s = scene === defaultSceneOf(this.pageScenes) ? null : scene;
      this.ctx.router.replace({ query: { s, ...(scene === 'lap' ? this.lapScene.addressKeys() : {}) } });
    }
    this.syncTravelSlider();
    // Another page keeps the scene and the dash but not always the tools row (a solid-axle page's steering scene has
    // one line, a corner page's three): the hint above the row is placed again even when no size changes, once the
    // scene has written its tools (its next frame).
    requestAnimationFrame(() => this.measureTools());
    if (!changed) return;
    // Each scene resolves the corner its own way (the bump's wheels, the ride scenes' mass): again on the next frame.
    this.dirty = true;
    // The roll, pitch, tyre, lap, handling and steering scenes, the solid axle's rig and the twist beam have models of their own:
    // the corner waits off the stage, not disposed.
    this.putOnStage(want);
    this.syncTravelSlider();
    // One explode slider serves the corner and the tyre: a new scene starts both assembled, so the slider never shows
    // what the model on the stage does not.
    this.$<HTMLInputElement>('susp-explode').value = '0';
    this.model.setExplode(0);
    this.tyre.model.setExplode(0);
    this.beamScene.model?.setExplode(0);
    // The links taken away belong to the travel scene: the obstacle, the rough road and the shaker need the whole linkage.
    if (scene !== 'travel' && this.removed.length) this.setLinks([]);
    if (scene === 'roll' || scene === 'pitch' || scene === 'lap' || scene === 'axle' || scene === 'handling' || scene === 'steering') {
      // The roll, pitch, lap and handling scenes play in true time and may be slowed down. The rig and the steering
      // stand still.
    } else if (scene === 'bump') {
      this.model.setRoad(new EventRoad(this.run.trace.events));
      this.restart();
    } else if (scene === 'road') {
      this.model.setRoad(this.road.road);
      this.road.restart();
    } else if (scene === 'shaker' || scene === 'springs') {
      this.model.setRoad(null);
    } else if (scene === 'tyre') {
      this.model.setRoad(null);
      this.tyre.show();
    } else if (scene === 'active') {
      // The run's road goes onto the model when it is ready.
      this.activeRoadShown = null;
      this.model.setRoad(null);
      this.active.restart();
    } else {
      this.model.setRoad(null);
      this.readout();
    }
    time.refresh();
    // The first bump scene opens slowed down ten times (step 1); after that the visitor's choice of time stands, and
    // the rig's true time, which the rig alone forced, does not replace it.
    if (scene === 'bump' && !this.openedSlow) {
      this.openedSlow = true;
      time.set('slowdown', OPENING_FACTOR);
    } else if (scene === 'bump' && this.bumpTime) {
      time.set(this.bumpTime.mode, this.bumpTime.factor);
    }
    // The dash comes or goes and the tools row changes: the corner is framed again above them.
    this.ctx.panels.relayout();
  }

  /** Sets a shared value for as long as the section is shown, and gives back what restores it. */
  private borrow<T>(get: () => T, set: (value: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }

  /** The page's heading, or the tyre's in the tyre scene. */
  private writeHeading(): void {
    const { title, sub } = this.scene === 'tyre' ? TYRE_HEADING : this.heading;
    this.$('susp-title').textContent = title;
    this.$('susp-sub').textContent = sub;
  }

  /** The model on the stage but a roll, pitch, lap, handling or rig model: the corner, the tyre or the beam. */
  private stagedModel(): CornerModel | TyreScene['model'] | TwistBeamModel | null {
    return this.onStage === 'tyre' ? this.tyre.model : this.onStage === 'beam' ? this.beamScene.model : this.onStage === 'corner' ? this.model : null;
  }

  /**
   * Gives the stage to the corner, the roll scene, the pitch scene, the tyre, the lap scene, the handling scene, the
   * solid axle's rig or the twist beam; the model leaving it waits, not disposed (but a roll, pitch, lap, handling or
   * rig model).
   */
  private putOnStage(want: 'corner' | 'roll' | 'pitch' | 'tyre' | 'lap' | 'axle' | 'handling' | 'beam' | 'steering'): void {
    if (want === this.onStage) return;
    const { stage, view, slots } = this.ctx;
    if (this.onStage === 'roll') this.dropRollModel();
    else if (this.onStage === 'pitch') this.dropPitchModel();
    else if (this.onStage === 'lap') this.dropLapModel();
    else if (this.onStage === 'axle') this.dropSolidModel();
    else if (this.onStage === 'handling') this.dropHandlingModel();
    else if (this.onStage === 'steering') this.dropSteeringModel();
    else {
      const leaving = this.stagedModel();
      if (leaving) stage.release(leaving);
    }
    slots.partCard.hidden = true;
    this.onStage = want;
    if (want === 'roll') this.rollScene.enter();
    else if (want === 'pitch') this.pitchScene.enter();
    else if (want === 'lap') this.lapScene.enter();
    else if (want === 'axle') this.solidScene.enter();
    else if (want === 'handling') this.handlingScene.enter();
    else if (want === 'steering') this.steeringScene.enter();
    else {
      const model = want === 'tyre' ? this.tyre.model : want === 'beam' ? this.beamScene.model : this.model;
      if (!model) return;
      stage.setModel(model, { home: want === 'tyre' ? TYRE_HOME : want === 'beam' ? BEAM_HOME : HOME, ...(want === 'beam' ? { frameScale: this.beamFrame } : {}) });
      model.setView(view.mode);
    }
  }

  private get beamFrame(): number {
    return this.small ? BEAM_FRAME.small : BEAM_FRAME.wide;
  }

  /** Puts a new model of the beam on the stage in place of the last one, if the beam is shown; false otherwise. */
  private showBeamModel(model: TwistBeamModel, keep: boolean): boolean {
    if (!this.shown || this.onStage !== 'beam') return false;
    this.ctx.stage.setModel(model, { home: BEAM_HOME, keepCamera: keep, keepScale: keep, frameScale: this.beamFrame });
    model.setView(this.ctx.view.mode);
    model.setExplode(Number(this.$<HTMLInputElement>('susp-explode').value));
    return true;
  }

  /** Puts the roll scene's model on the stage in place of whatever roll model was there. */
  private showRollModel(model: RollModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'roll') return;
    // An axle view frames the ground slab and the instant centres' lines; a twist beam (a beam page's rear axle) has no
    // instant centres, so on a phone it would stand closer than a corner page's axle and lose its wheels at the edges.
    const frameScale = this.isBeam && model.view === 'rear' ? this.beamFrame : 1;
    this.ctx.stage.setModel(model, { home: ROLL_HOME[model.view], keepCamera: keep, keepScale: keep, frameScale });
    model.setView(this.ctx.view.mode);
  }

  /** Puts the pitch scene's model on the stage in place of whatever pitch model was there. */
  private showPitchModel(model: PitchModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'pitch') return;
    // The whole car from the side is long: on a phone's narrow stage it is framed from farther away.
    const narrow = window.matchMedia('(max-width: 860px)').matches;
    this.ctx.stage.setModel(model, { home: PITCH_HOME[this.pitchScene.pitchView], keepCamera: keep, keepScale: keep, frameScale: narrow ? 1.3 : 1 });
    model.setView(this.ctx.view.mode);
  }

  /** Takes the pitch model off the stage and frees it. */
  private dropPitchModel(): void {
    const pitch = this.pitchScene.current;
    if (pitch) {
      this.ctx.stage.release(pitch);
      pitch.dispose();
    }
    this.pitchScene.leave();
    this.onStage = 'corner';
  }

  /** Puts the lap scene's model on the stage in place of the one there. */
  private showLapModel(model: LapModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'lap') return;
    this.ctx.stage.setModel(model, { home: LAP_HOME, keepCamera: keep, keepScale: keep });
    model.setView(this.ctx.view.mode);
  }

  /** Takes the lap model off the stage and frees it. */
  private dropLapModel(): void {
    const lap = this.lapScene.current;
    if (lap) {
      this.ctx.stage.release(lap);
      lap.dispose();
    }
    this.lapScene.leave();
    this.onStage = 'corner';
  }

  /** Puts the solid axle's rig on the stage in place of whatever was there. */
  private showSolidModel(model: SolidRigModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'axle') return;
    // A whole axle is wider than a corner: on a phone's narrow stage it is framed from farther away.
    const narrow = window.matchMedia('(max-width: 860px)').matches;
    this.ctx.stage.setModel(model, { home: SOLID_HOME, keepCamera: keep, keepScale: keep, frameScale: narrow ? 1.5 : 1 });
    model.setView(this.ctx.view.mode);
  }

  /** Puts the steering scene's model on the stage in place of whatever was there. */
  private showSteeringModel(model: SteeringModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'steering') return;
    const narrow = window.matchMedia('(max-width: 860px)').matches;
    this.ctx.stage.setModel(model, { home: STEER_HOME, keepCamera: keep, keepScale: keep, frameScale: narrow ? 1.4 : 1 });
    model.setView(this.ctx.view.mode);
  }

  /** Takes the steering model off the stage and frees it. */
  private dropSteeringModel(): void {
    const model = this.steeringScene.current;
    if (model) {
      this.ctx.stage.release(model);
      model.dispose();
    }
    this.steeringScene.leave();
    this.onStage = 'corner';
  }

  /** The steering scene, for checks in the browser. */
  get steering(): SteeringScene {
    return this.steeringScene;
  }

  /** Takes the rig's model off the stage and frees it. */
  private dropSolidModel(): void {
    const model = this.solidScene.current;
    if (model) {
      this.ctx.stage.release(model);
      model.dispose();
    }
    this.solidScene.leave();
    this.onStage = 'corner';
  }

  /** Puts the handling scene's model on the stage in place of whatever handling model was there. */
  private showHandlingModel(model: HandlingModel, keep: boolean): void {
    if (!this.shown || this.onStage !== 'handling') return;
    this.ctx.stage.setModel(model, { home: HANDLING_HOME, keepCamera: keep, keepScale: keep });
    model.setView(this.ctx.view.mode);
  }

  /** Takes the handling model off the stage and frees it. */
  private dropHandlingModel(): void {
    const model = this.handlingScene.current;
    if (model) {
      this.ctx.stage.release(model);
      model.dispose();
    }
    this.handlingScene.leave();
    this.onStage = 'corner';
  }

  /** Takes the roll model off the stage and frees it; the corner's goes back on. */
  private dropRollModel(): void {
    const roll = this.rollScene.current;
    if (roll) {
      this.ctx.stage.release(roll);
      roll.dispose();
    }
    this.rollScene.leave();
    this.onStage = 'corner';
  }

  leave(_to: Route): void {
    if (!this.shown) return;
    this.shown = false;
    const { stage, slots, time } = this.ctx;
    if (this.onStage === 'roll') this.dropRollModel();
    else if (this.onStage === 'pitch') this.dropPitchModel();
    else if (this.onStage === 'lap') this.dropLapModel();
    else if (this.onStage === 'axle') this.dropSolidModel();
    else if (this.onStage === 'handling') this.dropHandlingModel();
    else if (this.onStage === 'steering') this.dropSteeringModel();
    else {
      const leaving = this.stagedModel();
      if (leaving) stage.release(leaving);
    }
    this.onStage = 'corner';
    slots.partCard.hidden = true;
    time.clock(null);
    this.clockShown = Number.NaN;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  frame(dt: number): void {
    const started = performance.now();
    if (this.dirty) this.apply();
    const time = this.ctx.time;
    const frozen = time.frozen;
    if (this.scene === 'bump') this.bumpFrame(frozen ? null : dt);
    else if (this.scene === 'roll') this.rollScene.frame(frozen ? 0 : dt);
    else if (this.scene === 'pitch') this.pitchScene.frame(frozen ? 0 : dt);
    else if (this.scene === 'tyre') this.tyre.frame();
    else if (this.scene === 'lap') this.lapScene.frame(frozen ? 0 : dt);
    else if (this.scene === 'axle') this.solidScene.frame(frozen ? 0 : dt);
    else if (this.scene === 'handling') this.handlingScene.frame(frozen ? 0 : dt);
    else if (this.scene === 'steering') this.steeringScene.frame(frozen ? 0 : dt);
    else if (isRideScene(this.scene)) this.rideFrame(this.scene, frozen ? null : dt);
    else if (this.scene === 'springs') {
      if (!this.springs.frame(this.frameData)) rigFrame(this.resolved, this.resolved.staticTravelM, this.frameData);
      this.model.update(this.frameData);
    } else if (this.scene === 'active') this.activeFrame(frozen ? null : dt);
    else if (this.isBeam) this.beamScene.frame();
    else {
      rigFrame(this.resolved, this.travel, this.frameData);
      this.frameData.rack = this.rack;
      this.clock += frozen ? 0 : dt;
      this.model.setWobble(this.travelScene.wobble(this.travel, this.clock, this.wobble));
      this.model.update(this.frameData);
      this.travelScene.frame(this.travel, this.rack);
    }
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
    const sim = dt === null ? null : dt * (time.mode === 'slowdown' ? time.factor : 1);
    let shown: boolean;
    let clock: number;
    if (scene === 'road') {
      this.road.compute();
      // A new run swaps its road in when it is ready.
      if (this.road.road !== this.roadShown) {
        this.roadShown = this.road.road;
        this.model.setRoad(this.roadShown);
      }
      shown = this.road.frame(sim, this.frameData);
      clock = this.road.clockS;
    } else {
      this.shaker.compute();
      shown = this.shaker.frame(sim, this.frameData);
      clock = this.shaker.clockS;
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
    const active = this.active;
    active.compute();
    if (active.road !== this.activeRoadShown) {
      this.activeRoadShown = active.road;
      this.model.setRoad(this.activeRoadShown);
    }
    if (!active.frame(dt === null ? null : dt * (time.mode === 'slowdown' ? time.factor : 1), this.frameData)) {
      rigFrame(this.resolved, this.resolved.staticTravelM, this.frameData);
      this.frameData.roadLift = 0;
    }
    this.model.update(this.frameData);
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
      if (this.tau > end + HOLD_S) this.tau = 0;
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
    const px =
      this.scene === 'bump'
        ? DASH_PX
        : this.scene === 'roll'
          ? ROLL_DASH_PX
          : this.scene === 'pitch'
          ? PITCH_DASH_PX
          : this.scene === 'axle'
            ? SOLID_DASH_PX
            : this.scene === 'steering'
              ? STEER_DASH_PX
            : this.scene === 'tyre'
              ? TYRE_DASH_PX
              : this.scene === 'lap'
                ? LAP_DASH_PX
                : this.scene === 'handling'
                  ? HANDLING_DASH_PX
                : isRideScene(this.scene)
                  ? RIDE_DASH_PX[this.scene]
                  : this.scene === 'springs' || this.scene === 'active'
                    ? STAND_DASH_PX[this.scene]
                    : TRAVEL_DASH_PX;
    const dash = viewport.small ? px.small : px.wide;
    this.small = viewport.small;
    return { right: 380, left: 0, dash, rightLabel: t('Налаштувати') };
  }

  laidOut(): void {
    this.strip.resize();
    this.travelScene.resize();
    this.road.resize();
    this.shaker.resize();
    this.springs.resize();
    this.active.resize();
    this.rollScene.resize();
    this.pitchScene.resize();
    this.tyre.resize();
    this.lapScene.resize();
    this.solidScene.resize();
    this.handlingScene.resize();
    this.beamScene.resize();
    this.steeringScene.resize();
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
    // The rig holds the wheel still: true time is all there is. The bump scene adds the slow-down ×k with its clock.
    return this.scene === 'bump' || this.scene === 'roll' || this.scene === 'pitch' || this.scene === 'lap' || this.scene === 'handling' || this.scene === 'active' || isRideScene(this.scene)
      ? { modes: ['real', 'slowdown'], slowdown: SLOWDOWN }
      : { modes: ['real'] };
  }

  /** The numbers under the panel's heading and beside the slider, for the travel the rig holds. */
  private readout(): void {
    const q = this.travel;
    const axle = this.resolved.axle;
    rigFrame(this.resolved, q, this.frameData);
    const mm = t('{value} мм', { value: signed(q * 1000, 0) });
    this.$('susp-travel-value').textContent = mm;
    this.$('susp-r-travel').textContent = mm;
    let camber = axle.value('camber', q);
    let toe = axle.value('toe', q);
    if (this.rack !== 0 && this.scene === 'travel') {
      // The steering turns the wheel off the table's rack-0 values: the numbers say what the lasers show.
      axle.tablePose(q, this.rackPose);
      if (axle.solver.solve(this.rackPose, q, this.rack, 30).ok) {
        axle.measure(this.rackPose, q, this.rack, this.rackSample);
        camber = this.rackSample.camber;
        toe = this.rackSample.toe;
      }
    }
    this.$('susp-r-camber').textContent = `${signed(camber * DEG, 2)}°`;
    this.$('susp-r-toe').textContent = `${signed(toe * DEG, 2)}°`;
    this.$('susp-r-spring-len').textContent = t('{value} мм', { value: plain(axle.value('springLen', q) * 1000, 0) });
    this.$('susp-r-spring').textContent = t('{value} кН', { value: plain(this.frameData.springN / 1000, 2) });
  }
}
