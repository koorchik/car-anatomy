// A CVT car as a load on the crank (stage K14; the skeleton is geared-load.ts). In sport and steps the driver's pedal goes
// to the engine as it is; in eco the control asks for the throttle. The control (control/cvt.ts) sets the clutches, the
// belt's clamp, the variator's ratio rate and the brakes; the solver moves the ratio on. The spec is built by cvt-car.ts.
// No DOM and no text.

import { CvtControl, type CvtMode, type CvtSpec } from '../drivetrain/control/cvt.ts';
import type { CrankInput, EngineRequest, LoadCommand } from '../engine/load.ts';
import type { State } from '../shared/state.ts';
import { type CrankRpm, RPM_PER_RAD_S, type Seconds } from '../shared/units.ts';
import { carCommand, carCrankEnd, pedalShare, straightCar, type CarCommand, type StraightCarSpec } from './car-on-crank.ts';
import { GearedLoad, type GearedReadings, type GearedSnapshot } from './geared-load.ts';
import type { LongitudinalChassis } from './longitudinal.ts';
import type { VehicleStep } from './vehicle-step.ts';

export interface CvtLoadSpec extends StraightCarSpec<'cvt'> {
  propshaft: number;
  control: CvtSpec;
}

export type CvtCommand =
  | CarCommand<'cvt'>
  | { kind: 'cvt'; action: 'pedal'; value: number }
  | { kind: 'cvt'; action: 'mode'; mode: CvtMode }
  /** D or N. */
  | { kind: 'cvt'; action: 'drive'; on: boolean };

export interface CvtReadings extends GearedReadings<'cvt'> {
  /** At the end: the pulley ratio, the overall ratio of the box and the engine's target, rpm. */
  ratio: number;
  overall: number;
  targetRpm: CrankRpm;
}

export type CvtSnapshot = GearedSnapshot<'cvt'>;

export class CvtLoad extends GearedLoad<CvtLoadSpec, CvtReadings> {
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis;
  readonly control: CvtControl;
  private readonly engine: EngineRequest = {};

  constructor(spec: CvtLoadSpec) {
    const { vehicle, chassis } = straightCar(spec);
    super(spec, carCrankEnd(vehicle, spec.kind));
    this.vehicle = vehicle;
    this.chassis = chassis;
    this.control = new CvtControl(spec.control);
    // A standing car: the variator rests in its lowest gear.
    vehicle.solver.ratio[spec.control.variator] = spec.control.ratioLow;
  }

  protected move(input: CrankInput, dt: Seconds): void {
    this.control.pedal = input.pedal;
    this.control.run(this.vehicle.solver, this.vehicle.bus, input, dt);
    this.vehicle.step(dt);
  }

  engineRequest(): EngineRequest | null {
    if (this.control.throttle === null) return null;
    this.engine.throttle = this.control.throttle;
    return this.engine;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'cvt') return;
    const c = this.control;
    if (cmd.action === 'pedal') c.pedal = pedalShare(cmd.value);
    else if (cmd.action === 'mode') c.mode = cmd.mode;
    else if (cmd.action === 'drive') c.drive = cmd.on;
    else carCommand(cmd, c, this.chassis);
  }

  readings(): CvtReadings {
    const c = this.control;
    const s = this.vehicle.solver;
    const { samples, seconds, crankNm } = this.mean();
    return {
      kind: 'cvt', samples, seconds, speed: this.chassis.v, distance: this.chassis.x,
      ratio: c.ratio(s), overall: c.overall(s), targetRpm: (c.targetOmega * RPM_PER_RAD_S) as CrankRpm, crankNm,
    };
  }

  override carry(state: State): void {
    super.carry(state);
    this.vehicle.carry(state);
    this.control.carry(state);
  }
}
