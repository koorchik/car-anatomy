// One step of the whole car as a load on the crank, in the order of the whole-car plan (the chain of force):
//   1. the chassis writes loads, wheel-centre speeds, radii and surfaces from the state at the start of the step;
//   2. the tyres turn the wheels' spin at the start of the step into forces, with the slope for the wheel step;
//   3. the drivetrain steps against the wheels' angles and speeds at the start of the step and writes the halfshaft
//      torques it used (driveNm) and the propshaft torque (propNm);
//   4. wheel.ts integrates every wheel, linear-implicit in the tyre force;
//   5. the chassis moves the body.
// The drivetrain and the wheels see each other only through the WheelBus, so a ChassisSim can replace the
// longitudinal chassis without a change here; a chassis that turns the car (FreeCar, stage C6a) runs the combined tyre
// pass itself (ChassisPort.tyrePass). Anchor slots past the wheels (the crank of VehicleLoad) are the caller's
// to write. No DOM: the worklet runs it inside VehicleLoad (vehicle-load.ts).

import type { DrivetrainCore } from '../drivetrain/core.ts';
import { DrivetrainSolver } from '../drivetrain/solver.ts';
import { Metres, Newtons, NewtonSecondsPerMetre, type MetresPerS, type NewtonMetres, type Seconds, type WheelRadPerS } from '../shared/units.ts';
import { CarHeat, type CarHeatSpec } from '../tyres/car-heat.ts';
import type { ChassisPort } from './chassis-port.ts';
import type { LongitudinalTyre, TyreLongForce, TyreLongState } from './tyre.ts';
import { stepWheels } from './wheel.ts';
import { newWheelBus, WHEELS, type WheelBus } from './wheel-bus.ts';

export interface VehicleStepSpec {
  core: DrivetrainCore;
  chassis: ChassisPort;
  /** The tyre of each wheel, FL, FR, RL, RR (one object may serve several: it keeps no state of its own). */
  tyres: readonly LongitudinalTyre[];
  /** Each wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: ArrayLike<number>;
  /** The propshaft spring, whose torque reacts on the body; −1 without one. */
  propshaft: number;
  /** The wheels' bus, when the chassis already holds one (FreeCar); a new one otherwise. */
  bus?: WheelBus;
  /** The tyres' temperature and wear (src/tyres/car-heat.ts), for a chassis whose tyres this step runs; one with a tyre
   *  pass of its own (FreeCar) keeps their heat itself. */
  heat?: CarHeatSpec;
}

/** @source vehicle/step-order */
export class VehicleStep {
  readonly bus: WheelBus;
  readonly solver: DrivetrainSolver;
  readonly chassis: ChassisPort;
  readonly tyres: readonly LongitudinalTyre[];
  readonly tyreStates: TyreLongState[];
  readonly wheelInertia: Float64Array;
  readonly propshaft: number;
  /** Springs that end on a wheel, with their slots. */
  private readonly hubs: Array<[number, number]>;
  private readonly force: TyreLongForce = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
  readonly heat: CarHeat | null;
  time = 0;

  constructor(spec: VehicleStepSpec) {
    if (spec.tyres.length !== WHEELS) throw new Error(`vehicle: ${spec.tyres.length} tyres for ${WHEELS} wheels`);
    this.solver = new DrivetrainSolver(spec.core);
    this.chassis = spec.chassis;
    this.tyres = spec.tyres;
    this.tyreStates = Array.from({ length: WHEELS }, () => ({ u: Metres(0) }));
    this.wheelInertia = Float64Array.from(spec.wheelInertia);
    this.propshaft = spec.propshaft;
    this.bus = spec.bus ?? newWheelBus();
    if (spec.heat && spec.chassis.tyrePass) throw new Error('vehicle: a chassis that runs its tyres keeps their heat itself');
    this.heat = spec.heat ? new CarHeat(spec.heat) : null;
    const S = spec.core.springs;
    this.hubs = [];
    for (let j = 0; j < S.ids.length; j++) if (S.anchor[j]! >= 0 && S.anchor[j]! < WHEELS) this.hubs.push([j, S.anchor[j]!]);
  }

  step(dt: number): void {
    const { bus, solver } = this;
    this.chassis.preStep(bus);
    this.heat?.onRoad(bus);
    if (this.chassis.tyrePass) this.chassis.tyrePass(bus, dt);
    else for (let i = 0; i < WHEELS; i++) {
      this.tyres[i]!.step(this.tyreStates[i]!, bus.omega[i]! as WheelRadPerS, bus.rEff[i]! as Metres, bus.vx[i]! as MetresPerS, bus.fz[i]! as Newtons, bus.surfaceMu[i]!, dt as Seconds, this.force);
      bus.fx[i] = this.force.fx;
      bus.dFxdOmega[i] = this.force.dFxdOmega;
    }
    for (let k = 0; k < Math.min(WHEELS, solver.anchorAngle.length); k++) {
      solver.anchorAngle[k] = bus.angle[k]!;
      solver.anchorSpeed[k] = bus.omega[k]!;
    }
    solver.step(dt);
    bus.driveNm.fill(0);
    for (const [j, slot] of this.hubs) bus.driveNm[slot]! += solver.springApplied[j]!;
    bus.propNm = (this.propshaft >= 0 ? solver.springApplied[this.propshaft]! : 0) as NewtonMetres;
    stepWheels(bus, this.wheelInertia, dt as Seconds);
    this.chassis.postStep(bus, dt);
    this.heat?.after(bus, dt);
    this.time += dt;
  }

  /** Numbers in a snapshot: the drivetrain, each wheel's (see snapshot), the chassis, the time, the tyres' heat. */
  snapshotSize(): number {
    return this.solver.snapshotSize() + 5 * WHEELS + this.chassis.snapshotSize() + 1 + (this.heat?.snapshotSize() ?? 0);
  }

  /**
   * Flat state for the hand-over between threads: the wheels' spin and angle and the tyres' deflection, and off the bus
   * what a control or a driver in the load reads of the last step before this one writes it anew, the wheels' speed over
   * the road and their rolling radius. Everything else on the bus is rebuilt on every step first.
   */
  snapshot(out: Float64Array, offset: number): void {
    let o = offset;
    this.solver.snapshot(out, o);
    o += this.solver.snapshotSize();
    for (let i = 0; i < WHEELS; i++) {
      out[o++] = this.bus.omega[i]!;
      out[o++] = this.bus.angle[i]!;
      out[o++] = this.tyreStates[i]!.u;
      out[o++] = this.bus.vx[i]!;
      out[o++] = this.bus.rEff[i]!;
    }
    this.chassis.snapshot(out, o);
    o += this.chassis.snapshotSize();
    out[o] = this.time;
    this.heat?.snapshot(out, o + 1);
  }

  restore(from: Float64Array, offset: number): void {
    let o = offset;
    this.solver.restore(from, o);
    o += this.solver.snapshotSize();
    for (let i = 0; i < WHEELS; i++) {
      this.bus.omega[i] = from[o++]!;
      this.bus.angle[i] = from[o++]!;
      this.tyreStates[i]!.u = from[o++]! as Metres;
      this.bus.vx[i] = from[o++]!;
      this.bus.rEff[i] = from[o++]!;
    }
    this.chassis.restore(from, o);
    o += this.chassis.snapshotSize();
    this.time = from[o]!;
    this.heat?.restore(from, o + 1);
  }
}
