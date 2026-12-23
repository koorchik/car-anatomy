// The first controllers over the modulator: the anti-lock and the electronic split of the axles.
//
// The anti-lock works each wheel by the phases of Bosch's and BMW's own account (docs/research/brakes.md, 6): dump, hold,
// build. Its law is the one the plan's prototype found to work on the site's cars, since the makers' are not published:
//   dump   when the slip passes 1.2 of the tyre's peak slip while the wheel slows by more than 1.2 g, about the
//          most a car on road tyres does itself: the wheel is on its way to locking. 450 bar/s on the first application,
//          where the pedal has overshot most, 250 bar/s afterwards, until the wheel gains speed for certain or its slip
//          is gone. Held at the first sign of recovery instead, the wheel slides past the peak for longer and the tyre
//          takes a tenth more of the heat, for a stop that is no more than 1 % shorter;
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
// The slip is the unit's: against the estimated speed and the peak of the car's own tyre on a dry road at rest. The
// slip a road really peaks at (a tenth of it on ice) no unit knows.
//
// EBD, below that: nothing but the rear axle held back when it slips more than the front one, so the rear tyres are
// used as much as the front ones and never lock first. It compares the two axles and needs no speed.
//
// No DOM, no t(); a step allocates nothing.

import { G } from '../vehicle/constants.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { askAtMost, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { PA_PER_BAR, type Pa, type S } from './units.ts';

/** The law of the header. Shares of the tyre's own peak slip, g, Pa/s and s. @source brakes/abs-thresholds */
export const RELEASE_OVER_PEAK = 1.2;
/** @source brakes/abs-thresholds */
export const RELEASE_DECEL_G = 1.2;
/** @source brakes/abs-thresholds */
export const FIRST_DUMP_PA_S = 450 * PA_PER_BAR;
/** @source brakes/abs-thresholds */
export const DUMP_PA_S = 250 * PA_PER_BAR;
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
  private readonly cap = new Float64Array(WHEELS);
  /** Pressure at which the wheel last broke away, Pa. */
  private readonly brokeAt = new Float64Array(WHEELS);
  /** Since the wheel is back at RETURN_SHARE of it, s. */
  private readonly probing = new Float64Array(WHEELS);
  /** Slip the wheel's tyre has taken up: the wheel's own, behind the relaxation length. */
  private readonly taken = new Float64Array(WHEELS);
  /** 1 while the wheel's present dump is its first since the foot came down. */
  private readonly first = new Uint8Array(WHEELS);

  constructor(car: UnitCar) {
    this.peak = car.peakSlip;
    this.relax = car.relaxM;
  }

  reset(): void {
    for (const a of this.state()) a.fill(0);
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    for (let w = 0; w < WHEELS; w++) {
      this.wheel(w, sense, demand, dt);
      if (this.phase[w] !== PHASE.off) askAtMost(demand, w, this.cap[w]! as Pa);
    }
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
    const peak = this.peak[w]!;
    const accel = sense.accel[w]!;
    const deep = slip > RELEASE_OVER_PEAK * peak;
    // A wheel that already stands slows no more, and has to be let go all the same.
    const falling = accel < -RELEASE_DECEL_G * G || sense.wheel[w]! <= 0;
    switch (this.phase[w]) {
      case PHASE.off:
      case PHASE.build:
        if (deep && falling && this.taken[w]! > TAKEN_SHARE * peak) {
          this.first[w] = this.phase[w] === PHASE.off ? 1 : 0;
          this.phase[w] = PHASE.dump;
          this.cap[w] = this.brokeAt[w] = sense.pressure[w]!;
        } else if (this.phase[w] === PHASE.build) this.build(w, asked, dt);
        break;
      case PHASE.dump:
        this.cap[w] = Math.max(0, this.cap[w]! - (this.first[w] ? FIRST_DUMP_PA_S : DUMP_PA_S) * dt);
        if (!deep || accel > RECOVERS_G * G) this.phase[w] = PHASE.hold;
        break;
      default:
        if (slip < peak) {
          this.phase[w] = PHASE.build;
          this.probing[w] = 0;
        } else if (deep && accel <= 0) {
          this.first[w] = 0;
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
    return 6 * WHEELS;
  }

  snapshot(out: Float64Array, offset: number): void {
    this.state().forEach((a, k) => out.set(a, offset + k * WHEELS));
  }

  restore(from: Float64Array, offset: number): void {
    this.state().forEach((a, k) => a.set(from.subarray(offset + k * WHEELS, offset + (k + 1) * WHEELS)));
  }

  private state(): Array<Float64Array | Uint8Array> {
    return [this.phase, this.cap, this.brokeAt, this.probing, this.taken, this.first];
  }
}

/** The rear axle is held when it slips more than the front by this share of the peak slip, and let on under it [ours]. @source brakes/ebd-control */
const EBD_MARGIN = 0.1;
/** How fast the rear pressure follows the foot again, Pa/s [ours]. @source brakes/ebd-control */
const EBD_BUILD_PA_S = 100 * PA_PER_BAR;
/** And falls while the rear still slips more by twice the margin. @source brakes/ebd-control */
const EBD_DUMP_PA_S = 100 * PA_PER_BAR;

/** @source brakes/ebd-control */
export class AxleSplitControl implements BrakeController {
  readonly place = 'limit' as const;
  private readonly peak: Float64Array;
  /** Pressure the rear axle is held at, Pa; Infinity while it is the foot's. */
  private cap = Infinity;

  constructor(car: UnitCar) {
    this.peak = car.peakSlip;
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
    const over = rear - front;
    // A front axle past its own peak is the anti-lock's business, and so is the rear one beside it.
    if (over > margin && front < this.peak[FL]!) {
      const now = Math.min(sense.pressure[RL]!, sense.pressure[RR]!);
      this.cap = Math.min(this.cap, now);
      if (over > 2 * margin) this.cap = Math.max(0, this.cap - EBD_DUMP_PA_S * dt);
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
  spec.abs ? [new AxleSplitControl(car), new AntiLockControl(car)] : [];
