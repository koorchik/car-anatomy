// What the steering scene (suspensions plan, stage 13) shows of a car's front axle, in numbers: both wheels at
// any steering-wheel angle, each front wheel's turning circle, the Ackermann curve beside the ideal one, the torque at
// the steering wheel over the lateral acceleration with and without assist (and how much of it the mechanical and the
// pneumatic trail carry), which way a split-μ stop pulls the steering, and a steered solid axle's bump steer over its
// heave. Everything goes through steering.ts and steering-forces.ts on the chassis' own linkage (evaluate-steering.ts'
// cache); no text, no DOM.
//
// Turning circles. A front wheel rolls without slip about the point where its own axis (the line square to its heading
// through its contact patch) meets the rear axle's line, the rear wheels being unsteered: at steer δ that point is
// L·cot δ to the side of the wheel and L/sin δ away. The two front wheels share a centre only with full Ackermann; with
// any other share each has its own, and the car turns about one between them, both front tyres scrubbing a little
// (turning-circle.ts).
//
// Split μ. The left wheels are on ice and every wheel brakes at its own limit, so the right side brakes harder and the
// car yaws to the right whatever the steering does. The brakes' moment about the steering axes (splitMuSteer) turns the
// road wheels to the right with positive scrub (where the car already goes) and to the left with negative scrub, against
// the yaw: the steering wheel pulls toward that side.

import { G, Metres, NewtonMetres, Newtons, Radians } from '../shared/units.ts';
import type { ChassisSpec } from './spec.ts';
import { evaluateSteering, ICE_MU, kinematicsOf, type Kinematics, type SteeringPerformance } from './evaluate-steering.ts';
import { ackermannInner, GEAR_EFFICIENCY, gearOutput, linkTravel, SteeredBeam, type CornerSteering, type SteerSample } from './steering.ts';
import { driverTorque, manualTorque, splitMuSteer, tyreAligning } from './steering-forces.ts';
import { chassisTyres } from './chassis-tyres.ts';
import { TYRE_MU } from '../vehicle/tyre-data.ts';

/** Reach of the steered axle's heave in the scene, m. @source suspension/design-limits */
export const RIG_HEAVE_M = 0.08;
/** Highest lateral acceleration of the torque chart, in g. */
export const TORQUE_MAX_G = 1;

/** A wheel's turn centre on the rear axle's line, plan view: x along the car from the front axle (negative: behind),
 *  y to the left from the car's centre line, and the radius of its contact patch's circle, m. */
export interface TurnCentre {
  x: number;
  y: number;
  r: number;
}

/**
 * The turn centres of the two front wheels at steer `left` and `right` (rad, positive to the left), the rear axle
 * `wheelbaseM` behind the front one, the wheels' contact patches `halfTrackM` either side of the centre line. A straight
 * wheel has its centre at infinity: x −L, y ±∞, r ∞.
 */
export function turnCentres(left: number, right: number, wheelbaseM: number, halfTrackM: number): { left: TurnCentre; right: TurnCentre } {
  const one = (steer: number, y0: number): TurnCentre => {
    const s = Math.sin(steer);
    if (Math.abs(s) < 1e-9) return { x: -wheelbaseM, y: Math.sign(steer || 1) * Infinity, r: Infinity };
    return { x: -wheelbaseM, y: y0 + wheelbaseM / Math.tan(steer), r: wheelbaseM / Math.abs(s) };
  };
  return { left: one(left, halfTrackM), right: one(right, -halfTrackM) };
}

/** Which way a split-μ stop (ice under the left wheels) pulls the steering wheel: +1 to the right (toward the grippy
 *  side, with the car's yaw), −1 to the left (against it), 0 not at all. */
export const splitMuPull = (kingpinNm: number): -1 | 0 | 1 => (Math.abs(kingpinNm) < 1e-9 ? 0 : kingpinNm > 0 ? 1 : -1);

/** The split-μ stop of a chassis with the brake force on the lever `leverM` (the scrub radius, or the kingpin offset at
 *  the hub with inboard brakes): the moment about the steering axes, N·m, and the force difference of the fronts, N. */
export function splitMuWith(spec: ChassisSpec, leverM: Metres): { kingpinNm: NewtonMetres; forceDifferenceN: Newtons } {
  const fz = Newtons((spec.body.massKg * G * spec.body.frontShare) / 2);
  return splitMuSteer({ fz, muLow: ICE_MU, muHigh: TYRE_MU[spec.tyre], leverM });
}

/** The torque at the steering wheel in a steady bend at one lateral acceleration. */
export interface BendTorque {
  /** Lateral acceleration, in g. */
  ayG: number;
  /** Moments about both steering axes from the side forces on the mechanical trail and from the tyres' aligning
   *  moment (the pneumatic trail), N·m. */
  mechanicalNm: number;
  pneumaticNm: number;
  /** At the steering wheel without assist and as the driver feels it, N·m. */
  manualNm: number;
  assistedNm: number;
}

/** The steering of one chassis for the scene. Throws where its front axle is not steered (evaluate-steering.ts).
 *  @source suspension/steering-mechanism */
export class SteeringRig {
  readonly spec: ChassisSpec;
  readonly perf: SteeringPerformance;
  readonly kin: Kinematics;
  /** The steered solid axle, or null on an independent axle (then `corner` is its steering). */
  readonly beam: SteeredBeam | null;
  readonly corner: CornerSteering | null;
  /** Steering-wheel angle at the lock of a left turn, rad. */
  readonly thetaLock: number;
  /** Contact patches either side of the centre line at design, m. */
  readonly halfTrackM: number;
  private readonly rest: Float64Array | null;

  constructor(spec: ChassisSpec) {
    const perf = evaluateSteering(spec);
    if (!perf) throw new Error('The chassis says nothing about its steering');
    this.spec = spec;
    this.perf = perf;
    this.kin = kinematicsOf(spec);
    const st = this.kin.steering;
    this.beam = st instanceof SteeredBeam ? st : null;
    this.corner = st instanceof SteeredBeam ? null : st;
    this.thetaLock = perf.turnsLockToLock * Math.PI;
    this.halfTrackM = this.kin.halfTrackM;
    this.rest = this.beam ? this.beam.axle.rest() : null;
  }

  /** The steering-wheel angle `theta` (rad, positive left) held within the locks. */
  clamp(theta: number): number {
    return Math.max(-this.thetaLock, Math.min(this.thetaLock, theta));
  }

  /** What the gear moves the linkage by at steering-wheel angle `theta`: the pitman angle (rad) on a solid axle, the
   *  rack's or the centre link's travel toward a left turn (m) otherwise. */
  input(theta: number): number {
    const gear = this.spec.steering!.gear;
    return this.beam ? gearOutput(gear, Radians(theta)) : linkTravel(gear, Radians(theta));
  }

  /** The rack travel of the left corner of an independent axle in its own frame (along +y), m: what the corner's 3D
   *  takes; the right corner takes its negative. 0 on a solid axle. */
  cornerRack(theta: number): number {
    return this.corner ? this.corner.sign * this.input(this.clamp(theta)) : 0;
  }

  /** Both wheels at steering-wheel angle `theta` (held within the locks), the axle at rest. */
  at(theta: number): SteerSample {
    const th = this.clamp(theta);
    return this.beam ? this.beam.at(Radians(this.input(th))) : this.corner!.at(this.input(th));
  }

  /** A steered solid axle at heave `heaveM` (both wheels up) with the steering wheel at `theta`: the axle's state for
   *  the 3D, and each knuckle's turn about its kingpin relative to the axle and each wheel's steer (rad, positive left).
   *  Null on an independent axle or where the axle or the drag link cannot get. */
  beamAt(theta: number, heaveM: number): { state: Float64Array; turn: [number, number]; steer: [number, number] } | null {
    const b = this.beam;
    if (!b) return null;
    const state = this.rest!.slice();
    try {
      if (heaveM !== 0) b.axle.solve(state, Metres(heaveM), Metres(heaveM));
    } catch {
      return null;
    }
    const right = b.knuckleTurn(state, Radians(this.input(this.clamp(theta))));
    if (!Number.isFinite(right)) return null;
    const left = b.leftTurn(right);
    return { state, turn: [left, right], steer: [b.wheel(0, left).steer, b.wheel(1, right).steer] };
  }

  /** The two wheels from straight ahead to the lock of a left turn: the outer (right) wheel's steer, the inner one's,
   *  and the inner one's that full Ackermann gives at that outer angle, rad. */
  ackermannCurve(n = 24): { outer: number[]; inner: number[]; ideal: number[] } {
    const outer: number[] = [];
    const inner: number[] = [];
    const ideal: number[] = [];
    const L = this.spec.body.wheelbaseM;
    for (let i = 1; i <= n; i++) {
      const s = this.at((this.thetaLock * i) / n);
      outer.push(s.right);
      inner.push(s.left);
      ideal.push(ackermannInner(s.right, L, this.kin.axisTrackM));
    }
    return { outer, inner, ideal };
  }

  /** The torque at the steering wheel in a steady bend of `ayG` (static loads, as evaluate-steering.ts); null past
   *  what the front tyres can hold. */
  bend(ayG: number): BendTorque | null {
    const spec = this.spec;
    const st = spec.steering!;
    const m = spec.body.massKg;
    const fz = Newtons((m * G * spec.body.frontShare) / 2);
    const [tyre] = chassisTyres({ spec, massKg: m });
    const fy = Newtons((m * ayG * G * spec.body.frontShare) / 2);
    const k = this.kin;
    const uz = 1 / Math.sqrt(1 + Math.tan(k.caster) ** 2 + Math.tan(k.kpi) ** 2);
    let mz = 0;
    if (fy > 0) {
      const a = tyreAligning(tyre, fz, fy);
      if (!Number.isFinite(a.mz)) return null;
      mz = a.mz;
    }
    const mechanicalNm = 2 * fy * k.trail * uz;
    const pneumaticNm = -2 * mz * uz;
    const manualNm = manualTorque(NewtonMetres(mechanicalNm + pneumaticNm), this.perf.ratioCentre, GEAR_EFFICIENCY[st.gear.kind]);
    return { ayG, mechanicalNm, pneumaticNm, manualNm, assistedNm: driverTorque(st.assist, manualNm) };
  }

  /** bend() from straight to TORQUE_MAX_G in `n` steps, as far as the tyres hold. */
  torqueCurve(n = 25): BendTorque[] {
    const out: BendTorque[] = [];
    for (let i = 0; i <= n; i++) {
      const b = this.bend((TORQUE_MAX_G * i) / n);
      if (!b) break;
      out.push(b);
    }
    return out;
  }

  /** A steered solid axle's steer of the wheels over its heave with the steering wheel held straight (the drag link's
   *  bump steer), rad; null on an independent axle. */
  heaveCurve(n = 17): { heave: number[]; steer: number[] } | null {
    if (!this.beam) return null;
    const heave: number[] = [];
    const steer: number[] = [];
    for (let i = 0; i < n; i++) {
      const h = -RIG_HEAVE_M + (2 * RIG_HEAVE_M * i) / (n - 1);
      try {
        const s = this.beam.heaveSteer(Metres(h));
        if (!Number.isFinite(s)) continue;
        heave.push(h);
        steer.push(s);
      } catch {
        // Past where the axle goes: the line stops there.
      }
    }
    return { heave, steer };
  }
}
