// Stability control: one more controller over the modulator, beside the anti-lock and the axles' split. It compares how the
// car turns with how the steering asks it to, and past a dead band brakes one wheel to make up the difference:
//   the car turns more than asked (oversteer)     the front wheel on the outside of its turn;
//   the car turns less (understeer)               the rear wheel on the inside.
// One brake on one side is a moment about the vertical, and that is all it has: the tyres hold the road no better for it,
// so it keeps the car from spinning and gives it no more grip in the bend. Meanwhile it asks the engine for nothing.
//
// What the steering asks for is the turn of a linear bicycle with this car's own axles, inertia and cornering stiffness on
// a dry road (Handling; runs/slow-steer.ts measures them), carried along step by step from the steering angle:
//   d(drift)/dt = a_f + a_r − v·r,    dr/dt = (a·a_f − b·a_r)/k²,
//   a_f = (b/L)·(δ − (drift + a·r)/v)/c_f,    a_r = −(a/L)·((drift − b·r)/v)/c_r,
// with c_f and c_r the slip angle of an axle for each m/s² sideways. So it is as late as the car itself is, at any speed,
// and a car that merely has not turned in yet is not taken for one that runs wide (as in US 6,035,251).
//
// No road holds more than its friction, and a unit has no sensor for that. It has the lateral acceleration. While the car
// shows as much of it as the bicycle's axles would give, the road holds and the unit takes it for a dry one; once the car
// shows less, what it shows is all there is. The turn asked for is then bound to
//   TURN_MARGIN · a_y / v,
// the turn of a car going round at that acceleration without sliding out.
//
// The difference counts for more while it grows: QUICK_S of its rate is added, through a filter, to a difference of the same
// sign that has passed QUICK_FROM of its band. A slide that has begun is caught early so, while a band wide enough for a
// sound car in a hard bend stays. A car at the limit of a dry road is some hundredths of a radian a second off the bicycle,
// which knows no limit; were the rate heard there too, each wheel let go would call for the next one, bend after bend.
// The bands are the published examples of US 6,035,251; a sportier drive mode widens both by one factor (`bands`), as the
// makers say theirs do. Every other constant is our estimate, the same for every car: the makers' settings are not published, so
// this is a plain stability control and no car's own.
//
// The anti-lock stands after it and caps what it asks, so the wheel it brakes does not lock.
//
// No DOM, no t(); a step allocates nothing.

import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { electronicsOf } from './abs.ts';
import { askAtLeast, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { PA_PER_BAR, type M, type Ms, type Ms2, type Nm, type Pa, type RadS, type S } from './units.ts';

/** The car's yaw rate may differ from the one asked by this much, rad/s, before a wheel is braked: against oversteer, against understeer. @source brakes/esp-bands */
export const OVERSTEER_BAND = 0.1 as RadS;
/** @source brakes/esp-bands */
export const UNDERSTEER_BAND = 0.157 as RadS;
/** The wheel is let go when the difference is this small again, rad/s. @source brakes/esp-gains */
export const LET_GO_BAND = 0.01 as RadS;
/** How much of the rate of a growing difference counts with it, s, and the time constant of the filter it goes through, s. @source brakes/esp-gains */
export const QUICK_S = 0.3 as S;
/** @source brakes/esp-gains */
export const RATE_FILTER_S = 0.05 as S;
/** That rate counts once the difference is past this share of its band. @source brakes/esp-gains */
export const QUICK_FROM = 0.6;
/** Pressure for each rad/s past LET_GO_BAND, Pa, and the most. @source brakes/esp-gains */
export const PRESSURE_PER_RAD_S = 3000 * PA_PER_BAR;
/** @source brakes/esp-gains */
export const MOST_PRESSURE = (150 * PA_PER_BAR) as Pa;
/** The unit takes the road's grip for what the car shows this soon, s, and for a dry road's again this late. @source brakes/esp-gains */
export const LEARNS_S = 0.05 as S;
/** @source brakes/esp-gains */
export const FORGETS_S = 1 as S;
/** The turn may be this much sharper than what the car shows holds. @source brakes/esp-gains */
export const TURN_MARGIN = 1.2;
/** The road does not hold when the bicycle gives more than this many times what the car shows and this much more, m/s². @source brakes/esp-short */
export const SHORT_SHARE = 1.2;
/** @source brakes/esp-short */
export const SHORT_BY = 1.2 as Ms2;
/** It takes no road to hold less than this, m/s²: ice. @source brakes/esp-gains */
const LEAST_SHOWN = 1 as Ms2;
/** Under this speed it sleeps, m/s: 20 km/h, where the rule lets it. @source brakes/esp-sleeps */
export const ESP_MIN_MS = (20 / 3.6) as Ms;

/** A unit made late on purpose, to show what its haste is worth: the car must be off its turn for so long, s, before a wheel is braked [illustration]. @source brakes/esp-late */
export const LATE_S = 0.3 as S;

/** No wheel: the car turns as asked. @source brakes/numerics */
export const NO_WHEEL = -1;

/** How a car answers its steering while the road holds: the bicycle the unit carries along. */
export interface Handling {
  /** From the centre of mass to each axle. */
  frontM: M;
  rearM: M;
  /** Yaw inertia over mass, m². */
  gyration2: number;
  /** Slip angle of each axle for each m/s² of lateral acceleration, rad: their difference is the understeer gradient. */
  frontSlip: number;
  rearSlip: number;
}

/** @source brakes/esp-law */
export class StabilityControl implements BrakeController {
  readonly place = 'raise' as const;
  /** Both dead bands times this: the drive mode's setting, 1 in the car's own. It is no state: whoever sets the mode sets it. */
  bands = 1;
  /** The yaw rate the unit holds the car to, rad/s. */
  wanted = 0 as RadS;
  /** The wheel it brakes now; NO_WHEEL. */
  wheel = NO_WHEEL;
  /** The bicycle's yaw rate, rad/s, NaN before the first step, and how fast its centre of mass drifts sideways, m/s. */
  private turn = Number.NaN;
  private drift = 0;
  /** What the unit takes the road to hold, m/s². */
  private grip: number;
  /** How long the car has been off its turn, s. */
  private offFor = 0;
  /** The difference from the bicycle through its filter, rad/s, NaN before the first step. */
  private slow = Number.NaN;
  private readonly car: Handling;
  private readonly dryGrip: number;
  private readonly waits: number;

  constructor(car: UnitCar, handling: Handling, waits = 0 as S) {
    this.car = handling;
    this.dryGrip = this.grip = car.dryGrip;
    this.waits = waits;
  }

  /** What the unit takes the road to hold now. */
  get roadGrip(): Ms2 {
    return this.grip as Ms2;
  }

  reset(): void {
    this.wanted = 0 as RadS;
    this.wheel = NO_WHEEL;
    this.turn = Number.NaN;
    this.drift = 0;
    this.grip = this.dryGrip;
    this.offFor = 0;
    this.slow = Number.NaN;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    const { speed, yawRate } = sense;
    if (speed < ESP_MIN_MS) {
      this.reset();
      return;
    }
    this.want(sense, dt);
    // The rate of the difference from the bicycle, not from the bound one: the bound follows a_y, which swings.
    const apart = yawRate - this.turn;
    if (Number.isNaN(this.slow)) this.slow = apart;
    const rate = (apart - this.slow) / RATE_FILTER_S;
    this.slow += (1 - Math.exp(-dt / RATE_FILTER_S)) * (apart - this.slow);
    const over = yawRate - this.wanted;
    const counts = over + (rate * over > 0 && Math.abs(over) > QUICK_FROM * this.band(over * yawRate > 0) ? QUICK_S * rate : 0);
    const off = Math.abs(counts);
    // The yaw moment that turns the car back: left is positive, and a brake on the right turns it to the right.
    const oversteer = counts * yawRate > 0;
    const wheel = counts > 0 ? (oversteer ? FR : RR) : oversteer ? FL : RL;
    const past = off > this.band(oversteer);
    this.offFor = past ? this.offFor + dt : 0;
    if (wheel !== this.wheel) this.wheel = past && this.offFor > this.waits ? wheel : NO_WHEEL;
    else if (off < LET_GO_BAND) this.wheel = NO_WHEEL;
    if (this.wheel === NO_WHEEL) return;
    askAtLeast(demand, wheel, (sense.driver[wheel]! + Math.min(MOST_PRESSURE, PRESSURE_PER_RAD_S * (off - LET_GO_BAND))) as Pa);
    demand.engineNm = Math.min(demand.engineNm, 0) as Nm;
  }

  /** How far off its turn the car may be, rad/s. */
  private band(oversteer: boolean): number {
    return this.bands * (oversteer ? OVERSTEER_BAND : UNDERSTEER_BAND);
  }

  /** The turn the steering asks for, and no more of it than the road holds. */
  private want({ speed, steer, ay }: Readonly<BrakeSense>, dt: S): void {
    const { frontM: a, rearM: b, gyration2, frontSlip, rearSlip } = this.car;
    const L = a + b;
    if (Number.isNaN(this.turn)) {
      // Awake in a bend: from the steady turn of this steering.
      this.turn = (speed * steer) / (L + (frontSlip - rearSlip) * speed * speed);
      this.drift = b * this.turn - rearSlip * speed * speed * this.turn;
    }
    const front = ((b / L) * (steer - (this.drift + a * this.turn) / speed)) / frontSlip;
    const rear = ((-a / L) * (this.drift - b * this.turn)) / speed / rearSlip;
    const asked = front + rear;
    this.drift += dt * (asked - speed * this.turn);
    this.turn += (dt * (a * front - b * rear)) / gyration2;
    const shown = Math.abs(ay);
    const forIt = asked * ay > 0 ? shown : 0;
    if (shown > this.grip) this.grip = shown;
    else if (Math.abs(asked) > SHORT_SHARE * forIt + SHORT_BY) this.grip += (1 - Math.exp(-dt / LEARNS_S)) * (Math.max(LEAST_SHOWN, shown) - this.grip);
    else this.grip += (1 - Math.exp(-dt / FORGETS_S)) * (this.dryGrip - this.grip);
    const most = (TURN_MARGIN * this.grip) / speed;
    this.wanted = Math.max(-most, Math.min(most, this.turn)) as RadS;
  }

  snapshotSize(): number {
    return 7;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.wanted;
    out[offset + 1] = this.wheel;
    out[offset + 2] = this.turn;
    out[offset + 3] = this.drift;
    out[offset + 4] = this.grip;
    out[offset + 5] = this.offFor;
    out[offset + 6] = this.slow;
  }

  restore(from: Float64Array, offset: number): void {
    this.wanted = from[offset]! as RadS;
    this.wheel = from[offset + 1]!;
    this.turn = from[offset + 2]!;
    this.drift = from[offset + 3]!;
    this.grip = from[offset + 4]!;
    this.offFor = from[offset + 5]!;
    this.slow = from[offset + 6]!;
  }
}

/** The electronics of a car's record with stability control over its anti-lock; none for a car without one. */
export function espElectronicsOf(spec: BrakeSpec, car: UnitCar, handling: Handling, waits = 0 as S): BrakeController[] {
  const own = electronicsOf(spec, car);
  return own.length === 0 ? own : [new StabilityControl(car, handling, waits), ...own];
}
