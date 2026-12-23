// A car with a planetary automatic as a load on the crank (stage K12b). Like VehicleLoad (vehicle-load.ts): LoadedCrank
// integrates the crank, and the car takes it through the converter's damper spring alone, an outside angle of the
// drivetrain (CRANK_SLOT). The shift control (control/automatic.ts) sets the elements, the lock-up and the brakes, and
// asks the engine for less torque in a shift's inertia phase, for the traction control and at the limited top speed
// (EngineRequest.maxNm). One step:
//   1. the crank angle moves on with the crank speed of this step;
//   2. the control sets the elements, the lock-up, the brakes and the engine's limit;
//   3. VehicleStep steps the chassis, the tyres, the drivetrain and the wheels;
//   4. the torque the damper passed to the crank goes back, with its slope c + k·dt.
// Its frame is a VehicleFrame with the automatic's own figures (`auto`), so Drive continues it like the manual car's.
// Everything comes in as plain data (AutomaticLoadSpec, automatic-car.ts), so the audio thread derives nothing. No DOM
// and no text.

import { AutomaticControl, type AutomaticSpec, type Selector } from '../drivetrain/control/automatic.ts';
import type { DrivetrainCore } from '../drivetrain/core.ts';
import type { CrankInput, CrankLoad, EngineRequest, LoadCommand, LoadSnapshot, LoadTorque } from '../engine/load.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { longitudinalOf, type Tyre } from './tyre.ts';
import type { AutoFrame, VehicleFrame } from './vehicle-frame.ts';
import { CRANK_SLOT } from './vehicle-load.ts';
import { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

const RPM = 30 / Math.PI;

export interface AutomaticLoadSpec {
  kind: 'automatic';
  /** The drivetrain with the crank outside it: its damper spring ends on CRANK_SLOT. */
  drivetrain: DrivetrainCore;
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec };
  tyres: Tyre[];
  wheelInertia: number[];
  /** The propshaft spring, whose torque reacts on the body; −1 without one. */
  propshaft: number;
  control: AutomaticSpec;
  /** Longest stable step, s. */
  maxStepS: number;
}

export type AutomaticCommand =
  | { kind: 'automatic'; action: 'select'; selector: Selector }
  /** M: one gear up (+1) or down (−1); from D it switches to M, as the paddles do. */
  | { kind: 'automatic'; action: 'tap'; direction: 1 | -1 }
  | { kind: 'automatic'; action: 'brake'; value: number }
  /** False lifts the limited top speed. */
  | { kind: 'automatic'; action: 'cap'; on: boolean }
  | { kind: 'automatic'; action: 'traction'; on: boolean }
  | { kind: 'automatic'; action: 'road'; gradeRad: number; surfaceMu: [number, number, number, number] };

export interface AutomaticReadings {
  kind: 'automatic';
  samples: number;
  seconds: number;
  /** Road speed, m/s, and distance, m, at the end. */
  speed: number;
  distance: number;
  selector: Selector;
  /** The gear that holds ('N' while none does or a shift runs) and the one the control goes to. */
  gear: string;
  target: string;
  phase: string;
  kickdown: boolean;
  /** Lock-up clamp share and its slip, rpm, at the end. */
  lockup: number;
  lockupSlipRpm: number;
  /** Mean torque the car took from the crank, N·m, and the mean drive torque on the driven hubs together, N·m. */
  crankNm: number;
  wheelNm: number;
}

export interface AutomaticSnapshot {
  kind: 'automatic';
  values: Float64Array;
}

/**
 * The snapshot's own values ahead of the vehicle's and the control's: the crank's angle and speed, the clock, and what
 * the control reads of the last step before the vehicle works it out anew, the converter's turbine torque and the
 * wheels' speed over the road.
 */
const HEAD = 4 + WHEELS;

export class AutomaticLoad implements CrankLoad<AutomaticReadings> {
  readonly spec: AutomaticLoadSpec;
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis;
  readonly control: AutomaticControl;
  crankAngle = 0;
  crankSpeed = 0;
  /** Seconds the car has been on the crank, by the simulation's own clock. */
  time = 0;
  private readonly damper: number;
  private readonly torque: LoadTorque = { torqueNm: 0, dTorque: 0 };
  private readonly request: EngineRequest = {};
  private sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };

  constructor(spec: AutomaticLoadSpec) {
    this.spec = spec;
    this.chassis = new LongitudinalChassis(spec.chassis.core);
    const tyres = spec.tyres.map(longitudinalOf);
    this.vehicle = new VehicleStep({ core: spec.drivetrain, chassis: this.chassis, tyres, wheelInertia: spec.wheelInertia, propshaft: spec.propshaft });
    this.damper = spec.drivetrain.springs.anchor.indexOf(CRANK_SLOT);
    if (this.damper < 0) throw new Error('automatic: the drivetrain has no spring on the crank slot (anchorCrank)');
    this.control = new AutomaticControl(spec.control);
  }

  active(): boolean {
    return true;
  }

  inertia(): number {
    return 0;
  }

  maxStepS(): number {
    return this.spec.maxStepS;
  }

  step(input: CrankInput, dt: number): LoadTorque {
    if (!(dt > 0)) return this.torque;
    const veh = this.vehicle;
    const s = veh.solver;
    this.crankAngle += dt * input.omega;
    this.crankSpeed = input.omega;
    this.time += dt;
    s.anchorAngle[CRANK_SLOT] = this.crankAngle;
    s.anchorSpeed[CRANK_SLOT] = input.omega;
    this.control.step(s, veh.bus, input, dt);
    veh.step(dt);
    const S = s.core.springs;
    const t = this.torque;
    t.torqueNm = -s.springApplied[this.damper]!;
    t.dTorque = S.damping[this.damper]! + S.stiffness[this.damper]! * dt;
    const sum = this.sum;
    sum.samples += 1;
    sum.seconds += dt;
    sum.crankNm += t.torqueNm;
    for (let i = 0; i < WHEELS; i++) sum.wheelNm += veh.bus.driveNm[i]!;
    return t;
  }

  /** The throttle for the driver's pedal, and the shift's cut, the traction control or the limiter while one holds the engine back. */
  engineRequest(): EngineRequest | null {
    const { throttle, maxNm } = this.control;
    if (throttle === null) return null;
    this.request.throttle = throttle;
    this.request.maxNm = maxNm;
    return this.request;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'automatic') return;
    const c = this.control;
    const s = this.vehicle.solver;
    switch (cmd.action) {
      case 'select':
        c.select(cmd.selector, s);
        break;
      case 'tap':
        c.tap(cmd.direction, s);
        break;
      case 'brake':
        c.brake = Math.min(1, Math.max(0, cmd.value));
        break;
      case 'cap':
        c.capOn = cmd.on;
        break;
      case 'traction':
        c.traction = cmd.on;
        break;
      case 'road':
        this.chassis.gradeRad = cmd.gradeRad;
        this.chassis.surfaceMu.set(cmd.surfaceMu);
        break;
    }
  }

  engage(): void {}

  readings(): AutomaticReadings {
    const c = this.control;
    const s = this.vehicle.solver;
    const sp = c.spec;
    const sum = this.sum;
    const n = Math.max(1, sum.samples);
    const reading: AutomaticReadings = {
      kind: 'automatic',
      samples: sum.samples,
      seconds: sum.seconds,
      speed: this.chassis.v,
      distance: this.chassis.x,
      selector: c.selector,
      gear: c.gearIn(s),
      target: c.gearName(c.target),
      phase: c.phase,
      kickdown: c.kickdown,
      lockup: s.command[sp.lockup]!,
      lockupSlipRpm: (s.memberSpeed(sp.pump) - s.memberSpeed(sp.turbine)) * RPM,
      crankNm: sum.crankNm / n,
      wheelNm: sum.wheelNm / n,
    };
    this.sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };
    return reading;
  }

  /** The dash's figures and the angles of the drivetrain and the wheels, new or into `into`. */
  frame(into?: VehicleFrame): VehicleFrame {
    const { vehicle, chassis, control: c } = this;
    const s = vehicle.solver;
    const bus = vehicle.bus;
    const sp = c.spec;
    const f: VehicleFrame =
      into && into.phi.length === s.phi.length && into.auto
        ? into
        : {
            kind: 'vehicle', speed: 0, distance: 0, accel: 0, time: 0, gear: 'N', selected: 'N', lever: 'N', shift: 'engaged',
            clutch: 0, clutchSlip: 0, brake: 0, clutchC: 0, clutchJ: 0, driveNm: 0, blip: 0, crunchHz: 0, crunches: 0,
            wheelAngle: new Float64Array(WHEELS), wheelOmega: new Float64Array(WHEELS), wheelRadius: new Float64Array(WHEELS),
            phi: new Float64Array(s.phi.length), phiDot: new Float64Array(s.phi.length),
            auto: { selector: 'N', phase: 'engaged', from: 'N', target: 'N', kickdown: false, turbineRpm: 0, cut: false, elements: new Float64Array(sp.elements.length) },
          };
    f.speed = chassis.v;
    f.distance = chassis.x;
    f.accel = chassis.ax;
    f.time = this.time;
    f.gear = c.gearIn(s);
    f.selected = c.gearName(c.target);
    f.lever = c.selector;
    f.shift = c.phase === 'engaged' ? 'engaged' : 'shifting';
    f.clutch = s.command[sp.lockup]!;
    f.clutchSlip = s.slip[sp.lockup]!;
    f.brake = c.brake;
    f.clutchC = s.temperature[sp.lockup]!;
    f.clutchJ = s.energy[sp.lockup]!;
    let drive = 0;
    for (let i = 0; i < WHEELS; i++) drive += bus.driveNm[i]!;
    f.driveNm = drive;
    f.blip = 0;
    // No synchroniser: the automatic's clutches never crunch.
    f.crunchHz = 0;
    f.crunches = 0;
    f.wheelAngle.set(bus.angle.subarray(0, WHEELS));
    f.wheelOmega.set(bus.omega.subarray(0, WHEELS));
    f.wheelRadius.set(bus.rEff.subarray(0, WHEELS));
    f.phi.set(s.phi);
    f.phiDot.set(s.phiDot);
    const a = f.auto as AutoFrame;
    a.selector = c.selector;
    a.phase = c.phase;
    a.from = c.gearName(c.phase === 'engaged' ? c.gear : c.from);
    a.target = c.gearName(c.target);
    a.kickdown = c.kickdown;
    a.turbineRpm = s.memberSpeed(sp.turbine) * RPM;
    a.cut = Number.isFinite(c.maxNm);
    for (let k = 0; k < sp.elements.length; k++) a.elements[k] = s.command[sp.elements[k]!]!;
    return f;
  }

  private size(): number {
    return HEAD + this.vehicle.snapshotSize() + this.control.snapshotSize();
  }

  snapshot(): AutomaticSnapshot {
    const values = new Float64Array(this.size());
    values[0] = this.crankAngle;
    values[1] = this.crankSpeed;
    values[2] = this.time;
    values[3] = this.vehicle.solver.converter.turbine;
    values.set(this.vehicle.bus.vx.subarray(0, WHEELS), 4);
    this.vehicle.snapshot(values, HEAD);
    this.control.snapshot(values, HEAD + this.vehicle.snapshotSize());
    return { kind: 'automatic', values };
  }

  /** Takes a snapshot of a load built from the same spec; one of another car (another size) is ignored. */
  restore(snap: LoadSnapshot): void {
    if (snap.kind !== 'automatic' || snap.values.length !== this.size()) return;
    const v = snap.values;
    this.crankAngle = v[0]!;
    this.crankSpeed = v[1]!;
    this.time = v[2]!;
    this.vehicle.solver.converter.turbine = v[3]!;
    this.vehicle.bus.vx.set(v.subarray(4, HEAD));
    this.vehicle.restore(v, HEAD);
    this.control.restore(v, HEAD + this.vehicle.snapshotSize());
  }
}
