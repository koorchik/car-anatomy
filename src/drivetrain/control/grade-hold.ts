// How an automatic recognises a grade or a load (audit P9): the resistance it pulls against is the drive force it sends
// to the wheels less what goes into the car's acceleration, both through the same low-pass, so the driveline's own
// swing leaves no trace in the difference. A shift map of road speed and pedal alone hunts on a climb: the next gear
// cannot hold the speed, the map shifts back down, the lower gear gathers speed and the map shifts up again, for ever.
// No DOM and no text: it runs on the audio thread and its state goes into the snapshot.

import type { State } from '../../shared/state.ts';
import type { Kilograms, MetresPerS, Newtons, Seconds } from '../../shared/units.ts';

/** The low-pass, s [estimate: over the halfshafts' swing, under the seconds a hunt takes]. @source drivetrains/grade-hold */
const FILTER_S = 0.5;

/** @source drivetrains/grade-hold */
export class GradeHold {
  /** The resistance now, N. */
  resistN = 0 as Newtons;
  private speed = 0;
  private force = 0;

  /** One step: road speed, m/s, the drive force on the wheels, N, and the mass it moves, kg. */
  step(v: MetresPerS, driveN: Newtons, massKg: Kilograms, dt: Seconds): void {
    const share = Math.min(1, dt / FILTER_S);
    // The low-passed speed lags by FILTER_S times the acceleration: that difference is the filtered acceleration.
    this.force += share * (driveN - this.force);
    const accel = (v - this.speed) / FILTER_S;
    this.speed += share * (v - this.speed);
    this.resistN = (this.force - massKg * accel) as Newtons;
  }

  carry(state: State): void {
    this.resistN = state.num(this.resistN);
    this.speed = state.num(this.speed);
    this.force = state.num(this.force);
  }
}
