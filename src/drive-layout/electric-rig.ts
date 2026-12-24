// The rig of a car with a motor on each axle (stage V8d): the electric drive of the core (electric.ts) on the longitudinal
// chassis, each wheel on its own ground, a grade, and a driver with one pedal. It is to the electric page what AwdRig is
// to the mechanical four-wheel drives: the page and the tests step it on the main thread.
//
// There is no engine to hold at a speed here, so the car really drives off: the driver gives the share of the motors'
// force the visitor asks for, eases off at CRUISE_MS and keeps to it. With the pedal up, whether the driver let go of it
// or the visitor asks for none of it, the motors brake the car through both axles and give the power back, no more than
// the battery is let to take; below a walking pace, where they can no longer brake, the friction brakes take over and
// then hold the car. On a grade they hold it until the motors pull more than the hill, as in AwdRig.
//
// The visitor's figures (ElectricSetup) go into copies of the drive's specs, never into the record's. No DOM, no text.

import { REGEN_FADE_SPEED, REGEN_G, MotorControl, type MotorAxle, type MotorControlSpec } from '../drivetrain/control/motors.ts';
import { mechanicalPower } from '../drivetrain/battery.ts';
import { memberIndex } from '../drivetrain/core.ts';
import { FRONT, REAR } from '../drivetrain/awd.ts';
import type { WheelGround } from '../drivetrain/diff-rig.ts';
import { electricVehicle, type ElectricDrive } from '../drivetrain/electric.ts';
import { DIFF_CASE, PINION, SIDE_LEFT, SIDE_RIGHT } from '../drivetrain/final-drive.ts';
import { type Metres, MetresPerS, type MetresPerS2, type NewtonMetres, type Radians, Seconds, type Watts } from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis } from '../vehicle/longitudinal.ts';
import { SURFACE_MU } from '../vehicle/surface.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { DrivelineAngles } from './driveline-frame.ts';
import type { DrivelineSetup } from './edit-driveline.ts';

/** The rig's step, s: that of the other rigs of the section. @source drivetrains/numerics */
export const ELECTRIC_STEP = Seconds(1 / 3000);
/** The driver holds this speed once the car is there, m/s: 100 km/h, so a car left running does not run away. */
export const CRUISE_MS = MetresPerS(100 / 3.6);
/** Speed over which the driver's foot comes off before CRUISE_MS, m/s. @source drivetrains/electric-scene */
export const EASE_MS = MetresPerS(2);
/** On a grade the brakes hold the car this long at the most, s, as in AwdRig. @source drivetrains/rig-drivers */
const HILL_HOLD_S = 3;
/** Holds a standing car on any grade of the section, N·m a wheel. @source drivetrains/rig-drivers */
const HOLD_NM = 4000;
/** Below this the car counts as standing, m/s. @source drivetrains/numerics */
const STAND_MS = 0.3;
/** The friction brakes' share of a stop where the motors' recovery fades, in g. @source drivetrains/motor-recovery */
const LAST_STOP_G = 0.15;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export class ElectricRig {
  readonly drive: ElectricDrive;
  veh!: VehicleStep;
  chassis!: LongitudinalChassis;
  control!: MotorControl;
  private setup: DrivelineSetup;
  private going = false;
  /** The pedal is down: the driver goes and is asked for some of it. */
  private down = false;
  private goneAt = 0;
  private holding = false;
  private readonly roads: [number, number, number, number] = [0, 0, 0, 0];
  private readonly input = { v: 0 as MetresPerS, ax: 0 as MetresPerS2, gradeRad: 0 as Radians };
  /** Members of each axle, front and rear: the rotor, the pinion, the case, the side gears; null on an axle without a motor. */
  readonly members: readonly [AxleMembers | null, AxleMembers | null];

  constructor(drive: ElectricDrive, setup: DrivelineSetup) {
    this.drive = drive;
    this.setup = setup;
    const { core } = drive;
    const axle = (spec: MotorControlSpec['front'], prefix: string): AxleMembers | null =>
      spec && { motor: spec.motor, pinion: memberIndex(core, prefix + PINION), diffCase: memberIndex(core, prefix + DIFF_CASE), sides: [memberIndex(core, prefix + SIDE_LEFT), memberIndex(core, prefix + SIDE_RIGHT)] };
    this.members = [axle(drive.control.front, FRONT), axle(drive.control.rear, REAR)];
    this.restart();
  }

  get isGoing(): boolean {
    return this.going;
  }

  /** The hill hold still keeps the car. */
  get isHeld(): boolean {
    return this.down && this.holding;
  }

  /** No wheel stands on anything. */
  get hangs(): boolean {
    return this.setup.grounds.every((g) => g === 'air');
  }

  ground(k: number): WheelGround {
    return this.setup.grounds[k]!;
  }

  /** The control's spec with the visitor's figures in it. */
  private specOf({ electric: e, frontShare, cgHeightM }: DrivelineSetup): MotorControlSpec {
    const { control } = this.drive;
    const axle = (spec: MotorControlSpec['front'], maxNm: NewtonMetres): MotorControlSpec['front'] => spec && { ...spec, limits: { ...spec.limits, maxNm } };
    return { ...control, front: axle(control.front, e!.frontNm), rear: axle(control.rear, e!.rearNm), layout: { ...control.layout, frontShare, cgHeightM }, lagS: e!.lagS };
  }

  /** The visitor's figures; the motion goes on, and the motors keep the torque they have. */
  apply(setup: DrivelineSetup): void {
    this.setup = setup;
    const was = this.control as MotorControl | undefined;
    const control = new MotorControl(this.specOf(setup));
    control.setMode(setup.electric!.mode);
    if (was) {
      for (const axle of ['front', 'rear'] as const) if (control[axle] && was[axle]) control[axle].nm = was[axle].nm;
      control.pedal = was.pedal;
      control.regen = was.regen;
    }
    this.control = control;
    const { chassis } = this;
    Object.assign(chassis.spec, { frontShare: setup.frontShare, cgHeightM: setup.cgHeightM });
    setup.grounds.forEach((g, k) => this.setGround(k, g));
    // With every wheel in the air nothing is left for the grade to act through: the car hangs still, as on a lift.
    if (this.hangs) chassis.v = 0 as MetresPerS;
    chassis.gradeRad = (this.hangs ? 0 : Math.atan(setup.grade)) as Radians;
    this.foot();
  }

  private setGround(k: number, ground: WheelGround): void {
    this.chassis.surfaceMu[k] = SURFACE_MU[ground === 'air' ? 'dry' : ground];
    this.chassis.lifted[k] = ground === 'air' ? 1 : 0;
  }

  /** From rest again, going if it went. */
  restart(): void {
    this.chassis = new LongitudinalChassis({ ...this.drive.body.chassis });
    this.veh = electricVehicle(this.drive, this.chassis);
    this.control = undefined as unknown as MotorControl;
    this.roads.fill(0);
    this.down = false;
    this.apply(this.setup);
  }

  go(on: boolean): void {
    if (on === this.going) return;
    this.going = on;
    this.foot();
  }

  /** The pedal goes down or comes up; put down on a hill with the car standing, the brakes hold it for a while yet. */
  private foot(): void {
    const down = this.going && this.setup.input > 0;
    if (down === this.down) return;
    this.down = down;
    this.goneAt = this.veh.time;
    this.holding = down && this.chassis.gradeRad > 0 && this.chassis.v < STAND_MS;
  }

  /** One step of the driver, the control and the car. */
  step(): void {
    const h = ELECTRIC_STEP;
    const { veh, chassis, control, input } = this;
    this.drivePedals();
    input.v = chassis.v;
    input.ax = chassis.ax;
    input.gradeRad = chassis.gradeRad;
    control.step(veh.solver, veh.bus, input, h);
    for (let k = 0; k < WHEELS; k++) this.roads[k]! += h * chassis.v;
    veh.step(h);
  }

  private drivePedals(): void {
    const { chassis, control, setup } = this;
    const { v } = chassis;
    const { brakeNm } = this.veh.bus;
    const recovery = this.recovery();
    const over = clamp01(v - CRUISE_MS);
    let brakeG = 0;
    if (this.down) {
      if (this.holding && (this.pulls() || this.veh.time - this.goneAt >= HILL_HOLD_S)) this.holding = false;
      control.pedal = setup.input * clamp01((CRUISE_MS - v) / EASE_MS);
      control.regen = over * recovery;
    } else {
      control.pedal = 0;
      control.regen = recovery;
      brakeG = LAST_STOP_G * clamp01(1 - v / REGEN_FADE_SPEED);
    }
    // Downhill past what the motors can hold, the friction brakes keep the speed; a car sliding back they let go no faster than a walk.
    brakeG += 0.5 * (clamp01((v - CRUISE_MS - 1) / 2) + clamp01((-v - 1) / 2));
    const still = this.holding || (!this.down && v < STAND_MS);
    const { roadLoad, radiusFront } = chassis.spec;
    brakeNm.fill(still ? HOLD_NM : (brakeG * roadLoad.massKg * G * radiusFront) / WHEELS);
  }

  /** How much of REGEN_G the motors are asked for with the pedal up: the visitor's deceleration, or what the battery's power leaves of it at this speed. */
  private recovery(): number {
    const { regenG, regenKw } = this.setup.electric!;
    const weightN = this.control.spec.layout.massKg * G;
    const mostN = -mechanicalPower((-1000 * regenKw) as Watts) / Math.max(this.chassis.v, REGEN_FADE_SPEED);
    return Math.min(regenG * weightN, mostN) / (REGEN_G * weightN);
  }

  /** The weight down the grade plus rolling, N. */
  private get climbN(): number {
    const { a, massKg } = this.chassis.spec.roadLoad;
    return a + massKg * G * Math.sin(this.chassis.gradeRad);
  }

  /** Whether the motors would push harder than the grade holds the car back: each wheel up to about what its tyre holds. */
  private pulls(): boolean {
    const b = this.veh.bus;
    let push = 0;
    for (let i = 0; i < WHEELS; i++) if (b.fz[i]! > 0) push += Math.min(b.driveNm[i]! / b.rEff[i]!, b.surfaceMu[i]! * b.fz[i]!);
    return push > this.climbN;
  }

  /** The angles of the axles and the wheels, for DrivelineModel. */
  angles(out: DrivelineAngles): void {
    const { solver: s, bus } = this.veh;
    this.members.forEach((m, a) => {
      if (!m) return;
      const o = out.axles[a]!;
      o.prop = s.memberAngle(m.motor);
      o.pinion = s.memberAngle(m.pinion);
      o.diffCase = s.memberAngle(m.diffCase);
      o.sides[0] = s.memberAngle(m.sides[0]);
      o.sides[1] = s.memberAngle(m.sides[1]);
    });
    for (let k = 0; k < WHEELS; k++) {
      out.wheels[k] = bus.angle[k]! as Radians;
      out.roads[k] = this.roads[k]! as Metres;
    }
  }

  /** The motor of an axle, front 0 and rear 1. */
  motor(axle: 0 | 1): MotorAxle | null {
    return axle === 0 ? this.control.front : this.control.rear;
  }
}

export interface AxleMembers {
  motor: number;
  pinion: number;
  diffCase: number;
  sides: [number, number];
}
