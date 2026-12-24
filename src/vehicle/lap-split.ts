// The live lap against the canonical one (stage C6c; the whole-car plan, «the drive live», item 5): where the time the
// live lap loses to L2 goes. Both laps have the speed as a function of the distance s along the lap, and the
// difference is Δt = ∫ (1/v_live(s) − 1/v_L2(s)) ds over the lap. Every step of the live car adds its own piece to
// that integral, dt − ds/v_L2(s): the time the step took less the time L2 takes over the same metres. The piece goes
// to one of three sets, which do not overlap and cover the whole lap, so the three add up to Δt:
//
// - shifts: the drive is broken (the auto clutch not engaged: opening, shifting, closing or slipping for a start; the
//   visitor's own clutch pedal down; a gear asked for and not yet in; an automated manual's actuator at work, its
//   torque cut included), and SHIFT_TAIL_S after;
// - the driver off the limit: the rest, where the most used of the four tyres uses less than AT_LIMIT of its friction
//   ellipse (|F_x|/D_x, |F_y|/D_y with the Magic Formula's peaks at the tyre's load and the road's grip);
// - chassis and tyre dynamics: the rest, where the car is at the limit and still not as quick as the quasi-static L2
//   (the transient weight transfer, the tyres' relaxation, the compliance).
//
// The plan's shift set also counts the engine held back (cutFuel or maxNm in EngineRequest). A shift's own cut counts
// (the AMT's, inside its shift), but the lap driver's maxNm is its traction limiter, the tyres' grip, not a shift, so
// it is not counted: those metres are at the limit.
//
// Grid: the steps are the integral's elements, so the sum misses the measured difference only by L2's own grid (its
// lap time is a sum over 1 m samples) and by the part of a step the line falls in, both well under 0.05 s.
//
// No DOM, nothing allocated per step. Snapshot and restore with the lap driver, so the audio thread's lap and the
// main-thread copy's are one.

/** The sets of the breakdown, in this order everywhere. */
export const SPLIT_KINDS = ['shift', 'offLimit', 'chassis'] as const;
export type SplitKind = (typeof SPLIT_KINDS)[number];
const SHIFT = 0;
const OFF_LIMIT = 1;
/** @source vehicle/lap-split */
const CHASSIS = 2;

/** The share of the friction ellipse from which a tyre is at the limit (the plan's 0.95). @source vehicle/lap-split */
export const AT_LIMIT = 0.95;
/** After a shift the car still pulls less for this long, s (the plan's 0.1 s). @source vehicle/lap-split */
export const SHIFT_TAIL_S = 0.1;

/** @source vehicle/lap-split */
export class LapSplit {
  /** L2's speed at each sample of the track, m/s, and the track's sample spacing and length, m. */
  private readonly v: Float32Array;
  private readonly ds: number;
  private readonly length: number;
  /** Σ (dt − ds/v_L2) of each set on the lap under way, s. */
  readonly now = new Float64Array(3);
  /** The same of the last lap that ended, NaN until one has. */
  readonly last = new Float64Array(3).fill(Number.NaN);
  /** The live time and L2's time over the same metres, s: on the lap under way and on the last one. */
  liveNow = 0;
  l2Now = 0;
  liveLast = Number.NaN;
  l2Last = Number.NaN;
  /** The last lap began at the line on the move, not from a standstill: only such a lap compares with L2. */
  lastFlying = false;
  /** The set the step that just ended belongs to (classify), and the end of the latest shift's tail, s. */
  private kind = OFF_LIMIT;
  private shiftUntil = Number.NEGATIVE_INFINITY;
  /** Distance and time at the last piece added, NaN before the lap's clock starts. */
  private sAt = Number.NaN;
  private tAt = Number.NaN;

  constructor(v: Float32Array, ds: number, length: number) {
    this.v = v;
    this.ds = ds;
    this.length = length;
  }

  /** L2's speed at distance s, m/s, interpolated along the track. */
  l2Speed(s: number): number {
    const v = this.v;
    const n = v.length;
    const L = this.length;
    const u = (((s % L) + L) % L) / this.ds;
    const i = Math.floor(u) % n;
    const j = (i + 1) % n;
    return v[i]! + (u - Math.floor(u)) * (v[j]! - v[i]!);
  }

  /** The step that just ended, at `time`: in a shift (the clutch not engaged), and the most used tyre's share. */
  classify(time: number, shifting: boolean, usage: number): void {
    if (shifting) this.shiftUntil = time + SHIFT_TAIL_S;
    this.kind = time <= this.shiftUntil ? SHIFT : usage < AT_LIMIT ? OFF_LIMIT : CHASSIS;
  }

  /** The lap's clock starts at `time`, with the car at `s`: pieces count from here. */
  start(time: number, s: number): void {
    this.tAt = time;
    this.sAt = s;
  }

  /** The car is at `s` at `time`: the piece since the last call goes to the set classify gave. */
  add(time: number, s: number): void {
    if (Number.isNaN(this.tAt)) return;
    const L = this.length;
    let ds = s - this.sAt;
    if (ds < -L / 2) ds += L;
    else if (ds > L / 2) ds -= L;
    const dt = time - this.tAt;
    const l2 = ds / Math.max(0.5, this.l2Speed(this.sAt + ds / 2));
    this.now[this.kind] = this.now[this.kind]! + dt - l2;
    this.liveNow += dt;
    this.l2Now += l2;
    this.tAt = time;
    this.sAt = s;
  }

  /** The car crossed the line: the lap under way becomes the last one; `flying` if it began at the line. */
  close(flying: boolean): void {
    this.last.set(this.now);
    this.liveLast = this.liveNow;
    this.l2Last = this.l2Now;
    this.lastFlying = flying;
    this.now.fill(0);
    this.liveNow = 0;
    this.l2Now = 0;
  }

  static readonly SNAPSHOT = 15;

  snapshot(out: Float64Array, o: number): void {
    out.set(this.now, o);
    out.set(this.last, o + 3);
    out[o + 6] = this.liveNow;
    out[o + 7] = this.l2Now;
    out[o + 8] = this.liveLast;
    out[o + 9] = this.l2Last;
    out[o + 10] = this.lastFlying ? 1 : 0;
    out[o + 11] = this.kind;
    out[o + 12] = this.shiftUntil;
    out[o + 13] = this.sAt;
    out[o + 14] = this.tAt;
  }

  restore(from: Float64Array, o: number): void {
    this.now.set(from.subarray(o, o + 3));
    this.last.set(from.subarray(o + 3, o + 6));
    this.liveNow = from[o + 6]!;
    this.l2Now = from[o + 7]!;
    this.liveLast = from[o + 8]!;
    this.l2Last = from[o + 9]!;
    this.lastFlying = from[o + 10] === 1;
    this.kind = from[o + 11] === SHIFT ? SHIFT : from[o + 11] === CHASSIS ? CHASSIS : OFF_LIMIT;
    this.shiftUntil = from[o + 12]!;
    this.sAt = from[o + 13]!;
    this.tAt = from[o + 14]!;
  }
}
