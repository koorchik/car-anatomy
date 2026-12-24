// The straight's stopwatch (stage C6a): 0–100 km/h from a standstill, and 100–0 km/h with its distance, timed inside
// the load on every step by the simulation's own clock, so the figures are the same on either thread and at any frame
// rate (a phone, or a software renderer drawing two frames a second, would otherwise stretch them by a frame). The
// crossings are interpolated within the step. It travels in the snapshot. No DOM, nothing allocated per step.

const HUNDRED = 100 / 3.6;
/** Below this road speed the car stands, m/s [estimate, the gearbox pages' DriveMeter's]. @source vehicle/straight-clock */
const STILL = 0.15;
/** The brake counts as on above this share of the pedal. @source vehicle/straight-clock */
const BRAKING = 0.05;
/** A new start takes the last 0–100 off the dash from this speed, m/s: below it the car may only rock on its springs. */
const GOING = 1;

/** Where within a step from speed v0 to v the speed crossed `mark`, as a share of the step. */
const share = (mark: number, v0: number, v: number): number => (v === v0 ? 1 : Math.min(1, Math.max(0, (mark - v0) / (v - v0))));

/** @source vehicle/straight-clock */
export class StraightClock {
  /** Seconds from the last standstill to 100 km/h, and from 100 km/h to a standstill with the brake on; NaN until done. */
  to100 = Number.NaN;
  stopS = Number.NaN;
  /** Metres of that stop. */
  stopM = Number.NaN;
  /** When the car left its last standstill, s; NaN while it stands or once 100 is reached. */
  private from = Number.NaN;
  /** When and where a stop from 100 began; NaN while none counts. */
  private stopT = Number.NaN;
  private stopX = 0;
  private lastT = Number.NaN;
  private lastV = 0;
  private lastX = 0;

  /** The car at clock `t`, s, speed `speed`, m/s, distance `x`, m, with the brake pedal at `brake`. */
  step(t: number, speed: number, x: number, brake: number): void {
    const v = Math.abs(speed);
    const t0 = this.lastT;
    const v0 = this.lastV;
    const x0 = this.lastX;
    this.lastT = t;
    this.lastV = v;
    this.lastX = x;
    if (!(t > t0)) return;
    if (v0 < STILL && v >= STILL) {
      this.from = t0 + share(STILL, v0, v) * (t - t0);
    } else if (v < STILL) this.from = Number.NaN;
    // A hard stop rocks the car back at some 0.3 m/s: that is no start, and the run just made keeps its figure.
    if (!Number.isNaN(this.from) && v0 < GOING && v >= GOING) this.to100 = Number.NaN;
    if (!Number.isNaN(this.from) && v0 < HUNDRED && v >= HUNDRED) {
      this.to100 = t0 + share(HUNDRED, v0, v) * (t - t0) - this.from;
      this.from = Number.NaN;
    }
    const braking = brake > BRAKING;
    if (braking && v0 >= HUNDRED && v < HUNDRED) {
      const s = share(HUNDRED, v0, v);
      this.stopT = t0 + s * (t - t0);
      this.stopX = x0 + s * (x - x0);
    } else if (!Number.isNaN(this.stopT)) {
      if (v < STILL) {
        const s = share(STILL, v0, v);
        this.stopS = t0 + s * (t - t0) - this.stopT;
        this.stopM = x0 + s * (x - x0) - this.stopX;
        this.stopT = Number.NaN;
      } else if (!braking) this.stopT = Number.NaN;
    }
  }

  static readonly SNAPSHOT = 9;

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.to100;
    out[o + 1] = this.stopS;
    out[o + 2] = this.stopM;
    out[o + 3] = this.from;
    out[o + 4] = this.stopT;
    out[o + 5] = this.stopX;
    out[o + 6] = this.lastT;
    out[o + 7] = this.lastV;
    out[o + 8] = this.lastX;
  }

  restore(from: Float64Array, o: number): void {
    this.to100 = from[o]!;
    this.stopS = from[o + 1]!;
    this.stopM = from[o + 2]!;
    this.from = from[o + 3]!;
    this.stopT = from[o + 4]!;
    this.stopX = from[o + 5]!;
    this.lastT = from[o + 6]!;
    this.lastV = from[o + 7]!;
    this.lastX = from[o + 8]!;
  }
}
