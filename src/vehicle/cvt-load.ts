// A CVT car as a load on the crank (stage K14). Like VehicleLoad (vehicle-load.ts): LoadedCrank integrates the crank,
// and the car takes it through the damper spring alone, an outside angle of the drivetrain (CRANK_SLOT). In sport and
// steps the driver's pedal goes to the engine as it is; in eco the control asks for the throttle (control/cvt.ts). One
// step:
//   1. the crank angle moves on with the crank speed of this step;
//   2. the control sets the clutches, the belt's clamp, the variator's ratio rate and the brakes (control/cvt.ts);
//   3. VehicleStep steps the chassis, the tyres, the drivetrain and the wheels;
//   4. the torque the damper passed to the crank goes back with its slope (the solver has moved the ratio on).
// Everything comes in as plain data (CvtLoadSpec, cvt-car.ts), so the audio thread would derive nothing. No DOM and
// no text.

import { CvtControl, type CvtMode, type CvtSpec } from '../drivetrain/control/cvt.ts';
import type { DrivetrainCore } from '../drivetrain/core.ts';
import type { CrankInput, CrankLoad, EngineRequest, LoadCommand, LoadSnapshot, LoadTorque } from '../engine/load.ts';
import { RPM_PER_RAD_S } from '../shared/units.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { longitudinalOf, type Tyre } from './tyre.ts';
import { CRANK_SLOT } from './vehicle-load.ts';
import { VehicleStep } from './vehicle-step.ts';

export interface CvtLoadSpec {
  kind: 'cvt';
  /** The drivetrain with the crank outside it: its damper spring ends on CRANK_SLOT. */
  drivetrain: DrivetrainCore;
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec };
  tyres: Tyre[];
  wheelInertia: number[];
  /** The propshaft spring, whose torque reacts on the body; −1 without one. */
  propshaft: number;
  control: CvtSpec;
  /** Longest stable step, s. */
  maxStepS: number;
}

export type CvtCommand =
  | { kind: 'cvt'; action: 'pedal'; value: number }
  | { kind: 'cvt'; action: 'brake'; value: number }
  | { kind: 'cvt'; action: 'mode'; mode: CvtMode }
  /** D or N. */
  | { kind: 'cvt'; action: 'drive'; on: boolean }
  | { kind: 'cvt'; action: 'road'; gradeRad: number; surfaceMu: [number, number, number, number] };

export interface CvtReadings {
  kind: 'cvt';
  samples: number;
  seconds: number;
  /** At the end: road speed, m/s, distance, m, the pulley ratio, the overall ratio of the box and the engine's target, rpm. */
  speed: number;
  distance: number;
  ratio: number;
  overall: number;
  targetRpm: number;
  /** Mean torque the car took from the crank, N·m. */
  crankNm: number;
}

export interface CvtSnapshot {
  kind: 'cvt';
  values: Float64Array;
}

export class CvtLoad implements CrankLoad<CvtReadings> {
  readonly spec: CvtLoadSpec;
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis;
  readonly control: CvtControl;
  crankAngle = 0;
  crankSpeed = 0;
  private readonly damper: number;
  private readonly torque: LoadTorque = { torqueNm: 0, dTorque: 0 };
  private readonly engine: EngineRequest = {};
  private sum = { samples: 0, seconds: 0, crankNm: 0 };

  constructor(spec: CvtLoadSpec) {
    this.spec = spec;
    this.chassis = new LongitudinalChassis(spec.chassis.core);
    const tyres = spec.tyres.map(longitudinalOf);
    this.vehicle = new VehicleStep({ core: spec.drivetrain, chassis: this.chassis, tyres, wheelInertia: spec.wheelInertia, propshaft: spec.propshaft });
    this.damper = spec.drivetrain.springs.anchor.indexOf(CRANK_SLOT);
    if (this.damper < 0) throw new Error('cvt: the drivetrain has no spring on the crank slot (anchorCrank)');
    this.control = new CvtControl(spec.control);
    // A standing car: the variator rests in its lowest gear.
    this.vehicle.solver.ratio[spec.control.variator] = spec.control.ratioLow;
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
    s.anchorAngle[CRANK_SLOT] = this.crankAngle;
    s.anchorSpeed[CRANK_SLOT] = input.omega;
    this.control.pedal = input.pedal;
    this.control.run(s, veh.bus, input, dt);
    veh.step(dt);
    const S = s.core.springs;
    const t = this.torque;
    t.torqueNm = -s.springApplied[this.damper]!;
    t.dTorque = S.damping[this.damper]! + S.stiffness[this.damper]! * dt;
    this.sum.samples += 1;
    this.sum.seconds += dt;
    this.sum.crankNm += t.torqueNm;
    return t;
  }

  engineRequest(): EngineRequest | null {
    if (this.control.throttle === null) return null;
    this.engine.throttle = this.control.throttle;
    return this.engine;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'cvt') return;
    const c = this.control;
    switch (cmd.action) {
      case 'pedal':
        c.pedal = Math.min(1, Math.max(0, cmd.value));
        break;
      case 'brake':
        c.brake = Math.min(1, Math.max(0, cmd.value));
        break;
      case 'mode':
        c.mode = cmd.mode;
        break;
      case 'drive':
        c.drive = cmd.on;
        break;
      case 'road':
        this.chassis.gradeRad = cmd.gradeRad;
        this.chassis.surfaceMu.set(cmd.surfaceMu);
        break;
    }
  }

  engage(): void {}

  readings(): CvtReadings {
    const s = this.vehicle.solver;
    const sum = this.sum;
    const reading: CvtReadings = {
      kind: 'cvt',
      samples: sum.samples,
      seconds: sum.seconds,
      speed: this.chassis.v,
      distance: this.chassis.x,
      ratio: this.control.ratio(s),
      overall: this.control.overall(s),
      targetRpm: this.control.targetOmega * RPM_PER_RAD_S,
      crankNm: sum.crankNm / Math.max(1, sum.samples),
    };
    this.sum = { samples: 0, seconds: 0, crankNm: 0 };
    return reading;
  }

  private size(): number {
    return 2 + this.vehicle.snapshotSize() + this.control.snapshotSize();
  }

  snapshot(): CvtSnapshot {
    const values = new Float64Array(this.size());
    values[0] = this.crankAngle;
    values[1] = this.crankSpeed;
    this.vehicle.snapshot(values, 2);
    this.control.snapshot(values, 2 + this.vehicle.snapshotSize());
    return { kind: 'cvt', values };
  }

  restore(snap: LoadSnapshot): void {
    if (snap.kind !== 'cvt' || snap.values.length !== this.size()) return;
    const v = snap.values;
    this.crankAngle = v[0]!;
    this.crankSpeed = v[1]!;
    this.vehicle.restore(v, 2);
    this.control.restore(v, 2 + this.vehicle.snapshotSize());
  }
}
