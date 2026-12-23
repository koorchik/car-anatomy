// Ice under one side of the car, a dry road under the other: the anti-lock gives every wheel all its road can hold, so the
// good side brakes many times harder than the bad one and turns the car toward itself. Two controllers give some of that
// braking away. Both set one wheel of an axle by the other, so they stand after the anti-lock (place 'pair'), read what it
// has just allowed, and only lower caps.
//
// Select-low, the rear axle: both wheels get what the anti-lock leaves the worse of them. The better rear tyre then hardly
// brakes and keeps its side force, which is what holds the car straight.
//
// Yaw build-up delay (GMA, Giermomentaufbauverzögerung), the front axle: the better wheel may have only so much more
// pressure than the worse one, and the difference grows with time, so that the turn comes slowly enough for the hands:
//   p_better ≤ p_worse + START + STEP·t/T
// with t from the moment the anti-lock first holds a front wheel.
//
// START is the worked example of US 5388896 (K0 = 20 bar). There the difference also grows with time, but the patent gives
// the growth for a control cycle and not how long a cycle is, so the pace, 50 bar a second by default, is an estimate. Two
// further terms of its start are left out: 50 bar·m/s over the speed, 2 bar at 100 km/h, and 5 bar for each m/s² across
// the car, which eases the limit in a corner. So is its rule that the limit waits while it stands well above the real
// difference: here it grows by the clock, so a road that splits only seconds into the stop finds it already wide.
//
// Both hold back only the foot's pressure: what another controller asks of a wheel (BrakeDemand.raise) it still gets.
//
// No DOM, no t(); a step allocates nothing.

import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { electronicsOf } from './abs.ts';
import { askAtMost, type BrakeController, type BrakeDemand, type BrakeSense, type UnitCar } from './control.ts';
import type { BrakeSpec } from './spec.ts';
import { Pa, PA_PER_BAR, S } from './units.ts';

/** The pressure difference across the front axle allowed at once [US 5388896, K0]. @source brakes/yaw-delay */
export const DELAY_START = Pa(20 * PA_PER_BAR);
/** What each T of the header adds to it. @source brakes/yaw-delay-pace */
export const DELAY_STEP = Pa(50 * PA_PER_BAR);
/** T by default [estimate], and the slowest worth a choice [ours]. @source brakes/yaw-delay-pace */
export const DELAY_DEFAULT = S(1);
/** @source brakes/yaw-delay-pace */
export const DELAY_SLOWEST = S(5);

/** What the foot and the caps so far leave a wheel, Pa. */
const allowed = (sense: Readonly<BrakeSense>, demand: Readonly<BrakeDemand>, w: number): Pa => Math.min(sense.driver[w]!, demand.cap[w]!) as Pa;

/** Bounds a wheel's pressure, but not under what another controller asks of it: stability control under a full pedal. */
const holdFoot = (demand: BrakeDemand, w: number, pressure: Pa): void => askAtMost(demand, w, Math.max(pressure, demand.raise[w]!) as Pa);

/** @source brakes/yaw-delay */
export class YawDelayControl implements BrakeController {
  readonly place = 'pair' as const;
  /** T: how long the better wheel waits for another DELAY_STEP. */
  readonly stepS: S;
  /** Since the anti-lock first held a front wheel, s. */
  private t = 0;

  constructor(stepS: S = DELAY_DEFAULT) {
    this.stepS = stepS;
  }

  reset(): void {
    this.t = 0;
  }

  step(sense: Readonly<BrakeSense>, demand: BrakeDemand, dt: S): void {
    if (demand.cap[FL] === Infinity && demand.cap[FR] === Infinity) {
      this.t = 0;
      return;
    }
    const more = DELAY_START + (DELAY_STEP * this.t) / this.stepS;
    const left = allowed(sense, demand, FL);
    const right = allowed(sense, demand, FR);
    holdFoot(demand, FL, (right + more) as Pa);
    holdFoot(demand, FR, (left + more) as Pa);
    this.t += dt;
  }

  snapshotSize(): number {
    return 1;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.t;
  }

  restore(from: Float64Array, offset: number): void {
    this.t = from[offset]!;
  }
}

/** @source brakes/select-low */
export class SelectLowControl implements BrakeController {
  readonly place = 'pair' as const;

  step(_sense: Readonly<BrakeSense>, demand: BrakeDemand): void {
    const low = Math.min(demand.cap[RL]!, demand.cap[RR]!) as Pa;
    holdFoot(demand, RL, low);
    holdFoot(demand, RR, low);
  }

  /** It keeps nothing from one step to the next. */
  reset(): void {}

  snapshotSize(): number {
    return 0;
  }

  snapshot(): void {}

  restore(): void {}
}

/** What the unit does about a road that differs from side to side. */
export interface SplitChoice {
  /** The yaw build-up delay's T; 0 for no delay. */
  yawDelayS: S;
  selectLow: boolean;
}

export const NO_SPLIT_CONTROL: Readonly<SplitChoice> = Object.freeze({ yawDelayS: S(0), selectLow: false });
/** What a road car's unit usually does [docs/research/brakes.md, 6]; no car's own setting is published. */
export const USUAL_SPLIT_CONTROL: Readonly<SplitChoice> = Object.freeze({ yawDelayS: DELAY_DEFAULT, selectLow: true });

/** The electronics of a car's record with these two over its anti-lock; none for a car without one. */
export function splitElectronicsOf(spec: BrakeSpec, car: UnitCar, choice: Readonly<SplitChoice>): BrakeController[] {
  const own = electronicsOf(spec, car);
  if (own.length === 0) return own;
  if (choice.yawDelayS > 0) own.push(new YawDelayControl(choice.yawDelayS));
  if (choice.selectLow) own.push(new SelectLowControl());
  return own;
}
