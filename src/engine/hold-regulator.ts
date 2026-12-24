// The speed controller that holds a crank speed with a torque on the crank: the dyno's in its 'hold', 'settle' and
// ramp phases (dyno-load.ts), and the replay of a lap's revs (src/vehicle/lap-trace-load.ts). It works out the torque
// to ask for; the actuator that makes it (an absorber with its own lag and limits, or the car through the clutch) stays
// with the load. Runs on the audio thread and in the main-thread copy alike.
//
// Feed-forward of the engine torque the load sees and of the inertia a changing setpoint needs, a PI on the speed error
// with gains set by a closed-loop bandwidth and damping, and a lead that cancels the actuator's own lag.

import type { CrankNm, CrankRadPerS, KilogramSquareMetres, RadPerS, RadPerS2, Seconds } from '../shared/units.ts';

/** Filter on the derivative that leads the actuator's lag, s. @source engines/dyno-control */
const LEAD_FILTER = 0.02;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** What the controller carries from step to step, for a load's snapshot. */
export interface RegulatorState {
  integral: CrankNm;
  rawPrev: CrankNm | null;
  rawRate: number;
}

export class HoldRegulator {
  /** Closed-loop bandwidth, rad/s, and damping. */
  readonly bandwidth: RadPerS;
  readonly damping: number;
  private integral = 0;
  private rawPrev: number | null = null;
  private rawRate = 0;

  constructor(bandwidth: RadPerS, damping: number) {
    this.bandwidth = bandwidth;
    this.damping = damping;
  }

  /** Starts from where things are: no integral, no derivative history. */
  reset(): void {
    this.integral = 0;
    this.rawPrev = null;
    this.rawRate = 0;
  }

  snapshot(): RegulatorState {
    return { integral: this.integral as CrankNm, rawPrev: this.rawPrev as CrankNm | null, rawRate: this.rawRate };
  }

  restore(s: RegulatorState): void {
    this.integral = s.integral;
    this.rawPrev = s.rawPrev;
    this.rawRate = s.rawRate;
  }

  /**
   * The torque to ask of the actuator on this step, N·m, within [lo, hi]. `omega` and `setpoint` in rad/s, `rate` the
   * setpoint's change, rad/s², `engineNm` the engine torque the load sees, `inertia` all that turns with the crank,
   * kg·m², `leadUp` and `leadDown` the actuator's lag to cancel while the torque asked for rises and falls, s (a water
   * brake fills slower than it dumps).
   */
  step(omega: CrankRadPerS, setpoint: CrankRadPerS, rate: RadPerS2, engineNm: CrankNm, inertia: KilogramSquareMetres, lo: CrankNm, hi: CrankNm, leadUp: number, leadDown: number, dt: Seconds): CrankNm {
    const kp = 2 * this.damping * this.bandwidth * inertia;
    const ki = this.bandwidth * this.bandwidth * inertia;
    const error = omega - setpoint;
    const raw = engineNm - inertia * rate + kp * error + this.integral;
    // A step of no time has no rate of change.
    if (this.rawPrev !== null && dt > 0) this.rawRate += ((raw - this.rawPrev) / dt - this.rawRate) * Math.min(1, dt / LEAD_FILTER);
    this.rawPrev = raw;
    const lead = this.rawRate >= 0 ? leadUp : leadDown;
    const command = clamp(raw + lead * this.rawRate, lo, hi);
    // Integrate unless that would push further into a limit the command already sits on.
    if ((raw < hi || error < 0) && (raw > lo || error > 0)) this.integral += ki * error * dt;
    return command as CrankNm;
  }
}
