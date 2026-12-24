// Traction control: one more controller over the modulator (control.ts), for wheels that spin under the drive. It has two
// means, as the makers' systems do:
//   the brake    a wheel that runs away from the other one of its axle is braked, and the differential passes that torque
//                on to the one that grips: the electronic differential lock. Its law is edlOnAxle of
//                src/drivetrain/control/brakes.ts and nothing else; here its torque becomes a pressure of the pump;
//   the engine   when both wheels of a driven axle slip past their tyres' peak there is nobody to pass torque on to, and
//                the engine has to give less: BrakeDemand.engineNm. So it has to when one wheel runs away from a brake
//                that holds it with all it may: the other wheel gets no more from a faster one, and the rest is only heat.
// A car whose driveline has an EDL of its own (DrivelineControl) keeps that one: `locks` is false while it is switched on,
// so no wheel is braked for its spin by both.
//
// Slip is the driven wheels against the undriven ones, which roll with the road. With four driven wheels nothing rolls
// freely, and the estimated speed (speed.ts) has to do. It runs low: the slowest wheel bounds it from above, and a wheel
// that swings is slower than the car half of the time. A few hundredths are more than the slip of a peak on snow, and a
// unit that trusted them would cut the engine for wheels that roll. So it watches what its cut does: wheels that slip
// come back as the torque goes, and wheels that keep their slip while it falls to UNMOVED of itself do not slip at all.
// The estimate is then moved up to them. So it is when wheels that are taken to slip give the car less than ice would. And
// ESTIMATE_OFF of slip counts for none there: after a patch of ice, with the road still taken for a slippery one, the
// slip allowed is less than the estimate's own error, and the engine would be held at nothing for a second. A bend takes
// that allowance away: with it the rear axle steps out.
//
// The slip it holds is the one of the tyre's peak on this road, and no sensor reads the friction. As the anti-lock does
// (abs.ts), it takes the road for a dry one until a wheel is at its limit; from then on what the car gains shows what the
// road gives. Only the driven wheels push, so along the car that counts by the share of the weight on them. In a bend the
// tyre has that much less left for the push, and the slip held is as much less, down to LEAST_IN_BEND; and the sideways
// force counts BEND_MARGIN times, so that the rear axle never has to give up the last of it. On a straight an axle is past
// its peak when both of its wheels are, for one that spins is the brake's work; in a bend the inside wheel's spin takes
// the axle's grip across as well, so there the wheel that slips more is the one that counts, and the quick part is quicker.
//
// The bound on the engine is a share of what it gave when the wheels broke away, turned up and down by the slip's error in
// shares of itself: a road ten times as slippery asks for a tenth of the torque, and the loop is as quick on it:
//   e = min(1 − slip/peak, 1), no less than −MOST_OVER,   dL/dt = L·e/RESET_S,   M_engine ≤ L·(1 + GAIN·min(e, 0)).
// The slip it hears goes through a filter of FILTER_S first: the halfshafts swing the wheels at some 20 Hz, and a bound
// that answers each swing feeds it.
// Most of a spin is the flywheel's: a clutch that bites a fast engine, or that closes after a shift, throws the wheels up
// while the engine itself gives next to nothing, and they come back only as fast as the road brakes the crank. A loop that
// went on cutting all that while would be at nothing when they are back, drag the engine through its idle and leave the
// car to coast. So L stays above what the crank passes on, which is what the road carries: the quick part is then
// enough to bring the wheels down, and the torque the road can use is there at once. In a bend only as much of it counts
// as the bend leaves for the push. After a shift the crank has passed nothing on for a while, so L starts from what the road
// carried before it.
// Near idle the bound gives way (engineBound): the engine's own unit does not let it stall. Once the driver has
// asked for less than it allows for IDLE_S it leaves the engine alone. A foot on the brake ends both at once.
//
// The makers publish what these systems do and not how, so every constant is our estimate, the same for every car.
//
// No DOM, no t(); a step allocates nothing.

import { edlOnAxle, type BrakeAxle } from '../drivetrain/control/brakes.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { LEARNS_S } from './abs.ts';
import { askAtLeast, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { PA_PER_BAR, type Ms, type Nm, type Pa, type S } from './units.ts';
import { ColdBrakes } from './wheel-brakes.ts';

/** The driven axles, plain data for either thread (brakeControlSpec of src/drivetrain/control/brakes.ts makes them). */
export interface TractionSpec {
  axles: readonly BrakeAxle[];
}

/** Both wheels of an axle past this many times the slip of their peak, and the engine is held back. @source brakes/traction-gains */
const CUTS_OVER_PEAK = 1.2;
/** A wheel this much faster than the road, m/s, under a brake that gives all it may, and the engine is held back: some way
 *  past the spin at which the EDL's own law asks for all of it. @source brakes/traction-gains */
const MOST_SPIN_MS = 6 as Ms;
/** Below this speed a slip is counted over it, m/s: that of a car that hardly moves has no meaning, and the start needs some. @source brakes/traction-gains */
export const CRAWL_MS = 3 as Ms;
/** The bound's integral: its time, s, and the most the slip counts for over the peak, in peaks. @source brakes/traction-gains */
const RESET_S = 0.3 as S;
/** @source brakes/traction-gains */
const MOST_OVER = 2;
/** The bound's quick part, a share of it for each peak of slip too many. @source brakes/traction-gains */
const GAIN = 0.3;
/** The same in a bend that takes BEND_TAKES_IT of the grip: twice too much slip shuts the engine. @source brakes/traction-bend */
const GAIN_IN_BEND = 0.6;
/** Time constant of the slip the bound hears, s. @source brakes/traction-gains */
const FILTER_S = 0.05 as S;
/** The loop has asked for this share of the torque it had, and the slip has not changed: the wheels roll. @source brakes/traction-rolling */
const UNMOVED = 0.4;
/** A slip has come back when it is less than this share of what it was. @source brakes/traction-rolling */
const COMES_BACK = 0.8;
/** The estimate is off by no more than this share of the speed: wheels further ahead of it spin. @source brakes/traction-rolling */
const MOST_OFF = 0.1;
/** How soon the estimate moved up to the wheels gives way when they turn slower than it, s. @source brakes/traction-rolling */
const GIVES_WAY_S = 0.1 as S;
/** The engine gives less than this share of the bound: the driver asks for less, and the bound waits. @source brakes/traction-gains */
const BINDS = 0.95;
/** After so long of that the engine is let go, s. @source brakes/traction-gains */
const IDLE_S = 0.5 as S;
/** The least share of the peak's slip that is held in a bend: it costs a tyre at its limit a twentieth of its sideways force, and less than that
 *  would hold the engine back from every car at the limit of a dry road. @source brakes/traction-gains */
const LEAST_IN_BEND = 0.3;
/** The sideways force counts this many times against the grip. @source brakes/traction-gains */
const BEND_MARGIN = 1.2;
/** No road gives less than this share of a dry one: ice. @source brakes/traction-gains */
const LEAST_ROAD = 0.1;
/** The bound goes no lower than this, N·m: from nothing it would never come back. @source brakes/traction-gains */
const LEAST_BOUND = 5 as Nm;
/** The torque the road has just carried is forgotten in this time, s. @source brakes/traction-gains */
const CARRIED_S = 1 as S;
/** Time constant of the torque the crank passes on, as the bound hears it, s. @source brakes/traction-gains */
const PASSED_S = 0.2 as S;
/** Up to this share of the idle speed above it the bound gives way, all of it at idle. @source brakes/traction-gains */
const NEAR_IDLE = 0.3;
/** Two wheels that roll may read this share apart, by their tyres' radii: so much is no slip. @source brakes/traction-gains */
const RADII_APART = 0.01;
/** With no wheel that rolls freely the estimated speed is off by this share at times: so much is no slip there. @source brakes/traction-rolling */
const ESTIMATE_OFF = 0.025;
/** A bend that takes this share of the grip leaves nothing of that, and there the axle is judged by its wheel that slips more: it needs its grip across. @source brakes/traction-rolling */
const BEND_TAKES_IT = 0.5;
/** Up to this share it is a straight: a car whose sides grip unlike each other drifts so much. @source brakes/traction-bend */
const BEND_BEGINS = 0.1;
/** More pressure than this from the foot is a driver who brakes, Pa. @source brakes/traction-gains */
const FOOT_PA = (0.5 * PA_PER_BAR) as Pa;

/** What a bound on the engine comes to at a crank speed, N·m; Infinity at idle and below it. Both speeds in the same unit. */
export function engineBound(most: Nm, omega: number, idle: number): Nm {
  const above = omega / idle - 1;
  if (above >= NEAR_IDLE) return most;
  return above > 0 ? ((most * NEAR_IDLE) / above) as Nm : (Infinity as Nm);
}

/** @source brakes/traction-law */
export class TractionControl implements BrakeController {
  readonly place = 'raise' as const;
  /** The brake's part works; false while the car's driveline has an EDL of its own switched on. */
  locks = true;
  /** The bound on the engine before its quick part, N·m at the crank; Infinity while the engine is left alone. */
  private bound = Infinity;
  /** What the road gives, as a share of the dry one's grip, 1 while the engine is left alone. */
  private road = 1;
  /** How far past the peak the driven wheels are, in peaks, through the filter. */
  private over = 0;
  /** It is one wheel's spin the engine is held for, while the other one of its axle grips. */
  private oneSide = false;
  /** What a bend leaves the tyres for the push, as a share of their grip. */
  private along = 1;
  /** How much of a bend it is: 0 up to BEND_BEGINS of the grip, 1 once it takes BEND_TAKES_IT of it. */
  private bend = 0;
  /** How much faster than the estimate the road goes under each wheel, by what the wheels say, m/s. */
  private readonly ahead = new Float64Array(WHEELS);
  /** The slip, in peaks, when the wheels last came back, 0 while they hold; and the share the loop has cut the engine to since. */
  private cut = 1;
  private slipThen = 0;
  /** The most the engine gave lately while the wheels held, N·m. */
  private carried = 0;
  /** What the crank passes on to the wheels, through its filter, N·m: about what the road carries now. */
  private passed = 0;
  /** How long the engine has given less than the bound, s. */
  private idle = 0;
  /** The integral part of each wheel's EDL, N·m. */
  private readonly integral = new Float64Array(WHEELS);
  /** What the EDL asks each wheel to be held with, N·m; each wheel's speed, rad/s; the road's under it, m/s. */
  private readonly asked = new Float64Array(WHEELS);
  private readonly omega = new Float64Array(WHEELS);
  private readonly under = new Float64Array(WHEELS);
  private readonly axles: readonly BrakeAxle[];
  private readonly rolling: readonly number[];
  private readonly peak: Float64Array;
  private readonly radius: Float64Array;
  private readonly dryGrip: number;
  /** The slip that may be nothing but an error of the speed it is counted against. */
  private readonly noSlip: number;
  /** Share of the car's weight on the driven wheels as it stands. */
  private readonly weight: number;
  /** Torque of each wheel's brake over its pressure, N·m/Pa, cold. */
  private readonly nmPerPa: Float64Array;

  constructor(car: UnitCar, { axles }: TractionSpec, brakes: BrakeSpec) {
    // By the unit's own radii: it takes its wheels' speeds from them.
    this.axles = axles.map((axle) => ({ ...axle, radiusM: car.radius[axle.wheels[0]]! }));
    const driven = axles.flatMap((axle) => axle.wheels);
    this.rolling = Array.from({ length: WHEELS }, (_, w) => w).filter((w) => !driven.includes(w));
    this.peak = car.peakSlip;
    this.radius = car.radius;
    this.dryGrip = car.dryGrip;
    this.noSlip = this.rolling.length > 0 ? RADII_APART : ESTIMATE_OFF;
    this.weight = driven.reduce((sum, w) => sum + Math.abs(car.x[(w + 2) % WHEELS]!) / (2 * car.wheelbaseM), 0);
    this.nmPerPa = new Float64Array(WHEELS);
    new ColdBrakes(brakes).torques(new Float64Array(WHEELS).fill(PA_PER_BAR), new Float64Array(WHEELS), this.nmPerPa);
    for (let w = 0; w < WHEELS; w++) this.nmPerPa[w]! /= PA_PER_BAR;
  }

  /** The engine is held back now. */
  get cuts(): boolean {
    return this.bound < Infinity;
  }

  /** What the unit takes the road to give, as a share of a dry one. */
  get roadShare(): number {
    return this.road;
  }

  reset(): void {
    this.letGo();
    this.integral.fill(0);
    this.ahead.fill(0);
    this.carried = 0;
    this.passed = 0;
  }

  private letGo(): void {
    this.bound = Infinity;
    this.road = 1;
    this.over = 0;
    this.slipThen = 0;
    this.idle = 0;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    for (let w = 0; w < WHEELS; w++) {
      if (sense.driver[w]! <= FOOT_PA) continue;
      this.reset();
      return;
    }
    this.readRoad(sense, dt);
    this.brake(sense, demand, dt);
    this.engine(sense, demand, dt);
  }

  /** The road's speed under each wheel: the estimate, moved to what the undriven wheels say. */
  private readRoad(sense: Readonly<BrakeSense>, dt: S): void {
    const { rolling, under, omega, radius, ahead } = this;
    if (rolling.length > 0) {
      // Nothing pushes them, so the faster one is the better witness.
      let most = -Infinity;
      for (const w of rolling) most = Math.max(most, sense.wheel[w]! - sense.ground[w]!);
      ahead.fill(most);
    } else {
      for (const { wheels } of this.axles) {
        const less = Math.min(0, this.slower(sense, wheels) - ahead[wheels[0]]!);
        for (const w of wheels) ahead[w] = Math.max(0, ahead[w]! + (dt / GIVES_WAY_S) * less);
      }
    }
    for (let w = 0; w < WHEELS; w++) {
      under[w] = Math.max(0, sense.ground[w]! + ahead[w]!);
      omega[w] = sense.wheel[w]! / radius[w]!;
    }
  }

  /** How much faster than the estimate the slower wheel of an axle turns, m/s. */
  private slower(sense: Readonly<BrakeSense>, [l, r]: BrakeAxle['wheels']): number {
    return Math.min(sense.wheel[l]! - sense.ground[l]!, sense.wheel[r]! - sense.ground[r]!);
  }

  /** How much faster than the estimate the driven axle furthest ahead of it turns, by its slower wheel, m/s. */
  private fastest(sense: Readonly<BrakeSense>): number {
    let most = 0;
    for (const { wheels } of this.axles) most = Math.max(most, this.slower(sense, wheels));
    return most;
  }

  /** Moves the estimate up to wheels that roll: a cut of the engine has not changed their slip, or they give less than ice does. */
  private watchCut(sense: Readonly<BrakeSense>, dt: S): void {
    let rolls = this.road < LEAST_ROAD / 2;
    if (this.over <= 1) this.slipThen = 0;
    else if (this.slipThen === 0 || this.over < COMES_BACK * this.slipThen) {
      this.slipThen = this.over;
      this.cut = 1;
    } else {
      this.cut *= Math.exp((-dt * Math.min(MOST_OVER, this.over - 1)) / RESET_S);
      rolls ||= this.cut < UNMOVED;
    }
    if (!rolls || this.fastest(sense) >= MOST_OFF * Math.max(CRAWL_MS, sense.speed)) return;
    for (const { wheels } of this.axles) {
      const faster = this.slower(sense, wheels);
      for (const w of wheels) this.ahead[w] = Math.max(this.ahead[w]!, faster);
    }
    this.slipThen = 0;
    this.road = Math.max(LEAST_ROAD, this.road);
  }

  private brake(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    if (!this.locks) {
      this.integral.fill(0);
      return;
    }
    for (const axle of this.axles) {
      edlOnAxle(axle, this.omega, this.under, dt, this.integral, this.asked);
      for (const w of axle.wheels) if (this.asked[w]! > 0) askAtLeast(demand, w, (sense.driver[w]! + this.asked[w]! / this.nmPerPa[w]!) as Pa);
    }
  }

  private engine(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    const both = this.overPeak(sense);
    const one = this.overBrake(sense);
    this.oneSide = one > Math.max(0, both);
    const over = this.oneSide ? one : both;
    const { engineNm } = sense;
    this.carried = Math.max(over < 1 ? engineNm : 0, this.carried * Math.exp(-dt / CARRIED_S));
    this.passed += (1 - Math.exp(-dt / PASSED_S)) * (Math.max(0, sense.passedNm) - this.passed);
    if (this.bound === Infinity) {
      if (!(over > CUTS_OVER_PEAK && engineNm > LEAST_BOUND)) return;
      this.bound = Math.max(engineNm, this.carried, this.along * this.passed);
      this.over = over;
    }
    this.over += (1 - Math.exp(-dt / FILTER_S)) * (over - this.over);
    const e = Math.max(-MOST_OVER, Math.min(1, 1 - this.over));
    const quick = Math.max(0, 1 + (GAIN + (GAIN_IN_BEND - GAIN) * this.bend) * Math.min(0, e));
    // Less is asked than the bound allows, by the driver or by a gearbox that shifts: there is nothing to give back.
    const waits = engineNm < BINDS * quick * this.bound;
    this.idle = waits ? this.idle + dt : 0;
    if (this.idle > IDLE_S) {
      this.letGo();
      return;
    }
    if (!waits && !this.oneSide) {
      // The wheels are at the road's limit only while the bound is what holds them, and both of them.
      const gives = Math.hypot(sense.ax / this.weight, sense.ay) / this.dryGrip;
      this.road += (1 - Math.exp(-dt / LEARNS_S)) * (Math.min(1, gives) - this.road);
    }
    if (e < 0 || !waits) this.bound = Math.max(LEAST_BOUND, Math.min(this.bound, this.along * this.passed), this.bound * Math.exp((dt * e) / RESET_S));
    if (this.rolling.length === 0 && !this.oneSide) this.watchCut(sense, dt);
    demand.engineNm = Math.min(demand.engineNm, quick * this.bound) as Nm;
  }

  /** How far the wheel that spins the most runs away from a brake at its most, in MOST_SPIN_MS; 0 with none. */
  private overBrake(sense: Readonly<BrakeSense>): number {
    if (!this.locks) return 0;
    let most = 0;
    for (const { wheels, edlNm } of this.axles)
      for (const w of wheels) if (edlNm > 0 && this.asked[w]! >= edlNm) most = Math.max(most, (sense.wheel[w]! - this.under[w]!) / MOST_SPIN_MS);
    return most;
  }

  /** How far the driven axle that slips the most is past its peak, in peaks: by the lesser slip of its two wheels on a straight, by the greater in a bend. */
  private overPeak(sense: Readonly<BrakeSense>): number {
    const road = Math.max(LEAST_ROAD, this.road);
    const across = (BEND_MARGIN * Math.abs(sense.ay)) / (this.dryGrip * road);
    this.along = Math.max(LEAST_IN_BEND, Math.sqrt(Math.max(0, 1 - across * across)));
    const holds = road * this.along;
    this.bend = Math.max(0, Math.min(1, (across - BEND_BEGINS) / (BEND_TAKES_IT - BEND_BEGINS)));
    const none = Math.max(RADII_APART, this.noSlip * (1 - across / BEND_TAKES_IT));
    let most = -Infinity;
    for (const { wheels } of this.axles) {
      const [l, r] = wheels;
      const [a, b] = [this.peaks(sense, l), this.peaks(sense, r)];
      most = Math.max(most, (Math.min(a, b) + this.bend * Math.abs(a - b) - none / this.peak[l]!) / holds);
    }
    return most;
  }

  /** A wheel's slip in its tyre's own peaks on a dry road. */
  private peaks(sense: Readonly<BrakeSense>, w: number): number {
    return (sense.wheel[w]! - this.under[w]!) / Math.max(CRAWL_MS, this.under[w]!) / this.peak[w]!;
  }

  snapshotSize(): number {
    return 9 + 2 * WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.bound;
    out[offset + 1] = this.road;
    out[offset + 2] = this.idle;
    out[offset + 3] = this.over;
    out[offset + 4] = this.locks ? 1 : 0;
    out[offset + 5] = this.cut;
    out[offset + 6] = this.slipThen;
    out[offset + 7] = this.carried;
    out[offset + 8] = this.passed;
    out.set(this.integral, offset + 9);
    out.set(this.ahead, offset + 9 + WHEELS);
  }

  restore(from: Float64Array, offset: number): void {
    this.bound = from[offset]!;
    this.road = from[offset + 1]!;
    this.idle = from[offset + 2]!;
    this.over = from[offset + 3]!;
    this.locks = from[offset + 4] === 1;
    this.cut = from[offset + 5]!;
    this.slipThen = from[offset + 6]!;
    this.carried = from[offset + 7]!;
    this.passed = from[offset + 8]!;
    this.integral.set(from.subarray(offset + 9, offset + 9 + WHEELS));
    this.ahead.set(from.subarray(offset + 9 + WHEELS, offset + 9 + 2 * WHEELS));
  }
}

/** Electronics with traction control before them; as they are on a car that has none, for there is no pump to press with. */
export const withTraction = (own: BrakeController[], brakes: BrakeSpec, car: UnitCar, spec: TractionSpec): BrakeController[] =>
  own.length === 0 ? own : [new TractionControl(car, spec, brakes), ...own];
