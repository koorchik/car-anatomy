// How an automatic recognises a grade or a load (audit P9): the resistance it pulls against is the drive force it sends
// to the wheels less what goes into the car's acceleration, both through the same low-pass, so the driveline's own
// swing leaves no trace in the difference. A shift map of road speed and pedal alone hunts on a climb: the next gear
// cannot hold the speed, the map shifts back down, the lower gear gathers speed and the map shifts up again, for ever.
// No DOM and no text: it runs on the audio thread and its state goes into the snapshot.

/** The low-pass, s [estimate: over the halfshafts' swing, under the seconds a hunt takes]. @source drivetrains/grade-hold */
const FILTER_S = 0.5;

/** @source drivetrains/grade-hold */
export class GradeHold {
  /** The resistance now, N. */
  resistN = 0;
  private speed = 0;
  private force = 0;

  /** One step: road speed, m/s, the drive force on the wheels, N, and the mass it moves, kg. */
  step(v: number, driveN: number, massKg: number, dt: number): void {
    const share = Math.min(1, dt / FILTER_S);
    // The low-passed speed lags by FILTER_S times the acceleration: that difference is the filtered acceleration.
    this.force += share * (driveN - this.force);
    const accel = (v - this.speed) / FILTER_S;
    this.speed += share * (v - this.speed);
    this.resistN = this.force - massKg * accel;
  }

  snapshotSize(): number {
    return 3;
  }

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.resistN;
    out[o + 1] = this.speed;
    out[o + 2] = this.force;
  }

  restore(from: Float64Array, o: number): void {
    this.resistN = from[o]!;
    this.speed = from[o + 1]!;
    this.force = from[o + 2]!;
  }
}
