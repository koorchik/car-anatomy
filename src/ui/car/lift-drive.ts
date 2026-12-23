// A car of the overview on the lift, with its engine on the shared Drive: the part «On the lift» (lift-mode.ts) and the
// route «How a car works» (src/ui/how/) share. It puts the car on the crank as a VehicleLoad with the lift's chassis,
// passes the driver's commands on, silences the sound without stopping the wheels, poses the car by the angles the
// Drive reports, and gives the Drive back. What the visitor holds in the hand, a dash or a card, is the page's own.

import type { Drive, DriveSnapshot } from '../../audio/drive.ts';
import { buildAnyDrive } from '../../data/car-drive.ts';
import type { AwdDrive } from '../../drivetrain/awd.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { DrivePose } from '../../drivetrain/drive-pose.ts';
import { liftLoadSpec, liftSpec } from '../../drivetrain/lift-load.ts';
import type { TablePose } from '../../drivetrain/table-drive.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import type { AudioHost } from '../../shell/section.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import type { CrankDegrees, Rpm, Seconds } from '../../shared/units.ts';
import type { VehicleCommand, VehicleLoadSpec } from '../../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';

/** How hard the engine shakes in its mounts in the car, of the engine page's [estimate]. */
const ENGINE_SHAKE = 0.3;

/** What the picture turns: the crank in degrees, the wheels and the gearbox's members in radians. */
export interface TurnedAngles {
  theta: number;
  wheels: Float64Array;
  angles: number[];
}

/**
 * How far the crank has turned in a frame of `dt`: the Drive reports its angle wrapped to a cycle, and a picture slowed
 * down by a share of the bare difference would swing back at every wrap and never get round. Of the turns that fit the
 * two angles it is the one nearest to what the revs make in that time.
 */
export function crankTurn(from: CrankDegrees, to: CrankDegrees, rpm: Rpm, dt: Seconds, cycle: CrankDegrees): CrankDegrees {
  const expected = rpm * 6 * dt;
  const off = to - from - expected;
  return (expected + off - Math.round(off / cycle) * cycle) as CrankDegrees;
}

const turnedAngles = (): TurnedAngles => ({ theta: 0, wheels: new Float64Array(4), angles: [] });

export class LiftDrive {
  readonly model: CarAssembly;
  readonly cd: CarDrive | AwdDrive;
  readonly spec: VehicleLoadSpec;
  /** The left and right wheels a page reads and brakes: the driven ones, the rear ones with both axles driven. */
  readonly driven: [number, number];
  readonly drive: Drive;
  private readonly pose: DrivePose;
  private pausedForMute = false;
  /** The volume and the mute the page before left on the Drive: they go back with it. */
  private readonly before: { volume: number; muted: boolean };
  /** The angles last reported and the angles shown, which move on by a factor of their change. */
  private readonly raw = turnedAngles();
  private readonly view: TurnedAngles;
  private readonly shownPose: TablePose = { angles: [], sleeves: {}, meshPower: [] };
  private fresh = true;

  /**
   * Puts the car of `model` on the crank, in neutral with the engine off. `shown`: the angles the page's picture
   * stands at, which then turn on from there and stay the page's to read; left out, the picture takes the load's own.
   */
  constructor(audio: AudioHost, model: CarAssembly, shown?: TurnedAngles) {
    this.model = model;
    this.cd = buildAnyDrive(model.car.id);
    this.spec = liftLoadSpec(this.cd);
    this.driven = liftSpec(this.cd).driven;
    this.pose = new DrivePose(model.gearboxModel.box, this.spec.drivetrain, this.cd.box);
    this.view = shown ?? turnedAngles();
    audio.resume();
    const drive = (this.drive = audio.drive(model.engine));
    this.before = drive.sound;
    drive.setEngine(model.engine);
    drive.setTorqueMap(this.cd.map);
    drive.setLoad(this.spec);
  }

  command(command: VehicleCommand): void {
    this.drive.loadCommand(command);
  }

  /** The volume and the mute; muted, the audio thread stops and the main-thread copy steps the car on. */
  sound(volume: number, muted: boolean): void {
    this.drive.setVolume(volume, muted);
    if (muted === this.pausedForMute) return;
    this.pausedForMute = muted;
    this.drive.pause(muted);
  }

  /** «Readable» time as a share of the real speed at these revs: every angle turns by it. */
  readable(rpm: number): number {
    const { idleRpm, redlineRpm } = this.model.engine.spec;
    return rpm > 1 ? readableDegreesPerSecond(rpm, idleRpm, redlineRpm) / (6 * rpm) : 1;
  }

  /** Gives the Drive back as it came, with the car off it: a heard engine runs down, a muted one is off at once. */
  leave(): void {
    const { drive } = this;
    drive.setLoad(null);
    drive.setTorqueMap(null);
    if (this.pausedForMute) {
      this.pausedForMute = false;
      drive.halt();
      drive.pause(false);
    } else drive.stop();
    // A page sets its volume when its visitor moves it: left muted here, the next page's engine would run unheard.
    drive.setVolume(this.before.volume, this.before.muted);
  }

  /**
   * Writes the car's frame for the assembly. `slow` turns every shown angle by that share of its real change, so the
   * gears stay in mesh; null shows the reported angles themselves.
   */
  frame(dt: number, snap: DriveSnapshot, frame: CarFrame, slow: number | null): void {
    const v = snap.vehicle;
    if (!v) return;
    const pose = this.pose.update(v, dt);
    const { raw, view } = this;
    if (this.fresh || raw.angles.length !== pose.angles.length) {
      this.fresh = false;
      raw.theta = snap.angle;
      raw.wheels.set(v.wheelAngle);
      raw.angles = Array.from(pose.angles);
      if (view.angles.length !== pose.angles.length) {
        view.theta = snap.angle;
        view.wheels.set(v.wheelAngle);
        view.angles = Array.from(pose.angles);
      }
    }
    const k = slow ?? 1;
    view.theta = slow === null ? snap.angle : view.theta + k * crankTurn(raw.theta as CrankDegrees, snap.angle as CrankDegrees, snap.rpm as Rpm, dt as Seconds, this.model.engine.cycle as CrankDegrees);
    raw.theta = snap.angle;
    for (let i = 0; i < 4; i++) {
      const at = v.wheelAngle[i]!;
      view.wheels[i] = slow === null ? at : view.wheels[i]! + k * (at - raw.wheels[i]!);
      raw.wheels[i] = at;
    }
    for (let i = 0; i < pose.angles.length; i++) {
      const at = pose.angles[i]!;
      view.angles[i] = slow === null ? at : view.angles[i]! + k * (at - raw.angles[i]!);
      raw.angles[i] = at;
    }
    const e = frame.engine;
    e.theta = view.theta;
    e.rpm = snap.rpm;
    e.load = snap.load;
    e.fuelCut = snap.fuelCut;
    e.running = snap.state === 'running' || snap.state === 'cranking';
    e.boost = snap.boost;
    e.dt = dt;
    e.held = false;
    e.shake = ENGINE_SHAKE;
    e.valves = snap.valves;
    const shown = this.shownPose;
    shown.angles = view.angles;
    shown.sleeves = pose.sleeves;
    shown.meshPower = pose.meshPower;
    if (pose.clutch) shown.clutch = pose.clutch;
    frame.gearbox = shown;
    // In place: the axles copy the values, and a frame allocates nothing for them.
    const { front, rear } = frame.chassis;
    front.spin[0] = view.wheels[FL]!;
    front.spin[1] = view.wheels[FR]!;
    rear.spin[0] = view.wheels[RL]!;
    rear.spin[1] = view.wheels[RR]!;
  }
}
