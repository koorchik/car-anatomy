// The driver's aids of a car on the road (brakes plan, stage BE4): its stability control (esp.ts) and its traction control
// (traction.ts), as the two controllers they are among the anti-lock and the axles' split, behind the one switch of the
// dash. Off, both ask for nothing and know nothing, so the car is the one without them to the bit.
//
// They also sleep while a driver in the load runs a test of its own (the straight's 0–100–0 of launch-driver.ts): that
// one holds every tyre at its limit himself, and the site's figures are those of the car without electronics.
//
// What a page shows of them is told in seconds since: an intervention may be over within a few steps, long before the
// next picture, and a lamp still has to be seen.
//
// No DOM, no t(); a step allocates nothing.

import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { BrakeController, BrakeDemand, BrakeSense } from './control.ts';
import type { Ms, S } from './units.ts';

/** What stability control needs of a car (esp.ts): plain data for either thread. */
export interface StabilitySpec {
  /** The car's characteristic speed on a dry road; Infinity for one that does not understeer. */
  characteristic: Ms;
}

/** They have not worked for so long, s: the next time is another intervention. @source brakes/aids-count */
export const QUIET_S = 0.5 as S;

/** What a page shows of them; wheels in the order FL, FR, RL, RR. */
export interface AidsFrame {
  /** The visitor's switch. */
  on: boolean;
  /** A run of the car's own driver has them asleep, whatever the switch says. */
  asleep: boolean;
  /** Seconds since they last braked each wheel, and since they last held the engine back; 0 while they do, Infinity before the first time. */
  braked: Float64Array;
  cut: S;
  /** How many times they have stepped in since the car came on the road. */
  count: number;
}

/** A controller behind the switch. Its state is its own; the switch's is the aids'. */
class Switched implements BrakeController {
  readonly inner: BrakeController;
  private readonly aids: DriverAids;

  constructor(inner: BrakeController, aids: DriverAids) {
    this.inner = inner;
    this.aids = aids;
  }

  get place(): BrakeController['place'] {
    return this.inner.place;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    if (this.aids.works) this.inner.step(sense, demand, dt);
    else this.inner.reset();
  }

  reset(): void {
    this.inner.reset();
  }

  snapshotSize(): number {
    return this.inner.snapshotSize();
  }

  snapshot(out: Float64Array, offset: number): void {
    this.inner.snapshot(out, offset);
  }

  restore(from: Float64Array, offset: number): void {
    this.inner.restore(from, offset);
  }
}

/** @source brakes/numerics */
export class DriverAids {
  /** The visitor's switch: a car starts with them on, as a real one does. */
  on = true;
  /** Set before every step by whoever has a driver of its own in the car; it is no state. */
  asleep = false;
  private readonly braked = new Float64Array(WHEELS).fill(Infinity);
  private cut = Infinity;
  private count = 0;

  /** Whether they may step in now. */
  get works(): boolean {
    return this.on && !this.asleep;
  }

  /** The controllers behind the switch. */
  behind(controllers: readonly BrakeController[]): BrakeController[] {
    return controllers.map((c) => new Switched(c, this));
  }

  /** After the unit's step: what it asked. Only these two ask for a raise or for less of the engine. */
  note(demand: Readonly<BrakeDemand>, dt: S): void {
    let quiet = this.cut;
    let now = demand.engineNm < Infinity;
    this.cut = now ? 0 : this.cut + dt;
    for (let w = 0; w < WHEELS; w++) {
      const since = this.braked[w]!;
      const brakes = demand.raise[w]! > 0;
      if (since < quiet) quiet = since;
      this.braked[w] = brakes ? 0 : since + dt;
      now ||= brakes;
    }
    if (now && quiet >= QUIET_S) this.count++;
  }

  frame(into?: AidsFrame): AidsFrame {
    const f = into ?? { on: true, asleep: false, braked: new Float64Array(WHEELS), cut: 0 as S, count: 0 };
    f.on = this.on;
    f.asleep = this.asleep;
    f.braked.set(this.braked);
    f.cut = this.cut as S;
    f.count = this.count;
    return f;
  }

  static readonly SNAPSHOT = 3 + WHEELS;

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.on ? 1 : 0;
    out[offset + 1] = this.cut;
    out[offset + 2] = this.count;
    out.set(this.braked, offset + 3);
  }

  restore(from: Float64Array, offset: number): void {
    this.on = from[offset] === 1;
    this.cut = from[offset + 1]!;
    this.count = from[offset + 2]!;
    this.braked.set(from.subarray(offset + 3, offset + 3 + WHEELS));
  }
}
