// The whole chassis on the road (whole-car plan, three chassis on one port; stage C6a): the suspension's free car
// (FreeCar, fourteen degrees of freedom: the body on its springs, the car on the plane, the combined tyres) behind the
// same WheelBus as the longitudinal chassis and the lift, with the drivetrain writing the hub torques. The drive's
// automatic driver holds the steering on the straight (PathFollower on StraightPath, the suspension's driver); the
// visitor has the pedals and the lever.
//
// The road is flat: the grade a 'road' command sets is kept for the commands every chassis takes, and the free car
// does not read it (the drive's straight has none). Each wheel's surface is the free car's own.
//
// Built from plain data (RoadSpec: the chassis as chassisCore gives it, the tyre and the drivetrain's rolling radii),
// so the audio thread derives nothing. No DOM: the worklet steps it inside VehicleLoad.

import { chassisFromCore, type ChassisCore } from '../suspension/chassis-core.ts';
import { DEFAULT_DRIVER, PathFollower, StraightPath } from '../suspension/driver.ts';
import { FreeCar } from '../suspension/free-car.ts';
import type { ChassisPort } from './chassis-port.ts';
import type { Tyre } from './tyre.ts';
import { WHEELS, type WheelBus } from './wheel-bus.ts';

export interface RoadSpec {
  /** The car's chassis as chassisCore(buildChassis(…)) gives it, with the car's mass and road load. */
  chassis: ChassisCore;
  /** The tyre on every wheel, as the drivetrain's (CarDrive.tyre). */
  tyre: Tyre;
  /** Each wheel's rolling radius, m, FL, FR, RL, RR: the drivetrain's, so the gears give the gearbox pages' speeds. */
  radius: number[];
}

/** Where the body is, for the 3D: the car on the plane and the sprung body over its wheels. */
export interface BodyPose {
  /** Centre of mass on the road, m (x along the straight, y to the left), and the heading, rad. */
  x: number;
  y: number;
  yaw: number;
  /** Heave of the sprung centre of mass from design, m, roll (left side up positive) and pitch (nose down positive), rad. */
  heave: number;
  roll: number;
  pitch: number;
  /** The front wheels' road-wheel steer, rad, positive to the left. */
  steer: number;
  /** Each wheel's travel from design, bump positive, m, FL, FR, RL, RR. */
  travel: Float64Array;
}

export const newBodyPose = (): BodyPose => ({ x: 0, y: 0, yaw: 0, heave: 0, roll: 0, pitch: 0, steer: 0, travel: new Float64Array(WHEELS) });

export class RoadChassis implements ChassisPort {
  readonly spec: RoadSpec;
  readonly car: FreeCar;
  readonly driver: PathFollower;
  private readonly path = new StraightPath();
  /** Kept for the 'road' command; the free car's road is flat. */
  gradeRad = 0;

  constructor(spec: RoadSpec) {
    this.spec = spec;
    const chassis = chassisFromCore(spec.chassis);
    this.car = new FreeCar(chassis, { tyre: spec.tyre, radius: spec.radius });
    this.driver = new PathFollower(chassis.wheelbaseM, chassis.b, DEFAULT_DRIVER);
  }

  /** The wheels' bus the free car reads and writes: VehicleStep shares it. */
  get bus(): WheelBus {
    return this.car.bus;
  }

  /** Speed along the car, m/s, distance along the straight, m, and the acceleration along the car, m/s². */
  get v(): number {
    return this.car.u;
  }

  get x(): number {
    return this.car.x;
  }

  get ax(): number {
    return this.car.ax;
  }

  /** Each wheel's surface as a share of dry friction. */
  get surfaceMu(): Float64Array {
    return this.car.sim.surfaceMu;
  }

  preStep(bus: WheelBus): void {
    this.car.preStep(bus);
  }

  tyrePass(bus: WheelBus, dt: number): void {
    this.car.tyrePass(bus, dt);
  }

  /** The body moves; then the driver steers for the next step from where the car now is. */
  postStep(bus: WheelBus, dt: number): void {
    const car = this.car;
    car.postStep(bus, dt);
    car.steer = this.driver.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
  }

  /** The body's pose now, into `out`. */
  pose(out: BodyPose): BodyPose {
    const car = this.car;
    const p = car.sim.pos;
    out.x = car.x;
    out.y = car.y;
    out.yaw = car.yaw;
    out.heave = p[0]!;
    out.roll = p[1]!;
    out.pitch = p[2]!;
    out.steer = car.steer;
    const o = car.sim.out;
    for (let i = 0; i < WHEELS; i++) out.travel[i] = o.travel[i]!;
    return out;
  }

  /**
   * The free car's own state, the driver's, the steer it holds, each wheel's surface and its last side force (the
   * compliance steer of the next step reads it), and the accelerations of the last step (the weight transfer of the
   * body's next evaluation and the straight's run read them). The body's evaluation the next step starts from is
   * that of the state before the last step (the coupling is one step late, free-car.ts), so the loads, toe and camber
   * the tyres read travel too: observe() on the restored state would give the newer ones.
   */
  snapshotSize(): number {
    return this.car.snapshotSize() + PathFollower.SNAPSHOT + 1 + 5 * WHEELS + 3;
  }

  snapshot(out: Float64Array, offset: number): void {
    let o = offset;
    this.car.snapshot(out, o);
    o += this.car.snapshotSize();
    this.driver.snapshot(out, o);
    o += PathFollower.SNAPSHOT;
    out[o++] = this.car.steer;
    for (let i = 0; i < WHEELS; i++) out[o++] = this.car.sim.surfaceMu[i]!;
    for (let i = 0; i < WHEELS; i++) out[o++] = this.car.bus.fy[i]!;
    out[o++] = this.car.ax;
    out[o++] = this.car.ay;
    out[o++] = this.car.yawAcc;
    const e = this.car.sim.out;
    for (let i = 0; i < WHEELS; i++) {
      out[o++] = e.fz[i]!;
      out[o++] = e.toe[i]!;
      out[o++] = e.camberRoad[i]!;
    }
  }

  restore(from: Float64Array, offset: number): void {
    let o = offset;
    this.car.restore(from, o);
    o += this.car.snapshotSize();
    this.driver.restore(from, o);
    o += PathFollower.SNAPSHOT;
    this.car.steer = from[o++]!;
    for (let i = 0; i < WHEELS; i++) this.car.sim.surfaceMu[i] = from[o++]!;
    for (let i = 0; i < WHEELS; i++) this.car.bus.fy[i] = from[o++]!;
    const car = this.car;
    car.ax = from[o++]!;
    car.ay = from[o++]!;
    car.yawAcc = from[o++]!;
    car.sim.ax = car.ax;
    car.sim.ay = car.ay;
    car.sim.v = car.u;
    const e = car.sim.observe();
    for (let i = 0; i < WHEELS; i++) {
      e.fz[i] = from[o++]!;
      e.toe[i] = from[o++]!;
      e.camberRoad[i] = from[o++]!;
    }
  }
}
