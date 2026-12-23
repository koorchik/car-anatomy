// The car's speed as its own unit works it out: no car can measure it. The accelerometer is integrated, and the wheels
// bound what comes out [our model of what every anti-lock does; the makers' estimators are not published]:
//   a wheel that nothing pushes cannot run faster than the car, so the car is at least as fast as it;
//   a wheel that nothing holds cannot run slower, so the car is at most as fast as it.
// A braked wheel gives only the first bound, a driven one only the second, a free one both, which is why the speed is
// exact until the brakes go on. A wheel just let go is still catching up with the road, so it counts as held for
// CATCH_UP_S more. While all four are braked, only the fastest wheel holds the estimate up; between its recoveries the
// accelerometer carries it. That sensor leans with the body: with the nose down by θ it reads g·θ more deceleration
// than there is, so the estimate runs a little low, and slips read a little small.
//
// The bounds pull the estimate no faster than the accelerometer may be wrong, by the body's lean and the road's slope: a
// wheel let go from a hard brake springs forward on its tyre's carcass and runs faster than the car for some hundredths
// of a second, and a unit that believed it would think every wheel slips from then on.
//
// Each wheel's speed is brought to the centre of mass by the yaw rate and the steer. No DOM; allocates nothing.

import { G } from '../vehicle/constants.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { SensorReadings, UnitCar } from './control.ts';
import type { Ms, S } from './units.ts';

/** More than this on a wheel holds it, Pa: a fraction of a bar only closes the pads' gap. */
const HOLDS_PA = 2e4;
/** More than this on a hub pushes or drags the wheel, N·m. */
const PUSHES_NM = 5;
/** How long a wheel let go may take to roll with the road again, s [ours: a locked wheel on ice needs about a second]. */
const CATCH_UP_S = 1;
/** The most the accelerometer is taken to be wrong by, m/s²: a nose 3° down, or a slope of 5 % [ours]. */
const SENSOR_ERROR = 0.05 * G;

export class SpeedEstimator {
  speed = 0 as Ms;
  /** Each wheel's own speed, ω·r, and the road's under it along its heading by the estimate, m/s. */
  readonly wheel = new Float64Array(WHEELS);
  readonly ground = new Float64Array(WHEELS);
  /** Since each wheel was last held, s. */
  private readonly free = new Float64Array(WHEELS).fill(CATCH_UP_S);
  private readonly car: UnitCar;

  constructor(car: UnitCar) {
    this.car = car;
  }

  /** Starts from the mean of the wheels, which roll with the car. */
  reset(s: Readonly<SensorReadings>): void {
    let sum = 0;
    for (let w = 0; w < WHEELS; w++) sum += this.atCentre(s, w);
    this.speed = Math.max(0, sum / WHEELS) as Ms;
    this.free.fill(CATCH_UP_S);
    this.underWheels(s);
  }

  /** The car's speed if wheel w rolled freely; also writes the wheel's own. */
  private atCentre(s: Readonly<SensorReadings>, w: number): number {
    const { radius, x, y } = this.car;
    const steer = w < 2 ? s.steer : 0;
    const own = (this.wheel[w] = s.omega[w]! * radius[w]!);
    return (own - s.yawRate * x[w]! * Math.sin(steer)) / Math.cos(steer) + s.yawRate * y[w]!;
  }

  private underWheels(s: Readonly<SensorReadings>): void {
    const { x, y } = this.car;
    for (let w = 0; w < WHEELS; w++) {
      const steer = w < 2 ? s.steer : 0;
      this.ground[w] = (this.speed - s.yawRate * y[w]!) * Math.cos(steer) + s.yawRate * x[w]! * Math.sin(steer);
    }
  }

  step(s: Readonly<SensorReadings>, pressure: ArrayLike<number>, dt: S): void {
    let least = 0;
    let most = Infinity;
    for (let w = 0; w < WHEELS; w++) {
      const v = this.atCentre(s, w);
      const drive = s.driveNm[w]!;
      this.free[w] = pressure[w]! > HOLDS_PA || drive < -PUSHES_NM ? 0 : Math.min(CATCH_UP_S, this.free[w]! + dt);
      if (drive <= PUSHES_NM && v > least) least = v;
      if (this.free[w]! >= CATCH_UP_S && v < most) most = v;
    }
    const carried = this.speed + dt * s.ax;
    const pull = dt * SENSOR_ERROR;
    // Where the two bounds disagree, a wheel that rolls faster than another is the better witness.
    const bounded = Math.max(least, Math.min(most, carried));
    this.speed = Math.max(0, carried + Math.max(-pull, Math.min(pull, bounded - carried))) as Ms;
    this.underWheels(s);
  }

  snapshotSize(): number {
    return 1 + WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.speed;
    out.set(this.free, offset + 1);
  }

  restore(from: Float64Array, offset: number): void {
    this.speed = from[offset]! as Ms;
    this.free.set(from.subarray(offset + 1, offset + 1 + WHEELS));
  }
}
