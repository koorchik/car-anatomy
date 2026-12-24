// Stability control: one more controller over the modulator, beside the anti-lock and the axles' split. It compares how the
// car turns with how the steering asks it to, and past a dead band brakes one wheel to make up the difference:
//   the car turns more than asked (oversteer)     the front wheel on the outside of its turn;
//   the car turns less (understeer)               the rear wheel on the inside.
// One brake on one side is a moment about the vertical, and that is all it has: the tyres hold the road no better for it,
// so it keeps the car from spinning and gives it no more grip in the bend. Meanwhile it asks the engine for nothing.
//
// What the steering asks for is the steady turn of the car's own chassis,
//   r = v·δ / (L·(1 + v²/v_ch²)),
// with v_ch the speed at which an understeering car answers the steering the most (runs/slow-steer.ts measures it), and
// ANSWER_S behind the hands, as the car itself is.
//
// No road holds more than its friction, and a unit has no sensor for that. It has the lateral acceleration. While the car
// shows as much of it as the steering asks for, the road holds and the unit takes it for a dry one; once the car shows less
// than a car that holds the road would show by now, what it shows is all there is. The turn asked for is then bound to
//   TURN_MARGIN · a_y / v,
// the turn of a car going round at that acceleration without sliding out. So a car on snow is asked for the turn snow
// allows about a tenth of a second after the steering has asked for more [ours; the makers' ways are not published, so this
// is a plain stability control and no car's own].
//
// The anti-lock stands after it and caps what it asks, so the wheel it brakes does not lock.
//
// No DOM, no t(); a step allocates nothing.

import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { electronicsOf } from './abs.ts';
import { askAtLeast, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { PA_PER_BAR, type Ms, type Ms2, type Nm, type Pa, type RadS, type S } from './units.ts';

/** The car's yaw rate may differ from the one asked by this much, rad/s, before a wheel is braked: against oversteer, against understeer, and until the difference is this small again. @source brakes/esp-gains */
export const OVERSTEER_BAND = 0.05 as RadS;
/** @source brakes/esp-gains */
export const UNDERSTEER_BAND = 0.1 as RadS;
/** @source brakes/esp-gains */
export const LET_GO_BAND = 0.02 as RadS;
/** Pressure for each rad/s past LET_GO_BAND, Pa, and the most. @source brakes/esp-gains */
export const PRESSURE_PER_RAD_S = 400 * PA_PER_BAR;
/** @source brakes/esp-gains */
export const MOST_PRESSURE = (150 * PA_PER_BAR) as Pa;
/** How late a car on a road that holds answers the steering, s. @source brakes/esp-gains */
export const ANSWER_S = 0.06 as S;
/** The unit takes the road's grip for what the car shows this soon, s, and for a dry road's again this late. @source brakes/esp-gains */
export const LEARNS_S = 0.1 as S;
/** @source brakes/esp-gains */
export const FORGETS_S = 1.5 as S;
/** The turn may be this much sharper than what the car shows holds, and the car shows less than asked past this share and this much more, m/s². @source brakes/esp-gains */
export const TURN_MARGIN = 1.2;
/** @source brakes/esp-gains */
const SHORT_BY = 0.5 as Ms2;
/** It takes no road to hold less than this, m/s²: ice. @source brakes/esp-gains */
const LEAST_SHOWN = 1 as Ms2;
/** Under this speed it sleeps, m/s: 20 km/h, where the rule lets it. @source brakes/esp-sleeps */
export const ESP_MIN_MS = (20 / 3.6) as Ms;

/** A unit made late on purpose, to show what its haste is worth: the car must be off its turn for so long, s, before a wheel is braked [illustration]. @source brakes/esp-late */
export const LATE_S = 0.3 as S;

/** No wheel: the car turns as asked. @source brakes/numerics */
export const NO_WHEEL = -1;

/** @source brakes/esp-law */
export class StabilityControl implements BrakeController {
  readonly place = 'raise' as const;
  /** The yaw rate the steering asks for, as the road allows it. */
  wanted = 0 as RadS;
  /** The wheel it brakes, in the order of wheel-bus.ts, or NO_WHEEL. */
  wheel = NO_WHEEL;
  /** The yaw rate of this car on a road that holds, by now; NaN until the unit has looked at the steering once. */
  private answer = Number.NaN;
  /** What the unit takes the road to hold across the car, m/s². */
  private grip: number;
  private readonly wheelbase: number;
  private readonly dryGrip: number;
  /** 1/v_ch², s²/m²; 0 for a car that does not understeer. */
  private readonly understeers: number;
  /** How long the car must be off its turn before a wheel is braked, s, and how long it has been. */
  private readonly waits: number;
  private offFor = 0;

  /** `characteristic`: the car's characteristic speed; Infinity for a car that does not understeer. `waits`: LATE_S for a unit that is late. */
  constructor(car: UnitCar, characteristic: Ms, waits = 0 as S) {
    this.wheelbase = car.wheelbaseM;
    this.dryGrip = this.grip = car.dryGrip;
    this.understeers = 1 / characteristic ** 2;
    this.waits = waits;
  }

  /** What the unit takes the road to hold across the car now. */
  get roadGrip(): Ms2 {
    return this.grip as Ms2;
  }

  reset(): void {
    this.wanted = 0 as RadS;
    this.wheel = NO_WHEEL;
    this.answer = Number.NaN;
    this.grip = this.dryGrip;
    this.offFor = 0;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    const { speed, yawRate } = sense;
    if (speed < ESP_MIN_MS) {
      this.reset();
      return;
    }
    this.want(sense, dt);
    const over = yawRate - this.wanted;
    const off = Math.abs(over);
    // Positive, the car must turn less to the left, and a wheel on the right does that. It is the front one while the
    // car itself turns left, and the rear one while it turns right and not enough.
    const oversteer = over * yawRate > 0;
    const wheel = over > 0 ? (oversteer ? FR : RR) : oversteer ? FL : RL;
    const past = off > (oversteer ? OVERSTEER_BAND : UNDERSTEER_BAND);
    this.offFor = past ? this.offFor + dt : 0;
    if (wheel !== this.wheel) this.wheel = past && this.offFor > this.waits ? wheel : NO_WHEEL;
    else if (off < LET_GO_BAND) this.wheel = NO_WHEEL;
    if (this.wheel === NO_WHEEL) return;
    const more = Math.min(MOST_PRESSURE, PRESSURE_PER_RAD_S * (off - LET_GO_BAND));
    askAtLeast(demand, wheel, (sense.driver[wheel]! + more) as Pa);
    demand.engineNm = Math.min(demand.engineNm, 0) as Nm;
  }

  /** The turn the steering asks for, within what the road has shown to hold. */
  private want({ speed, steer, ay }: Readonly<BrakeSense>, dt: S): void {
    const steady = (speed * steer) / (this.wheelbase * (1 + speed * speed * this.understeers));
    // A unit that wakes in a bend takes the car to be in it already.
    if (Number.isNaN(this.answer)) this.answer = steady;
    this.answer += (1 - Math.exp(-dt / ANSWER_S)) * (steady - this.answer);
    const shown = Math.abs(ay);
    // A car still pushed the other way shows nothing of what is asked.
    const forIt = this.answer * ay > 0 ? shown : 0;
    if (shown > this.grip) this.grip = shown;
    else if (Math.abs(this.answer) * speed > TURN_MARGIN * forIt + SHORT_BY) this.grip += (1 - Math.exp(-dt / LEARNS_S)) * (Math.max(LEAST_SHOWN, shown) - this.grip);
    else this.grip += (1 - Math.exp(-dt / FORGETS_S)) * (this.dryGrip - this.grip);
    const most = (TURN_MARGIN * this.grip) / speed;
    this.wanted = Math.max(-most, Math.min(most, this.answer)) as RadS;
  }

  snapshotSize(): number {
    return 5;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.wanted;
    out[offset + 1] = this.wheel;
    out[offset + 2] = this.answer;
    out[offset + 3] = this.grip;
    out[offset + 4] = this.offFor;
  }

  restore(from: Float64Array, offset: number): void {
    this.wanted = from[offset]! as RadS;
    this.wheel = from[offset + 1]!;
    this.answer = from[offset + 2]!;
    this.grip = from[offset + 3]!;
    this.offFor = from[offset + 4]!;
  }
}

/** The electronics of a car's record with stability control over its anti-lock; none for a car without one. */
export function espElectronicsOf(spec: BrakeSpec, car: UnitCar, characteristic: Ms, waits = 0 as S): BrakeController[] {
  const own = electronicsOf(spec, car);
  return own.length === 0 ? own : [new StabilityControl(car, characteristic, waits), ...own];
}
