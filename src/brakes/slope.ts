// The parking brake on a slope: the rear wheels alone hold the car. What rolls it down is the weight along the road,
// W·sin θ. Two things can give way: the brake, when the shoes hold less than that, and then the wheels turn; or the
// tyres, when the rear axle does not press hard enough, and then the wheels stand and the car slides. Gravity along the
// road acts at the centre of mass as the inertia of braking does, so the axle loads are those of braking at tan θ with
// the nose down, or of speeding up as much with the nose up, times cos θ [derived].

import { axleLoads, transferPerG, type BrakeCar } from './balance.ts';
import { G } from '../vehicle/constants.ts';
import type { M, N, Nm } from './units.ts';

export type SlopeOutcome = 'holds' | 'rolls' | 'slides';

export interface SlopeHold {
  outcome: SlopeOutcome;
  /** What one rear wheel has to hold, what its brake can, and the torque at which its tyre starts to slide. */
  needNm: Nm;
  brakeNm: Nm;
  tyreNm: Nm;
  /** The steepest slope this brake and these tyres hold, as tan θ. */
  steepest: number;
}

/**
 * Whether a car stands on a slope of `grade` (tan θ) by the brakes of its two rear wheels, `wheelNm` each. `noseDown`
 * is a car that would roll forwards. `mu` is the friction of its tyres on this road, `radius` that of its rear wheels.
 */
export function slopeHold(car: BrakeCar, mu: number, radius: M, wheelNm: Nm, grade: number, noseDown: boolean): SlopeHold {
  const weight = car.massKg * G;
  const cos = 1 / Math.sqrt(1 + grade * grade);
  const rear: N = axleLoads(car, noseDown ? grade : -grade).rear;
  const needNm = ((weight * grade * cos * radius) / 2) as Nm;
  const tyreNm = ((mu * rear * cos * radius) / 2) as Nm;
  const outcome = needNm <= Math.min(wheelNm, tyreNm) ? 'holds' : wheelNm < tyreNm ? 'rolls' : 'slides';

  const sin = Math.min(1, (2 * wheelNm) / (weight * radius));
  const byBrake = sin < 1 ? sin / Math.sqrt(1 - sin * sin) : Infinity;
  const shift = mu * transferPerG(car) * (noseDown ? 1 : -1);
  const byTyre = shift > -1 ? (mu * (1 - car.frontShare)) / (1 + shift) : Infinity;
  return { outcome, needNm, brakeNm: wheelNm, tyreNm, steepest: Math.min(byBrake, byTyre) };
}
