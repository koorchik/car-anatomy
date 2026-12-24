// A quasi-steady-state lap of a point-mass car, the method of OpenLAP and of the TUM lap time simulation
// (Heilmeier et al., EVER 2019): the speed each corner allows, a forward pass that accelerates out of every limit
// and a backward pass that brakes into it, then the lower of the two. Tyres share their grip between braking or
// driving and cornering on a friction ellipse whose size grows with the normal load (crests take it away).
// The result is deterministic and periodic: the lap ends at the speed it started with.
// With a GripModel (LapOptions.grip, level L2) the same passes take their limits from it instead of the flat ellipse,
// each at the wheel loads of the state it allows (src/suspension/lap.ts, docs/vehicle-model.md).

import { CrankRpm, G, Metres, MetresPerS, MetresPerS2, Newtons, Radians, Seconds } from '../shared/units.ts';
import type { Powertrain, DriveSample } from './powertrain.ts';
import type { Track } from './track.ts';
import { AIR_DENSITY, dragForce, type TyreSpec, type VehicleSpec } from './vehicle.ts';

export interface LapTrace {
  lapTime: Seconds;
  track: Track;
  tyre: TyreSpec;
  /** Per track sample (same index as Track): time at the sample, s. */
  t: Float64Array;
  /** Speed, m/s. */
  v: Float32Array;
  /** Accelerations in the car frame, m/s²: forward, left, up (negative over a crest). */
  ax: Float32Array;
  ay: Float32Array;
  av: Float32Array;
  /** The same after the chassis lag: what the oil and the g-g meter see. */
  axF: Float32Array;
  ayF: Float32Array;
  avF: Float32Array;
  rpm: Float32Array;
  gear: Uint8Array;
  /** Pedals, 0..1. */
  throttle: Float32Array;
  brake: Float32Array;
}

export interface LapSample {
  /** Distance along the lap. */
  s: Metres;
  x: Metres;
  y: Metres;
  heading: Radians;
  v: MetresPerS;
  ax: MetresPerS2;
  ay: MetresPerS2;
  av: MetresPerS2;
  axF: MetresPerS2;
  ayF: MetresPerS2;
  avF: MetresPerS2;
  rpm: CrankRpm;
  gear: number;
  throttle: number;
  brake: number;
  /** Index into track.sectors, or -1. */
  sector: number;
  /** Track sample just before this moment. */
  index: number;
}

export const newLapSample = (): LapSample => ({
  s: Metres(0), x: Metres(0), y: Metres(0), heading: Radians(0), v: MetresPerS(0),
  ax: MetresPerS2(0), ay: MetresPerS2(0), av: MetresPerS2(0), axF: MetresPerS2(0), ayF: MetresPerS2(0), avF: MetresPerS2(0),
  rpm: CrankRpm(0), gear: 1, throttle: 0, brake: 0, sector: -1, index: 0,
});

/**
 * Levels of the lap model (docs/vehicle-model.md): L0 a point mass on the oil page's stand-ins, L1 the car's record
 * (mass with the driver, tyres, roadLoadN) and a real gearbox where one exists, L2 weight transfer, L3 the live drive.
 */
export type LapLevel = 'L0' | 'L1' | 'L2' | 'L3';

/** The one lap every page shows on factory settings, and labels: L2 from stage C3a, on every page at once. */
export const CANONICAL_LAP_LEVEL: LapLevel = 'L2';

/** Real tyres and suspension build their forces over 0.1-0.3 s; QSS steps at once (estimate). @source vehicle/chassis-lag */
export const CHASSIS_LAG_S = Seconds(0.15);
/** Speed limit where nothing else limits, m/s. @source vehicle/numerics */
const V_CAP = 150;

/** What the tyres allow at one state of the lap, per kilogram of the car, m/s². Drag is not in it: the lap adds it. */
export interface GripLimit {
  /** Largest lateral acceleration with no force along the road: where the first axle reaches its peak. */
  ayMax: MetresPerS2;
  /** Braking force the tyres can still make on top of the lateral acceleration asked, ≥ 0. */
  brakeMax: MetresPerS2;
  /** Driving force the driven wheels can still make on top of it, ≥ 0. */
  driveMax: MetresPerS2;
}

export const newGripLimit = (): GripLimit => ({ ayMax: MetresPerS2(0), brakeMax: MetresPerS2(0), driveMax: MetresPerS2(0) });

/**
 * A grip limit with weight transfer for the lap (level L2; src/suspension/lap.ts builds it from a chassis). At speed
 * `v`, accelerations `ax` (forward) and `ay` (left) and normal acceleration `n` (g, the road's vertical curvature and
 * downforce per kilogram), m/s², writes what the tyres allow at the wheel loads of that state. The lap solves for the
 * state whose own loads allow it, because the loads depend on the accelerations they allow.
 *
 * Wrappers stand one on another in any order (withTyreHeat, src/tyres/lap-heat.ts; a brake that fades). For that a
 * wrapper starts from the model it wraps, `{ ...grip, limit }`, so whatever it does not know is passed on; one with an
 * `at` of its own calls the wrapped model's from it.
 */
export interface GripModel {
  /**
   * Which sample of the track the next limits are for, for a model whose grip depends on the place. simulateLap calls it
   * before `limit` whenever it asks about another sample. A model without it has one grip all round.
   */
  at?(sample: number): void;
  limit(v: MetresPerS, ax: MetresPerS2, ay: MetresPerS2, n: MetresPerS2, out: GripLimit): void;
}

/** A grip model that knows its two axles, so that a wrapper can change their friction before any limit is taken. */
export interface AxleGripModel extends GripModel {
  /** The friction of the front and the rear tyres from now on, over their own: 1 and 1 leave every limit to the bit. */
  friction(front: number, rear: number): void;
}

export interface LapOptions {
  /** Chassis lag of the filtered accelerations, s; CHASSIS_LAG_S by default. */
  chassisLagS?: Seconds;
  /** Grip limit with weight transfer (L2). Without it the lap is a point mass with a flat μ, unchanged bit for bit. */
  grip?: GripModel;
}

/** Bisection steps for the corner speed of the lap with a grip model. @source vehicle/numerics */
const GRIP_BISECTION = 32;
/**
 * Bisection steps for its acceleration and braking speeds: 2⁻²² of their brackets (about 10 m/s² and a fraction of a
 * metre per second), far below anything the trace shows, and always on the side the tyres allow.
 * @source vehicle/numerics
 */
const GRIP_ROOT_STEPS = 22;
/** Share of the car's weight the driven wheels can push with: the static share, all four on four-wheel drive. */
const driveShare = (car: VehicleSpec): number => (car.drive === 'awd' ? 1 : car.drivenShare);

/** First-order lag over a periodic series sampled at uneven times. `dt[i]` is the time from sample i to i+1. */
export function lagFilter(x: ArrayLike<number>, dt: ArrayLike<number>, tau: Seconds, out: Float32Array): void {
  const n = x.length;
  let y = x[0]!;
  // Two laps, so that the lap's end leads smoothly into its start.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      if (pass === 0 && i === 0) {
        out[0] = y;
        continue;
      }
      const prev = (i - 1 + n) % n;
      const a = tau > 0 ? 1 - Math.exp(-dt[prev]! / tau) : 1;
      y += (x[i]! - y) * a;
      out[i] = y;
    }
  }
}

/** @source vehicle/lap-qss */
export function simulateLap(track: Track, car: VehicleSpec, tyre: TyreSpec, pt: Powertrain, o: LapOptions = {}): LapTrace {
  const n = track.n;
  const ds = track.ds;
  const m = car.massKg;
  const mu = tyre.mu;
  const aero = (0.5 * AIR_DENSITY * car.clA) / m;
  const share = driveShare(car);
  const drive: DriveSample = { forceN: Newtons(0), rpm: CrankRpm(0), gear: 1 };
  const kappa = track.kappa;
  const kappaV = track.kappaV;

  const normal = (v: number, i: number): MetresPerS2 => (G + v * v * kappaV[i]! + aero * v * v) as MetresPerS2;
  const grip = o.grip;
  const lim = newGripLimit();
  /** One curvature at both samples, and a grip that is the same all round: the same answers there. */
  const sameRoad = (i: number, j: number): boolean => !grip?.at && kappa[i] === kappa[j] && kappaV[i] === kappaV[j];
  const vLim = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (grip) {
      // The same curvature as the sample before (the track is arcs and straights): the same limit, worked out once.
      if (i > 0 && sameRoad(i, i - 1)) {
        vLim[i] = vLim[i - 1]!;
        continue;
      }
      grip.at?.(i);
      vLim[i] = gripCornerSpeed(grip, lim, kappa[i]!, (v) => normal(v, i), (v) => {
        pt.maxDrive(v as MetresPerS, drive);
        return Math.min(dragForce(car, v as MetresPerS), Math.max(0, drive.forceN)) / m;
      });
      continue;
    }
    const den = Math.abs(kappa[i]!) - mu * kappaV[i]! - mu * aero;
    vLim[i] = den > 1e-9 ? Math.min(V_CAP, Math.sqrt((mu * G) / den)) : V_CAP;
  }
  /** What is left of the grip after cornering, as a share of the full ellipse. */
  const leftOver = (v: number, i: number): number => {
    const grip = mu * normal(v, i);
    if (grip <= 0) return 0;
    const lat = (v * v * Math.abs(kappa[i]!)) / grip;
    return grip * Math.sqrt(Math.max(0, 1 - lat * lat));
  };
  const accel = (v: number, i: number): number => {
    pt.maxDrive(v as MetresPerS, drive);
    return Math.min(drive.forceN / m, share * leftOver(v, i)) - dragForce(car, v as MetresPerS) / m;
  };
  const decel = (v: number, i: number): number => leftOver(v, i) + dragForce(car, v as MetresPerS) / m;
  /**
   * With a grip model: the acceleration at sample i, its wheel loads those of that very acceleration. The root of
   * min(drive, driveMax(a)) − drag − a, which falls as `a` grows (a rear-driven car gains grip with `a` by about h/L,
   * less than one; a front-driven one loses it), between −drag and drive − drag. Bisection, because near the corner
   * limit a fixed point would swing between a loaded and an unloaded driven axle.
   */
  const gripAccel = (v: number, i: number): number => {
    pt.maxDrive(v as MetresPerS, drive);
    const ay = v * v * kappa[i]!;
    const nv = normal(v, i);
    const drag = dragForce(car, v as MetresPerS) / m;
    const force = Math.max(0, drive.forceN / m);
    grip!.at?.(i);
    const excess = (ax: number): number => {
      grip!.limit(v as MetresPerS, ax as MetresPerS2, ay as MetresPerS2, nv, lim);
      return Math.min(force, lim.driveMax) - drag - ax;
    };
    let hi = force - drag;
    if (excess(hi) >= 0) return hi;
    let lo = -drag;
    for (let k = 0; k < GRIP_ROOT_STEPS; k++) {
      const mid = (lo + hi) / 2;
      if (excess(mid) >= 0) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  /**
   * With a grip model: the highest speed at sample i from which the car slows to `vNext` at sample i + 1, its loads
   * those of that very deceleration at sample i (implicit, so every slowing sample of the trace is inside the limit
   * of its own state). Bisection on u² = vNext² + 2·ds·decel(u); `vCap` bounds it from the forward profile. A car that
   * slows by less than its drag still drives, so then the driven wheels must have the force left for it: on a corner
   * at its limit the driven axle has little along the road, and lifting off would unload it past its peak across.
   */
  const gripBrakeInto = (vNext: number, i: number, vCap: number): number => {
    grip!.at?.(i);
    const room = (u: number): number => {
      const decel = (u * u - vNext * vNext) / (2 * ds);
      const ay = u * u * kappa[i]!;
      grip!.limit(u as MetresPerS, -decel as MetresPerS2, ay as MetresPerS2, normal(u, i), lim);
      // Past an axle's peak across, the car cannot be in this state at all, however it brakes.
      if (Math.abs(ay) > lim.ayMax) return -1;
      const drag = dragForce(car, u as MetresPerS) / m;
      if (decel >= drag) return 2 * ds * (lim.brakeMax + drag - decel);
      pt.maxDrive(u as MetresPerS, drive);
      return 2 * ds * (Math.min(Math.max(0, drive.forceN / m), lim.driveMax) - (drag - decel));
    };
    if (vCap <= vNext || room(vCap) >= 0) return vCap;
    let lo = vNext;
    let hi = vCap;
    for (let k = 0; k < GRIP_ROOT_STEPS; k++) {
      const mid = (lo + hi) / 2;
      if (room(mid) >= 0) lo = mid;
      else hi = mid;
    }
    return lo;
  };

  // With a grip model the passes after the first mostly meet the same speeds again: each sample keeps its last answer
  // and the speeds it was for, and gives it back for the same ones. Along an arc held at its limit the samples meet the
  // same speeds as the one before on the same curvature, and take its answer. The same numbers, a fraction of the work.
  const memoV = grip ? new Float64Array(n).fill(NaN) : null;
  const memoCap = grip ? new Float64Array(n).fill(NaN) : null;
  const memoOut = grip ? new Float64Array(n) : null;
  let lastI = -1;
  const accelAt = (vi: number, i: number): number => {
    if (memoV![i] === vi) return memoOut![i]!;
    const a = lastI >= 0 && memoV![lastI] === vi && sameRoad(i, lastI) ? memoOut![lastI]! : gripAccel(vi, i);
    memoV![i] = vi;
    memoOut![i] = a;
    lastI = i;
    return a;
  };
  const brakeAt = (vNext: number, i: number, vCap: number): number => {
    if (memoV![i] === vNext && memoCap![i] === vCap) return memoOut![i]!;
    const same = lastI >= 0 && memoV![lastI] === vNext && memoCap![lastI] === vCap && sameRoad(i, lastI);
    const u = same ? memoOut![lastI]! : gripBrakeInto(vNext, i, vCap);
    memoV![i] = vNext;
    memoCap![i] = vCap;
    memoOut![i] = u;
    lastI = i;
    return u;
  };

  // Forward: accelerate out of every limit. Three laps, so the start carries the end's speed.
  const vf = new Float64Array(n);
  let carry = Math.min(vLim[0]!, 20);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      vf[i] = Math.min(carry, vLim[i]!);
      carry = Math.sqrt(Math.max(0, vf[i]! * vf[i]! + 2 * (grip ? accelAt(vf[i]!, i) : accel(vf[i]!, i)) * ds));
    }
  }
  memoV?.fill(NaN);
  lastI = -1;
  // Backward: brake into every limit, on the forward profile.
  const v = new Float64Array(vf);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n;
      if (grip) v[i] = brakeAt(v[j]!, i, vf[i]!);
      else v[i] = Math.min(vf[i]!, Math.sqrt(v[j]! * v[j]! + 2 * decel(v[j]!, j) * ds));
    }
  }

  const trace: LapTrace = {
    lapTime: Seconds(0),
    track,
    tyre,
    t: new Float64Array(n),
    v: new Float32Array(n),
    ax: new Float32Array(n),
    ay: new Float32Array(n),
    av: new Float32Array(n),
    axF: new Float32Array(n),
    ayF: new Float32Array(n),
    avF: new Float32Array(n),
    rpm: new Float32Array(n),
    gear: new Uint8Array(n),
    throttle: new Float32Array(n),
    brake: new Float32Array(n),
  };
  const dt = new Float64Array(n);
  let time = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const vi = v[i]!;
    const vj = v[j]!;
    trace.t[i] = time;
    dt[i] = (2 * ds) / Math.max(vi + vj, 1e-3);
    time += dt[i]!;
    const ax = (vj * vj - vi * vi) / (2 * ds);
    trace.v[i] = vi;
    trace.ax[i] = ax;
    trace.ay[i] = vi * vi * kappa[i]!;
    trace.av[i] = vi * vi * kappaV[i]!;
    pt.maxDrive(vi as MetresPerS, drive);
    trace.rpm[i] = Math.max(pt.idleRpm, drive.rpm);
    trace.gear[i] = drive.gear;
    const needed = m * ax + dragForce(car, vi as MetresPerS);
    if (needed >= 0) {
      trace.throttle[i] = drive.forceN > 0 ? Math.min(1, needed / drive.forceN) : 0;
      trace.brake[i] = 0;
    } else {
      trace.throttle[i] = 0;
      let most = m * mu * normal(vi, i);
      if (grip) {
        grip.at?.(i);
        grip.limit(vi as MetresPerS, ax as MetresPerS2, trace.ay[i]! as MetresPerS2, normal(vi, i), lim);
        most = m * lim.brakeMax;
      }
      trace.brake[i] = Math.min(1, -needed / Math.max(1, most));
    }
  }
  trace.lapTime = time as Seconds;
  const tau = o.chassisLagS ?? CHASSIS_LAG_S;
  lagFilter(trace.ax, dt, tau, trace.axF);
  lagFilter(trace.ay, dt, tau, trace.ayF);
  lagFilter(trace.av, dt, tau, trace.avF);
  return trace;
}

/**
 * The highest speed at which a grip model holds a corner of curvature `kappa` at a steady speed: a_y = v²·κ within
 * ayMax and the driven wheels still able to push against the drag (`holdAt`, per kilogram, what the engine can give of
 * it), both at the loads of that very state. Bisection; `normalAt` gives the normal acceleration at a speed.
 */
function gripCornerSpeed(grip: GripModel, lim: GripLimit, kappa: number, normalAt: (v: number) => MetresPerS2, holdAt: (v: number) => number): number {
  const fits = (v: number): boolean => {
    const ay = v * v * kappa;
    const nv = normalAt(v);
    // Over a crest the tyres must stay on the road, as in the point lap's limit (n = 0 there). Without this a speed
    // past the limiter, where the engine gives nothing to hold, would pass on unloaded wheels and the car would fly.
    if (!(nv > 0)) return false;
    grip.limit(v as MetresPerS, 0 as MetresPerS2, ay as MetresPerS2, nv, lim);
    return Math.abs(ay) <= lim.ayMax && lim.driveMax >= holdAt(v);
  };
  if (fits(V_CAP)) return V_CAP;
  let lo = 0;
  let hi = V_CAP;
  for (let k = 0; k < GRIP_BISECTION; k++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Time at which this trace passes distance `s` from the start: linear between samples, the distance wrapped into
 * the lap. The one moment every page shares through ls= (a lap at another level or on other tyres reaches the same
 * point of the track at another time).
 */
export function timeAtDistance(trace: LapTrace, s: Metres): Seconds {
  const track = trace.track;
  const n = trace.t.length;
  const length = n * track.ds;
  const ss = ((s % length) + length) % length;
  const x = ss / track.ds;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  return Seconds(trace.t[i]! + sampleDt(trace, i) * f);
}

/** Time from sample i to the next. */
export const sampleDt = (trace: LapTrace, i: number): Seconds => ((i + 1 < trace.t.length ? trace.t[i + 1]! : trace.lapTime) - trace.t[i]!) as Seconds;

/** The car at a moment of the lap: time wraps into the lap and values are interpolated linearly. Allocates nothing. */
export function sampleLap(trace: LapTrace, time: Seconds, out: LapSample): void {
  const T = trace.lapTime;
  const tt = ((time % T) + T) % T;
  const t = trace.t;
  const n = t.length;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t[mid]! <= tt) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % n;
  const span = sampleDt(trace, i);
  const f = span > 0 ? Math.min(1, Math.max(0, (tt - t[i]!) / span)) : 0;
  const mix = (a: ArrayLike<number>): number => a[i]! + (a[j]! - a[i]!) * f;
  const track = trace.track;
  out.index = i;
  out.s = ((i + f) * track.ds) as Metres;
  out.x = mix(track.x) as Metres;
  out.y = mix(track.y) as Metres;
  let dh = track.heading[j]! - track.heading[i]!;
  dh -= Math.round(dh / (2 * Math.PI)) * 2 * Math.PI;
  out.heading = (track.heading[i]! + dh * f) as Radians;
  out.v = mix(trace.v) as MetresPerS;
  out.ax = mix(trace.ax) as MetresPerS2;
  out.ay = mix(trace.ay) as MetresPerS2;
  out.av = mix(trace.av) as MetresPerS2;
  out.axF = mix(trace.axF) as MetresPerS2;
  out.ayF = mix(trace.ayF) as MetresPerS2;
  out.avF = mix(trace.avF) as MetresPerS2;
  out.rpm = mix(trace.rpm) as CrankRpm;
  out.gear = trace.gear[i]!;
  out.throttle = mix(trace.throttle);
  out.brake = mix(trace.brake);
  out.sector = track.sector[i]!;
}
