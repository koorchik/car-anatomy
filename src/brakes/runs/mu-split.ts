// The stop with ice under one side of the car and a dry road under the other: the hands that hold the car, and the moments
// that turn it. The run itself is the straight stop (stop.ts) with a surface for each wheel and hands.
//
// The surfaces go with the wheels and not with the ground: the ice stays under the left ones wherever the car goes. That
// is a road only while the car keeps to its line, within about half its track. A car that has turned away would in truth
// leave the ice, so of such a run only the start is to be shown on a drawn road (docs/brake-model.md has the numbers). A
// scene that draws the ice takes a road with a line instead (split-road.ts, StopRequest.onRoad).
//
// The driver is the suspension section's (PathFollower of src/suspension/driver.ts), kept to the straight the car was on,
// with two numbers of a person: how fast the hands turn the front wheels, and how long they take to begin once the car
// turns. After that the driver steers with what the car does, without lag: a person who has begun to countersteer
// expects the next moment. No driver was measured for this [ours].
//
// No DOM; a step allocates nothing.

import { RAD_PER_DEG } from '../../shared/units.ts';
import { DEFAULT_DRIVER, PathFollower, StraightPath, type DriverParams } from '../../suspension/driver.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { Kmh, S, type M, type N, type Nm, type Rad, type RadS } from '../units.ts';
import type { StopHands } from './stop.ts';
import type { StopMoment } from './stop-record.ts';

/**
 * Its gains [our choice]. The moment pushes for seconds to one side, which the scenes' driver answers too weakly by the
 * yaw rate, and its slow integral of the way off the path winds up on it and swings the car about. So this one turns the
 * wheels against the car's turn twice as much and does without that integral. From 0.5 to 0.8 the results hardly change.
 * @source brakes/split-hands
 */
export const SPLIT_DRIVER: DriverParams = Object.freeze({ ...DEFAULT_DRIVER, yawIntegral: 0.6, pathIntegral: 0 });

export interface HandsParams {
  /** The fastest the hands turn the front wheels; the steering wheel turns faster by the steering's ratio. */
  rate: RadS;
  /** From the car's first turn to the hands' first. */
  delayS: S;
}

/** The hands of the suspension section's driver, a third of a second late [ours]. @source brakes/split-hands */
export const DEFAULT_HANDS: Readonly<HandsParams> = Object.freeze({ rate: DEFAULT_DRIVER.steerRateRad as RadS, delayS: S(0.3) });

/**
 * The strips road cars have been tested on: the speed and the peak grip of each side. The rule sets bounds only (at least
 * 0.5 on the better side, at least twice the other), NHTSA's are the nominal peaks of wet asphalt and wet epoxy.
 * @source brakes/split-strips
 */
export const TEST_STRIPS = {
  un: { kmh: Kmh(50), high: 0.8, low: 0.4 },
  nhtsa: { kmh: Kmh(48), high: 0.85, low: 0.2 },
} as const;

/** The yaw rate at which the driver feels the car turn [ours]. @source brakes/split-hands */
const FEELS_RAD_S = RAD_PER_DEG;

export class CounterSteer implements StopHands {
  private readonly follower: PathFollower;
  private readonly path = new StraightPath();
  private readonly hands: Readonly<HandsParams>;
  /** Since the car first turned, s; negative until it has. */
  private since = -1;
  /** Where the hands hold the front wheels, rad. */
  private held = 0;

  constructor(car: FreeCar, hands: Readonly<HandsParams> = DEFAULT_HANDS) {
    // The follower says where the wheels should be; how fast they get there is the hands' own.
    this.follower = new PathFollower(car.chassis.wheelbaseM, car.chassis.b, { ...SPLIT_DRIVER, steerRateRad: Infinity });
    this.hands = hands;
  }

  steer(car: FreeCar, dt: S): Rad {
    const wanted = this.follower.update(this.path, car.x, car.y, car.yaw, car.u, car.r, dt);
    if (this.since < 0 && Math.abs(car.r) > FEELS_RAD_S) this.since = 0;
    if (this.since >= this.hands.delayS) {
      const step = this.hands.rate * dt;
      this.held += Math.max(-step, Math.min(step, wanted - this.held));
    }
    if (this.since >= 0) this.since += dt;
    return this.held as Rad;
  }
}

/** Where the wheels stand from the centre of mass, m, in the order of wheel-bus.ts: x forward, y left (as in UnitCar). */
export interface WheelPlaces {
  x: ArrayLike<number>;
  y: ArrayLike<number>;
}

/** What turns the car, to the left positive: the forces along the wheels, and the tyres' side forces. */
export interface YawMoments {
  along: Nm;
  aside: Nm;
}

/** The moments at a moment of a record. The front wheels stand at the driver's steer: their toe is left out. @source brakes/split-moment */
export function yawMoments(m: Pick<StopMoment, 'fx' | 'fy' | 'steer'>, { x, y }: WheelPlaces, out: YawMoments): YawMoments {
  let along = 0;
  let aside = 0;
  for (let w = 0; w < WHEELS; w++) {
    const steer = w < 2 ? m.steer : 0;
    const cos = Math.cos(steer);
    const sin = Math.sin(steer);
    along += m.fx[w]! * (x[w]! * sin - y[w]! * cos);
    aside += m.fy[w]! * (x[w]! * cos + y[w]! * sin);
  }
  out.along = along as Nm;
  out.aside = aside as Nm;
  return out;
}

/** The moment a road that differs from side to side gives a car whose better side brakes with all of its half of the weight. @source brakes/split-moment */
export const splitMomentNm = (weight: N, muLow: number, muHigh: number, track: M): Nm => ((weight / 2) * (muHigh - muLow) * (track / 2)) as Nm;
