// The driver of a scene whose engine is held at a speed and whose clutch lets in no more than a pedal's torque
// (awd-rig.ts, diff-rig.ts). A held engine does not droop: a clutch that kept its whole torque to the end would tie a car
// still gathering speed to a shaft that turns evenly, and the unwinding driveline would throw the pull to nothing and
// below. So the foot eases over the last of the slip, from the pedal's torque to about what the road asks at that speed,
// and the car settles into it. No DOM, no text.

import type { KilogramSquareMetres, NewtonMetres, RadPerS } from '../shared/units.ts';

/**
 * The surplus of torque fades with this time constant, s, longer the harder the car was pulling, for the driveline to unwind with it [illustration].
 * @source drivetrains/held-hand-over
 */
const HAND_OVER_S = 0.35;
/**
 * The foot eases at most from this share of the engine's speed still slipping in the clutch [illustration].
 * @source drivetrains/held-hand-over
 */
export const HAND_OVER_SHARE = 0.6;
/**
 * Over the road's own demand, so that the losses on the way are met and the clutch closes [estimate].
 * @source drivetrains/held-hand-over
 */
const HAND_OVER_MARGIN = 1.15;

/**
 * The torque the clutch lets in, N·m: `inputNm`, the pedal's, until the hand-over, then toward the road's own demand
 * `roadNm` at the crank. `slip` and the engine's speed `held` are in rad/s, `carInertia` is the car's mass as the crank
 * feels it through the gear, kg·m². A pedal below the road's demand stays as it is.
 */
export function handOverNm(inputNm: NewtonMetres, roadNm: NewtonMetres, slip: RadPerS, held: RadPerS, carInertia: KilogramSquareMetres): NewtonMetres {
  const calm = HAND_OVER_MARGIN * Math.abs(roadNm);
  if (calm >= inputNm) return inputNm;
  const from = Math.min(HAND_OVER_SHARE * held, (HAND_OVER_S * (inputNm - calm)) / carInertia);
  const left = Math.abs(slip) / from;
  return left >= 1 ? inputNm : (calm + (inputNm - calm) * left) as NewtonMetres;
}
