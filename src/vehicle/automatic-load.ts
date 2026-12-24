// A car with a planetary automatic as a load on the crank (stage K12b; the skeleton is geared-load.ts). The shift control
// (control/automatic.ts) sets the elements, the lock-up and the brakes, and asks the engine for less torque in a shift's
// inertia phase, for the traction control and at the limited top speed (EngineRequest.maxNm). Its frame is a VehicleFrame
// with the automatic's own figures (automatic-frame.ts), so Drive continues it like the manual car's. The spec is built by
// automatic-car.ts. No DOM and no text.

import { AutomaticControl, type AutomaticSpec, type Selector } from '../drivetrain/control/automatic.ts';
import type { CrankInput, EngineRequest, LoadCommand } from '../engine/load.ts';
import type { State } from '../shared/state.ts';
import { type CrankNm, type Rpm, RPM_PER_RAD_S, type Seconds, type WheelNm } from '../shared/units.ts';
import { automaticFrame } from './automatic-frame.ts';
import { carCommand, carCrankEnd, straightCar, type CarCommand, type StraightCarSpec } from './car-on-crank.ts';
import { GearedLoad, type GearedReadings, type GearedSnapshot } from './geared-load.ts';
import type { LongitudinalChassis } from './longitudinal.ts';
import type { VehicleFrame } from './vehicle-frame.ts';
import type { VehicleStep } from './vehicle-step.ts';

export interface AutomaticLoadSpec extends StraightCarSpec<'automatic'> {
  propshaft: number;
  control: AutomaticSpec;
}

export type AutomaticCommand =
  | CarCommand<'automatic'>
  | { kind: 'automatic'; action: 'select'; selector: Selector }
  /** M: one gear up (+1) or down (−1); from D it switches to M, as the paddles do. */
  | { kind: 'automatic'; action: 'tap'; direction: 1 | -1 }
  /** False lifts the limited top speed. */
  | { kind: 'automatic'; action: 'cap'; on: boolean }
  | { kind: 'automatic'; action: 'traction'; on: boolean };

export interface AutomaticReadings extends GearedReadings<'automatic'> {
  selector: Selector;
  /** The gear that holds ('N' while none does or a shift runs) and the one the control goes to. */
  gear: string;
  target: string;
  phase: string;
  kickdown: boolean;
  /** Lock-up clamp share and its slip, rpm, at the end. */
  lockup: number;
  lockupSlipRpm: Rpm;
  /** Mean drive torque on the driven hubs together, N·m. */
  wheelNm: WheelNm;
}

export type AutomaticSnapshot = GearedSnapshot<'automatic'>;

export class AutomaticLoad extends GearedLoad<AutomaticLoadSpec, AutomaticReadings> {
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis;
  readonly control: AutomaticControl;
  private readonly request: EngineRequest = {};

  constructor(spec: AutomaticLoadSpec) {
    const { vehicle, chassis } = straightCar(spec);
    super(spec, carCrankEnd(vehicle, spec.kind));
    this.vehicle = vehicle;
    this.chassis = chassis;
    this.control = new AutomaticControl(spec.control);
  }

  protected move(input: CrankInput, dt: Seconds): void {
    this.control.step(this.vehicle.solver, this.vehicle.bus, input, dt);
    this.vehicle.step(dt);
  }

  /** The throttle for the driver's pedal, and the shift's cut, the traction control or the limiter while one holds the engine back. */
  engineRequest(): EngineRequest | null {
    const { throttle, maxNm } = this.control;
    if (throttle === null) return null;
    this.request.throttle = throttle;
    this.request.maxNm = maxNm as CrankNm;
    return this.request;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'automatic') return;
    const c = this.control;
    const s = this.vehicle.solver;
    if (cmd.action === 'select') c.select(cmd.selector, s);
    else if (cmd.action === 'tap') c.tap(cmd.direction, s);
    else if (cmd.action === 'cap') c.capOn = cmd.on;
    else if (cmd.action === 'traction') c.traction = cmd.on;
    else carCommand(cmd, c, this.chassis);
  }

  readings(): AutomaticReadings {
    const c = this.control;
    const s = this.vehicle.solver;
    const { lockup, pump, turbine } = c.spec;
    return {
      kind: 'automatic',
      ...this.mean(),
      speed: this.chassis.v,
      distance: this.chassis.x,
      selector: c.selector,
      gear: c.gearIn(s),
      target: c.gearName(c.target),
      phase: c.phase,
      kickdown: c.kickdown,
      lockup: s.command[lockup]!,
      lockupSlipRpm: ((s.memberSpeed(pump) - s.memberSpeed(turbine)) * RPM_PER_RAD_S) as Rpm,
    };
  }

  override frame(into?: VehicleFrame): VehicleFrame {
    return automaticFrame(this, into);
  }

  override carry(state: State): void {
    super.carry(state);
    this.vehicle.carry(state);
    this.control.carry(state);
  }
}
