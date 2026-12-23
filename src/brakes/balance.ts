// How a car's braking is shared between its axles (docs/research/brakes.md §5, docs/brake-model.md): the axle loads
// under a deceleration, the front share that would use both axles alike, the deceleration at which a fixed share
// crosses it, the limit each axle sets, and what a pressure limiter or an electronic distribution (EBD) does to the
// rear. Then the car itself at a pedal: which axle has locked, what the tyres hold and how hard it slows.
//
// Everything along the car is a ratio to its weight: z is the deceleration in g, a brake force of 0.3 is 0.3 of the
// weight, a share is of the whole brake force. Newtons come out at the end (brakingState).
//
// The friction is one μ for all four tyres whatever they carry, as in the formulas of the research: that is what makes
// the parabola the border between 'the front locks first' and 'the rear locks first'. A real tyre loses a little μ
// under load, which moves the border (docs/brake-model.md says by how much). The car is a rigid body on a level road:
// no springs, no drag, all of the braking from the brakes.
//
// No DOM, no three.js, no text: the page, the tests and the scripts read the same numbers.

import { G } from '../vehicle/constants.ts';
import { Kg, N, type M } from './units.ts';

/** What the split needs of a car. */
export interface BrakeCar {
  massKg: Kg;
  /** Share of the weight on the front axle at rest. */
  frontShare: number;
  cgHeightM: M;
  wheelbaseM: M;
}

/** The transfer of load per g of deceleration, as a share of the weight: h/L. @source brakes/axle-loads */
export const transferPerG = (car: Pick<BrakeCar, 'cgHeightM' | 'wheelbaseM'>): number => car.cgHeightM / car.wheelbaseM;

/**
 * The car with a load over its rear axle, as in a boot. It is put at the height of the car's own centre of mass, so only
 * the mass and the front share change.
 */
export function withRearLoad(car: BrakeCar, load: Kg): BrakeCar {
  const massKg = Kg(car.massKg + load);
  return { ...car, massKg, frontShare: (car.frontShare * car.massKg) / massKg };
}

/** The front axle's share of the weight while the car slows at z g; 1 once the rear wheels leave the road. @source brakes/axle-loads */
export const frontLoadShare = (car: BrakeCar, z: number): number => Math.min(1, car.frontShare + z * transferPerG(car));

/** The axle loads while the car slows at z g. @source brakes/axle-loads */
export function axleLoads(car: BrakeCar, z: number): { front: N; rear: N } {
  const weight = car.massKg * G;
  const front = weight * frontLoadShare(car, z);
  return { front: N(front), rear: N(weight - front) };
}

/**
 * The front share of the brake force at which both axles use the same friction at z g: the share of the load the front
 * axle carries then. On the plot of the rear force over the front one it is the ideal parabola.
 * @source brakes/axle-loads
 */
export const idealFrontShare = (car: BrakeCar, z: number): number => frontLoadShare(car, z);

/** The deceleration at which the rear wheels leave the road, g. @source brakes/axle-loads */
export const rearLiftG = (car: BrakeCar): number => (1 - car.frontShare) / transferPerG(car);

/**
 * z_cr: where a fixed front share β crosses the ideal one, g. Below it the front axle reaches its limit first, above it
 * the rear. Negative for a share under the front's load at rest: then the rear is always first.
 * @source brakes/split-limits
 */
export const criticalDecelG = (car: BrakeCar, frontForceShare: number): number => (frontForceShare - car.frontShare) / transferPerG(car);

/**
 * The deceleration at which the front axle locks under a fixed share β and a friction μ, g; infinite when the front
 * gets so little of the force that its load outruns it.
 * @source brakes/split-limits
 */
export function frontLimitG(car: BrakeCar, frontForceShare: number, mu: number): number {
  const left = frontForceShare - mu * transferPerG(car);
  return left > 0 ? (mu * car.frontShare) / left : Number.POSITIVE_INFINITY;
}

/** The deceleration at which the rear axle locks under a fixed front share β and a friction μ, g. @source brakes/split-limits */
export const rearLimitG = (car: BrakeCar, frontForceShare: number, mu: number): number => (mu * (1 - car.frontShare)) / (1 - frontForceShare + mu * transferPerG(car));

export type AxleEnd = 'front' | 'rear';

/** The hardest a fixed front share β slows the car with no wheel locked, and the axle that sets it. */
export function fixedSplitLimit(car: BrakeCar, frontForceShare: number, mu: number): { z: number; by: AxleEnd } {
  const front = frontLimitG(car, frontForceShare, mu);
  const rear = rearLimitG(car, frontForceShare, mu);
  return front <= rear ? { z: front, by: 'front' } : { z: rear, by: 'rear' };
}

// ---------------------------------------------------------------------------------------------------------------------
// What stands between the pedal and the rear brakes

/** The rear brakes' valve. 'limiter': past the knee the rear pressure rises only by `slope` of the front's. */
export type RearValve = { readonly kind: 'none' } | { readonly kind: 'limiter'; readonly kneeG: number; readonly slope: number } | { readonly kind: 'ebd' };

/** The part of the pressure rise a limiter lets through to the rear past its knee [estimate: typical of such valves]. @source brakes/limiter-slope */
export const LIMITER_SLOPE = 0.3;
/** EBD keeps the rear tyres' use of friction at this share of the front's [illustration: it holds the rear slip just under the front's]. @source brakes/ebd-share */
export const EBD_REAR_USE = 0.97;

export interface BrakeSplit {
  /** β: the front share of the brake force without a valve. */
  readonly frontShare: number;
  readonly valve: RearValve;
}

export interface AxleForces {
  front: number;
  rear: number;
}

/**
 * The brake force the ideal distribution gives the rear beside `front` of the weight at the front axle, over the weight,
 * with the rear tyres using `use` of the friction the front ones use.
 * @source brakes/axle-loads
 */
export function idealRearForce(car: BrakeCar, front: number, use = 1): number {
  // The front tyres use front/load of friction, the rear ones rear/(1 − load), and the load itself moves with the whole
  // force. More at the rear means more friction used there, so halving finds the one answer.
  let lo = 0;
  let hi = (use * front * (1 - car.frontShare)) / car.frontShare;
  for (let n = 0; n < 60; n++) {
    const rear = (lo + hi) / 2;
    const load = frontLoadShare(car, front + rear);
    if (rear * load < use * front * (1 - load)) lo = rear;
    else hi = rear;
  }
  return lo;
}

/**
 * What the brakes ask of the two axles, over the weight, at a pedal that would slow the car at `demandG` with every
 * wheel turning and no valve in the way.
 * @source brakes/rear-limiter, brakes/ebd-share
 */
export function brakeForces(car: BrakeCar, split: BrakeSplit, demandG: number, out: AxleForces = { front: 0, rear: 0 }): AxleForces {
  const { frontShare, valve } = split;
  out.front = frontShare * demandG;
  const open = (1 - frontShare) * demandG;
  if (valve.kind === 'limiter') out.rear = (1 - frontShare) * (Math.min(demandG, valve.kneeG) + valve.slope * Math.max(0, demandG - valve.kneeG));
  else if (valve.kind === 'ebd') out.rear = Math.min(open, idealRearForce(car, out.front, EBD_REAR_USE));
  else out.rear = open;
  return out;
}

/**
 * The deceleration at which the brakes with their valve use both axles alike, g; null when they never do. Past a limiter's
 * knee the rear follows a flatter line, which meets the parabola elsewhere than the split alone would, or again. EBD
 * keeps the rear a little under the ideal everywhere, so it has no such point.
 * @source brakes/split-limits
 */
export function idealDecelG(car: BrakeCar, { frontShare, valve }: BrakeSplit): number | null {
  if (valve.kind === 'ebd') return null;
  const lift = rearLiftG(car);
  const open = criticalDecelG(car, frontShare);
  if (open > 0 && (valve.kind === 'none' || open <= valve.kneeG)) return open < lift ? open : null;
  if (valve.kind === 'none') return null;
  // Past the knee z = a + b·demand, and the front force is β·demand; the ideal one is (f + z·h/L)·z.
  const a = (1 - frontShare) * (1 - valve.slope) * valve.kneeG;
  const b = frontShare + (1 - frontShare) * valve.slope;
  const k = transferPerG(car);
  const half = (frontShare / b - car.frontShare) / 2;
  const square = half * half - (k * frontShare * a) / b;
  if (square < 0) return null;
  const root = Math.sqrt(square);
  return [(half - root) / k, (half + root) / k].find((z) => z > valve.kneeG && z < lift) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// The car at a pedal

/** What the tyres hold on the road under them: the most of it, which a wheel locks past, and what a locked wheel slides
 *  with; the same number where a sliding wheel holds the most (gravel, grip.ts). */
export interface TyreGrip {
  mu: number;
  slideMu: number;
}

/** The pedals at which the axles lock while it is pressed on and on, as demandG; null: not within `maxDemandG`. */
export interface LockPoints {
  first: AxleEnd | null;
  front: number | null;
  rear: number | null;
  /** The hardest the car slows with every wheel turning, g: at the first lock, or at the end of the pedal. */
  bestG: number;
}

export interface BalanceState {
  /** Deceleration, g. */
  z: number;
  /** Load, tyre force and the peak force of the tyres of each axle. */
  frontLoadN: N;
  rearLoadN: N;
  frontForceN: N;
  rearForceN: N;
  frontPeakN: N;
  rearPeakN: N;
  frontLocked: boolean;
  rearLocked: boolean;
}

/**
 * Deceleration, g. An axle given a friction (`frontMu`, `rearMu`) pulls with that of its load, as a locked one that
 * slides does; one given null pulls with what the brakes ask of it.
 */
function decelOf(car: BrakeCar, asked: AxleForces, frontMu: number | null, rearMu: number | null): number {
  const k = transferPerG(car);
  const f = car.frontShare;
  const fixed = (frontMu === null ? asked.front : frontMu * f) + (rearMu === null ? asked.rear : rearMu * (1 - f));
  const z = fixed / (1 - (frontMu ?? 0) * k + (rearMu ?? 0) * k);
  if (f + z * k <= 1) return z;
  // The rear wheels are off the road: the front axle carries the whole car.
  return frontMu ?? asked.front;
}

/**
 * The pedal at which an axle locks when the other already slides or not, by halving: the friction an axle uses only
 * rises with the pedal.
 * @source brakes/split-limits
 */
function lockAt(car: BrakeCar, split: BrakeSplit, grip: TyreGrip, axle: AxleEnd, other: boolean, from: number, maxDemandG: number): number | null {
  const asked: AxleForces = { front: 0, rear: 0 };
  const past = (demand: number): boolean => {
    brakeForces(car, split, demand, asked);
    const z = decelOf(car, asked, axle === 'rear' && other ? grip.slideMu : null, axle === 'front' && other ? grip.slideMu : null);
    const load = frontLoadShare(car, z);
    return axle === 'front' ? asked.front > grip.mu * load : asked.rear > grip.mu * (1 - load);
  };
  if (past(from)) return from;
  if (!past(maxDemandG)) return null;
  let lo = from;
  let hi = maxDemandG;
  for (let n = 0; n < 50; n++) {
    const mid = (lo + hi) / 2;
    if (past(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Which axle locks first as the pedal goes down, and at which pedal each does. */
export function lockPoints(car: BrakeCar, split: BrakeSplit, grip: TyreGrip, maxDemandG: number): LockPoints {
  const front = lockAt(car, split, grip, 'front', false, 0, maxDemandG);
  const rear = lockAt(car, split, grip, 'rear', false, 0, maxDemandG);
  const sum = (demand: number): number => {
    const asked = brakeForces(car, split, demand);
    return asked.front + asked.rear;
  };
  if (front === null && rear === null) return { first: null, front, rear, bestG: sum(maxDemandG) };
  const first: AxleEnd = rear === null || (front !== null && front <= rear) ? 'front' : 'rear';
  const at = (first === 'front' ? front : rear)!;
  // Once the front slides, EBD goes on holding the rear under its own peak (brakingState): the rear never locks.
  if (first === 'front' && split.valve.kind === 'ebd') return { first, front, rear: null, bestG: sum(at) };
  const second = lockAt(car, split, grip, first === 'front' ? 'rear' : 'front', true, at, maxDemandG);
  return { first, front: first === 'front' ? front : second, rear: first === 'rear' ? rear : second, bestG: sum(at) };
}

export const newBalanceState = (): BalanceState => ({
  z: 0, frontLoadN: N(0), rearLoadN: N(0), frontForceN: N(0), rearForceN: N(0), frontPeakN: N(0), rearPeakN: N(0), frontLocked: false, rearLocked: false,
});

/** The car at a pedal of `demandG`, pressed from nothing: `points` are its lockPoints with the same split and grip. */
export function brakingState(car: BrakeCar, split: BrakeSplit, grip: TyreGrip, points: LockPoints, demandG: number, out: BalanceState = newBalanceState()): BalanceState {
  const asked = brakeForces(car, split, demandG);
  out.frontLocked = points.front !== null && demandG >= points.front;
  out.rearLocked = points.rear !== null && demandG >= points.rear;
  const sliding = out.frontLocked ? grip.slideMu : null;
  if (split.valve.kind === 'ebd' && out.frontLocked) {
    // There is no front friction left to follow: the rear gets what the foot asks, up to the edge of its own circle.
    asked.rear = (1 - split.frontShare) * demandG;
    const held = EBD_REAR_USE * grip.mu;
    const free = decelOf(car, asked, sliding, null);
    out.z = asked.rear <= held * (1 - frontLoadShare(car, free)) ? free : decelOf(car, asked, sliding, held);
    asked.rear = Math.min(asked.rear, held * (1 - frontLoadShare(car, out.z)));
  } else out.z = decelOf(car, asked, sliding, out.rearLocked ? grip.slideMu : null);
  const { front, rear } = axleLoads(car, out.z);
  const weight = car.massKg * G;
  out.frontLoadN = front;
  out.rearLoadN = rear;
  out.frontPeakN = N(grip.mu * front);
  out.rearPeakN = N(grip.mu * rear);
  out.frontForceN = N(out.frontLocked ? grip.slideMu * front : asked.front * weight);
  out.rearForceN = N(out.rearLocked ? grip.slideMu * rear : Math.min(asked.rear * weight, grip.mu * rear));
  return out;
}
