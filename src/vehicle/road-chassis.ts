// The whole chassis on the road (whole-car plan, three chassis on one port; stage C6a): the suspension's free car
// (FreeCar, fourteen degrees of freedom: the body on its springs, the car on the plane, the combined tyres) behind the
// same WheelBus as the longitudinal chassis and the lift, with the drivetrain writing the hub torques. The drive's
// automatic driver holds the steering on the straight (PathFollower on StraightPath, with STRAIGHT_DRIVER's hands); the
// visitor has the pedals and the lever. On the lap (stage C6b) the road has the test circuit's centre line instead
// (RoadSpec.track, track-path.ts): the car starts on its start line, and the driver follows that line.
//
// On a circle (RoadSpec.circle, drivetrains plan, stage V2c2) the same driver follows a circle of a given radius with the
// rear axle, turning left: the steady circle and the tight turn of the K2 runs (drive-layout/k2-runs.ts).
//
// The road is flat unless the spec puts events under the wheel paths (RoadSpec.paths, drivetrains plan, stage V2d): a
// ramp under one side, a ditch across. The grade a 'road' command sets is kept for the commands every chassis takes, and
// the free car does not read it (the drive's straight has none). Each wheel's surface is the free car's own.
//
// The dampers may be made weaker (RoadSpec.damperShare, the beginner's route, stage H4): the same car with its springs
// alone, whose body goes on swinging after a hump.
//
// Built from plain data (RoadSpec: the chassis as chassisCore gives it, the tyre and the drivetrain's rolling radii),
// so the audio thread derives nothing. No DOM: the worklet steps it inside VehicleLoad.

import type { State } from '../shared/state.ts';
import type { FrictionCoefficient, Metres, MetresPerS, MetresPerS2, Newtons, NewtonSecondsPerMetre, Radians, Seconds } from '../shared/units.ts';
import type { Chassis, ChassisCorner } from '../suspension/chassis.ts';
import { chassisFromCore, type ChassisCore } from '../suspension/chassis-core.ts';
import { CirclePath, DEFAULT_DRIVER, PathFollower, StraightPath, type DriverParams, type Path } from '../suspension/driver.ts';
import { FreeCar } from '../suspension/free-car.ts';
import { pathRoads, type PathEvents } from '../suspension/road.ts';
import type { CarHeatSpec } from '../tyres/car-heat.ts';
import type { ChassisPort } from './chassis-port.ts';
import { TrackPath, type TrackPathSpec } from './track-path.ts';
import type { AxleTyres } from './car-tyre.ts';
import { brakingSet, longitudinalPeakN, type Tyre } from './tyre.ts';
import { WHEELS, type WheelBus } from './wheel-bus.ts';

export interface RoadSpec {
  /** The car's chassis as chassisCore(buildChassis(…)) gives it, with the car's mass and road load. */
  chassis: ChassisCore;
  /** The tyre on every wheel, as the drivetrain's (CarDrive.tyre), or one on each axle (car-tyre.ts, onChassis). */
  tyre: Tyre | AxleTyres;
  /** Each wheel's rolling radius, m, FL, FR, RL, RR: the drivetrain's, so the gears give the gearbox pages' speeds. */
  radius: Metres[];
  /** The car's understeer gradient, rad per m/s² (ChassisPerformance.understeerPerG / G): the driver on the straight knows
   *  it and steers for it (PathFollower.understeer). Absent: that driver finds it out as the car goes. */
  understeer?: number;
  /** The circuit's centre line the driver follows (stage C6b); absent: the straight along x. */
  track?: TrackPathSpec;
  /** A circle the middle of the rear axle is driven round, turning left, m: the car stands on it at the plane's origin,
   *  heading along x, its wheels already turned to it. `driver`: the hands that hold it, the scenes' by default. Not with
   *  a track or with road events. */
  circle?: { radiusM: Metres; driver?: DriverParams };
  /** What stands under the left and the right wheels along the straight; absent: a flat road. Not with a track, whose
   *  distance is not the plane's x. */
  paths?: PathEvents;
  /** The dampers' force as a share of the car's own, both ways and past the knee; absent: 1, as built. */
  damperShare?: number;
  /** The tyres' temperature, pressure and wear (src/tyres/car-heat.ts); absent: tyres of one friction. */
  heat?: CarHeatSpec;
}

/** The chassis with its dampers' force scaled: the springs, the stops and the tyres' own damping stay. */
function withDampers(chassis: Chassis, share: number): Chassis {
  if (!(share >= 0)) throw new Error(`vehicle: the dampers' share of their force must not be negative: ${share}`);
  const [fl, fr, rl, rr] = chassis.corners;
  const weaker = (c: ChassisCorner): ChassisCorner => ({ ...c, damper: { ...c.damper, compression: (c.damper.compression * share) as NewtonSecondsPerMetre, rebound: (c.damper.rebound * share) as NewtonSecondsPerMetre } });
  return { ...chassis, corners: [weaker(fl), weaker(fr), weaker(rl), weaker(rr)] };
}

/** Where the body is, for the 3D: the car on the plane and the sprung body over its wheels. */
export interface BodyPose {
  /** Centre of mass on the road, m (x along the straight, y to the left), and the heading, rad. */
  x: Metres;
  y: Metres;
  yaw: Radians;
  /** Heave of the sprung centre of mass from design, m, roll (left side up positive) and pitch (nose down positive), rad. */
  heave: Metres;
  roll: Radians;
  pitch: Radians;
  /** The front wheels' road-wheel steer, rad, positive to the left. */
  steer: Radians;
  /** Each wheel's travel from design, bump positive, m, FL, FR, RL, RR. */
  travel: Float64Array;
  /** The car's accelerations, m/s², forward and to the left (the live oil reads them, stage C6b). */
  ax: MetresPerS2;
  ay: MetresPerS2;
}

/**
 * The driver's hands on the lap [our choice, tuned on the overview's three cars at 70–100 % pace]: the scenes' driver
 * looking 0.7 s ahead instead of 1 s, so it cuts the corners less (about 3 m off the line at most, against about 5 m),
 * with the steering's integral fading in about a second and none on the distance off the line, so the steer a hairpin
 * needed does not carry into the straight after it and set the car weaving. Looking 0.5 s ahead weaves too.
 * @source vehicle/lap-steering
 */
export const LAP_DRIVER: DriverParams = Object.freeze({ ...DEFAULT_DRIVER, previewS: 0.7, yawIntegral: 0.2, pathIntegral: 0, steerLeak: 1 });

/** The driver's hands on the straight [our choice]: the scenes' driver without its integral of the distance off the line,
 *  which makes every car weave from 60 km/h on (driver.ts). Pure pursuit brings the car back to the line without it, and
 *  a straight has no turn to run wide of. @source vehicle/straight-steering */
export const STRAIGHT_DRIVER: DriverParams = Object.freeze({ ...DEFAULT_DRIVER, pathIntegral: 0 });

export const newBodyPose = (): BodyPose => ({ x: 0 as Metres, y: 0 as Metres, yaw: 0 as Radians, heave: 0 as Metres, roll: 0 as Radians, pitch: 0 as Radians, steer: 0 as Radians, travel: new Float64Array(WHEELS), ax: 0 as MetresPerS2, ay: 0 as MetresPerS2 });

/** @source vehicle/step-order */
export class RoadChassis implements ChassisPort {
  readonly spec: RoadSpec;
  readonly car: FreeCar;
  readonly driver: PathFollower;
  /** The circuit, on the lap; null on the straight. */
  readonly track: TrackPath | null;
  private readonly path: Path;

  constructor(spec: RoadSpec) {
    this.spec = spec;
    const built = chassisFromCore(spec.chassis);
    const chassis = spec.damperShare === undefined ? built : withDampers(built, spec.damperShare);
    if (spec.paths && spec.track) throw new Error('vehicle: road events run along the straight, not a track');
    this.car = new FreeCar(chassis, { tyre: spec.tyre, radius: spec.radius, paths: spec.paths ? pathRoads(spec.paths) : null, heat: spec.heat });
    if (spec.circle && (spec.track || spec.paths)) throw new Error('vehicle: a circle runs on a flat road without a track');
    this.track = spec.track ? new TrackPath(spec.track) : null;
    const straight = !this.track && !spec.circle;
    const hands = this.track ? LAP_DRIVER : (spec.circle?.driver ?? (spec.circle ? DEFAULT_DRIVER : STRAIGHT_DRIVER));
    this.driver = new PathFollower(chassis.wheelbaseM, chassis.b, hands, straight ? spec.understeer : 0);
    this.path = this.track ?? (spec.circle ? new CirclePath(0, spec.circle.radiusM, spec.circle.radiusM) : new StraightPath());
    if (spec.circle) {
      this.car.place(chassis.b, 0, 0, 0, 0);
      this.car.steer = Math.atan(chassis.wheelbaseM / spec.circle.radiusM);
      this.driver.reset(this.car.steer);
    }
    if (this.track) {
      // On the start line, along the line, with the rear axle on it, as the driver steers the rear axle along the path.
      const yaw = this.track.heading(0 as Metres);
      const at = this.track.point(chassis.b, new Float64Array(2));
      this.car.place(at[0]!, at[1]!, yaw, 0, 0);
    }
  }

  /** The wheels' bus the free car reads and writes: VehicleStep shares it. */
  get bus(): WheelBus {
    return this.car.bus;
  }

  /** Speed along the car, m/s, distance along the straight, m, and the acceleration along the car, m/s². */
  get v(): MetresPerS {
    return this.car.u as MetresPerS;
  }

  get x(): Metres {
    return this.car.x as Metres;
  }

  get ax(): MetresPerS2 {
    return this.car.ax as MetresPerS2;
  }

  /** Each wheel's surface as a share of dry friction. */
  get surfaceMu(): Float64Array {
    return this.car.sim.surfaceMu;
  }

  /** Peak friction of a wheel's tyre under the brake at this load on a dry road: what the drivers in the load brake to. */
  brakingMu(wheel: number, fz: Newtons): FrictionCoefficient {
    return fz > 0 ? (longitudinalPeakN(brakingSet(this.car.tyres[wheel < 2 ? 0 : 1]), fz) / fz) as FrictionCoefficient : 0 as FrictionCoefficient;
  }

  preStep(bus: WheelBus): void {
    this.car.preStep(bus);
  }

  tyrePass(bus: WheelBus, dt: Seconds): void {
    this.car.tyrePass(bus, dt);
  }

  /** The body moves; then the driver steers for the next step from where the car now is. */
  postStep(bus: WheelBus, dt: Seconds): void {
    const car = this.car;
    car.postStep(bus, dt);
    car.steer = this.driver.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
  }

  /** The body's pose now, into `out`. */
  pose(out: BodyPose): BodyPose {
    const car = this.car;
    const p = car.sim.pos;
    out.x = car.x as Metres;
    out.y = car.y as Metres;
    out.yaw = car.yaw as Radians;
    out.heave = p[0]! as Metres;
    out.roll = p[1]! as Radians;
    out.pitch = p[2]! as Radians;
    out.steer = car.steer as Radians;
    out.ax = car.ax as MetresPerS2;
    out.ay = car.ay as MetresPerS2;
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
  carry(state: State): void {
    const { car } = this;
    const { sim } = car;
    car.carry(state);
    this.driver.carry(state);
    car.steer = state.num(car.steer);
    state.array(sim.surfaceMu);
    state.array(car.bus.fy);
    car.ax = state.num(car.ax);
    car.ay = state.num(car.ay);
    car.yawAcc = state.num(car.yawAcc);
    if (state.reading) {
      this.track?.forget();
      sim.ax = car.ax;
      sim.ay = car.ay;
      sim.v = car.u;
      sim.observe();
    }
    const e = sim.out;
    state.array(e.fz);
    state.array(e.toe);
    state.array(e.camberRoad);
    e.pitch = state.num(e.pitch);
    e.roll = state.num(e.roll);
  }
}
