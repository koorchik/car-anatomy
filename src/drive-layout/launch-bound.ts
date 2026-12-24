// Who pulls away first: the traction bound of a car by which axle drives it, and a one-dimensional launch along it
// (stage V5a of the drivetrains plan, research docs/research/drivetrains.md §3.2 and §3.4). Pure maths, no DOM, no t().
//
// Everything is quasi-static and the wheels sit exactly on their friction peak: this is a bound, not a run. A real car
// adds its gears, clutch and wheel slip, so the site's 0–100 comes from the gearbox section's runs and never from here.
//
// The thrust T of the driven tyres acts at the road and the inertia and the drag at the height of the centre of mass,
// so the load that moves from the front axle to the rear one is T·h/L: with the car on its traction limit that is
// m·a·h/L plus the small part that holds the drag. Two wheels of an axle share its load equally.
//
//   axle limits:   s·T ≤ μ_f·(φ·W − T·k),   (1 − s)·T ≤ μ_r·((1 − φ)·W + T·k),   k = h/L
//
// φ is the front share of the weight at rest and s the front share of the thrust: 1 is front drive, 0 rear drive, a
// value between them an all-wheel drive whose centre holds that split. The ideal all-wheel drive puts on each axle all
// it can carry, which a locked centre does to within the slip of its tyres.

import { FrictionCoefficient, type Kilograms, Metres, MetresPerS, Newtons, Seconds, type Watts } from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';

/** The four cars of the race: the same car with another drive. */
export type LaunchLane = 'fwd' | 'rwd' | 'split' | 'ideal';

export const LAUNCH_LANES: readonly LaunchLane[] = ['fwd', 'rwd', 'split', 'ideal'];

/** What stops the thrust from growing: an axle's tyres, both at once, or the front axle leaving the road. */
export type LimitedBy = 'front' | 'rear' | 'both' | 'lift';

/** The most a lane's motors push with at the wheels, N, and their power there, W. */
export interface LaneDrive {
  thrustN: Newtons;
  powerW: Watts;
}

/** The car on its road, SI. */
export interface LaunchCar {
  /** With the driver. */
  massKg: Kilograms;
  /** Front share of the weight at rest, φ. */
  frontShare: number;
  wheelbaseM: Metres;
  cgHeightM: Metres;
  /** Peak friction of one tyre at this load on this road: the tyre's own times the surface's share. */
  peakMu(wheelLoadN: Newtons): FrictionCoefficient;
  /** The same of a rear tyre, on a road whose surface differs under the two axles; absent: as `peakMu`. */
  peakMuRear?(wheelLoadN: Newtons): FrictionCoefficient;
  /** Power at the driven wheels, W. */
  wheelPowerW: Watts;
  /** What drives each lane where that is not one engine through a gearbox: the motors on the axles it drives (electric-lanes.ts). */
  lanes?: Partial<Record<LaunchLane, LaneDrive>>;
  /** Rolling resistance and drag at a speed, N. */
  resistanceN(v: MetresPerS): Newtons;
}

/** A thrust the tyres can carry, N, with the axle that stops it and what each axle holds there. */
export interface TractionLimit {
  thrustN: Newtons;
  by: LimitedBy;
  /** Friction coefficients at the loads of the limit. */
  muF: FrictionCoefficient;
  muR: FrictionCoefficient;
  loadFN: Newtons;
  loadRN: Newtons;
  /** Fixed-point steps the loads took. */
  iterations: number;
}

/** The friction a rear tyre has at a load: its own surface's where the road differs under the axles. */
const rearPeakMu = (car: LaunchCar, fz: number): number => (car.peakMuRear ? car.peakMuRear(fz as Newtons) : car.peakMu(fz as Newtons));

/** The limit in g, as the research's table counts it: thrust over weight, before rolling resistance and drag. */
export const limitG = (car: Pick<LaunchCar, 'massKg'>, limit: Pick<TractionLimit, 'thrustN'>): number => limit.thrustN / (car.massKg * G);

/** The front share of the thrust a lane holds; null for the ideal one, whose share follows the loads. */
export const laneShare = (lane: LaunchLane, splitFront: number): number | null => (lane === 'fwd' ? 1 : lane === 'rwd' ? 0 : lane === 'split' ? splitFront : null);

/**
 * The closed form of the limit for given friction coefficients, as thrust over weight (research §3.2):
 * μ_f·φ/(s + μ_f·k) for the front axle, μ_r·(1 − φ)/((1 − s) − μ_r·k) for the rear one, the smaller of the two; for the
 * ideal drive both at once. A thrust that would lift the front axle, φ/k, stops them all.
 * @source drivetrains/traction-limit
 */
export function closedForm(phi: number, k: number, muF: FrictionCoefficient, muR: FrictionCoefficient, s: number | null): { t: Seconds; by: LimitedBy } {
  const lift = k > 0 ? phi / k : Number.POSITIVE_INFINITY;
  if (s === null) {
    const t = (muF * phi + muR * (1 - phi)) / (1 + (muF - muR) * k);
    return t < lift ? { t: Seconds(t), by: 'both' } : { t: Seconds(lift), by: 'lift' };
  }
  const front = s > 0 ? (muF * phi) / (s + muF * k) : lift;
  const room = 1 - s - muR * k;
  const rear = room > 0 ? (muR * (1 - phi)) / room : Number.POSITIVE_INFINITY;
  const t = Math.min(front, rear, lift);
  if (t === lift) return { t: Seconds(t), by: 'lift' };
  if (Math.abs(front - rear) < 1e-6 * t) return { t: Seconds(t), by: 'both' };
  return { t: Seconds(t), by: front < rear ? 'front' : 'rear' };
}

/** The same with one friction coefficient for every tyre: the textbook's table, no tyre involved. */
export const textbookLimitG = (car: { frontShare: number; wheelbaseM: Metres; cgHeightM: Metres }, mu: FrictionCoefficient, s: number | null): number =>
  closedForm(car.frontShare, car.cgHeightM / car.wheelbaseM, mu, mu, s).t;

/** Front share of the thrust at which both axles reach their limit together, one friction coefficient: φ − μ·h/L. */
export const textbookIdealShare = (car: { frontShare: number; wheelbaseM: Metres; cgHeightM: Metres }, mu: FrictionCoefficient): number =>
  Math.max(0, car.frontShare - (mu * car.cgHeightM) / car.wheelbaseM);

/** @source drivetrains/numerics */
const TOLERANCE = 1e-9;
/** @source drivetrains/numerics */
const MAX_ITERATIONS = 40;

/**
 * The limit on the tyres themselves, whose friction falls as their load grows. A fixed point on the axle loads: the
 * closed form with the friction at the static loads is the first guess, its thrust moves the loads, those change the
 * friction, and so on. With a constant friction the first guess is already the answer.
 * @source drivetrains/traction-limit
 */
export function tractionLimit(car: LaunchCar, s: number | null): TractionLimit {
  const weight = car.massKg * G;
  const phi = car.frontShare;
  const k = car.cgHeightM / car.wheelbaseM;
  let loadF = phi * weight;
  let loadR = weight - loadF;
  let muF = car.peakMu(Newtons(loadF / 2));
  let muR = rearPeakMu(car, loadR / 2);
  let at = closedForm(phi, k, muF, FrictionCoefficient(muR), s);
  let iterations = 0;
  while (iterations < MAX_ITERATIONS) {
    iterations++;
    loadF = Math.max(0, (phi - at.t * k) * weight);
    loadR = weight - loadF;
    // An axle off the road has no friction to ask for; keep the last one, its limit is zero either way.
    if (loadF > 0) muF = car.peakMu(Newtons(loadF / 2));
    muR = rearPeakMu(car, loadR / 2);
    const next = closedForm(phi, k, muF, FrictionCoefficient(muR), s);
    const settled = Math.abs(next.t - at.t) < TOLERANCE;
    at = next;
    if (settled) break;
  }
  return { thrustN: Newtons(at.t * weight), by: at.by, muF, muR: FrictionCoefficient(muR), loadFN: Newtons(loadF), loadRN: Newtons(loadR), iterations };
}

export const laneLimit = (car: LaunchCar, lane: LaunchLane, splitFront: number): TractionLimit => tractionLimit(car, laneShare(lane, splitFront));

/** s_f*: the front share of the thrust at which both axles of this car on this road reach their limit together. */
export function idealFrontShare(car: LaunchCar): number {
  const limit = tractionLimit(car, null);
  const front = limit.muF * limit.loadFN;
  return front / (front + limit.muR * limit.loadRN);
}

/** What drives a lane: an ideal gearbox gives any thrust the power allows, motors no more than their torque. */
export const laneDrive = (car: Pick<LaunchCar, 'wheelPowerW' | 'lanes'>, lane: LaunchLane): LaneDrive => car.lanes?.[lane] ?? { thrustN: Newtons(Number.POSITIVE_INFINITY), powerW: car.wheelPowerW };

/** Speed at which the power, not the tyres, starts to set a thrust: v* = η·P/T, m/s. */
export const powerCrossover = (car: Pick<LaunchCar, 'wheelPowerW'>, thrustN: Newtons): MetresPerS => MetresPerS(car.wheelPowerW / thrustN);

/** One launch: x and v against time at a constant step, from rest until both goals are behind or out of reach. */
export interface LaunchTrace {
  lane: LaunchLane;
  dt: Seconds;
  x: Float64Array;
  v: Float64Array;
  /** Thrust of the driven tyres, N. */
  thrust: Float64Array;
  limit: TractionLimit;
  /** Seconds to LAUNCH_SPEED and to LAUNCH_DISTANCE_M; null for a speed the resistance never lets the car reach. */
  toSpeedS: Seconds | null;
  toDistanceS: Seconds | null;
}

/** 100 km/h, m/s. */
export const LAUNCH_SPEED = MetresPerS(100 / 3.6);
/** The strip of the race, m. */
export const LAUNCH_DISTANCE_M = Metres(100);
/** @source drivetrains/numerics */
export const LAUNCH_DT = Seconds(0.01);
/** @source drivetrains/numerics */
const LAUNCH_MAX_S = 600;

/**
 * a = (min(traction limit, power limit) − resistance)/m, integrated with a power that an ideal gearbox keeps at its
 * peak at any speed. Two half steps of the explicit midpoint rule per sample.
 */
export function launch(car: LaunchCar, lane: LaunchLane, splitFront: number): LaunchTrace {
  const limit = laneLimit(car, lane, splitFront);
  const { thrustN, powerW } = laneDrive(car, lane);
  const most = Math.min(limit.thrustN, thrustN);
  const thrustAt = (v: number): number => (v * most > powerW ? powerW / v : most);
  const accel = (v: number): number => Math.max(0, thrustAt(v) - car.resistanceN(MetresPerS(v))) / car.massKg;
  // The thrust only falls with speed and the resistance only grows, so a car with nothing to spare at LAUNCH_SPEED
  // never gets there, however long it runs.
  const reaches = accel(LAUNCH_SPEED) > 0;
  const xs = [0];
  const vs = [0];
  const thrusts = [thrustAt(0)];
  let x = 0;
  let v = 0;
  let toSpeedS: number | null = null;
  let toDistanceS: number | null = null;
  const h = LAUNCH_DT;
  for (let i = 1; i * h <= LAUNCH_MAX_S && ((reaches && toSpeedS === null) || toDistanceS === null); i++) {
    const mid = v + 0.5 * h * accel(v);
    const v1 = v + h * accel(mid);
    const x1 = x + h * mid;
    if (toSpeedS === null && v1 >= LAUNCH_SPEED) toSpeedS = (i - 1 + (LAUNCH_SPEED - v) / (v1 - v)) * h;
    if (toDistanceS === null && x1 >= LAUNCH_DISTANCE_M) toDistanceS = (i - 1 + (LAUNCH_DISTANCE_M - x) / (x1 - x)) * h;
    x = x1;
    v = v1;
    xs.push(x);
    vs.push(v);
    thrusts.push(thrustAt(v));
  }
  return { lane, dt: h, x: Float64Array.from(xs), v: Float64Array.from(vs), thrust: Float64Array.from(thrusts), limit, toSpeedS: toSpeedS as Seconds | null, toDistanceS: toDistanceS as Seconds | null };
}

/** A moment of a launch as the picture shows it. Forces and loads in N. */
export interface LaunchMoment {
  x: Metres;
  v: MetresPerS;
  /** Thrust of each axle and the most its tyres could carry now. */
  driveF: Newtons;
  driveR: Newtons;
  capF: Newtons;
  capR: Newtons;
  loadF: Newtons;
  loadR: Newtons;
  /** The tyres, not the power, hold the thrust. */
  onLimit: boolean;
}

export const newLaunchMoment = (): LaunchMoment => ({ x: Metres(0), v: MetresPerS(0), driveF: Newtons(0), driveR: Newtons(0), capF: Newtons(0), capR: Newtons(0), loadF: Newtons(0), loadR: Newtons(0), onLimit: false });

/** The moment `t` seconds into a launch, written into `out`; past its end the last one. Before the start (t < 0) the car stands on its static loads. */
export function launchAt(car: LaunchCar, trace: LaunchTrace, splitFront: number, t: Seconds, out: LaunchMoment): LaunchMoment {
  const weight = car.massKg * G;
  const last = trace.x.length - 1;
  const at = Math.min(Math.max(t / trace.dt, 0), last);
  const i = Math.min(Math.floor(at), last - 1);
  const f = at - i;
  const mix = (a: Float64Array): number => a[i]! + (a[i + 1]! - a[i]!) * f;
  out.x = mix(trace.x) as Metres;
  out.v = mix(trace.v) as MetresPerS;
  const thrust = t < 0 ? 0 : mix(trace.thrust);
  const moved = (thrust * car.cgHeightM) / car.wheelbaseM;
  out.loadF = Math.max(0, car.frontShare * weight - moved) as Newtons;
  out.loadR = (weight - out.loadF) as Newtons;
  out.capF = (out.loadF > 0 ? car.peakMu((out.loadF / 2) as Newtons) * out.loadF : 0) as Newtons;
  out.capR = (rearPeakMu(car, out.loadR / 2) * out.loadR) as Newtons;
  const s = laneShare(trace.lane, splitFront) ?? out.capF / (out.capF + out.capR);
  out.driveF = (s * thrust) as Newtons;
  out.driveR = ((1 - s) * thrust) as Newtons;
  out.onLimit = t >= 0 && thrust >= trace.limit.thrustN * (1 - 1e-9);
  return out;
}
