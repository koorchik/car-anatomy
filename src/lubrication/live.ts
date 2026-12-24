// The oil live, for the drive (whole-car plan, «the drive live», stage C6b): the oil page's physics (LubeRunner) in
// its own 10 ms steps, fed from the car as it drives instead of from a lap worked out ahead. The page reads the car's
// accelerations once a frame, which comes every 16 ms or so, or less often on a slow device; LiveOilFeed steps the
// oil once for every 10 ms of the simulation's clock between two frames, each step at the accelerations interpolated
// to its time, so the oil keeps the same step whatever the frame rate (tests/live-oil.test.ts: a lap recorded at 60
// frames a second gives the oil page's run to 1 %).
//
// The body roll: on the oil page the engine stands upright and the surface follows the accelerations alone. In the
// drive the body leans on its springs, a few degrees at 1 g, and the engine leans with it, so gravity tilts in the
// engine's frame by the body's roll and pitch (bodyFelt). Against the 45° the surface takes at 1 g of cornering, that
// is the small correction the plan's honest limits name.
//
// No DOM: the tests run it in Node.

import { type CrankRpm, G, type MetresPerS2, type Radians, Seconds, type Along } from '../shared/units.ts';
import { DT } from './constants.ts';
import { newOilSample, type LiveOil, type LubeRunner, type OilSample } from './run.ts';

/** Accelerations forward, left and up along the axes of the car on its road or of the leaning body. */
export interface Accel3<F extends 'car' | 'body'> extends Along<F> {
  ax: MetresPerS2;
  ay: MetresPerS2;
  av: MetresPerS2;
}

/**
 * The accelerations in the body's frame that give the oil the felt gravity it has in a body leaning by `roll` (left
 * side up positive) and `pitch` (nose down positive), from the car's accelerations on the road (forward,
 * left, up). The felt gravity is (−a_x, −a_y, −(g + a_v)) on the road (mount.ts surfaceSlope); turned into the
 * body it is Rᵀ·f with R the body's turn (pitch about the left axis after roll about the forward one), and the
 * accelerations that give the same felt gravity come back out. In a left turn the body rolls out to the right (left
 * side up), so the felt load across the engine grows by about g·sin(roll).
 * @source lubrication/body-felt
 */
export function bodyFelt(ax: MetresPerS2, ay: MetresPerS2, av: MetresPerS2, roll: Radians, pitch: Radians, out: Accel3<'body'>): Accel3<'body'> {
  const fx = -ax;
  const fy = -ay;
  const fz = -(G + av);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Rᵀ = R_x(roll)ᵀ · R_y(pitch)ᵀ: first undo the pitch, then the roll.
  const x1 = cp * fx - sp * fz;
  const z1 = sp * fx + cp * fz;
  const y2 = cr * fy + sr * z1;
  const z2 = -sr * fy + cr * z1;
  out.ax = (-x1) as MetresPerS2;
  out.ay = (-y2) as MetresPerS2;
  out.av = (-z2 - G) as MetresPerS2;
  return out;
}

/** The angle of the oil's surface across the car under lateral acceleration `ay` with the body rolled by `roll`. */
export function surfaceAngle(ay: MetresPerS2, roll: Radians): Radians {
  const none = 0 as MetresPerS2;
  const f = bodyFelt(none, ay, none, roll, 0 as Radians, { ax: none, ay: none, av: none });
  return Math.atan2(f.ay, G + f.av) as Radians;
}

/** One moment of the car as the oil reads it: the simulation's time and the oil's inputs then. */
export interface LiveOilPoint extends OilSample {
  time: Seconds;
}

/**
 * The oil stepped live from the frames of a drive: push() every frame with the simulation's time and the car's state
 * then, and the oil takes one LubeRunner step for every DT of that time, each from the inputs interpolated to it. A
 * jump back in time (a new drive) or forward by more than MAX_GAP_S (a tab in the background) settles it again.
 */
export class LiveOilFeed {
  readonly runner: LubeRunner;
  /** Time of the last oil step; NaN before the first push. */
  private stepped = Seconds(Number.NaN);
  private readonly last: LiveOilPoint = { time: Seconds(0), ...newOilSample() };
  private readonly at: OilSample = newOilSample();
  /** Steps taken since the feed started: the tests count them. */
  steps = 0;

  /** Longest stretch of time the feed steps through, s: past it the oil settles again from the new state. */
  static readonly MAX_GAP_S = Seconds(2);

  constructor(runner: LubeRunner) {
    this.runner = runner;
  }

  /** What the last step left. */
  get now(): LiveOil {
    return this.runner.now;
  }

  /**
   * Settles the oil from `p`; the next push steps from its time on, the first step at that very time, as the oil
   * page's run takes its first step at the lap's start.
   */
  reset(p: LiveOilPoint): void {
    this.runner.startLive(p);
    this.copy(p);
    this.stepped = (p.time - DT) as Seconds;
  }

  /** The car at simulation time `p.time`: the oil steps up to it, calling `each` after every step. */
  push(p: LiveOilPoint, each?: (now: LiveOil) => void): void {
    const from = this.stepped;
    if (!(p.time >= from) || p.time - from > LiveOilFeed.MAX_GAP_S) {
      this.reset(p);
      return;
    }
    const a = this.last;
    const span = p.time - a.time;
    const at = this.at;
    while (this.stepped + DT <= p.time + 1e-9) {
      this.stepped = (this.stepped + DT) as Seconds;
      const u = span > 1e-9 ? Math.min(1, Math.max(0, (this.stepped - a.time) / span)) : 1;
      at.rpm = (a.rpm + u * (p.rpm - a.rpm)) as CrankRpm;
      at.throttle = a.throttle + u * (p.throttle - a.throttle);
      at.axF = (a.axF + u * (p.axF - a.axF)) as MetresPerS2;
      at.ayF = (a.ayF + u * (p.ayF - a.ayF)) as MetresPerS2;
      at.avF = (a.avF + u * (p.avF - a.avF)) as MetresPerS2;
      this.runner.stepLive(at);
      this.steps++;
      each?.(this.runner.now);
    }
    this.copy(p);
  }

  private copy(p: LiveOilPoint): void {
    const a = this.last;
    a.time = p.time;
    a.rpm = p.rpm;
    a.throttle = p.throttle;
    a.axF = p.axF;
    a.ayF = p.ayF;
    a.avF = p.avF;
  }
}
