// The test circuit as a path the automatic driver follows (stage C6b): the circuit's centre line, sampled every metre
// by buildTrack, as plain data so it crosses to the audio thread with the rest of the drive. A closed loop: distance
// along it wraps at the lap's length. The nearest point is searched near the last one found, so a step costs a few
// dozen distances, and over the whole loop only when the car is far from the line and past the window's ends, or the
// path has forgotten it (a restored copy, a new drive).
// No DOM, nothing allocated per step.

import { Metres, Radians } from '../shared/units.ts';
import type { Path, PathPoint } from '../suspension/driver.ts';
import type { Track } from './track.ts';

export interface TrackPathSpec {
  /** The centre line's samples, m (x east, y north, as track.ts), one every `ds` metres round the loop. */
  x: Float32Array;
  y: Float32Array;
  /** Lap length, m, and the samples' spacing, m. */
  length: Metres;
  ds: Metres;
}

/** The path of a built track: its samples, shared rather than copied. */
export const trackPathSpec = (track: Track): TrackPathSpec => ({ x: track.x, y: track.y, length: track.length, ds: track.ds });

/**
 * The circuit's width as the drive draws it and judges the car on it, m [illustration: the test circuit has only a
 * centre line; 12 m is the least width the FIA asks of a new permanent circuit (to be checked against Appendix O), so a car is off the track
 * once its side is past 6 m from the line].
 * @source vehicle/track-width
 */
export const LAP_TRACK_WIDTH_M = Metres(12);

/** Samples searched behind and ahead of the last one found. @source vehicle/numerics */
const BEHIND = 30;
const AHEAD = 60;
/** Farther from the line than this, m, with the nearest at an end of the window, the search goes round the whole loop.
 * @source vehicle/numerics */
const LOST_M = 25;

export class TrackPath implements Path {
  readonly spec: TrackPathSpec;
  private readonly n: number;
  /** The sample the last search found; −1: none yet (a new or restored copy), so the next search goes round the loop. */
  private hint = -1;

  constructor(spec: TrackPathSpec) {
    this.spec = spec;
    this.n = spec.x.length;
  }

  /** The loop's sample i, any integer. */
  private wrap(i: number): number {
    return ((i % this.n) + this.n) % this.n;
  }

  /** Squared distance from (x, y) to segment i → i+1, and where along it, 0…1, into `seg`. */
  private toSegment(i: number, x: number, y: number, seg: { t: number; d2: number; cross: number }): void {
    const { x: X, y: Y } = this.spec;
    const j = this.wrap(i + 1);
    const ax = X[i]!;
    const ay = Y[i]!;
    const dx = X[j]! - ax;
    const dy = Y[j]! - ay;
    const l2 = dx * dx + dy * dy;
    const px = x - ax;
    const py = y - ay;
    const t = l2 > 0 ? Math.min(1, Math.max(0, (px * dx + py * dy) / l2)) : 0;
    const ex = px - t * dx;
    const ey = py - t * dy;
    seg.t = t;
    seg.d2 = ex * ex + ey * ey;
    // Positive to the left of the direction.
    seg.cross = l2 > 0 ? (dx * py - dy * px) / Math.sqrt(l2) : 0;
  }

  private readonly seg = { t: 0, d2: 0, cross: 0 };

  /** Where in the last search's window the nearest segment was: 0 at its first, 1 at its last, between inside. */
  private edge = 0;

  /** The nearest segment from `from` to `to` (sample indices, unwrapped). */
  private search(x: number, y: number, from: number, to: number, out: PathPoint): number {
    let best = Infinity;
    for (let k = from; k <= to; k++) {
      const i = this.wrap(k);
      this.toSegment(i, x, y, this.seg);
      if (this.seg.d2 < best) {
        best = this.seg.d2;
        this.edge = k === from ? 0 : k === to ? 1 : 0.5;
        this.hint = i;
        out.s = (i + this.seg.t) * this.spec.ds;
        out.offset = -this.seg.cross;
      }
    }
    return best;
  }

  /**
   * Forgets where the car was: a restored copy's car may be anywhere, and the window round a stale sample can hold a
   * wrong segment within LOST_M (its edge, a stretch short of the car), so the next search goes round the whole loop.
   */
  forget(): void {
    this.hint = -1;
  }

  locate(x: Metres, y: Metres, out: PathPoint): PathPoint {
    // Far off the line but nearest inside the window, the car is still beside the stretch it was on: it stays there
    // rather than jumping to another stretch that passes closer, and the step does not go round the whole loop (on
    // the audio thread, each step for as long as the car is off).
    if (this.hint < 0) this.search(x, y, 0, this.n - 1, out);
    else if (this.search(x, y, this.hint - BEHIND, this.hint + AHEAD, out) > LOST_M * LOST_M && this.edge !== 0.5) this.search(x, y, 0, this.n - 1, out);
    if (out.s >= this.spec.length) out.s -= this.spec.length;
    return out;
  }

  point(s: Metres, out: Float64Array): Float64Array {
    const { x: X, y: Y, ds, length } = this.spec;
    const u = (((s % length) + length) % length) / ds;
    const i = Math.min(this.n - 1, Math.floor(u));
    const j = this.wrap(i + 1);
    const t = u - i;
    out[0] = X[i]! + t * (X[j]! - X[i]!);
    out[1] = Y[i]! + t * (Y[j]! - Y[i]!);
    return out;
  }

  /** The line's heading at distance s, rad (counter-clockwise from +x). */
  heading(s: Metres): Radians {
    const { x: X, y: Y, ds, length } = this.spec;
    const i = Math.min(this.n - 1, Math.floor((((s % length) + length) % length) / ds));
    const j = this.wrap(i + 1);
    return Radians(Math.atan2(Y[j]! - Y[i]!, X[j]! - X[i]!));
  }
}
