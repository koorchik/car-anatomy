// What each wheel's tyre does against the road, for its sound (drivetrains plan, the sound; stage V10a): the power the
// sliding rubber turns into heat and noise, and how fast it slides. Both come from the wheels' bus after a step of the
// car, so any chassis that fills vx, vy, fx and fy can be heard. No DOM: the audio worklet reads it every step.
//
// Along the wheel the rubber slides at ω·r − v_x, across it at v_y (the wheel centre's velocity across its heading; the
// contact patch has no other side speed). The slip power is F_x·(ω·r − v_x) − F_y·v_y: what the tyre takes from the
// car and does not give back. A free-rolling wheel has neither slip nor force, so it is silent.

import { WHEELS, type WheelBus } from './wheel-bus.ts';

export interface TyreSlip {
  /** Slip power of each wheel, W, at least 0, FL, FR, RL, RR. */
  powerW: Float64Array;
  /** Slip speed of each wheel, m/s, at least 0. */
  speed: Float64Array;
}

export const newTyreSlip = (): TyreSlip => ({ powerW: new Float64Array(WHEELS), speed: new Float64Array(WHEELS) });

export function tyreSlip(bus: WheelBus, out: TyreSlip): TyreSlip {
  for (let i = 0; i < WHEELS; i++) {
    const along = bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!;
    const across = bus.vy[i]!;
    // The tyre's carcass gives a force before the patch slides (its relaxation), so a product may briefly be negative:
    // that is energy the carcass gives back, not sliding.
    out.powerW[i] = Math.max(0, bus.fx[i]! * along) + Math.max(0, -bus.fy[i]! * across);
    out.speed[i] = Math.sqrt(along * along + across * across);
  }
  return out;
}
