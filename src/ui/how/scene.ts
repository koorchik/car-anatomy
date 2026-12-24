// The 3D of «How a car works»: one car stands on the stage for the whole route (CarAssembly, as in the overview), and a
// step only moves the camera, puts a system in focus and sets the engine going or at rest. A chunk of its own: the
// page's card is on the screen before it has come (page.ts).
//
// Motion. On the first six steps the car stands on a lift (drawn as a faint outline) with its wheels hanging. On the
// first two the crank turns slowly by itself or by the visitor's hand (HandCrank). From the third the car is on the
// crank of the shared Drive, as in the overview's «On the lift» (LiftDrive), and the route's driver (LiveDriver) works
// it for the step; it is put on once, on the first of these steps, and stays through all six, so the engine started on
// the third goes on turning the clutch, the gearbox and the wheels. Every angle of the picture is kept in `turned`, so
// it goes on from where it stands whatever turns it, and Pace eases the speed from one step's to the next's.
//
// After the sixth step the car comes down to the floor and off the crank. On steps 7 to 9 the floor is a road and the
// car goes through recorded runs (road.ts); until their code has come the parts are at rest. On the last step it is up on
// the lift again, in gear, and its engine turns the wheels at the speed of «Readable» time at idle; there another car
// may stand in its place (whole-car.ts), and every other step has the route's own back.

import type * as THREE from 'three';
import { CAR_BANDS, CarAssembly, carFrame, carInputs, type CarFrame } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { ClutchDisc } from '../../scene/car/clutch-disc.ts';
import type { LiftRig } from '../../scene/car/lift-model.ts';
import { PushArrow } from '../../scene/car/push-arrow.ts';
import { memberAngles, poseAt, type TablePose } from '../../drivetrain/table-drive.ts';
import { cyclePhase, type Cylinder } from '../../engine/kinematics.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { PistonAnchors } from '../../scene/systems/anchors.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { SectionContext } from '../../shell/section.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { RAD_PER_DEG, radToDeg, RPM_PER_RAD_S, type Degrees, type Radians, type Rpm } from '../../shared/units.ts';
import { LIFT } from '../../vehicle/lift.ts';
import { partCards, systemCards } from '../car/cards.ts';
import { bringModelParts } from '../car/model-parts.ts';
import { overviewFrameScale } from '../car/frame.ts';
import type { LiftDrive, TurnedAngles } from '../car/lift-drive.ts';
import { discRpm, drives, gasPush, isLive, Pace, type HowLive, type LiveReading, type PushShape } from './live.ts';
import { HOW_PARTS } from './part-words.ts';
import { FIRE_ROOM, litKeys, shaftEnd, stepBox, showStep } from './places.ts';
import type { HowFire } from './fire.ts';
import type { HowRoad } from './road.ts';
import { isRoadStep, type RoadChoice } from './road-steps.ts';
import { HOW_CAR, HOW_STEPS, type HowStep, type HowStepId } from './steps.ts';
import type { PagePoint } from './turn-dials.ts';
import { buildGuest, disposeGuest, GearedCar, ghostLift, nextFrame, type Guest } from './whole-car.ts';

/** From the front left and a little above, as in the overview: the last step's direction. */
const HOME = HOW_STEPS[HOW_STEPS.length - 1]!.from;
/** How far back the camera stands: the whole car, and a part with a little room round it (Stage.fitScale). */
const FIT = { whole: 0.82, wholePhone: 0.76, part: 1.12 } as const;
/** The first picture is the whole car for this long, then the camera flies into the step's part, more slowly than between two steps. */
const OPENING = { waitS: 0.7, flightS: 1.6 } as const;
/** How quickly the engine comes up to speed or runs down on screen, a share a second. */
const SPIN_RATE = 3;
/** How fast the car comes down to the floor or goes up, m/s: seen, and over soon after the camera has landed. */
const LIFT_SPEED = 0.28;
/** The share of real time the two slow steps start and end at, about their own crank speed at idle. */
const SLOW_SHARE = 0.015;

/** The steps the car hangs on the lift: those its drivetrain turns on. */
const raised = (step: HowStep): boolean => isLive(step.id) || !step.system;

/** The Drive's side of the lift with the engine's torque map, which needs its own dictionary: fetched after the car. */
const loadDrive = () => withDictionaries(['presets'], () => import('../car/lift-drive.ts'));

/** The computed fire of the first two steps: the cylinder's page has its words, and the air of the engine is the designer's. */
const loadFire = () => withDictionaries(['engines', 'presets', 'cylinder'], () => import('./fire.ts'));

/** The first two steps look into one cylinder. */
const looksInside = (id: HowStepId): boolean => id === 'fuel' || id === 'piston';

/** Seconds into a step, the camera landed and the card being read, when the looks of the steps beside it are made ready. */
const WARM_AFTER_S = 1.4;

/**
 * Makes the shaders of the stage as it is dressed at the call, or of a `part` not on it yet. A driver leaves the last of the work to a
 * shader's first use, so each is used once here, one a frame, or all of them would hold the frame that first draws them.
 */
async function readyShaders({ renderer, camera, scene }: SectionContext['stage'], part?: THREE.Object3D): Promise<void> {
  const known = new Set(renderer.info.programs);
  // A shader is made for a number of lights. Those of something already on the stage are among the scene's, and named
  // apart from it they would count twice.
  if (part) renderer.compile(part, camera, scene);
  else renderer.compile(scene, camera);
  const made = renderer.info.programs!.filter((p) => !known.has(p)) as Array<THREE.WebGLProgram & { isReady(): boolean }>;
  for (const program of made) {
    // Left meanwhile with the material that asked for it, it is gone.
    do await nextFrame();
    while (renderer.info.programs!.includes(program) && !program.isReady());
    if (renderer.info.programs!.includes(program)) program.getUniforms();
  }
}

export class HowScene {
  readonly model: CarAssembly;
  private readonly ctx: SectionContext;
  private readonly frameState = carFrame();
  private readonly live: HowLive;
  /** The gearbox in neutral, turned by the page itself. */
  private readonly neutral: TablePose;
  /** The route's car whole and in gear, as the last step turns it. */
  private readonly geared: GearedCar;
  /** Another car in its place on the last step, and which one the visitor has asked for last. */
  private guest: Guest | null = null;
  private asked = 0;
  /** The words for the parts of each car shown, worked out once. */
  private readonly partWords = new WeakMap<CarAssembly, ReturnType<typeof partCards>>();
  /** The angles of the picture, whoever turns it. */
  private readonly turned: TurnedAngles;
  private readonly delta: number[];
  /** The gearbox's input shaft among them. */
  private readonly input: number;
  /** The cylinder the first two steps show, and what its push needs. */
  private readonly front: Cylinder;
  private readonly shape: PushShape;
  private readonly arrow: PushArrow;
  private readonly clutch: ClutchDisc;
  private readonly rig: LiftRig;
  /** The car on the crank, from the third step on, and its code on the way. */
  private lifted: LiftDrive | null = null;
  private loading: Promise<void> | null = null;
  /** The computed fire in the front cylinder; null until its code has come (fire.ts), and until its first cycle has the engine's own gas shows. */
  fire: HowFire | null = null;
  private fireLoading: Promise<void> | null = null;
  /** The cycles still to be worked out, and what takes that work off the page's idle time. */
  private fireWork: Generator<void, void, void> | null = null;
  private dropFireWork: (() => void) | null = null;
  /** The intake is glass now: it stands before the cylinder the first two steps look into. */
  private opened = false;
  private height: number = LIFT.heightM;
  private readonly pace = new Pace(SLOW_SHARE);
  private readonly reading: { -readonly [K in keyof LiveReading]: LiveReading[K] } = { state: 'off', gear: 'N', wheels: new Float64Array(4) };
  private step: HowStep | null = null;
  /** What the step's card speaks of, lit. */
  private light: ReturnType<typeof showStep> = null;
  private phone = false;
  /** The stage is narrower than it is high, and the whole car is framed from farther away. */
  private narrow = false;
  private onStage = false;
  /** Share of the readable speed the engine turns at now, where no step's control turns it. */
  private spin = 0;
  /** Seconds left of the whole car before the opening flight; null when there is none. */
  private opening: number | null = null;
  /** The visitor has turned or zoomed the picture since the step came: a new layout keeps their view. */
  private held = false;
  private homedFor: FreezeOptions | null = null;
  /** Seconds the step has been shown while the looks beside it are still to be made ready; null once they are. */
  private readFor: number | null = null;
  /** The looks whose shaders are there: a step in a view and a layout. */
  private readonly warmed = new Set<string>();
  /** Steps 7 to 9 on the road (road.ts); null until its chunk has come. */
  private road: HowRoad | null = null;

  constructor(ctx: SectionContext, live: HowLive) {
    this.ctx = ctx;
    this.live = live;
    registerParts(BODY_PARTS);
    registerParts(CAR_PARTS);
    bringModelParts();
    this.model = new CarAssembly(carInputs(HOW_CAR));
    this.neutral = poseAt(this.model.gearboxModel.box, 'N', 0);
    this.turned = { theta: 0, wheels: new Float64Array(4), angles: this.neutral.angles };
    this.geared = new GearedCar(this.model, this.frameState, this.turned);
    this.delta = this.neutral.angles.slice();
    const { box } = this.model.gearboxModel;
    this.input = box.members.indexOf(box.spec.input);
    this.frameState.gearbox = this.neutral;
    this.frameState.engine.held = false;
    this.model.update(this.frameState);
    const { engine } = this.model;
    const anchors = this.model.engineModel.systemsAnchors() as PistonAnchors;
    const anchor = anchors.cylinders.reduce((a, b) => (b.z > a.z ? b : a));
    this.front = engine.cylinders.find((c) => c.n === anchor.n)!;
    this.shape = { lambda: engine.r / engine.l, compression: engine.spec.compression };
    this.arrow = new PushArrow(engine, this.front, anchor);
    this.clutch = new ClutchDisc(this.model);
    this.clutch.group.visible = false;
    this.rig = ghostLift(this.model);
    const canvas = ctx.stage.renderer.domElement;
    const hold = (): void => {
      if (!this.onStage) return;
      this.held = true;
      // A hand on the picture takes it from the opening flight too.
      this.opening = null;
    };
    canvas.addEventListener('pointerdown', hold);
    canvas.addEventListener('wheel', hold, { passive: true });
  }

  /** The step shown now. */
  get current(): HowStep | null {
    return this.step;
  }

  /** The car on the stage: the route's own, or on the last step the one put in its place. */
  get shown(): CarAssembly {
    return this.guest?.model ?? this.model;
  }

  /**
   * Puts another car on the last step, under the same camera and as large as it is beside the present one, which goes on
   * turning until the other is ready. False when the visitor has asked for something else meanwhile.
   */
  async putCar(id: string): Promise<boolean> {
    const asked = ++this.asked;
    if (id === this.shown.car.id) return true;
    let guest: Guest | null = null;
    if (id !== HOW_CAR) {
      const { stage, view } = this.ctx;
      try {
        guest = await buildGuest(id, stage, () => this.shown, () => view.mode, () => asked !== this.asked);
      } catch (error) {
        // One the visitor no longer waits for has nothing to say on the card.
        if (asked === this.asked) throw error;
        console.error(error);
      }
      if (!guest) return false;
    }
    this.exchange(guest);
    this.lightUp(this.step!);
    return true;
  }

  /**
   * What the parts answer a click with: the ones the route speaks of in its own words (part-words.ts), what else is lit or
   * in the system in focus with its own card, the rest with their system's, in the overview's words for the car shown. The
   * 911's coolers lie over its engine, not at a radiator in the nose. A part of lightUp: another view and another screen
   * lay the light on again, and what is lit may differ.
   */
  private nameParts(focus: HowStep['system']): void {
    const { shown } = this;
    let cards = this.partWords.get(shown);
    if (!cards) this.partWords.set(shown, (cards = partCards(systemCards(shown.car, shown))));
    shown.setCards(cards, focus, litKeys(shown));
    Object.assign(shown.parts, HOW_PARTS);
  }

  /** Changes the car on the stage: a guest in, or (null) the route's own back. The one that leaves is freed, unless it is the route's. */
  private exchange(guest: Guest | null): void {
    const { stage, view, slots } = this.ctx;
    const last = this.guest;
    this.light?.dispose();
    this.light = null;
    stage.release(this.shown);
    this.rigShown.group.removeFromParent();
    this.guest = guest;
    this.lift();
    stage.extras.add(this.rigShown.group);
    stage.setModel(this.shown, { home: HOME, keepCamera: true, keepScale: true, frameScale: overviewFrameScale(this.shown.group) });
    this.shown.setView(view.mode);
    slots.partCard.hidden = true;
    if (last) disposeGuest(last);
  }

  /** The lift under the car shown. */
  private get rigShown(): LiftRig {
    return this.guest?.rig ?? this.rig;
  }

  /** The road of steps 7 to 9 has come: the step shown stands on it at once if it is one of them. `runs`: a test's own. */
  bringRoad(Road: typeof HowRoad, choice: RoadChoice, runs?: HowRoad['runs']): HowRoad {
    this.road = new Road(this.ctx, this.model, this.frameState, this.neutral, choice, runs);
    if (this.onStage) this.standOnRoad();
    // Its own look is among those the steps beside this one need.
    void readyShaders(this.ctx.stage, this.road.look);
    return this.road;
  }

  private standOnRoad(): void {
    const { road } = this;
    if (!road) return;
    const id = this.step?.id;
    const on = this.onStage && id && isRoadStep(id) ? id : null;
    road.show(on);
    // Off the road the car is level on the floor again, and stands as high as the lift has it.
    if (!on) this.lift();
  }

  /** Puts the car on the stage for the step `first`; `opening` shows it whole first, for a visitor who has not seen it yet. */
  enter(opening: boolean, first?: HowStep): void {
    const { stage, view } = this.ctx;
    this.onStage = true;
    this.step = null;
    // The car is framed where the step has it: raised for the first six, as if it had always been.
    this.height = first && raised(first) ? LIFT.heightM : 0;
    // The car the visitor left on the last step waits there; the other steps have the route's own.
    if (this.guest && first?.system) {
      disposeGuest(this.guest);
      this.guest = null;
    }
    this.lift();
    stage.extras.add(this.rigShown.group);
    this.opening = opening && !matchMedia('(prefers-reduced-motion: reduce)').matches ? OPENING.waitS : null;
    stage.fitScale = this.wholeFit;
    stage.setModel(this.shown, { home: HOME, frameScale: overviewFrameScale(this.shown.group) });
    this.shown.setView(view.mode);
  }

  leave(): void {
    if (!this.onStage) return;
    this.onStage = false;
    this.opening = null;
    this.restFire();
    // A car on its way comes no more.
    this.asked++;
    this.standOnRoad();
    this.takeOff();
    this.rigShown.group.removeFromParent();
    this.shown.group.position.y = 0;
    this.ctx.stage.release(this.shown);
  }

  // The computed fire.

  /** Fetches the fire on the steps that show it, after the car is on the screen, and has its cycles worked out while they are shown. */
  private async lightFire(): Promise<void> {
    if (!this.step || !looksInside(this.step.id)) return this.restFire();
    this.fireLoading ??= loadFire()
      .then(({ HowFire }) => {
        const { engine, engineModel } = this.model;
        this.fire = new HowFire(engine, engineModel, this.front, CAR_BANDS.engine, matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.fireWork = this.fire.cycles.work();
        void this.fire.compile((part) => readyShaders(this.ctx.stage, part));
      })
      .catch((error: unknown) => {
        console.error(error);
        this.fireLoading = null;
      });
    await this.fireLoading;
    if (!this.fireWork || this.dropFireWork || !this.onStage || !this.step || !looksInside(this.step.id)) return;
    this.dropFireWork = this.ctx.idle.add(() => {
      const done = this.fireWork!.next().done === true;
      if (done) this.fireWork = this.dropFireWork = null;
      return done;
    });
  }

  /** Off the two steps the work on the cycles waits. */
  private restFire(): void {
    this.dropFireWork?.();
    this.dropFireWork = null;
  }

  // The drivetrain on the crank.

  /** Puts the car on the crank for the steps that drive it, once its code is here; off it for the steps on the floor. */
  private async driveFor(step: HowStep): Promise<void> {
    if (!isLive(step.id)) return this.takeOff(true);
    if (!this.lifted && !this.loading) {
      this.loading = loadDrive()
        .then((module) => {
          this.make = module.LiftDrive;
        })
        .catch((error: unknown) => {
          console.error(error);
          this.loading = null;
        });
    }
    await this.loading;
    const now = this.step;
    if (!this.make || this.lifted || !this.onStage || !now || !drives(now.id)) return;
    const { live } = this;
    const lifted = (this.lifted = new this.make(this.ctx.audio, this.model, this.turned));
    lifted.silence(live.muted);
    const { drive, driven, spec } = lifted;
    live.driver.attach(
      {
        start: () => drive.start(),
        stop: () => drive.stop(),
        pedal: (value) => drive.setPedal(value),
        command: (command) => lifted.command(command),
      },
      spec.control.brakeNm[driven[0]]!,
      driven[0],
      driven[1],
    );
    live.ready = true;
  }

  private make: typeof LiftDrive | null = null;

  /** The car off the crank and the Drive given back, silent for the rest of the route (`quiet`) or as the lift leaves it. */
  private takeOff(quiet = false): void {
    const { lifted, live } = this;
    if (!lifted) return;
    this.lifted = null;
    live.ready = false;
    live.driver.detach();
    lifted.drive.setPedal(0);
    lifted.leave();
    if (quiet) this.ctx.audio.suspend();
    // The gearbox goes on in neutral from the angles it has.
    this.frameState.gearbox = this.neutral;
  }

  /** Heard or not, as the visitor has it now. A press may start the browser's audio, which only a press can. */
  sound(): void {
    const { lifted, live } = this;
    if (!lifted) return;
    lifted.silence(live.muted);
    if (!live.muted) void lifted.drive.ensureAudio();
  }

  /**
   * Where the gearbox's shafts end on the page: the one from the engine and the one to the wheels, for the dials of its
   * step (turn-dials.ts). Null on another step and while the car is still seen whole.
   */
  shaftEnds(): { engine: PagePoint; wheel: PagePoint } | null {
    if (!this.onStage || this.step?.id !== 'gears' || this.opening !== null) return null;
    const { camera, renderer } = this.ctx.stage;
    const { group } = this.model;
    this.shaftsAt ??= [shaftEnd(this.model, 'gbx-input', 1), shaftEnd(this.model, 'gbx-mainshaft', -1)];
    const { width, height } = renderer.domElement.getBoundingClientRect();
    const [engine, wheel] = this.shaftsAt.map((at) => {
      const p = at.clone().add(group.position).project(camera);
      return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height };
    });
    return { engine: engine!, wheel: wheel! };
  }

  private shaftsAt: THREE.Vector3[] | null = null;

  /** The car at its height, and the lift's arms with it. */
  private lift(): void {
    this.shown.group.position.y = this.height * 10;
    this.rigShown.setHeight(this.height);
    this.rigShown.group.visible = this.height > 0.01;
  }

  private get wholeFit(): number {
    return this.narrow ? FIT.wholePhone : FIT.whole;
  }

  /** Brings a step's part into the picture: `durationS` 0 at once, left out as the stage moves. */
  show(step: HowStep, durationS?: number): void {
    const { stage } = this.ctx;
    const last = this.step;
    this.step = step;
    this.held = false;
    if (step.system) {
      this.asked++;
      // Every step but the last is told on the route's own car.
      if (this.guest) this.exchange(null);
      if (last && !last.system) this.frameState.gearbox = this.neutral;
    } else if (last !== step) {
      this.geared.engage();
      this.spin = 0;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.height = raised(step) ? LIFT.heightM : 0;
      this.lift();
    }
    this.lightUp(step);
    this.readFor = 0;
    void this.driveFor(step);
    void this.lightFire();
    // Only the last step, the whole car, turns slowly on show.
    stage.setOrbit(!step.system);
    if (this.opening === null) this.look(durationS);
  }

  /** The camera on the step's part, from the step's side or (`keep`) from where it looks now. */
  private look(durationS?: number, keep = false): void {
    const { stage } = this.ctx;
    const step = this.step;
    if (!step) return;
    const options = { ...(durationS === undefined ? {} : { durationS }), ...(keep ? {} : { direction: step.from }) };
    // Where the step has the car, not where the lift has brought it so far.
    const { position } = this.shown.group;
    const { y } = position;
    position.y = raised(step) ? LIFT.heightM * 10 : 0;
    const box = stepBox(this.shown, step);
    stage.fitScale = box ? FIT.part : this.wholeFit;
    if (box) stage.focus(box, options);
    else stage.focusWhole(options);
    position.y = y;
  }

  /** Another view lays the overview's focus on again, so the step's own light and ghosts follow it. */
  setView(mode: SectionContext['view']['mode']): void {
    if (!this.onStage) return;
    this.shown.setView(mode);
    if (this.step) this.lightUp(this.step);
  }

  layout(phone: boolean, narrow: boolean): void {
    this.narrow = narrow;
    if (phone === this.phone) return;
    this.phone = phone;
    if (this.step && this.onStage) this.lightUp(this.step);
  }

  /** The step's system in focus and its part lit, in place of the last step's. */
  private lightUp(step: HowStep): void {
    this.light?.dispose();
    this.light = this.dress(step);
    const inside = looksInside(step.id);
    // A step on the road poses the car itself, so the engine takes its cylinder back here.
    if (!inside) this.fire?.show(false);
    // A closed body shows neither the gas nor the piston: an arrow over it would point at nothing.
    this.arrow.show(inside && this.ctx.view.mode !== 'solid');
    this.clutch.group.visible = step.id === 'clutch';
    this.standOnRoad();
    this.nameParts(step.system);
  }

  /** The car as a step has it; gives back the step's light. */
  private dress(step: HowStep): ReturnType<typeof showStep> {
    const inside = looksInside(step.id);
    const { mode } = this.ctx.view;
    if (inside !== this.opened) {
      this.opened = inside;
      this.model.engineModel.setSystemsLook({ intakeGlass: inside, ownSparks: true });
      // The car's own rules over the engine's look: which bodies cast a shadow.
      this.model.setView(mode);
    }
    // The lift counts whole: on the way back from the road it is not up, and so not drawn, yet.
    return showStep(this.shown, step, this.phone, (raised(step) ? this.rigShown.meshCount : 0) + (inside ? FIRE_ROOM : 0), mode);
  }

  /**
   * Another step's look asks for shaders of its own, a third of a second of work on a slow machine, which would hold the
   * first frame of that step. So while this one is read the car is dressed for its neighbours, between two frames and one
   * of them a frame, and their shaders are made.
   */
  private warmUp(): void {
    const { step, shown } = this;
    const at = HOW_STEPS.indexOf(step!);
    for (const near of [HOW_STEPS[at + 1], HOW_STEPS[at - 1]]) {
      if (!near || shown !== this.model) continue;
      const look = `${near.id} ${this.ctx.view.mode} ${this.phone}`;
      if (this.warmed.has(look)) continue;
      this.warmed.add(look);
      this.ctx.idle.add(() => {
        if (this.step !== step || this.shown !== shown || !this.onStage) return this.warmed.delete(look);
        this.light?.dispose();
        const light = this.dress(near);
        void readyShaders(this.ctx.stage);
        light?.dispose();
        this.light = null;
        this.lightUp(step!);
        return true;
      });
    }
  }

  /** A new layout framed the whole car again (Stage.resize): back to the step's part. */
  laidOut(): void {
    if (this.onStage && this.opening === null) this.look(0, this.held);
  }

  frame(dt: number): void {
    const { time, stage } = this.ctx;
    const step = this.step;
    if (!this.onStage || !step) return;
    if (this.readFor !== null && this.opening === null && !time.frozen && (this.readFor += dt) > WARM_AFTER_S) {
      this.readFor = null;
      this.warmUp();
    }
    if (this.opening !== null && !time.frozen) {
      this.opening -= dt;
      if (this.opening <= 0) {
        this.opening = null;
        this.look(OPENING.flightS);
      }
    }
    const frozen = time.frozen;
    const toward = raised(step) ? LIFT.heightM : 0;
    if (this.height !== toward && !frozen) {
      const by = LIFT_SPEED * dt;
      this.height = toward > this.height ? Math.min(toward, this.height + by) : Math.max(toward, this.height - by);
      this.lift();
    }
    if (!step.system) this.frameWhole(dt, frozen?.theta);
    else if (frozen) {
      this.turnFree(frozen.theta - this.turned.theta);
      this.pose(dt, true, step.motion === 'turning');
    } else if (isLive(step.id)) this.frameLive(step, dt);
    // A run starts once the car has come down from the lift, and poses the whole car itself.
    else if (this.road?.frame(dt, this.height === 0)) this.spin = 0;
    else this.frameFree(dt);
    this.tell(step);
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      this.look(0);
    }
  }

  /** The crank turned by the page: the gearbox in neutral goes with it and the wheels do not. */
  private turnFree(degrees: number): void {
    const { turned, delta } = this;
    turned.theta += degrees;
    memberAngles(this.model.gearboxModel.box, degrees * RAD_PER_DEG, 0, delta);
    for (let i = 0; i < delta.length; i++) turned.angles[i]! += delta[i]!;
  }

  /** The first six steps: the hand or the slow turn, and the car on the crank. */
  private frameLive(step: HowStep, dt: number): void {
    const { live, lifted, ctx } = this;
    const { driver, crank, drop } = live;
    const e = this.frameState.engine;
    const slow = looksInside(step.id);
    const snap = ctx.audio.snapshot;
    const v = snap?.vehicle;
    if (lifted && snap && v) {
      this.reading.state = snap.state;
      this.reading.gear = v.gear;
      this.reading.wheels = v.wheelOmega;
      driver.frame(dt, this.reading);
      const readable = lifted.readable(snap.rpm);
      const share = this.pace.toward(slow ? Math.min(SLOW_SHARE, readable) : ctx.time.mode === 'readable' ? readable : 1, dt);
      lifted.frame(dt, snap, this.frameState, share);
    } else this.pace.toward(slow ? SLOW_SHARE : 1, dt);
    if (slow) {
      // A visitor who asks for less motion sees the picture stand.
      this.turnFree(crank.advance(step.id as 'fuel' | 'piston', this.phase, ctx.time.calm ? 0 : dt));
      // The picture's own fire: the engine of the Drive is off or running down out of sight.
      e.running = true;
      e.fuelCut = false;
      e.rpm = ctx.audio.snapshot?.rpm || this.model.engine.spec.idleRpm;
      e.load = drop;
      e.boost = 0;
      e.shake = 0;
      e.charge = drop;
    } else {
      e.charge = 1;
      if (!lifted) e.running = false;
    }
    this.spin = 0;
    this.pose(dt, !lifted);
  }

  /** The steps on the floor: the engine comes to rest in neutral. */
  private frameFree(dt: number): void {
    this.spin -= this.spin * Math.min(1, SPIN_RATE * dt);
    if (this.spin < 0.01) this.spin = 0;
    if (!this.spin && !this.frameState.engine.running) return;
    this.turnFree(this.idle(this.model, this.frameState.engine) * dt);
    this.pose(dt, true);
  }

  /** The last step: the car shown in gear, from its engine to its wheels, once it hangs on the lift. */
  private frameWhole(dt: number, frozenAt?: number): void {
    const car = this.guest ?? this.geared;
    this.spin = frozenAt !== undefined ? 1 : this.spin + ((this.height === LIFT.heightM && !this.ctx.time.calm ? 1 : 0) - this.spin) * Math.min(1, SPIN_RATE * dt);
    const e = car.frame.engine;
    const speed = this.idle(car.model, e);
    car.turn((frozenAt !== undefined ? frozenAt - car.turned.theta : speed * dt) as Degrees);
    e.theta = car.turned.theta;
    e.dt = dt;
    car.model.update(car.frame);
  }

  /** An idling engine's look in `spin`, and how fast its crank turns in the picture, degrees a second. */
  private idle(model: CarAssembly, e: CarFrame['engine']): number {
    const { idleRpm, redlineRpm } = model.engine.spec;
    e.rpm = this.spin * idleRpm;
    e.running = this.spin > 0.05;
    e.fuelCut = false;
    e.load = 0;
    e.shake = 0;
    e.charge = 1;
    return this.spin * readableDegreesPerSecond(idleRpm, idleRpm, redlineRpm);
  }

  /** Draws the angles; `still`: the chassis and the rear axle stand, and only what turns is posed. */
  private pose(dt: number, still: boolean, running?: boolean): void {
    const { model, turned, live } = this;
    const e = this.frameState.engine;
    e.theta = turned.theta;
    e.dt = dt;
    if (running !== undefined) e.running = running;
    // Before the engine, which takes the light of this cylinder from it.
    const inside = !!this.step && looksInside(this.step.id);
    this.fire?.show(inside && this.ctx.view.mode !== 'solid');
    const push = (inside ? this.fire?.update(this.phase, live.drop) : null) ?? (e.running ? gasPush(this.shape, this.phase, live.drop) : 0);
    if (still) {
      model.engineModel.update(e);
      model.gearboxModel.update(this.frameState.gearbox);
    } else model.update(this.frameState);
    this.arrow.update(turned.theta, push);
    if (this.clutch.group.visible) {
      const v = this.ctx.audio.snapshot?.vehicle;
      this.clutch.update(turned.theta * RAD_PER_DEG, turned.angles[this.input]!, live.driver.clutch, v ? Math.abs(v.clutchSlip) * v.clutch : 0);
    }
  }

  /** The front cylinder's place in its cycle. */
  private get phase(): number {
    return cyclePhase(this.model.engine, this.front, this.turned.theta);
  }

  /** What the card says of the picture. */
  private tell(step: HowStep): void {
    const { shown } = this.live;
    shown.phase = this.phase;
    const snap = this.lifted && drives(step.id) ? this.ctx.audio.snapshot : null;
    const v = snap?.vehicle;
    shown.running = !!snap && (snap.state === 'running' || snap.state === 'cranking');
    shown.engine = (snap?.rpm ?? 0) as Rpm;
    shown.disc = v ? discRpm(snap!.rpm, v.clutchSlip) : (0 as Rpm);
    const [held, other] = this.lifted?.driven ?? [0, 0];
    shown.crank = this.turned.theta as Degrees;
    shown.wheel = radToDeg(this.turned.wheels[other]! as Radians);
    shown.held = (v ? v.wheelOmega[held]! * RPM_PER_RAD_S : 0) as Rpm;
    shown.other = (v ? v.wheelOmega[other]! * RPM_PER_RAD_S : 0) as Rpm;
  }
}
