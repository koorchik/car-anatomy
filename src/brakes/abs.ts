// The first controllers over the modulator: the anti-lock and the electronic split of the axles.
//
// The anti-lock works each wheel by the phases of Bosch's and BMW's own account (docs/research/brakes.md, 6): dump, hold,
// build. Its law is the one the plan's prototype found to work on the site's cars, since the makers' are not published:
//   wait   on the first application the pressure rises as fast as the foot and the valves let it, and it outruns the wheel. So
//          when a wheel slows by more than 2.5 g and comes near its peak, the pressure stands (the first thing Bosch's
//          own cycle does, before any dump) and then creeps up as under build; the same later in the stop;
//   dump   when the slip passes 1.2 of the tyre's peak slip while the wheel slows by more than 1.2 g, about the
//          most a car on road tyres does itself: the wheel is on its way to locking. As fast as the valve lets it (700 bar/s) on
//          the first application, where the pedal has overshot most, 250 bar/s afterwards, until the wheel gains speed for certain or its slip
//          is gone. Held at the first sign of recovery instead, the wheel slides past the peak for longer and the tyre
//          takes a tenth more of the heat, for a stop that is no more than 1 % shorter. Under FULL_FLOW_PA the fluid
//          leaves the slower the less there is, by the root of its pressure, as through any orifice. On ice a wheel
//          locks at a few bar, and at the rate of a dry road every dump would empty its brake and the next build would
//          overshoot, all four wheels in step;
//   hold   while the wheel comes back; one that stops coming back, still deep in the slide, is dumped again (on ice a
//          wheel has little force to turn it);
//   build  once the slip is under the peak: at 300 bar/s to 95 % of the pressure at which the wheel broke away, then
//          60 bar/s, and after 60 ms faster and faster by 1500 bar/s², so that a road that has got better is found soon.
// Return to 95 % at once is what keeps the mean pressure near the best one; the slow part is what keeps the cycles
// from following one another 20 times a second.
//
// A tyre takes up a slip over its relaxation length, the better part of a metre: at 100 km/h within a cycle, at 30 km/h
// a tenth of a second behind the wheel. A wheel braked at a stroke there slips past the peak before the road has begun to
// hold it, and an anti-lock that went by the slip alone would let it go at a third of the pressure the road can hold,
// again and again, and need a longer way than locked wheels do. So a dump also waits until the tyre has taken up
// TAKEN_SHARE of the peak slip, where it gives most of its force.
//
// With the wait and the quick first dump no wheel of the site's cars stands still for more than 0.1 s above 15 km/h under a
// foot that comes down with 500 N at once, which is what FMVSS 135 lets a car with an anti-lock do.
//
// The slip is the unit's, against the estimated speed. The peak starts as the one of the car's own tyre on a dry road at
// rest, but on ice that tyre holds the most at a tenth of that slip, and a wheel let go only past the dry peak spends the
// stop sliding. No sensor reads the friction, yet once a wheel is at its limit the car's own deceleration shows what the
// road gives. So while any wheel is worked, the peak goes down with the share of the dry road's grip that the
// accelerometer reads, down to LEAST_SHARE and LEARNS_S behind it [ours; the makers' ways are not published]. A tyre
// holds more of its force than of its peak slip at any slip short of the peak, so a share that is too low for the road
// raises itself, and a road that gets dry is found.
// The two wheels of an axle have the same brakes, so the pressures they stand under tell how it divides between them.
// An axle goes by its better wheel: with ice under one side only it brakes nearly as on a dry road, for the wheel on the
// ice has next to nothing to add, and the one beside it must not be let go early.
// At a crawl the low peak would be of no use: the tyre takes up its slip so much later than the wheel (SLOW_TYRE_S) that
// every stroke of the valves passes it, and the wheel would be let go all the time. There the dry peak comes back.
// Not so on ice. The carcass gives way in proportion to the force, so a tyre that ice lets hold a twentieth of the load
// has its whole slip after a twentieth of the bend and hardly lags, and at the dry peak it would slide the whole stop.
// Below SLIPPERY_SHARE of the dry grip the lag therefore counts less, in proportion to the share.
//
// EBD, below that: nothing but the rear axle held back when it slips more than the front one, so the rear tyres are
// used as much as the front ones and never lock first. It compares the two axles and needs no speed. Beside an anti-lock
// it minds the rear axle up to the front one's peak, for past it the anti-lock has both. Alone, as in a car whose
// anti-lock has failed, it goes on: a front axle that slides is no measure any more, and the rear one is held to a share
// of its own peak instead, so it never locks whatever the front does (balance.ts says the same).
//
// No DOM, no t(); a step allocates nothing.

import { G } from '../vehicle/constants.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { askAtMost, OUTLET_PA_S, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { PA_PER_BAR, type Ms2, type Pa, type S } from './units.ts';

/** The law of the header. Shares of the tyre's own peak slip, g, Pa/s and s. @source brakes/abs-thresholds */
export const RELEASE_OVER_PEAK = 1.2;
/** @source brakes/abs-thresholds */
export const RELEASE_DECEL_G = 1.2;
/** The pressure stops rising with the foot when a wheel slows by more than this, g, its slip past this share of the peak and its tyre's past the other. @source brakes/abs-first-cycle */
export const HOLD_DECEL_G = 2.5;
/** @source brakes/abs-first-cycle */
export const HOLD_FROM_PEAK = 0.8;
/** @source brakes/abs-first-cycle */
export const HOLD_TAKEN_SHARE = 0.35;
/** The first dump goes as fast as the outlet valve lets it. @source brakes/abs-first-cycle */
export const FIRST_DUMP_PA_S = OUTLET_PA_S;
/** @source brakes/abs-thresholds */
export const DUMP_PA_S = 250 * PA_PER_BAR;
/** Under this pressure a dump slows down, Pa: Δp ∝ q² of an orifice [ours: from 10 to 40 bar the way on ice and snow is much the same]. @source brakes/abs-low-pressure */
export const FULL_FLOW_PA = 20 * PA_PER_BAR;
/** @source brakes/abs-thresholds */
export const RETURN_PA_S = 300 * PA_PER_BAR;
/** @source brakes/abs-thresholds */
export const RETURN_SHARE = 0.95;
/** @source brakes/abs-thresholds */
export const PROBE_PA_S = 60 * PA_PER_BAR;
/** @source brakes/abs-thresholds */
export const PROBE_AFTER_S = 0.06;
/** @source brakes/abs-thresholds */
export const PROBE_PA_S2 = 1500 * PA_PER_BAR;
/** Share of the peak slip the tyre itself must have taken up before a wheel counts as breaking away [ours]. @source brakes/abs-thresholds */
const TAKEN_SHARE = 0.5;
/** The least share of the dry peak slip the unit goes down to, and how late the share follows the deceleration, s [ours]. @source brakes/abs-thresholds */
const LEAST_SHARE = 0.05;
/** @source brakes/abs-thresholds */
export const LEARNS_S = 0.2;
/** The peak is the dry one again where a tyre takes this long to take up its slip, s: its relaxation length over the speed [ours]. @source brakes/abs-thresholds */
const SLOW_TYRE_S = 0.1;
/** On a road that gives less than this share of the dry grip the tyre's lag counts in proportion to the share [ours: from 0.2 on up some tyres on snow and ice at 30 km/h need a longer way again]. @source brakes/abs-thresholds */
const SLIPPERY_SHARE = 0.15;
/** A wheel that gains speed by this much, g, has turned back for certain, and the dump ends [ours]. @source brakes/abs-thresholds */
const RECOVERS_G = 2;
/** Below this speed the anti-lock lets the wheels lock, m/s: the slip has no meaning there [estimate]. @source brakes/abs-thresholds */
export const ABS_MIN_MS = 1.5;

/** Phases of a wheel. */
export const PHASE = { off: 0, hold: 1, dump: 2, build: 3 } as const;

/** Slip of a wheel by the unit's own speeds, braking positive. */
export const sensedSlip = (sense: Readonly<BrakeSense>, wheel: number): number => {
  const ground = sense.ground[wheel]!;
  return ground > ABS_MIN_MS ? (ground - sense.wheel[wheel]!) / ground : 0;
};

/** @source brakes/abs-phases */
export class AntiLockControl implements BrakeController {
  readonly place = 'anti-lock' as const;
  /** PHASE of each wheel. */
  readonly phase = new Uint8Array(WHEELS);
  private readonly peak: Float64Array;
  private readonly relax: Float64Array;
  private readonly dryGrip: Ms2;
  /** What the road under the whole car gives, as a share of the dry one's grip, 1 while no wheel is worked. */
  private road = 1;
  /** Pressure of each wheel, Pa, as late as `road`. */
  private readonly stood = new Float64Array(WHEELS);
  private readonly cap = new Float64Array(WHEELS);
  /** Pressure at which the wheel last broke away, Pa. */
  private readonly brokeAt = new Float64Array(WHEELS);
  /** Since the wheel is back at RETURN_SHARE of it, s. */
  private readonly probing = new Float64Array(WHEELS);
  /** Slip the wheel's tyre has taken up: the wheel's own, behind the relaxation length. */
  private readonly taken = new Float64Array(WHEELS);
  /** 1 from the foot's coming down on until the wheel's first dump is over. */
  private readonly first = new Uint8Array(WHEELS);

  constructor(car: UnitCar) {
    this.peak = car.peakSlip;
    this.relax = car.relaxM;
    this.dryGrip = car.dryGrip;
  }

  reset(): void {
    for (const a of this.state()) a.fill(0);
    this.road = 1;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    this.judge(sense, dt);
    for (let w = 0; w < WHEELS; w++) {
      this.wheel(w, sense, demand, dt);
      if (this.phase[w] !== PHASE.off) askAtMost(demand, w, this.cap[w]! as Pa);
    }
  }

  /** What the road gives, by the deceleration of a car whose wheels are at their limit. */
  private judge(sense: Readonly<BrakeSense>, dt: S): void {
    let worked = false;
    for (let w = 0; w < WHEELS; w++) if (this.phase[w] !== PHASE.off) worked = true;
    if (!worked) {
      this.road = 1;
      this.stood.set(sense.pressure);
      return;
    }
    const gives = Math.hypot(sense.ax, sense.ay) / this.dryGrip;
    const follows = 1 - Math.exp(-dt / LEARNS_S);
    this.road += follows * (Math.min(1, gives) - this.road);
    for (let w = 0; w < WHEELS; w++) this.stood[w]! += follows * (sense.pressure[w]! - this.stood[w]!);
  }

  /** The slip at which the unit takes a wheel's tyre to hold the most on this road at this speed. */
  private peakNow(w: number, ground: number): number {
    const left = w - (w % 2);
    const a = this.stood[left]!;
    const b = this.stood[left + 1]!;
    const better = a + b > 0 ? (2 * Math.max(a, b)) / (a + b) : 1;
    const share = Math.min(1, Math.max(LEAST_SHARE, this.road * better));
    const bends = Math.min(1, share / SLIPPERY_SHARE);
    const lag = (bends * this.relax[w]!) / (SLOW_TYRE_S * Math.max(ABS_MIN_MS, ground));
    const slow = Math.min(1, lag ** 3);
    return (share + (1 - share) * slow) * this.peak[w]!;
  }

  private wheel(w: number, sense: Readonly<BrakeSense>, demand: Readonly<BrakeDemand>, dt: S): void {
    const slip = sensedSlip(sense, w);
    this.taken[w]! += (1 - Math.exp((-dt * Math.max(0, sense.ground[w]!)) / this.relax[w]!)) * (slip - this.taken[w]!);
    const asked = Math.max(sense.driver[w]!, demand.raise[w]!);
    // Nobody brakes this wheel any more, or the car hardly moves.
    if (asked <= 0 || sense.speed < ABS_MIN_MS) {
      this.phase[w] = PHASE.off;
      return;
    }
    const peak = this.peakNow(w, sense.ground[w]!);
    const accel = sense.accel[w]!;
    const deep = slip > RELEASE_OVER_PEAK * peak;
    // A wheel that already stands slows no more, and has to be let go all the same.
    const nearing = accel < -HOLD_DECEL_G * G && slip > HOLD_FROM_PEAK * peak && this.taken[w]! > HOLD_TAKEN_SHARE * peak;
    const falling = accel < -RELEASE_DECEL_G * G || sense.wheel[w]! <= 0;
    switch (this.phase[w]) {
      case PHASE.off:
      case PHASE.build:
        if (deep && falling && this.taken[w]! > TAKEN_SHARE * peak) {
          if (this.phase[w] === PHASE.off) this.first[w] = 1;
          this.phase[w] = PHASE.dump;
          this.cap[w] = this.brokeAt[w] = sense.pressure[w]!;
        } else if (this.phase[w] === PHASE.build) {
          // A wheel that slows down hard near its peak is given no more until it has thought better of it.
          if (!nearing) this.build(w, asked, dt);
        } else if (nearing) {
          this.phase[w] = PHASE.build;
          this.cap[w] = sense.pressure[w]!;
          this.brokeAt[w] = this.probing[w] = 0;
          this.first[w] = 1;
        }
        break;
      case PHASE.dump:
        this.cap[w] = Math.max(0, this.cap[w]! - (this.first[w] ? FIRST_DUMP_PA_S : DUMP_PA_S) * Math.sqrt(Math.min(1, sense.pressure[w]! / FULL_FLOW_PA)) * dt);
        if (!deep || accel > RECOVERS_G * G) {
          this.phase[w] = PHASE.hold;
          this.first[w] = 0;
        }
        break;
      default:
        if (slip < peak) {
          this.phase[w] = PHASE.build;
          this.probing[w] = 0;
        } else if (deep && accel <= 0) {
          this.phase[w] = PHASE.dump;
        }
    }
  }

  private build(w: number, asked: number, dt: S): void {
    const back = RETURN_SHARE * this.brokeAt[w]!;
    if (this.cap[w]! < back) {
      this.cap[w] = Math.min(back, this.cap[w]! + RETURN_PA_S * dt);
      return;
    }
    this.probing[w]! += dt;
    this.cap[w]! += (PROBE_PA_S + PROBE_PA_S2 * Math.max(0, this.probing[w]! - PROBE_AFTER_S)) * dt;
    // Past what is asked there is nothing to hold back: the wheel is the foot's again.
    if (this.cap[w]! >= asked) this.phase[w] = PHASE.off;
  }

  snapshotSize(): number {
    return 1 + 7 * WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.road;
    this.state().forEach((a, k) => out.set(a, offset + 1 + k * WHEELS));
  }

  restore(from: Float64Array, offset: number): void {
    this.road = from[offset]!;
    this.state().forEach((a, k) => a.set(from.subarray(offset + 1 + k * WHEELS, offset + 1 + (k + 1) * WHEELS)));
  }

  private state(): Array<Float64Array | Uint8Array> {
    return [this.phase, this.cap, this.brokeAt, this.probing, this.taken, this.first, this.stood];
  }
}

/** The rear axle is held when it slips more than the front by this share of the peak slip, and let on under it [ours]. @source brakes/ebd-control */
const EBD_MARGIN = 0.1;
/** How fast the rear pressure follows the foot again, Pa/s [ours]. @source brakes/ebd-control */
const EBD_BUILD_PA_S = 100 * PA_PER_BAR;
/** And falls while the rear still slips more by twice the margin; alone it has to be quick enough for a wheel on its way to locking. @source brakes/ebd-control */
const EBD_DUMP_PA_S = 100 * PA_PER_BAR;
/** @source brakes/ebd-control */
const EBD_ALONE_DUMP_PA_S = 300 * PA_PER_BAR;
/** Without an anti-lock the rear axle is let slip no more than this share of its peak, however much the front slides [ours]. */
/** @source brakes/ebd-control */
const EBD_ALONE_SHARE = 0.6;

/** @source brakes/ebd-control */
export class AxleSplitControl implements BrakeController {
  readonly place = 'limit' as const;
  private readonly peak: Float64Array;
  private readonly alone: boolean;
  /** Pressure the rear axle is held at, Pa; Infinity while it is the foot's. */
  private cap = Infinity;

  /** `besideAntiLock`: an anti-lock works after it and has the axles once the front one slides. */
  constructor(car: UnitCar, besideAntiLock = false) {
    this.peak = car.peakSlip;
    this.alone = !besideAntiLock;
  }

  /** Whether the rear axle is being held back. */
  get active(): boolean {
    return this.cap < Infinity;
  }

  reset(): void {
    this.cap = Infinity;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    const asked = Math.max(sense.driver[RL]!, sense.driver[RR]!);
    if (asked <= 0 || sense.speed < ABS_MIN_MS) {
      this.cap = Infinity;
      return;
    }
    const front = (sensedSlip(sense, FL) + sensedSlip(sense, FR)) / 2;
    const rear = (sensedSlip(sense, RL) + sensedSlip(sense, RR)) / 2;
    const margin = EBD_MARGIN * this.peak[RL]!;
    const { alone } = this;
    const over = rear - (alone ? Math.min(front, EBD_ALONE_SHARE * this.peak[RL]!) : front);
    // A front axle past its own peak is the anti-lock's business, and so is the rear one beside it.
    if (over > margin && (alone || front < this.peak[FL]!)) {
      const now = Math.min(sense.pressure[RL]!, sense.pressure[RR]!);
      this.cap = Math.min(this.cap, now);
      if (over > 2 * margin) this.cap = Math.max(0, this.cap - (alone ? EBD_ALONE_DUMP_PA_S : EBD_DUMP_PA_S) * dt);
    } else if (this.cap < Infinity && over < margin / 2) {
      this.cap += EBD_BUILD_PA_S * dt;
      if (this.cap >= asked) this.cap = Infinity;
    }
    askAtMost(demand, RL, this.cap as Pa);
    askAtMost(demand, RR, this.cap as Pa);
  }

  snapshotSize(): number {
    return 1;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.cap;
  }

  restore(from: Float64Array, offset: number): void {
    this.cap = from[offset]!;
  }
}

/** The electronics a car's record has; none for a car without an anti-lock. */
export const electronicsOf = (spec: BrakeSpec, car: UnitCar): BrakeController[] =>
  spec.abs ? [new AxleSplitControl(car, true), new AntiLockControl(car)] : [];
