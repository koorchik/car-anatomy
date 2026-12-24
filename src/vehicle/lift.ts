// The car on a lift (whole-car plan, «On the lift», three chassis on one port): the third chassis behind the WheelBus.
// The body stands on the lift's arms, so the tyres carry nothing (fz = 0) and give no force; the wheels hang and turn
// against their bearings and the pads' residual drag alone (WheelBus.dragNm, a capacity like the brake's, so a wheel
// the drivetrain does not turn comes to a stop and stays). The drivetrain and wheel.ts do not change.
//
// The dash's speed is the one the speedometer would show if the wheels touched the road: the driven wheels' mean
// rim speed, ω·r. With an open differential that is the case's speed, ω_l + ω_r = 2·ω_case, so braking one wheel does
// not move the needle. With both axles driven (LiftSpec.frontShare, stage V3a1) it is the speed of the shaft into the
// centre device: its gears turn that shaft at the axles' mean, each weighted by its share of the torque, so braking one
// axle there does not move the needle either. No DOM: the worklet steps it inside VehicleLoad.

import type { State } from '../shared/state.ts';
import type { Metres, MetresPerS, MetresPerS2, Radians, Seconds } from '../shared/units.ts';
import type { ChassisPort } from './chassis-port.ts';
import { FL, FR, WHEELS, type WheelBus } from './wheel-bus.ts';

/**
 * The lift and the hanging wheels [estimates]. The lift raises the car 0.4 m (the plan). A hub's friction off the
 * road is its bearing and the pads' residual drag: Continental's dynamometer work (SAE 2017-36-0016) names caliper
 * targets under 0.1 N·m and SAE 2025-01-0360 says practical measurement struggles below 1 N·m, so 0.5 N·m stands for
 * a used car's pads and bearing together. The viscous part (grease, the air the wheel stirs) is ours.
 * @source vehicle/lift
 */
export const LIFT = {
  heightM: 0.4,
  hubDragNm: 0.5,
  hubViscousNmPerRadS: 0.002,
} as const;

export interface LiftSpec {
  /** Rolling radius of the front and the rear tyres, m: the speedometer's figure. */
  radiusFront: Metres;
  radiusRear: Metres;
  /** Wheel slots of the left and right driven wheels; with both axles driven, the rear ones. */
  driven: [number, number];
  /**
   * With both axles driven, the share of the torque the centre device gives the front one (CentreDef.frontShare: 1 or 0
   * without centre gears, whose shaft turns with the axle driven directly). Absent: `driven` are the only driven wheels.
   */
  frontShare?: number;
}

export class LiftChassis implements ChassisPort {
  readonly spec: LiftSpec;
  /** The speed the speedometer shows, m/s: the driven wheels' mean rim speed. The body itself stands still. */
  v = 0 as MetresPerS;
  /** The distance those wheels would have covered on a road, m, and their acceleration on the last step, m/s². */
  x = 0 as Metres;
  ax = 0 as MetresPerS2;
  /** No road under the wheels: kept for the commands a car takes on any chassis, and ignored. */
  gradeRad = 0 as Radians;
  readonly surfaceMu = Float64Array.of(1, 1, 1, 1);

  constructor(spec: LiftSpec) {
    this.spec = spec;
  }

  private radius(i: number): number {
    return i === FL || i === FR ? this.spec.radiusFront : this.spec.radiusRear;
  }

  /** Allocates nothing: the audio thread steps it. */
  preStep(bus: WheelBus): void {
    for (let i = 0; i < WHEELS; i++) {
      bus.fz[i] = 0;
      bus.vx[i] = 0;
      bus.vy[i] = 0;
      bus.camber[i] = 0;
      bus.rEff[i] = this.radius(i);
      bus.surfaceMu[i] = 1;
      bus.dragNm[i] = LIFT.hubDragNm + LIFT.hubViscousNmPerRadS * Math.abs(bus.omega[i]!);
    }
  }

  postStep(bus: WheelBus, dt: Seconds): void {
    const [l, r] = this.spec.driven;
    const pair = 0.5 * (bus.omega[l]! * this.radius(l) + bus.omega[r]! * this.radius(r));
    const share = this.spec.frontShare;
    const v = share === undefined ? pair : (1 - share) * pair + share * 0.5 * this.spec.radiusFront * (bus.omega[FL]! + bus.omega[FR]!);
    this.ax = ((v - this.v) / dt) as MetresPerS2;
    this.x = (this.x + dt * v) as Metres;
    this.v = v as MetresPerS;
  }

  carry(state: State): void {
    this.v = state.num(this.v);
    this.x = state.num(this.x);
    this.ax = state.num(this.ax);
  }
}
