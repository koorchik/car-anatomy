// What the dash shows of a centre differential on the road and on the lift (stage V3b), from the car's frame alone: how
// the engine's torque parts between the axles, how fast each axle turns, and whether they turn as one. Smoothed over the
// car's own clock, since the hanging or launching driveline swings on its shafts a few times a second. No DOM, no text.

import type { AwdDrive } from '../../drivetrain/awd.ts';
import { RPM_PER_RAD_S } from '../../shared/units.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';

/** The time the figures settle in, s. */
const SETTLE_S = 0.2;
/** The state changes only once it has held this long, s: a clutch on its limit sticks and slips by turns. */
const HOLD_S = 0.25;
/** Below this torque on both axles together the split says nothing, N·m at the wheels: a car rolling, or on the lift. */
const LEAST_NM = 40;

export interface CentreReadings {
  /** Torque at each axle's wheels, N·m, positive driving the car forward. */
  frontNm: number;
  rearNm: number;
  /** The front axle's share of both, 0–1; null while there is next to nothing to share. */
  frontShare: number | null;
  /** The mean speed of each axle's wheels, rpm. */
  frontRpm: number;
  rearRpm: number;
  /** The centre's lock or its clutch holds: the axles turn as one. */
  held: boolean;
}

/** The front's share of the axles' torque: an axle the other one drags takes none of it. */
export function shareOf(frontNm: number, rearNm: number): number | null {
  const sum = frontNm + rearNm;
  return Math.abs(sum) < LEAST_NM ? null : Math.min(1, Math.max(0, frontNm / sum));
}

/** A figure as the dash rounds it: an axle that all but stands and creeps back reads 0, not −0. */
export const whole = (v: number): number => Math.round(v) + 0;

export class CentreMeter {
  private readonly finals: readonly [number, number];
  private time = Number.NaN;
  private changing = 0;
  private readonly now: CentreReadings = { frontNm: 0, rearNm: 0, frontShare: null, frontRpm: 0, rearRpm: 0, held: false };

  constructor(cd: AwdDrive) {
    this.finals = [cd.awd.front.finalDrive.ratio, cd.awd.rear.finalDrive.ratio];
  }

  /** The figures at this frame, in the same object each time; null for a car without a four-wheel drive's control. */
  step(v: VehicleFrame): CentreReadings | null {
    const d = v.driveline;
    if (!d) return null;
    const r = this.now;
    const dt = v.time - this.time;
    this.time = v.time;
    // The first frame, or a car put on the road anew: from its figures at once.
    const fresh = !(dt >= 0);
    const k = fresh ? 1 : 1 - Math.exp(-dt / SETTLE_S);
    const w = v.wheelOmega;
    r.frontNm += k * (d.frontNm * this.finals[0] - r.frontNm);
    r.rearNm += k * (d.rearNm * this.finals[1] - r.rearNm);
    r.frontRpm += k * (((w[FL]! + w[FR]!) / 2) * RPM_PER_RAD_S - r.frontRpm);
    r.rearRpm += k * (((w[RL]! + w[RR]!) / 2) * RPM_PER_RAD_S - r.rearRpm);
    r.frontShare = shareOf(r.frontNm, r.rearNm);
    const held = d.lockHeld || d.clutchHeld;
    this.changing = held === r.held ? 0 : this.changing + (fresh ? HOLD_S : dt);
    if (this.changing >= HOLD_S) {
      r.held = held;
      this.changing = 0;
    }
    return r;
  }
}
