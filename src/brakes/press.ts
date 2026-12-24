// The whole way of a foot's force, for the scene 'Pedal' (docs/research/brakes.md §1): pushrod, booster, pressure,
// force on the pads, torque, force at the road, and what of it the car slows by. Nothing new is computed here: the
// pressures are hydraulics.ts, the torque is ColdBrakes, the loads are balance.ts. This puts them in one state, and
// answers the two questions a broken brake asks: what is left of the same foot, and how hard to press now.
//
// Two decelerations, both in g. `askedG` is what the brakes ask of the road, the force at all four wheels over the
// weight. `slowsG` is what the car does with it: no wheel gives more than its tyre holds under the load it has at that
// very deceleration, and none is locked, as FMVSS 135 wants its stops. ABS holds every wheel there; without it the driver
// has to, and the axle that locks first ends the stop long before the other one's tyres are used up (`hardest`).
//
// No DOM, no t(). solve allocates nothing: the frame calls it.

import { G } from '../vehicle/constants.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { frontLoadShare, type AxleEnd, type BrakeCar } from './balance.ts';
import { Hydraulics, newHydraulicState, noFaults, type HydraulicFaults, type HydraulicState } from './hydraulics.ts';
import type { BrakeSpec } from './spec.ts';
import { N, type M } from './units.ts';
import { ColdBrakes } from './wheel-brakes.ts';

/** The hardest a driver presses in the stops of FMVSS 135 (49 CFR 571.135, S7.5, S7.10, S7.11). */
export { PEDAL_MAX as TEST_PEDAL } from './pedal.ts';

/**
 * The standard gives the longest stop as S = 0.10·V + c·V², metres and km/h: the first term is the time before the
 * brakes bite, the second the braking itself. So c says the deceleration, g [derived]: 70 m from 100 km/h with the
 * brakes in order, 168 m with a circuit or the booster lost.
 * @source brakes/official-stops
 */
const decelBy = (c: number): number => 1 / (2 * 3.6 ** 2 * c * G);
/** @source brakes/official-stops */
export const FMVSS_135 = { soundG: decelBy(0.006), failedG: decelBy(0.0158) } as const;

const HEALTHY: Readonly<HydraulicFaults> = noFaults();
/** Past this no foot goes, N; the ways back look no further. @source brakes/numerics */
const HARDEST_FOOT = 3000;

export interface PedalState {
  /** The foot's own part: pushrod, master cylinder, circuits, the pressure at each wheel, the pedal's travel. */
  readonly line: HydraulicState;
  /** By the wheels' slots: the force on each of its pads or shoes, N, the torque, N·m, and what it asks of the road, N. */
  readonly padN: Float64Array;
  readonly torqueNm: Float64Array;
  readonly roadN: Float64Array;
  /** Of the car's weight: what the brakes ask, and what the tyres let it slow by. */
  askedG: number;
  slowsG: number;
}

export const newPedalState = (): PedalState => ({
  line: newHydraulicState(), padN: new Float64Array(WHEELS), torqueNm: new Float64Array(WHEELS), roadN: new Float64Array(WHEELS), askedG: 0, slowsG: 0,
});

/** The hardest stop within a foot: how much, with which foot, and the axle whose wheels a harder foot would lock; null where the foot or ABS is the limit. */
export interface HardestStop {
  g: number;
  footN: N;
  locks: AxleEnd | null;
}

export interface PedalCar extends BrakeCar {
  radii: { readonly front: M; readonly rear: M };
  /** What its tyres hold on the road under them: TyreGrip's μ. */
  mu: number;
}

export class PedalChain {
  readonly hydraulics: Hydraulics;
  readonly brakes: ColdBrakes;
  private readonly car: PedalCar;
  private readonly weight: number;
  private readonly abs: boolean;
  private readonly forwards = new Float64Array(WHEELS).fill(1);
  private readonly scratch = newPedalState();
  private readonly unit = new Float64Array(WHEELS);
  /** torquePerPadN of each wheel. */
  private readonly arms: readonly number[];
  private readonly torques = new Float64Array(WHEELS);

  constructor(spec: BrakeSpec, car: PedalCar) {
    this.hydraulics = new Hydraulics(spec);
    this.brakes = new ColdBrakes(spec);
    this.car = car;
    this.weight = car.massKg * G;
    this.abs = spec.abs;
    this.arms = this.brakes.wheels.map((brake, w) => {
      this.unit.fill(1 / brake.area);
      this.brakes.torques(this.unit, this.forwards, this.torques);
      return this.torques[w]!;
    });
  }

  solve(foot: N, faults: Readonly<HydraulicFaults>, out: PedalState): PedalState {
    const { wheels } = this.brakes;
    const { radii } = this.car;
    this.hydraulics.solve(foot, out.line, faults);
    this.brakes.torques(out.line.pressure, this.forwards, out.torqueNm);
    let sum = 0;
    for (let w = 0; w < WHEELS; w++) {
      out.padN[w] = out.line.pressure[w]! * wheels[w]!.area;
      out.roadN[w] = out.torqueNm[w]! / (w < RL ? radii.front : radii.rear);
      sum += out.roadN[w]!;
    }
    out.askedG = sum / this.weight;
    out.slowsG = this.slowing(out.roadN, out.askedG);
    return out;
  }

  /** The deceleration at which the tyres' forces and the car agree. More slowing never frees more force than it takes, so halving finds it. @source brakes/numerics */
  private slowing(roadN: Float64Array, asked: number): number {
    let hi = Math.min(asked, this.car.mu);
    if (this.given(roadN, hi) >= hi) return hi;
    let lo = 0;
    for (let n = 0; n < 24; n++) {
      const z = (lo + hi) / 2;
      if (this.given(roadN, z) >= z) lo = z;
      else hi = z;
    }
    return lo;
  }

  /** What the wheels give under the loads of a deceleration, over the weight. */
  private given(roadN: Float64Array, z: number): number {
    const front = frontLoadShare(this.car, z);
    let sum = 0;
    // Half of the axle's load on each wheel: the road is level and the car goes straight.
    for (let w = 0; w < WHEELS; w++) sum += Math.min(roadN[w]! / this.weight, (this.car.mu * (w < RL ? front : 1 - front)) / 2);
    return sum;
  }

  /** The hardest the car stops with no wheel locked and the foot no harder than `max`. */
  hardest(max: N, faults: Readonly<HydraulicFaults> = HEALTHY): HardestStop {
    const { scratch } = this;
    if (this.abs || this.locking(this.solve(max, faults, scratch)) === null) return { g: this.solve(max, faults, scratch).slowsG, footN: max, locks: null };
    let lo = 0;
    let hi: number = max;
    for (let n = 0; n < 40; n++) {
      const foot = (lo + hi) / 2;
      if (this.locking(this.solve(foot as N, faults, scratch)) === null) lo = foot;
      else hi = foot;
    }
    const locks = this.locking(this.solve(hi as N, faults, scratch));
    return { g: this.solve(lo as N, faults, scratch).askedG, footN: lo as N, locks };
  }

  /**
   * The axle with a wheel asked for more than its tyre holds while the car slows by all its brakes ask, the further past of
   * the two; null while every wheel turns. It weighs each wheel, not `slowsG` against `askedG`: rounding alone parts those.
   */
  private locking({ roadN, askedG }: PedalState): AxleEnd | null {
    const load = frontLoadShare(this.car, askedG);
    const holds = (this.car.mu * this.weight) / 2;
    const front = Math.max(roadN[FL]!, roadN[FR]!) / (holds * load);
    const rear = Math.max(roadN[RL]!, roadN[RR]!) / (holds * (1 - load));
    if (!(front > 1 || rear > 1)) return null;
    return front > rear ? 'front' : 'rear';
  }

  /** Torque of a wheel's brake over the force on each of its pads or shoes: 2·μ·r of a disc. */
  torquePerPadN(wheel: number): M {
    return this.arms[wheel]! as M;
  }

  /** The foot at which the brakes ask for a deceleration, whatever the tyres make of it; Infinity where no foot does. */
  footAsking(g: number, faults: Readonly<HydraulicFaults> = HEALTHY): N {
    const at = (foot: number): boolean => this.solve(foot as N, faults, this.scratch).askedG >= g;
    if (!at(HARDEST_FOOT)) return Infinity as N;
    let lo = 0;
    let hi = HARDEST_FOOT;
    for (let n = 0; n < 40; n++) {
      const foot = (lo + hi) / 2;
      if (at(foot)) hi = foot;
      else lo = foot;
    }
    return hi as N;
  }
}
