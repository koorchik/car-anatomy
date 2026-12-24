// The car's speed as its own unit works it out: no car can measure it. The accelerometer is integrated, and the wheels
// bound what comes out [our model of what every anti-lock does; the makers' estimators are not published]:
//   a wheel that nothing pushes cannot run faster than the car, so the car is at least as fast as it;
//   a wheel that nothing holds cannot run slower, so the car is at most as fast as it.
// A braked wheel gives only the first bound, a driven one only the second, a free one both, which is why the speed is
// exact until the brakes go on. A wheel its brake holds still is no witness at all, however well a car on ice, which
// hardly slows itself, keeps to it.
//
// Only a settled wheel is a witness, one that has kept to the car's own acceleration for SETTLES_S or, for the bound
// from above, ROLLS_S. A wheel let go from a hard brake first runs behind the road, then springs forward on its tyre's
// carcass and is faster than the car for some hundredths of a second. A unit that believed that wheel would read too
// high a speed from then on, see a slip on wheels that roll freely, and keep the brakes off them: on ice the car would
// all but coast. While no wheel is settled the accelerometer carries the estimate alone. That sensor leans with the
// body: with the nose down by θ it reads g·θ more deceleration than there is, so the estimate runs a little low, and
// slips read a little small.
//
// The bound from below pulls the estimate no faster than the accelerometer may be wrong, by the body's lean and the
// road's slope. The one from above holds at once: a wheel that nothing brakes and that has settled rolls with the road,
// and a car that has spun round, whose accelerometer has lost its way, finds its speed again by it.
//
// While every wheel is driven, as on a car with four driven wheels, none of them bounds the speed from below, and in a
// bend the accelerometer alone would lose it: a car that goes round slides nose in over its rear axle, so part of what
// holds it in the bend points backwards along the body, −v·r, and reads as slowing down. The rear axle that does not slide
// itself has v = r·b, with b its distance behind the centre of mass, and that much is put back. Where the rear tyres do
// slide it is too much, and the slowest driven wheel then holds the estimate from above.
//
// Each wheel's speed is brought to the centre of mass by the yaw rate and the steer. No DOM; allocates nothing.

import { G } from '../vehicle/constants.ts';
import { RL, WHEELS } from '../vehicle/wheel-bus.ts';
import type { SensorReadings, UnitCar } from './control.ts';
import type { Ms, S } from './units.ts';

/** More than this on a wheel holds it, Pa: a fraction of a bar only closes the pads' gap. @source brakes/speed-estimate-limits */
const HOLDS_PA = 2e4;
/** More than this on a hub pushes or drags the wheel, N·m. @source brakes/speed-estimate-limits */
const PUSHES_NM = 5;
/** A wheel keeps to the car while their accelerations differ by less than this, m/s²: half of 1 g [ours]. @source brakes/speed-estimate-limits */
const KEEPS_MS2 = 0.5 * G;
/** One that no engine turns and that gains on the car by more than this is still being turned back by the road, m/s²: a wheel let go on ice in slicks gains 0.5 g [ours: 0.2 g does the same]. @source brakes/speed-estimate-limits */
const TURNS_BACK_MS2 = 0.3 * G;
/** For how long it has to, s, before the car is taken to be no slower than it, and no faster [ours: 10–30 and 30–50 ms, and 0.3–1 g above, change no stop by 1 %]. @source brakes/speed-estimate-limits */
const SETTLES_S = 0.02;
/** @source brakes/speed-estimate-limits */
const ROLLS_S = 0.05;
/** Time constant of the filter on each wheel's acceleration, s [ours]. @source brakes/speed-estimate-limits */
const ACCEL_FILTER_S = 0.005;
/** The most the accelerometer is taken to be wrong by, m/s²: a nose 3° down, or a slope of 5 % [ours]. @source brakes/speed-estimate-limits */
const SENSOR_ERROR = 0.05 * G;

/** @source brakes/speed-estimate */
export class SpeedEstimator {
  speed = 0 as Ms;
  /** Each wheel's own speed, ω·r, and the road's under it along its heading by the estimate, m/s. */
  readonly wheel = new Float64Array(WHEELS);
  readonly ground = new Float64Array(WHEELS);
  /** Each wheel's own acceleration, filtered, m/s². */
  readonly accel = new Float64Array(WHEELS);
  /** For how long each wheel has kept to the car, s, up to ROLLS_S. */
  private readonly settled = new Float64Array(WHEELS).fill(ROLLS_S);
  private readonly car: UnitCar;

  constructor(car: UnitCar) {
    this.car = car;
  }

  /** Starts from the mean of the wheels, which roll with the car. */
  reset(s: Readonly<SensorReadings>): void {
    let sum = 0;
    for (let w = 0; w < WHEELS; w++) sum += this.atCentre(s, w);
    this.speed = Math.max(0, sum / WHEELS) as Ms;
    this.accel.fill(0);
    this.settled.fill(ROLLS_S);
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
    const smooth = 1 - Math.exp(-dt / ACCEL_FILTER_S);
    for (let w = 0; w < WHEELS; w++) {
      const was = this.wheel[w]!;
      const v = this.atCentre(s, w);
      this.accel[w]! += smooth * ((this.wheel[w]! - was) / dt - this.accel[w]!);
      const drive = s.driveNm[w]!;
      const gains = this.accel[w]! - s.ax;
      const stands = this.wheel[w]! <= 0 && pressure[w]! > HOLDS_PA;
      const settled = (this.settled[w] = stands || gains > (drive > PUSHES_NM ? KEEPS_MS2 : TURNS_BACK_MS2) || gains < -KEEPS_MS2 ? 0 : Math.min(ROLLS_S, this.settled[w]! + dt));
      if (settled >= SETTLES_S && drive <= PUSHES_NM && v > least) least = v;
      if (settled >= ROLLS_S && drive >= -PUSHES_NM && pressure[w]! <= HOLDS_PA && v < most) most = v;
    }
    // Where the two bounds disagree, a wheel that rolls faster than another is the better witness.
    most = Math.max(least, most);
    const inBend = least === 0 && most < Infinity ? -s.yawRate * s.yawRate * this.car.x[RL]! : 0;
    const carried = Math.min(most, this.speed + dt * (s.ax + inBend));
    this.speed = Math.max(0, carried + Math.min(dt * SENSOR_ERROR, Math.max(0, least - carried))) as Ms;
    this.underWheels(s);
  }

  snapshotSize(): number {
    return 1 + 3 * WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.speed;
    out.set(this.wheel, offset + 1);
    out.set(this.accel, offset + 1 + WHEELS);
    out.set(this.settled, offset + 1 + 2 * WHEELS);
  }

  restore(from: Float64Array, offset: number): void {
    this.speed = from[offset]! as Ms;
    [this.wheel, this.accel, this.settled].forEach((a, k) => a.set(from.subarray(offset + 1 + k * WHEELS, offset + 1 + (k + 1) * WHEELS)));
  }
}
