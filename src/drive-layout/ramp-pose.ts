// A recorded run up the ramp (k2-runs.ts, RampRun) as the frames the drivetrain section's 3D draws (stage V8b): what
// LaunchPose makes of any straight run, and what is the ramp's own. The whole car leans here, wheels and shafts with it,
// so a wheel stands in the body's frame at its travel: the one on the ramp up in its arch, the one in the air hanging.
//
// A car that stands with a wheel turning goes on standing: past its end such a record goes on with the speeds of its last
// moment, so the wheel in the air never stops while the page says that it turns.
//
// Pure: no DOM, no three.js, no text. Wheels go FL, FR, RL, RR.

import { Metres, type Newtons, Radians, type Seconds } from '../shared/units.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { DrivelineFrame } from './driveline-frame.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Moment, type K2Record } from './k2-record.ts';
import { LaunchPose, type PoseCar } from './launch-pose.ts';
import type { OverlayFrame } from './overlay-frame.ts';

const RAD = Math.PI / 30;
/** Slower than this at its end the car stands, m/s; faster than this a wheel turns, rad/s. @source drivetrains/numerics */
const STANDS_MS = 0.05;
const TURNS_RAD = 1;

/** The push is averaged over this long, s, in this many samples. @source drivetrains/numerics */
const PUSH_S = 0.4;
/** @source drivetrains/numerics */
const PUSH_SAMPLES = 24;

/** What the ramp and the drive push the car with, N. */
export interface RampPush {
  slopeN: Newtons;
  pullN: Newtons;
}

/** How the body stands against its rest on the flat: up, m; the left side up and the nose down, rad. */
export interface BodyLean {
  heaveM: Metres;
  roll: Radians;
  pitch: Radians;
}

export interface RampPoseCar extends PoseCar {
  /** What of the centre's torque goes to the front axle: the case of its gears turns by it. */
  frontShare: number;
}

export class RampPose {
  readonly record: K2Record;
  /** Seconds the record lasts, and whether the car stands at its end. */
  readonly endS: Seconds;
  readonly stands: boolean;
  /** How far the car got, m. */
  readonly endX: Metres;
  /** The car at rest on the flat before the ramp. */
  readonly rest: K2Moment;
  readonly moment: K2Moment;
  private readonly car: RampPoseCar;
  private readonly launch: LaunchPose;
  private readonly scratch = newK2Moment();
  private readonly lean: BodyLean = { heaveM: Metres(0), roll: Radians(0), pitch: Radians(0) };
  private at = 0;
  private past = 0;

  constructor(car: RampPoseCar, record: K2Record) {
    this.car = car;
    this.record = record;
    this.launch = new LaunchPose(car, record);
    this.moment = this.launch.moment;
    this.rest = sampleK2(record, 0 as Seconds, newK2Moment());
    this.endS = k2Duration(record);
    const last = sampleK2(record, this.endS, newK2Moment());
    this.stands = Math.abs(last.v) < STANDS_MS;
    this.endX = last.x;
  }

  /** Reads the record `t` seconds into the run; everything below is of that moment. */
  read(t: Seconds): K2Moment {
    const m = this.launch.read(t);
    this.at = t;
    this.past = this.stands ? Math.max(0, t - this.endS) : 0;
    if (this.past > 0) for (let k = 0; k < WHEELS; k++) if (Math.abs(m.omega[k]!) > TURNS_RAD) m.angle[k]! += m.omega[k]! * this.past;
    return m;
  }

  /**
   * How hard the ramp pushes back and the drive forward, N, averaged over the last moments: when a wheel lets go the
   * shafts swing by their whole torque several times a second, and a figure caught in the swing says nothing.
   */
  push(out: RampPush): RampPush {
    const t = Math.min(this.at, this.endS);
    const from = Math.max(0, t - PUSH_S);
    let [slope, pull] = [0, 0];
    for (let i = 0; i < PUSH_SAMPLES; i++) {
      const m = sampleK2(this.record, (from + ((t - from) * i) / (PUSH_SAMPLES - 1)) as Seconds, this.scratch);
      slope += m.slopeN;
      pull += m.pullN;
    }
    out.slopeN = (slope / PUSH_SAMPLES) as Newtons;
    out.pullN = Math.max(0, pull / PUSH_SAMPLES) as Newtons;
    return out;
  }

  /** One object, written anew at every call. */
  body(): BodyLean {
    const { moment: m, rest, lean } = this;
    lean.heaveM = (m.heave - rest.heave) as Metres;
    lean.roll = (m.roll - rest.roll) as Radians;
    lean.pitch = (m.pitch - rest.pitch) as Radians;
    return lean;
  }

  frame(out: DrivelineFrame): void {
    const { launch, moment: m, rest } = this;
    launch.frame(out);
    const { angles } = out;
    angles.engine = (angles.engine! + m.rpm * RAD * this.past) as Radians;
    const { frontShare } = this.car;
    const { transfer } = this.car.driveline;
    const [front, rear] = angles.axles;
    angles.centreCase = (frontShare * front!.prop + (1 - frontShare) * rear!.prop) as Radians;
    angles.rangeHigh = angles.centreCase;
    angles.rangeLow = (transfer ? (angles.centreCase * transfer.high) / transfer.low : 0) as Radians;
    const at = (out.groundM ??= [0 as Metres, 0 as Metres, 0 as Metres, 0 as Metres]) as Metres[];
    for (let k = 0; k < WHEELS; k++) at[k] = (m.travel[k]! - rest.travel[k]!) as Metres;
  }

  overlay(out: OverlayFrame): void {
    const { launch, moment: m, rest } = this;
    launch.overlay(out);
    for (let k = 0; k < WHEELS; k++) {
      out.groundM[k] = m.travel[k]! - rest.travel[k]!;
      out.brakeW[k] = Math.abs(m.brakeNm[k]! * m.omega[k]!);
    }
  }
}
