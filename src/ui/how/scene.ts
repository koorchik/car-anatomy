// The 3D of «How a car works»: one car stands on the stage for the whole route (CarAssembly, as in the overview), and a
// step only moves the camera, puts a system in focus and sets the engine going or at rest. A chunk of its own: the
// page's card is on the screen before it has come (page.ts).
//
// Motion. The engine turns at the speed of «Readable» time at idle and the gearbox in neutral turns with it: the input
// shaft, the countershaft and the free gears, while the output, the propshaft and the wheels stand, as they do in a
// parked car. On the steps of the tyre, the spring and the brake the parts are at rest; the engine runs down while the
// camera is on its way rather than stopping at a stroke.

import { CarAssembly, carFrame, carInputs } from '../../scene/car/assembly.ts';
import { BODY_PARTS, CAR_PARTS } from '../../scene/car/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { memberAngles, poseAt } from '../../drivetrain/table-drive.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import type { SectionContext } from '../../shell/section.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import { overviewFrameScale } from '../car/frame.ts';
import { stepBox, showStep } from './places.ts';
import type { HowRoad } from './road.ts';
import { isRoadStep, type RoadChoice } from './road-steps.ts';
import { HOW_CAR, HOW_STEPS, type HowStep } from './steps.ts';

/** From the front left and a little above, as in the overview: the last step's direction. */
const HOME = HOW_STEPS[HOW_STEPS.length - 1]!.from;
/** How far back the camera stands: the whole car, and a part with a little room round it (Stage.fitScale). */
const FIT = { whole: 0.82, wholePhone: 0.95, part: 1.12 } as const;
/** The first picture is the whole car for this long, then the camera flies into the step's part, more slowly than between two steps. */
const OPENING = { waitS: 0.7, flightS: 1.6 } as const;
/** How quickly the engine comes up to speed or runs down on screen, a share a second. */
const SPIN_RATE = 3;

export class HowScene {
  readonly model: CarAssembly;
  private readonly ctx: SectionContext;
  private readonly frameState = carFrame();
  private readonly angles: number[];
  private step: HowStep | null = null;
  /** What the step's card speaks of, lit. */
  private light: ReturnType<typeof showStep> = null;
  private phone = false;
  /** The stage is narrower than it is high, and the whole car is framed from farther away. */
  private narrow = false;
  private onStage = false;
  /** Share of the readable speed the engine turns at now, and its angle. */
  private spin = 0;
  private theta = 0;
  /** Seconds left of the whole car before the opening flight; null when there is none. */
  private opening: number | null = null;
  /** The visitor has turned or zoomed the picture since the step came: a new layout keeps their view. */
  private held = false;
  private homedFor: FreezeOptions | null = null;
  /** Steps 7 to 9 on the road (road.ts); null until its chunk has come. */
  private road: HowRoad | null = null;

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
    registerParts(BODY_PARTS);
    registerParts(CAR_PARTS);
    this.model = new CarAssembly(carInputs(HOW_CAR));
    const pose = poseAt(this.model.gearboxModel.box, 'N', 0);
    this.angles = pose.angles;
    this.frameState.gearbox = pose;
    this.frameState.engine.held = false;
    this.model.update(this.frameState);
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
    this.road = new Road(this.ctx, this.model, this.frameState, choice);
    if (this.onStage) this.standOnRoad();
    return this.road;
  }

  private standOnRoad(): void {
    const id = this.step?.id;
    this.road?.show(this.onStage && id && isRoadStep(id) ? id : null);
  }

  /** Puts the car on the stage; `opening` shows it whole first, for a visitor who has not seen it yet. */
  enter(opening: boolean): void {
    const { stage, view } = this.ctx;
    this.onStage = true;
    this.step = null;
    this.opening = opening && !matchMedia('(prefers-reduced-motion: reduce)').matches ? OPENING.waitS : null;
    stage.fitScale = this.wholeFit;
    stage.setModel(this.model, { home: HOME, frameScale: overviewFrameScale(this.model.group) });
    this.model.setView(view.mode);
  }

  leave(): void {
    if (!this.onStage) return;
    this.onStage = false;
    this.opening = null;
    this.standOnRoad();
    this.ctx.stage.release(this.model);
  }

  private get wholeFit(): number {
    return this.narrow ? FIT.wholePhone : FIT.whole;
  }

  /** Brings a step's part into the picture: `durationS` 0 at once, left out as the stage moves. */
  show(step: HowStep, durationS?: number): void {
    const { stage } = this.ctx;
    this.step = step;
    this.held = false;
    this.lightUp(step);
    // Parts of the system in focus answer with their own cards, the rest with their system's.
    this.model.setCards({}, step.system);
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
    const box = stepBox(this.model, step);
    stage.fitScale = box ? FIT.part : this.wholeFit;
    if (box) stage.focus(box, options);
    else stage.focusWhole(options);
  }

  /** Another view lays the overview's focus on again, so the step's own light and ghosts follow it. */
  setView(mode: SectionContext['view']['mode']): void {
    if (!this.onStage) return;
    this.model.setView(mode);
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
    this.light = showStep(this.model, step, this.phone);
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
    const onRoad = !frozen && !!this.road?.frame(dt);
    const turning = step.motion === 'turning' && !time.calm;
    this.spin += ((turning ? 1 : 0) - this.spin) * Math.min(1, SPIN_RATE * dt);
    if (!turning && this.spin < 0.01) this.spin = 0;
    const spec = this.model.engine.spec;
    if (frozen) this.theta = frozen.theta;
    else this.theta += this.spin * readableDegreesPerSecond(spec.idleRpm, spec.idleRpm, spec.redlineRpm) * dt;
    const e = this.frameState.engine;
    if (!onRoad && (frozen || this.spin > 0 || e.running)) {
      e.theta = this.theta;
      e.rpm = this.spin * spec.idleRpm;
      e.running = this.spin > 0.05;
      e.dt = dt;
      memberAngles(this.model.gearboxModel.box, this.theta * RAD_PER_DEG, 0, this.angles);
      // The chassis and the rear axle stand still: only what turns is posed.
      this.model.engineModel.update(e);
      this.model.gearboxModel.update(this.frameState.gearbox);
    }
    if (!frozen) {
      this.homedFor = null;
    } else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      this.look(0);
    }
  }
}
