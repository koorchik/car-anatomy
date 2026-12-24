// What cold brakes give a foot at once, on a car of rigid springs: the force at every wheel, the deceleration it makes,
// where the rear axle starts to use more of its tyres than the front, what is left when the booster or a circuit is lost,
// and the slope the parking brake holds. All of it follows from the core's hydraulics (src/brakes/hydraulics.ts), friction
// and axle loads (balance.ts); there is no formula of a brake here. No t().

import { axleLoads, rearLiftG, transferPerG, type BrakeCar } from '../brakes/balance.ts';
import { COLD_MU, parkingTorque } from '../brakes/friction.ts';
import { Hydraulics, newHydraulicState, noFaults, type HydraulicFaults, type HydraulicState } from '../brakes/hydraulics.ts';
import { PEDAL_MAX } from '../brakes/runs/quasi.ts';
import { circuitOf, type BrakeSpec } from '../brakes/spec.ts';
import { N, Pa, type M } from '../brakes/units.ts';
import { ColdBrakes } from '../brakes/wheel-brakes.ts';
import { G } from '../vehicle/constants.ts';
import { RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';

const HALVINGS = 40;
/** Steps of the foot in which the rear axle's crossing is looked for: a valve's knee may give more than one. */
const SCAN_STEPS = 200;

/** The least x in [0, most] at which something holds that holds from there on; null where it never does. */
function least(most: number, holds: (x: number) => boolean): number | null {
  if (!holds(most)) return null;
  let lo = 0;
  let hi = most;
  for (let i = 0; i < HALVINGS; i++) {
    const mid = (lo + hi) / 2;
    if (holds(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

export class ColdStatics {
  private readonly spec: BrakeSpec;
  private readonly car: BrakeCar;
  private readonly hydraulics: Hydraulics;
  private readonly brakes: ColdBrakes;
  private readonly radii: readonly [M, M];
  private readonly weight: number;
  private readonly torque = new Float64Array(WHEELS);
  private readonly turning = new Float64Array(WHEELS).fill(1);
  /** Force at the road of each wheel at the last foot, N, and the lines then. */
  readonly forceN = new Float64Array(WHEELS);
  readonly state: HydraulicState = newHydraulicState();

  constructor(spec: BrakeSpec, car: BrakeCar, radii: { readonly front: M; readonly rear: M }) {
    this.spec = spec;
    this.car = car;
    this.hydraulics = new Hydraulics(spec);
    this.brakes = new ColdBrakes(spec);
    this.radii = [radii.front, radii.rear];
    this.weight = car.massKg * G;
  }

  /** The deceleration a foot asks for with every wheel turning, g. Leaves the forces and the pressures of it. */
  press(foot: N, faults?: Readonly<HydraulicFaults>): number {
    this.hydraulics.solve(foot, this.state, faults);
    this.brakes.torques(this.state.pressure, this.turning, this.torque);
    let sum = 0;
    for (let w = 0; w < WHEELS; w++) sum += this.forceN[w] = this.torque[w]! / this.radii[w < RL ? 0 : 1];
    return sum / this.weight;
  }

  /** How much more of its load the rear axle uses than the front at the foot pressed last: above 0 it locks first. */
  private rearExcess(z: number): number {
    const { front, rear } = axleLoads(this.car, z);
    return (this.forceN[RL]! + this.forceN[RL + 1]!) * front - (this.forceN[0]! + this.forceN[1]!) * rear;
  }

  /** All that the strongest leg gets out of cold brakes, g. */
  fullFootG(): number {
    return this.press(PEDAL_MAX);
  }

  /** The foot that asks for a deceleration, g; null for one that the strongest leg of `most` does not get. */
  footFor(z: number, most: N = PEDAL_MAX): N | null {
    const foot = least(most, (x) => this.press(N(x)) >= z);
    return foot === null ? null : N(foot);
  }

  /**
   * z_cr: the deceleration from which the rear axle would lock first, g, as the pedal goes down; 0 when it does from the
   * start, null when the front stays first as far as the leg and the car's own balance on its nose go.
   */
  criticalG(): number | null {
    const past = (foot: number): boolean => this.rearExcess(this.press(N(foot))) > 0;
    const lift = rearLiftG(this.car);
    let before = 0;
    for (let i = 1; i <= SCAN_STEPS; i++) {
      const foot = (i * PEDAL_MAX) / SCAN_STEPS;
      if (past(foot)) {
        // The pads touch at some first pressure, so the scan starts from the smallest foot and not from none.
        let lo = before;
        let hi = foot;
        for (let k = 0; k < HALVINGS; k++) {
          const mid = (lo + hi) / 2;
          if (past(mid)) hi = mid;
          else lo = mid;
        }
        const z = this.press(N(hi));
        return z < 1e-6 ? 0 : z;
      }
      if (this.press(N(foot)) >= lift) return null;
      before = foot;
    }
    return null;
  }

  /** Pressure in the rear lines ahead of their valve at a deceleration, Pa: a servo in the front line alone leaves it lower than the front's. Null past the leg. */
  rearPressureAt(z: number): Pa | null {
    const foot = this.footFor(z);
    if (foot === null) return null;
    this.press(foot);
    const ahead = (wheel: number): number => this.state.circuit[circuitOf(this.spec.circuits, wheel)]!;
    return Pa(Math.max(ahead(RL), ahead(RR)));
  }

  /** The most the tyres of a wheel hold at a deceleration, N. */
  private mostN(w: number, z: number, mu: number): number {
    const { front, rear } = axleLoads(this.car, z);
    return (mu * (w < RL ? front : rear)) / 2;
  }

  /** What the strongest leg gets out of the brakes on tyres of `mu`, g, with every wheel held at its own limit: under `mu` an axle's brakes are short of its tyres. */
  heldG(mu: number, faults?: Readonly<HydraulicFaults>): number {
    this.press(PEDAL_MAX, faults);
    const gives = (z: number): number => this.forceN.reduce((sum, f, w) => sum + Math.min(f, this.mostN(w, z, mu)), 0) / this.weight;
    return least(mu, (z) => gives(z) <= z) ?? mu;
  }

  /** The axle whose brakes use the least of its tyres under the strongest leg at a deceleration, g. */
  weakAxle(mu: number, z: number): 0 | 1 {
    this.press(PEDAL_MAX);
    const use = (w: number): number => this.forceN[w]! / Math.max(1, this.mostN(w, z, mu));
    return use(0) <= use(RL) ? 0 : 1;
  }

  /**
   * The hardest a leg slows the car, g, on tyres that hold `mu` of their load, with something wrong. An anti-lock holds
   * every wheel at its own limit; without one the driver stops short of the pedal at which the first wheel locks.
   */
  bestG(mu: number, faults?: Readonly<HydraulicFaults>): number {
    if (this.spec.abs) return this.heldG(mu, faults);
    const locks = (foot: number): boolean => {
      const z = this.press(N(foot), faults);
      return this.forceN.some((f, w) => f > this.mostN(w, z, mu));
    };
    return this.press(N(least(PEDAL_MAX, locks) ?? PEDAL_MAX), faults);
  }

  /** What is left without the booster, and with either circuit broken, g. */
  noBoosterG(mu: number): number {
    return this.bestG(mu, { ...noFaults(), boosterFailed: true });
  }

  brokenG(mu: number): readonly [number, number] {
    return [this.bestG(mu, { ...noFaults(), broken: [true, false] }), this.bestG(mu, { ...noFaults(), broken: [false, true] })];
  }

  /** The steepest slope, rise over way along the level, on which the parking brake alone holds the car either way up, whatever the tyres do. */
  parkingGrade(): number {
    const { parking, rear } = this.spec;
    const mu = COLD_MU[parking.kind === 'drum-in-disc' ? parking.shoes.lining : rear.kind === 'disc' ? rear.pad : rear.lining];
    const holds = Math.min(parkingTorque(parking, rear, mu, true), parkingTorque(parking, rear, mu, false));
    const sine = Math.min(MAX_SINE, (2 * holds) / this.radii[1] / this.weight);
    return sine / Math.sqrt(1 - sine * sine);
  }

  /** The same of the rear tyres when the parking brake holds them fast, the car's nose down the slope: μ·N of the rear axle. */
  parkingTyreGrade(mu: number): number {
    // sin θ = μ·((1 − f)·cos θ − h/L·sin θ)
    return (mu * (1 - this.car.frontShare)) / (1 + mu * transferPerG(this.car));
  }
}

/** Past some 63° no brake is asked about. */
const MAX_SINE = 0.9;
