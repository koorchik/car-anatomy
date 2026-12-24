// The 3D of the last step of «How a car works»: the whole car in gear, turned slowly by its engine, and another car put
// in its place. A car with its engine behind and one that pulls stand under the same camera, so the visitor sees which
// wheels each turns.
//
// Motion is kinematics alone, as the first two steps' is: no car goes on the Drive here, so no engine is heard. The
// crank turns by the page's angle, the gearbox passes it on in GEAR through its own matrix (memberAngles), and the
// driven wheels turn with the final drive. Angles only grow by their changes, so a car goes on from where it stood.
//
// The route's own car stays built for the whole route; another one is a guest, built when it is asked for and freed as
// it leaves. It is built a model at a time (assemblySteps) with a frame of the present car between, and its shaders are
// ready before the two change places (compileFor).

import { memberAngles, poseAt, type TablePose } from '../../drivetrain/table-drive.ts';
import { assemblySteps, carFrame, type CarAssembly, type CarFrame } from '../../scene/car/assembly.ts';
import { LiftRig } from '../../scene/car/lift-model.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import type { Stage } from '../../scene/stage.ts';
import { type Degrees, RAD_PER_DEG, Radians } from '../../shared/units.ts';
import type { TurnedAngles } from '../car/lift-drive.ts';
import type { CarId } from '../../data/ids.ts';

/** The gear the cars stand in: every pair of a gearbox's way has work in it, and the wheels turn slowly enough to follow. */
export const GEAR = '3';

/** The outline of the lift under a car: there to say why the wheels hang, too faint to stand before what a step shows. */
const LIFT_GHOST = 0.1;

/** The lift of a car as the route draws it. */
export function ghostLift(model: CarAssembly): LiftRig {
  const rig = new LiftRig(model.car);
  rig.ghost(LIFT_GHOST);
  return rig;
}

/** A whole car in gear, turned from its crank to its driven wheels. */
export class GearedCar {
  readonly model: CarAssembly;
  readonly frame: CarFrame;
  readonly turned: TurnedAngles;
  private readonly pose: TablePose;
  /** Turns of the crank for one of the driven wheels. */
  readonly ratio: number;
  /** The gearbox's own share of it: a separate rear axle divides the rest. */
  private readonly box: number;
  private readonly delta: number[];

  /** `frame` and `turned` are the page's own where the car is, whose picture then goes on from its angles. */
  constructor(model: CarAssembly, frame = carFrame(), turned?: TurnedAngles) {
    const { box } = model.gearboxModel;
    this.model = model;
    this.frame = frame;
    this.pose = poseAt(box, GEAR, Radians(0));
    this.turned = turned ?? { theta: 0, wheels: new Float64Array(4), angles: this.pose.angles };
    this.pose.angles = this.turned.angles;
    this.delta = this.pose.angles.slice();
    this.box = box.states.find((s) => s.name === GEAR)!.ratio!;
    this.ratio = this.box * (model.axleModel?.ratio ?? 1);
  }

  /** Puts the gearbox in gear in the frame: another step's pose may stand there. */
  engage(): void {
    this.frame.gearbox = this.pose;
    const { front, rear } = this.frame.chassis;
    this.turned.wheels.set([front.spin[0], front.spin[1], rear.spin[0], rear.spin[1]]);
  }

  /** Turns the crank on by so much, and all that hangs on it. */
  turn(degrees: Degrees): void {
    const { turned, delta, model, frame } = this;
    const crank = degrees * RAD_PER_DEG;
    turned.theta += degrees;
    memberAngles(model.gearboxModel.box, Radians(crank), Radians(crank / this.box), delta);
    for (let i = 0; i < delta.length; i++) turned.angles[i]! += delta[i]!;
    const wheel = crank / this.ratio;
    const { wheels } = turned;
    if (model.car.drive !== 'rwd') {
      wheels[0]! += wheel;
      wheels[1]! += wheel;
    }
    if (model.car.drive !== 'fwd') {
      wheels[2]! += wheel;
      wheels[3]! += wheel;
    }
    const { front, rear } = frame.chassis;
    front.spin[0] = wheels[0]!;
    front.spin[1] = wheels[1]!;
    rear.spin[0] = wheels[2]!;
    rear.spin[1] = wheels[3]!;
  }
}

/** Another car on the stage, with the lift it stands on. */
export type Guest = GearedCar & { readonly rig: LiftRig };

export function disposeGuest(guest: Guest): void {
  guest.rig.group.removeFromParent();
  guest.rig.dispose();
  guest.model.dispose();
}

/**
 * Compiles a car's shaders for the scene as it will be with that car in it, in place of `present`. A shader is written
 * for the number of lights, and an engine brings its own (what burns in its cylinders): counted beside the present
 * car's, every shader would come out for a scene that is never drawn, and all would be compiled again, at once, in the
 * frame of the swap. The lights are read before the call returns, so the present car is out of sight for no frame.
 */
function compileFor(model: CarAssembly, present: CarAssembly, stage: Stage): Promise<unknown> {
  const { visible } = present.group;
  present.group.visible = false;
  try {
    return stage.renderer.compileAsync(model.group, stage.camera, stage.scene);
  } finally {
    present.group.visible = visible;
  }
}

export const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

/**
 * Builds a car in the view the page shows while the `present` one goes on turning. Null when `stale` says that the
 * visitor has gone or has asked for another car meanwhile: nothing of it is left then.
 */
export async function buildGuest(carId: CarId, stage: Stage, present: () => CarAssembly, view: () => ViewMode, stale: () => boolean): Promise<Guest | null> {
  const steps = assemblySteps(carId);
  let model: CarAssembly;
  for (;;) {
    await nextFrame();
    if (stale()) {
      steps.return(undefined as never);
      return null;
    }
    const { done, value } = steps.next();
    if (done) {
      model = value;
      break;
    }
  }
  const guest: Guest = Object.assign(new GearedCar(model), { rig: ghostLift(model) });
  try {
    guest.frame.engine.held = false;
    guest.engage();
    guest.turn(0 as Degrees);
    model.update(guest.frame);
    model.setView(view());
    await nextFrame();
    if (!stale()) await compileFor(model, present(), stage);
    if (!stale()) return guest;
  } catch (error) {
    disposeGuest(guest);
    throw error;
  }
  disposeGuest(guest);
  return null;
}
