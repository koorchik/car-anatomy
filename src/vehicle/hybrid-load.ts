// A power-split hybrid as a load on the crank (stage K15a; the skeleton is geared-load.ts). Unlike the other cars, the load
// runs the engine: the control (control/ths.ts) asks for the throttle and for the ignition, so the engine starts when MG1
// has turned it up and stops when the control lets it go (EngineRequest.ignition). It sets MG1's and MG2's torques, the
// brakes and the engine's request for the next step. The spec is built by power-split-car.ts. No DOM and no text.

import { ThsControl, type ThsSpec } from '../drivetrain/control/ths.ts';
import type { CrankInput, EngineRequest, LoadCommand } from '../engine/load.ts';
import type { State } from '../shared/state.ts';
import { type CrankRpm, type Kilowatts, type NewtonMetres, type Rpm, RPM_PER_RAD_S, type Seconds, type WheelNm } from '../shared/units.ts';
import { carCommand, carCrankEnd, pedalShare, straightCar, type CarCommand, type StraightCarSpec } from './car-on-crank.ts';
import { GearedLoad, type GearedReadings, type GearedSnapshot } from './geared-load.ts';
import type { LongitudinalChassis } from './longitudinal.ts';
import type { VehicleStep } from './vehicle-step.ts';

export interface HybridLoadSpec extends StraightCarSpec<'hybrid'> {
  control: ThsSpec;
}

export type HybridCommand =
  | CarCommand<'hybrid'>
  /** The driver's accelerator, 0…1. */
  | { kind: 'hybrid'; action: 'pedal'; value: number }
  /** False lifts the limited top speed. */
  | { kind: 'hybrid'; action: 'cap'; on: boolean }
  /** Holds the engine at this speed, rpm, with this share of its full load; null lets the control choose again. */
  | { kind: 'hybrid'; action: 'hold'; rpm: CrankRpm | null; share?: number };

export interface HybridReadings extends GearedReadings<'hybrid'> {
  /** At the end: MG1's and MG2's speed, rpm, and torque, N·m; the battery's power, kW (positive out of it), and charge. */
  mg1Rpm: Rpm;
  mg1Nm: NewtonMetres;
  mg2Rpm: Rpm;
  mg2Nm: NewtonMetres;
  batteryKw: Kilowatts;
  soc: number;
  engineOn: boolean;
  mode: string;
  /** Mean drive torque on the driven hubs together, N·m. */
  wheelNm: WheelNm;
}

export type HybridSnapshot = GearedSnapshot<'hybrid'>;

export class HybridLoad extends GearedLoad<HybridLoadSpec, HybridReadings> {
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis;
  readonly control: ThsControl;
  private readonly engine: EngineRequest = { ignition: false, throttle: 0 };

  constructor(spec: HybridLoadSpec) {
    const { vehicle, chassis } = straightCar(spec);
    super(spec, carCrankEnd(vehicle, spec.kind));
    this.vehicle = vehicle;
    this.chassis = chassis;
    this.control = new ThsControl(spec.control);
  }

  protected move(input: CrankInput, dt: Seconds): void {
    this.control.step(this.vehicle.solver, this.vehicle.bus, input, this.chassis.v, dt);
    this.vehicle.step(dt);
  }

  /** The control runs the engine: its throttle, and the ignition, which starts and stops it without a starter. */
  engineRequest(): EngineRequest {
    this.engine.ignition = this.control.request.ignition;
    this.engine.throttle = this.control.request.throttle;
    return this.engine;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'hybrid') return;
    const c = this.control;
    if (cmd.action === 'pedal') c.pedal = pedalShare(cmd.value);
    else if (cmd.action === 'cap') c.capOn = cmd.on;
    else if (cmd.action === 'hold') {
      c.holdOmega = cmd.rpm === null ? Number.NaN : cmd.rpm / RPM_PER_RAD_S;
      if (cmd.share !== undefined) c.holdShare = pedalShare(cmd.share);
    } else carCommand(cmd, c, this.chassis);
  }

  readings(): HybridReadings {
    const c = this.control;
    return {
      kind: 'hybrid',
      ...this.mean(),
      speed: this.chassis.v,
      distance: this.chassis.x,
      mg1Rpm: (c.mg1Omega * RPM_PER_RAD_S) as Rpm,
      mg1Nm: c.mg1Nm,
      mg2Rpm: (c.mg2Omega * RPM_PER_RAD_S) as Rpm,
      mg2Nm: c.mg2Nm,
      batteryKw: (c.batteryW / 1000) as Kilowatts,
      soc: c.soc,
      engineOn: c.engineOn,
      mode: c.mode,
    };
  }

  override carry(state: State): void {
    super.carry(state);
    this.vehicle.carry(state);
    this.control.carry(state);
  }
}
