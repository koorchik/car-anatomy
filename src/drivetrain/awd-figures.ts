// Steady figures of a four-wheel-drive car (stage K16a), from the same AwdDrive the dynamics steps: the force at the
// wheels in a gear and range, and the grade the car can still climb with its front axle on ice behind an open centre
// differential (demonstration 14, steps 1–2; research §13). The table script and the tests read them from here, so
// the number the table prints is the one the dynamics is held to.

import { CrankRadPerS, MetresPerS, MetresPerS2, type NewtonMetres, Newtons, Radians, RadPerS } from '../shared/units.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { SURFACE_MU } from '../vehicle/surface.ts';
import { longitudinalPeakN } from '../vehicle/tyre.ts';
import { G } from '../vehicle/constants.ts';
import { roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { overallRatio, primaryRadius, type AwdDrive, type Range } from './awd.ts';
import type { CarGear } from './car-model.ts';
import { fullLoadTorque } from './engine-stub.ts';

const RPM = 30 / Math.PI;

/**
 * Steady force at all four tyres at full load in gear `g` and range at road speed v, N; null past the rev limit. The
 * gear's efficiency and the spin loss at the input as the core applies them, then each final drive's on the share of
 * the case torque its axle gets (s_f to the front; a coupling's front takes it all while it is open); the transfer
 * case's gears lose nothing in the model. Tyre slip is left out: a few per cent of speed at most.
 * @source drivetrains/awd-figures
 */
export function awdWheelForceN(ad: AwdDrive, g: CarGear, v: MetresPerS, range: Range = 'high'): Newtons | null {
  const omegaIn = (v / primaryRadius(ad)) * overallRatio(ad, g.name, range);
  if (omegaIn * RPM > ad.map.limitRpm) return null;
  return awdForceFromInput(ad, g, fullLoadTorque(ad.map, CrankRadPerS(omegaIn)), RadPerS(omegaIn), range);
}

/** The same force from torque T at the gearbox input, N: runs.ts forceFromInput on four wheels. @source drivetrains/awd-figures */
export function awdForceFromInput(ad: AwdDrive, g: CarGear, torque: NewtonMetres, omegaIn: RadPerS, range: Range = 'high'): Newtons {
  const spin = ad.spinLoss.a * Math.sign(omegaIn) + ad.spinLoss.b * omegaIn;
  const s = ad.centre.frontShare;
  const axles = s * ad.front.efficiency + (1 - s) * ad.rear.efficiency;
  return Newtons((overallRatio(ad, g.name, range) * axles * (g.efficiency * torque - spin)) / primaryRadius(ad));
}

/** The best force any forward gear gives at v in this range, with the gear; null when every gear is past its limit. */
export function awdBestWheelForce(ad: AwdDrive, v: MetresPerS, range: Range = 'high'): { force: Newtons; gear: CarGear } | null {
  let best: { force: Newtons; gear: CarGear } | null = null;
  for (const g of ad.gears) {
    const f = awdWheelForceN(ad, g, v, range);
    if (f !== null && (!best || f > best.force)) best = { force: f, gear: g };
  }
  return best;
}

/** Steady top speed with this road load, m/s, and the gear it is reached in: runs.ts's steadyTopSpeed on four wheels. @source drivetrains/awd-figures */
export function awdSteadyTopSpeed(ad: AwdDrive, rl: RoadLoadCoeffs = roadLoadCoeffs(ad.car)): { v: MetresPerS; gear: string } {
  const surplus = (v: number) => (awdBestWheelForce(ad, MetresPerS(v))?.force ?? 0) - roadLoadN(rl, v as MetresPerS, 0 as Radians);
  let lo = 5;
  let hi = 150;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { v: MetresPerS(lo), gear: awdBestWheelForce(ad, MetresPerS(lo))?.gear.name ?? '' };
}

/**
 * The steepest grade, as rise over run, on which the car still pulls away with both front wheels on a surface of
 * share `mu` (ice) and the rear ones dry, behind an open centre differential that gives the front `frontShare` of the
 * case torque (0: only the rear is driven, and the ice does not limit it): the front tyres pull their peak at their load
 * on the grade, the rear axle gets (s_r/s_f) of it, and
 *   m·g·sin θ = F_front(θ)·(1 + s_r/s_f) − a,
 * with a the rolling part of the road load at rest. The front axle unloads as the grade grows (longitudinal.ts), so
 * the limit is found by bisection. The rear tyres must hold their share, or the dry axle is the limit instead. `muDry`
 * is what the dry road holds under other tyres, as a share of the car's own dry friction.
 * @source drivetrains/limit-grade
 */
export function iceFrontLimitGrade(ad: AwdDrive, frontShare = ad.centre.frontShare, mu = SURFACE_MU.ice, muDry = 1): number {
  const ch = new LongitudinalChassis(longitudinalSpec(ad.car));
  const m = ch.spec.roadLoad.massKg;
  const surplus = (grade: number): number => {
    ch.gradeRad = Radians(Math.atan(grade));
    const { front, rear } = ch.axleLoads(MetresPerS2(0));
    const fFront = frontShare === 0 ? 0 : 2 * longitudinalPeakN(ad.tyre.set, (front / 2) as Newtons, 0, mu);
    const share = frontShare === 0 ? Number.POSITIVE_INFINITY : (fFront * (1 - frontShare)) / frontShare;
    const fRear = Math.min(share, 2 * longitudinalPeakN(ad.tyre.set, (rear / 2) as Newtons, 0, muDry));
    return fFront + fRear - ch.spec.roadLoad.a - m * G * Math.sin(ch.gradeRad);
  };
  if (surplus(0) <= 0) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (surplus(mid) > 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * The most the four tyres hold together, N, each at its peak at its own load, standing on a grade (rise over run) with
 * the front axle on a surface of share `muFront` and the rear one on one of share `muRear` (dry). What the gears give beyond it only spins wheels.
 */
export function tyreHoldN(ad: AwdDrive, grade = 0, muFront = 1, muRear = 1): Newtons {
  const ch = new LongitudinalChassis(longitudinalSpec(ad.car));
  ch.gradeRad = Radians(Math.atan(grade));
  const { front, rear } = ch.axleLoads(MetresPerS2(0));
  return Newtons(2 * longitudinalPeakN(ad.tyre.set, (front / 2) as Newtons, 0, muFront) + 2 * longitudinalPeakN(ad.tyre.set, (rear / 2) as Newtons, 0, muRear));
}

/** Wheel slots of each axle, for the tests and the tables. */
export const FRONT_WHEELS = [FL, FR] as const;
export const REAR_WHEELS = [RL, RR] as const;
