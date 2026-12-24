// A car creeping over uneven ground (drivetrains plan, the scene «Wheel on a ramp», stage V2d): the free car on two
// wheel paths (road.ts), a driver slow enough that the springs follow the road, and what is left on each wheel.
//
// Lifting one wheel twists the car. The two axles share the twist, so the raised wheel and the one diagonally across
// from it take load, and the other two give it up: with the ramp under the front left wheel it is the front right or
// the rear left wheel that leaves the ground, never the rear right one.
//
// The ramp travel index (docs/research/drivetrains.md, 6.9): how far up a 20° ramp one front wheel goes, along the ramp,
// before another wheel leaves the ground, over the wheelbase, times 1000. The body here is rigid and its frame does not
// twist, and the drive is the free car's stub.
//
// Computed ahead or in portions (advance), like the other manoeuvres. No DOM, no text.

import type { Chassis } from './chassis.ts';
import { CreepDriver, PathFollower, StraightPath } from './driver.ts';
import type { FreeCar, FreeCarOptions } from './free-car.ts';
import { freeCarOf } from './own-tyres.ts';
import { pathRoads, RAMP_RAD, rampPaths, type PathEvents } from './road.ts';

export interface CreepOptions {
  dt?: number;
  speedMs?: number;
  /** Where the front wheel stops, m along the straight, and the brakes come on; without it the car creeps on. */
  stopAtM?: number;
  car?: Omit<FreeCarOptions, 'paths'>;
}

/** The free car creeping along the straight over the events; its centre of mass starts at 0.
 *  @source suspension/ramp-index */
export class CreepRun {
  readonly chassis: Chassis;
  readonly dt: number;
  readonly car: FreeCar;
  readonly driver: CreepDriver;
  private readonly hands: PathFollower;
  private readonly path = new StraightPath();

  constructor(chassis: Chassis, paths: PathEvents, options: CreepOptions = {}) {
    this.chassis = chassis;
    this.dt = options.dt ?? 0.001;
    this.car = freeCarOf(chassis, { ...options.car, paths: pathRoads(paths) });
    this.driver = new CreepDriver(options.stopAtM, options.speedMs);
    this.hands = new PathFollower(chassis.wheelbaseM, chassis.b);
  }

  /** Where the front axle stands along the straight, m. */
  get frontX(): number {
    return this.car.x + this.chassis.a * Math.cos(this.car.yaw);
  }

  step(): void {
    const { car, dt } = this;
    car.setDrive(this.driver.accel(this.frontX, car.u, dt));
    car.step(dt);
    car.steer = this.hands.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
  }

  /** Runs for `seconds` of the car's time. */
  advance(seconds: number): void {
    for (let n = Math.round(seconds / this.dt); n > 0; n--) this.step();
  }
}

export interface RampIndex {
  /** Ramp travel index, and the way up the ramp it stands for, m. */
  rti: number;
  climbM: number;
  /** How high the front wheel's contact point then stands, m (its centre rose by r·(1 − cos θ) less). */
  heightM: number;
  /** The wheel that left the ground (FL, FR, RL, RR as 0 to 3); null: none did over a whole wheelbase of the ramp. */
  lifted: number | null;
  /** The loads at that moment, N. */
  fz: number[];
}

/** Room before the ramp, m: the car sets off and settles at its speed on the flat. */
const RUN_UP_M = 1;
/** The index is one of a car standing still, so it climbs slower than the scenes: at 0.4 m/s the dampers move it by 1–2 %.
 *  @source suspension/ramp-index */
const INDEX_MS = 0.1;

/** The ramp travel index of a car: creeps up the ramp until a wheel leaves the ground. @source suspension/ramp-index */
export function rampIndex(chassis: Chassis, options: Omit<CreepOptions, 'stopAtM'> & { side?: 'left' | 'right'; angleRad?: number } = {}): RampIndex {
  const angle = options.angleRad ?? RAMP_RAD;
  const L = chassis.wheelbaseM;
  const wheel = options.side === 'right' ? 1 : 0;
  const foot = chassis.a + chassis.corners[wheel].tyre.freeRadiusM + RUN_UP_M;
  // Taller than a wheelbase of its length reaches, so the front wheel is on the slope to the end.
  const run = new CreepRun(chassis, rampPaths(foot, { side: options.side, angleRad: angle, heightM: 2 * L * Math.sin(angle) }), { speedMs: INDEX_MS, ...options });
  const { car } = run;
  const fz = car.sim.out.fz;
  // The wheel touches the slope ahead of its centre, by r·sin θ.
  const touch = chassis.corners[wheel].restWheelZM * Math.sin(angle);
  const climb = (): number => Math.max(0, (run.frontX + touch - foot) / Math.cos(angle));
  const limit = (10 * (foot + L)) / run.driver.speedMs;
  let lifted: number | null = null;
  while (lifted === null && climb() < L) {
    run.step();
    if (car.sim.rolledOver || car.t > limit) break;
    for (let i = 0; i < 4; i++) if (fz[i]! <= 0) lifted = i;
  }
  const climbM = Math.min(L, climb());
  return { rti: (1000 * climbM) / L, climbM, heightM: climbM * Math.sin(angle), lifted, fz: Array.from(fz) };
}
