// The wind-up of two axles tied together in a turn, in closed form (drivetrains plan, the tight turn; research §4.1,
// §6.1; stage V2c2): what the captions of the tight turn say and the tests hold the K2 run to. No DOM, no text.
//
// The middle of the rear axle on radius R, the middle of the front one on √(R² + L²): the front wheels have
// a = √(1 + (L/R)²) times the way to go. A free centre lets the front shaft turn that much faster. A tied one turns both
// alike, and the tyres take the difference: on the same wheel speed the front ones run too slowly for their way and drag,
// the rear ones too fast and push, with (1 + κ_r)/(1 + κ_f) = a exactly for κ = ω·r/v − 1. The two forces hold each other
// through the shafts, so the shafts carry no more than the axle whose tyres let go first.

import type { Joules, Metres, NewtonMetres, NewtonMetresPerRad, Newtons } from '../shared/units.ts';

/** How many times faster the front axle has to turn than the rear one, with the rear one's middle on radius `radiusM`. @source drivetrains/axle-tie */
export const axleSpeedRatio = (wheelbaseM: Metres, radiusM: Metres): number => Math.hypot(1, wheelbaseM / radiusM);

/** An axle's grip: what its two tyres hold along the road, N, and their rolling radius, m. */
export interface AxleGrip {
  gripN: Newtons;
  radiusM: Metres;
}

/** The most torque two tied axles can hold against each other, N·m at the wheels of an axle: the weaker axle's grip. @source drivetrains/axle-tie */
export const windupLimitNm = (front: AxleGrip, rear: AxleGrip): NewtonMetres => Math.min(front.gripN * front.radiusM, rear.gripN * rear.radiusM) as NewtonMetres;

/** Wind-up torque out of the two shafts' torques: what the rear one carries over its share of the drive, N·m. Gears that
 *  share the torque `frontShare` to the front leave none; a dog with no gears (a share of 0 or 1) ties one axle to the
 *  other, and it is the tied axle's whole torque, positive when it goes to the rear. */
export const windupTorque = (frontNm: NewtonMetres, rearNm: NewtonMetres, frontShare: number): NewtonMetres => (frontShare * rearNm - (1 - frontShare) * frontNm) as NewtonMetres;

/** The energy a wind-up torque keeps in the two shafts, J. */
export const windupEnergy = (nm: NewtonMetres, frontStiffness: NewtonMetresPerRad, rearStiffness: NewtonMetresPerRad): Joules => ((nm * nm * (1 / frontStiffness + 1 / rearStiffness)) / 2) as Joules;
