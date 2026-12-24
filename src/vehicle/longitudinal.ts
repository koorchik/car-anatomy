// The car moving along the road only: the chassis of the gearbox pages (gearbox plan, the longitudinal chassis), on the same
// ChassisPort as the suspension's ChassisSim. The body is a point mass on a grade with the site's one road load
// (roadLoadCoeffs, the lap's coefficients); the loads follow the pitch balance with weight transfer,
//   F_z,rear = m·g·(a·cos θ + h·sin θ)/L + m·a_x·h/L,  a = L·(1 − frontShare),
// with a_x of the step before, split equally left and right. Every wheel may stand on its own surface. The wheels'
// spin is not here: wheel.ts integrates it for every chassis. No DOM: the worklet runs it.

import type { State } from '../shared/state.ts';
import { G, type Metres, type MetresPerS, type MetresPerS2, Newtons, type Radians, type Seconds } from '../shared/units.ts';
import { cgHeightM, tyreRadiiM, type CarBody } from './car.ts';
import type { ChassisPort } from './chassis-port.ts';
import { roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from './road-load.ts';
import { FL, FR, RL, RR, WHEELS, type WheelBus } from './wheel-bus.ts';

export interface LongitudinalSpec {
  /** The road load; its massKg (the driving mass) is the body's mass. */
  roadLoad: RoadLoadCoeffs;
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
  /** Rolling radius of the front and the rear tyres, m. */
  radiusFront: Metres;
  radiusRear: Metres;
}

/** A car record's longitudinal chassis: its road load, mass layout and tyre radii, nothing stored twice. */
export const longitudinalSpec = (car: CarBody): LongitudinalSpec => {
  const r = tyreRadiiM(car);
  return {
    roadLoad: roadLoadCoeffs(car),
    frontShare: car.body.frontShare,
    cgHeightM: cgHeightM(car),
    wheelbaseM: car.body.wheelbaseM,
    radiusFront: r.front,
    radiusRear: r.rear,
  };
};

/** @source vehicle/pitch-loads */
export class LongitudinalChassis implements ChassisPort {
  readonly spec: LongitudinalSpec;
  /** Speed along the road, m/s, and distance, m. */
  v = 0 as MetresPerS;
  x = 0 as Metres;
  /** Acceleration of the last step, m/s²: the weight transfer of the next. */
  ax = 0 as MetresPerS2;
  /** Grade, rad, uphill positive for a car going forward. */
  gradeRad = 0 as Radians;
  /** Each wheel's surface as a share of dry friction (surface.ts). */
  readonly surfaceMu = Float64Array.of(1, 1, 1, 1);
  /** A wheel off the ground carries nothing; a one-dimensional body does not hand its share to the others. */
  readonly lifted = new Uint8Array(WHEELS);

  constructor(spec: LongitudinalSpec) {
    this.spec = spec;
  }

  /** Rear axle load, N, at acceleration ax and the present grade. */
  rearLoad(ax = this.ax): Newtons {
    const { roadLoad, frontShare, cgHeightM: h, wheelbaseM: L } = this.spec;
    const m = roadLoad.massKg;
    const a = L * (1 - frontShare);
    return Newtons((m * G * (a * Math.cos(this.gradeRad) + h * Math.sin(this.gradeRad))) / L + (m * ax * h) / L);
  }

  /** Front and rear axle loads, N, at the present acceleration and grade. */
  axleLoads(ax = this.ax): { front: Newtons; rear: Newtons } {
    const rear = this.rearLoad(ax);
    return { front: Newtons(this.spec.roadLoad.massKg * G * Math.cos(this.gradeRad) - rear), rear };
  }

  /** Allocates nothing: the audio thread steps it. */
  preStep(bus: WheelBus): void {
    const rear = this.rearLoad();
    const front = this.spec.roadLoad.massKg * G * Math.cos(this.gradeRad) - rear;
    for (let i = 0; i < WHEELS; i++) {
      const load = i === FL || i === FR ? front / 2 : rear / 2;
      bus.fz[i] = this.lifted[i] ? 0 : Math.max(0, load);
      bus.vx[i] = this.v;
      bus.vy[i] = 0;
      bus.camber[i] = 0;
      bus.rEff[i] = i === FL || i === FR ? this.spec.radiusFront : this.spec.radiusRear;
      bus.surfaceMu[i] = this.surfaceMu[i]!;
    }
  }

  /**
   * m·v̇ = Σfx − m·g·sin θ − road load. The road load opposes the motion and cannot reverse it within a step: a car
   * whose net push is below the rolling part stays put, as on a real road.
   */
  postStep(bus: WheelBus, dt: Seconds): void {
    const rl = this.spec.roadLoad;
    const m = rl.massKg;
    const push = bus.fx[FL]! + bus.fx[FR]! + bus.fx[RL]! + bus.fx[RR]! - m * G * Math.sin(this.gradeRad);
    const trial = this.v + (dt * push) / m;
    const resist = (dt * roadLoadN(rl, this.v, 0 as Radians)) / m;
    const v = trial > resist ? trial - resist : trial < -resist ? trial + resist : 0;
    this.ax = ((v - this.v) / dt) as MetresPerS2;
    this.x = (this.x + dt * v) as Metres;
    this.v = v as MetresPerS;
  }

  /**
   * The body's motion and the road under it: the grade, each wheel's surface and the wheels off the ground. A road set
   * by a command is state too, since the car's commands are not replayed when the other thread takes over.
   */
  carry(state: State): void {
    this.v = state.num(this.v);
    this.x = state.num(this.x);
    this.ax = state.num(this.ax);
    this.gradeRad = state.num(this.gradeRad);
    state.array(this.surfaceMu);
    state.array(this.lifted);
  }
}

