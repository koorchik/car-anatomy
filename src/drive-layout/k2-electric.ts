// The K2 launch of a car with a motor on each axle (stage V4e): the same free car on the same surfaces as k2-runs.ts,
// recorded at the same step into the same K2Record, with the motors' control (drivetrain/control/motors.ts) where that
// run has an engine, a clutch and its launch driver. There is nothing to rev and nothing to slip: the driver puts the
// pedal to the floor and the control keeps each axle's slip.
//
// In the record the crank, the clutch, the shafts to the axles and the gear are not there (0, and −1 for the gear), and
// `onLimit` says that the slip loop holds a motor. Portions are the protocol's: any split of them gives the same numbers.
// No DOM, no text.

import { MotorControl } from '../drivetrain/control/motors.ts';
import { electricVehicle, type ElectricDrive } from '../drivetrain/electric.ts';
import { stableStep } from '../drivetrain/modes.ts';
import { type KmPerH, type Metres, type MetresPerS, type MetresPerS2, Seconds, type Watts } from '../shared/units.ts';
import type { Chassis } from '../suspension/chassis.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import { newBodyPose, RoadChassis } from '../vehicle/road-chassis.ts';
import { LOW_SPEED_MS } from '../vehicle/tyre.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { carChannel, K2_STRIDE, wheelChannel, type K2Record } from './k2-record.ts';
import { K2_PORTION, K2_SAMPLE_S, K2_STEP_S, UNDERSTEER_MIN_MS } from './k2-runs.ts';

export interface ElectricLaunch {
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR. */
  surfaceMu: [number, number, number, number];
  /** The run ends once both are behind, km/h and m, or after `maxS` seconds from the start, or with the car on its back. */
  toKmh: KmPerH;
  toM: Metres;
  maxS: Seconds;
}

/** The car stands this long before the start, as the other run's does while its engine settles: it sits down on its springs, s. @source drivetrains/numerics */
const SETTLE_S = 0.5;
/** The driver's foot goes down in this time, s [our choice: a brisk stamp]. @source drivetrains/electric-scene */
export const FOOT_S = Seconds(0.2);
const HUNDRED = 100 / 3.6;
const STRIP_M = 100;

/** One launch, worked out by portions: advance() until it says true, then `record`. */
export class ElectricK2Run {
  readonly protocol: ElectricLaunch;
  readonly vehicle: VehicleStep;
  readonly chassis: RoadChassis;
  readonly control: MotorControl;
  readonly stepS: Seconds;
  done = false;
  /** Ended by the car going over backwards. */
  overturned = false;
  /** Seconds since the pedal began to move; NaN before that. */
  t = Number.NaN;
  /** The most the motors gave together at their rotors in the run, W. */
  peakW = 0 as Watts;
  private readonly every: number;
  private readonly rows: Float64Array[] = [];
  private readonly body = newBodyPose();
  private readonly input: { v: MetresPerS; ax: MetresPerS2; wheelV: ArrayLike<number> };
  /** Steps since the car was put on the road, and since the start. */
  private steps = 0;
  private since = 0;
  private x0 = 0;
  private lastV = 0;
  private lastX = 0;
  private to100KmhS: number | null = null;
  private to100MS: number | null = null;

  /** `stepS` asks for a step of its own, taken even past the drivetrain's stable one: the convergence test. */
  constructor(drive: ElectricDrive, chassis: Chassis, protocol: ElectricLaunch, stepS?: Seconds) {
    this.protocol = protocol;
    this.chassis = new RoadChassis({ chassis: chassisCore(chassis), tyre: drive.tyre, radius: Array.from(drive.radius) as Metres[] });
    this.chassis.surfaceMu.set(protocol.surfaceMu);
    this.vehicle = electricVehicle(drive, this.chassis, this.chassis.bus);
    this.control = new MotorControl(drive.control);
    this.input = { v: 0 as MetresPerS, ax: 0 as MetresPerS2, wheelV: this.chassis.bus.vx };
    // A whole number of steps per sample.
    this.every = Math.ceil(K2_SAMPLE_S / (stepS ?? Math.min(K2_STEP_S, stableStep(drive.core))) - 1e-9);
    this.stepS = Seconds(K2_SAMPLE_S / this.every);
  }

  /** Up to `steps` steps more; true once the run has ended. */
  advance(steps = K2_PORTION): boolean {
    for (let n = 0; n < steps && !this.done; n++) this.step();
    return this.done;
  }

  /** The whole run at once: scripts and tests. */
  finish(): K2Record {
    while (!this.advance());
    return this.record;
  }

  get record(): K2Record {
    const data = new Float64Array(this.rows.length * K2_STRIDE);
    this.rows.forEach((row, i) => data.set(row, i * K2_STRIDE));
    return { sampleS: K2_SAMPLE_S, samples: this.rows.length, data, gears: [], to100KmhS: this.to100KmhS as Seconds | null, to100MS: this.to100MS as Seconds | null, overturned: this.overturned, spun: false, steady: true };
  }

  private step(): void {
    const h = this.stepS;
    const { chassis, control, vehicle, input, protocol: p } = this;
    if (Number.isNaN(this.t) && this.steps * h >= SETTLE_S) {
      this.t = 0;
      this.x0 = chassis.x;
      this.lastV = chassis.v;
      this.sample();
    }
    this.steps++;
    const started = !Number.isNaN(this.t);
    if (started) control.pedal = Math.min(1, ((this.since + 1) * h) / FOOT_S);
    input.v = chassis.v;
    input.ax = chassis.ax;
    control.step(vehicle.solver, vehicle.bus, input, h);
    vehicle.step(h);
    if (!started) return;
    // The car went over, as in the other run.
    if (chassis.car.sim.rolledOver) {
      this.done = this.overturned = true;
      return;
    }
    this.peakW = Math.max(this.peakW, control.powerW) as Watts;
    this.since++;
    const from = this.t;
    this.t = this.since * h;
    const { v } = chassis;
    const x = chassis.x - this.x0;
    if (this.to100KmhS === null && v >= HUNDRED) this.to100KmhS = from + (h * (HUNDRED - this.lastV)) / (v - this.lastV);
    if (this.to100MS === null && x >= STRIP_M) this.to100MS = from + (h * (STRIP_M - this.lastX)) / (x - this.lastX);
    this.lastV = v;
    this.lastX = x;
    if (this.since % this.every !== 0) return;
    this.sample();
    this.done = this.t >= p.maxS || (v * 3.6 >= p.toKmh && x >= p.toM);
  }

  /** The moment now, as a row of the record. */
  private sample(): void {
    const row = new Float64Array(K2_STRIDE);
    const { chassis, control } = this;
    const { bus } = this.vehicle;
    const pose = chassis.pose(this.body);
    row[carChannel('v')] = chassis.v;
    row[carChannel('x')] = pose.x - this.x0;
    for (const k of ['y', 'yaw', 'ax', 'heave', 'roll', 'pitch', 'steer'] as const) row[carChannel(k)] = pose[k];
    row[carChannel('gear')] = -1;
    row[carChannel('onLimit')] = control.front?.limiting || control.rear?.limiting ? 1 : 0;
    const body = chassis.car;
    row[carChannel('ay')] = pose.ay;
    row[carChannel('yawRate')] = body.r;
    row[carChannel('beta')] = body.sideSlip;
    row[carChannel('understeer')] = pose.steer - (body.chassis.wheelbaseM * body.r) / Math.max(chassis.v, UNDERSTEER_MIN_MS);
    row[carChannel('offset')] = chassis.driver.offset;
    row[carChannel('pedal')] = control.pedal;
    for (let i = 0; i < WHEELS; i++) {
      const vx = bus.vx[i]!;
      row[wheelChannel('fz', i)] = bus.fz[i]!;
      row[wheelChannel('fx', i)] = bus.fx[i]!;
      row[wheelChannel('fy', i)] = bus.fy[i]!;
      row[wheelChannel('kappa', i)] = (bus.omega[i]! * bus.rEff[i]! - vx) / Math.max(LOW_SPEED_MS, Math.abs(vx));
      row[wheelChannel('driveNm', i)] = bus.driveNm[i]!;
      row[wheelChannel('omega', i)] = bus.omega[i]!;
      row[wheelChannel('angle', i)] = bus.angle[i]!;
      row[wheelChannel('travel', i)] = pose.travel[i]!;
      row[wheelChannel('vx', i)] = vx;
      row[wheelChannel('alpha', i)] = body.alpha[i]!;
    }
    this.rows.push(row);
  }
}
