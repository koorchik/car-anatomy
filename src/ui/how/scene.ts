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
// car goes through recorded runs (road.ts); until their code has come the parts are at rest. In the last step the
// engine turns at the speed of «Readable» time at idle and the gearbox in neutral with it, while the wheels stand.

import { CAR_BANDS, CarAssembly, carFrame, carInputs } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { ClutchDisc } from '../../scene/car/clutch-disc.ts';
import { LiftRig } from '../../scene/car/lift-model.ts';
import { PushArrow } from '../../scene/car/push-arrow.ts';
import { memberAngles, poseAt, type TablePose } from '../../drivetrain/table-drive.ts';
import { cyclePhase, type Cylinder } from '../../engine/kinematics.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { PistonAnchors } from '../../scene/systems/anchors.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { SectionContext } from '../../shell/section.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { RAD_PER_DEG, RPM_PER_RAD_S, type Rpm } from '../../shared/units.ts';
import { LIFT } from '../../vehicle/lift.ts';
import { overviewFrameScale } from '../car/frame.ts';
import type { LiftDrive, TurnedAngles } from '../car/lift-drive.ts';
import { discRpm, drives, gasPush, isLive, Pace, type HowLive, type LiveReading, type PushShape } from './live.ts';
import { FIRE_ROOM, stepBox, showStep } from './places.ts';
import type { HowFire } from './fire.ts';
import type { HowRoad } from './road.ts';
import { isRoadStep, type RoadChoice } from './road-steps.ts';
import { HOW_CAR, HOW_STEPS, type HowStep, type HowStepId } from './steps.ts';

/** From the front left and a little above, as in the overview: the last step's direction. */
const HOME = HOW_STEPS[HOW_STEPS.length - 1]!.from;
/** How far back the camera stands: the whole car, and a part with a little room round it (Stage.fitScale). */
const FIT = { whole: 0.82, wholePhone: 0.95, part: 1.12 } as const;
/** The first picture is the whole car for this long, then the camera flies into the step's part, more slowly than between two steps. */
const OPENING = { waitS: 0.7, flightS: 1.6 } as const;
/** How quickly the engine comes up to speed or runs down on screen, a share a second. */
const SPIN_RATE = 3;
/** The lift's outline: there to say why the wheels hang, too faint to stand before what the step shows. */
const LIFT_GHOST = 0.1;
/** How fast the car comes down to the floor or goes up, m/s: seen, and over soon after the camera has landed. */
const LIFT_SPEED = 0.28;
/** The share of real time the two slow steps start and end at, about their own crank speed at idle. */
const SLOW_SHARE = 0.015;

/** The Drive's side of the lift with the engine's torque map, which needs its own dictionary: fetched after the car. */
const loadDrive = () => withDictionaries(['presets'], () => import('../car/lift-drive.ts'));

/** The computed fire of the first two steps: the cylinder's page has its words, and the air of the engine is the designer's. */
const loadFire = () => withDictionaries(['engines', 'presets', 'cylinder'], () => import('./fire.ts'));

/** The first two steps look into one cylinder. */
const looksInside = (id: HowStepId): boolean => id === 'fuel' || id === 'piston';

export class HowScene {
  readonly model: CarAssembly;
  private readonly ctx: SectionContext;
  private readonly frameState = carFrame();
  private readonly live: HowLive;
  /** The gearbox in neutral, turned by the page itself. */
  private readonly neutral: TablePose;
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
  private onStage = false;
  /** Share of the readable speed the engine turns at now, where no step's control turns it. */
  private spin = 0;
  /** Seconds left of the whole car before the opening flight; null when there is none. */
  private opening: number | null = null;
  /** The visitor has turned or zoomed the picture since the step came: a new layout keeps their view. */
  private held = false;
  private homedFor: FreezeOptions | null = null;
  /** Steps 7 to 9 on the road (road.ts); null until its chunk has come. */
  private road: HowRoad | null = null;

  constructor(ctx: SectionContext, live: HowLive) {
    this.ctx = ctx;
    this.live = live;
    registerParts(BODY_PARTS);
    registerParts(CAR_PARTS);
    this.model = new CarAssembly(carInputs(HOW_CAR));
    this.neutral = poseAt(this.model.gearboxModel.box, 'N', 0);
    this.turned = { theta: 0, wheels: new Float64Array(4), angles: this.neutral.angles };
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
    this.rig = new LiftRig(this.model.car);
    this.rig.ghost(LIFT_GHOST);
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

  /** The road of steps 7 to 9 has come: the step shown stands on it at once if it is one of them. */
  bringRoad(Road: typeof HowRoad, choice: RoadChoice): HowRoad {
    this.road = new Road(this.ctx, this.model, this.frameState, this.neutral, choice);
    if (this.onStage) this.standOnRoad();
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
    this.height = first && isLive(first.id) ? LIFT.heightM : 0;
    this.lift();
    stage.extras.add(this.rig.group);
    this.opening = opening && !matchMedia('(prefers-reduced-motion: reduce)').matches ? OPENING.waitS : null;
    stage.fitScale = this.wholeFit;
    stage.setModel(this.model, { home: HOME, frameScale: overviewFrameScale(this.model.group) });
    this.model.setView(view.mode);
  }

  leave(): void {
    if (!this.onStage) return;
    this.onStage = false;
    this.opening = null;
    this.restFire();
    this.standOnRoad();
    this.takeOff();
    this.rig.group.removeFromParent();
    this.model.group.position.y = 0;
    this.ctx.stage.release(this.model);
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

  /** The car at its height, and the lift's arms with it. */
  private lift(): void {
    this.model.group.position.y = this.height * 10;
    this.rig.setHeight(this.height);
    this.rig.group.visible = this.height > 0.01;
  }

  private get wholeFit(): number {
    return this.phone ? FIT.wholePhone : FIT.whole;
  }

  /** Brings a step's part into the picture: `durationS` 0 at once, left out as the stage moves. */
  show(step: HowStep, durationS?: number): void {
    const { stage } = this.ctx;
    this.step = step;
    this.held = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.height = isLive(step.id) ? LIFT.heightM : 0;
      this.lift();
    }
    this.lightUp(step);
    void this.driveFor(step);
    void this.lightFire();
    // Parts of the system in focus answer with their own cards, the rest with their system's.
    this.model.setCards({}, step.system);
    // Only the last step, the whole car, turns slowly on show.
    stage.setOrbit(!step.system && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (this.opening === null) this.look(durationS);
  }

  /** The camera on the step's part, from the step's side or (`keep`) from where it looks now. */
  private look(durationS?: number, keep = false): void {
    const { stage } = this.ctx;
    const step = this.step;
    if (!step) return;
    const options = { ...(durationS === undefined ? {} : { durationS }), ...(keep ? {} : { direction: step.from }) };
    // Where the step has the car, not where the lift has brought it so far.
    const { position } = this.model.group;
    const { y } = position;
    if (isLive(step.id)) position.y = LIFT.heightM * 10;
    else if (this.height > 0) position.y = 0;
    const box = stepBox(this.model, step);
    stage.fitScale = box ? FIT.part : this.wholeFit;
    if (box) stage.focus(box, options);
    else stage.focusWhole(options);
    position.y = y;
  }

  /** Another view lays the overview's focus on again, so the step's own light and ghosts follow it. */
  setView(mode: SectionContext['view']['mode']): void {
    if (!this.onStage) return;
    this.model.setView(mode);
    if (this.step) this.lightUp(this.step);
  }

  layout(phone: boolean): void {
    if (phone === this.phone) return;
    this.phone = phone;
    if (this.step && this.onStage) this.lightUp(this.step);
  }

  /** The step's system in focus and its part lit, in place of the last step's. */
  private lightUp(step: HowStep): void {
    this.light?.dispose();
    const inside = looksInside(step.id);
    if (inside !== this.opened) {
      this.opened = inside;
      this.model.engineModel.setSystemsLook({ intakeGlass: inside, ownSparks: true });
      // The car's own rules over the engine's look: which bodies cast a shadow.
      this.model.setView(this.ctx.view.mode);
    }
    // A step on the road poses the car itself, so the engine takes its cylinder back here.
    if (!inside) this.fire?.show(false);
    this.arrow.show(inside);
    this.clutch.group.visible = step.id === 'clutch';
    // The lift counts whole: on the way back from the road it is not up, and so not drawn, yet.
    this.light = showStep(this.model, step, this.phone, (isLive(step.id) ? this.rig.meshCount : 0) + (inside ? FIRE_ROOM : 0));
    this.standOnRoad();
  }

  /** A new layout framed the whole car again (Stage.resize): back to the step's part. */
  laidOut(): void {
    if (this.onStage && this.opening === null) this.look(0, this.held);
  }

  frame(dt: number): void {
    const { time, stage } = this.ctx;
    const step = this.step;
    if (!this.onStage || !step) return;
    if (this.opening !== null && !time.frozen) {
      this.opening -= dt;
      if (this.opening <= 0) {
        this.opening = null;
        this.look(OPENING.flightS);
      }
    }
    const frozen = time.frozen;
    const toward = isLive(step.id) ? LIFT.heightM : 0;
    if (this.height !== toward && !frozen) {
      const by = LIFT_SPEED * dt;
      this.height = toward > this.height ? Math.min(toward, this.height + by) : Math.max(toward, this.height - by);
      this.lift();
    }
    if (frozen) {
      this.turnFree(frozen.theta - this.turned.theta);
      this.pose(dt, true, step.motion === 'turning');
    } else if (isLive(step.id)) this.frameLive(step, dt);
    // A run starts once the car has come down from the lift, and poses the whole car itself.
    else if (this.road?.frame(dt, this.height === 0)) this.spin = 0;
    else this.frameFree(step, dt);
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
      this.turnFree(crank.advance(step.id as 'fuel' | 'piston', this.phase, dt));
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

  /** The steps on the floor: the engine at rest or slowly turning in neutral. */
  private frameFree(step: HowStep, dt: number): void {
    const turning = step.motion === 'turning';
    this.spin += ((turning ? 1 : 0) - this.spin) * Math.min(1, SPIN_RATE * dt);
    if (!turning && this.spin < 0.01) this.spin = 0;
    const e = this.frameState.engine;
    if (!this.spin && !e.running) return;
    const { spec } = this.model.engine;
    this.turnFree(this.spin * readableDegreesPerSecond(spec.idleRpm, spec.idleRpm, spec.redlineRpm) * dt);
    e.rpm = this.spin * spec.idleRpm;
    e.running = this.spin > 0.05;
    e.fuelCut = false;
    e.load = 0;
    e.shake = 0;
    e.charge = 1;
    this.pose(dt, true);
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
    shown.held = (v ? v.wheelOmega[held]! * RPM_PER_RAD_S : 0) as Rpm;
    shown.other = (v ? v.wheelOmega[other]! * RPM_PER_RAD_S : 0) as Rpm;
  }
}
