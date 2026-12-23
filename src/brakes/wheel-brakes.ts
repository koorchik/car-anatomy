// The seam between what sets the pressures and what turns them into torque. A modulator (ABS, stability control) or the
// plain hydraulics writes one pressure per wheel; a WheelBrakes answers with one torque per wheel. Never per axle: any
// controller may ask a single wheel for its own.
//
// ColdBrakes is the simplest of them, brakes that stay as cold as they started. BrakeSystem (system.ts) is the other,
// whose friction follows its temperatures.

import { WHEELS } from '../vehicle/wheel-bus.ts';
import { COLD_MU, WheelFriction } from './friction.ts';
import { axleBrake, type BrakeSpec } from './spec.ts';
import type { Ms, Nm, Pa, S } from './units.ts';

export interface WheelBrakes {
  /**
   * The most torque each wheel's brake can hold, N·m, at these pressures, Pa; both in the order of wheel-bus.ts, where
   * WheelBus.brakeNm takes them. `omega` says which way each wheel turns, since a drum may brake one way more than the
   * other; a wheel that stands counts as going forwards. Allocates nothing.
   */
  torques(pressure: ArrayLike<number>, omega: ArrayLike<number>, out: Float64Array): void;
  /**
   * Once the car has moved, for brakes that heat (BrakeSystem): the torque each brake held its wheel with, N·m, the
   * wheels' mean speeds over the step, rad/s, and the car's.
   */
  afterStep?(torqueNm: ArrayLike<number>, omega: ArrayLike<number>, speed: Ms, dt: S): void;
}

export class ColdBrakes implements WheelBrakes {
  readonly wheels: readonly WheelFriction[];
  private readonly mu: Float64Array;

  /** `muScale` multiplies the cold friction of every pad: a wet disc, a poor lining. */
  constructor(spec: BrakeSpec, muScale = 1) {
    this.wheels = Array.from({ length: WHEELS }, (_, w) => new WheelFriction(axleBrake(spec, w)));
    this.mu = Float64Array.from(this.wheels, ({ brake }) => muScale * COLD_MU[brake.kind === 'disc' ? brake.pad : brake.lining]);
  }

  torques(pressure: ArrayLike<number>, omega: ArrayLike<number>, out: Float64Array): void {
    for (let w = 0; w < WHEELS; w++) out[w] = this.wheels[w]!.torque(pressure[w]! as Pa, this.mu[w]!, !(omega[w]! < 0));
  }

  /** Share of the brake torque that the front axle has when every wheel stands under the same pressure. */
  frontShare(): number {
    const p = 1e6 as Pa;
    const front: Nm = this.wheels[0]!.torque(p, this.mu[0]!, true);
    return front / (front + this.wheels[2]!.torque(p, this.mu[2]!, true));
  }
}

/**
 * Brakes with a chosen split and nothing else: every wheel's torque follows the pressure alone. For a scene whose panel
 * sets the front axle's share, and for showing what a share does.
 */
export class SplitBrakes implements WheelBrakes {
  readonly front: number;
  readonly nmPerPa: number;

  /** `totalNmPerPa` is the torque of all four wheels together over the pressure. */
  constructor(front: number, totalNmPerPa: number) {
    this.front = front;
    this.nmPerPa = totalNmPerPa;
  }

  torques(pressure: ArrayLike<number>, _omega: ArrayLike<number>, out: Float64Array): void {
    for (let w = 0; w < WHEELS; w++) out[w] = (this.nmPerPa * pressure[w]! * (w < 2 ? this.front : 1 - this.front)) / 2;
  }
}
