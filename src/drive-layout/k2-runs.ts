// A K2 run of any driveline (drivetrains plan, «the car's path»; stage V2c1): the whole free car (RoadChassis, fourteen
// degrees of freedom) with its real engine on the crank and the whole drivetrain, held straight by the site's driver
// (PathFollower), each wheel on its own surface. The launch is the driver's of «the drive» (vehicle/launch-driver.ts),
// which is the protocol of runs.ts and awd-runs.ts: change one of the three and change the others.
//
// The run is worked out ahead and recorded at a fixed sample step (k2-record.ts), in portions: advance() takes a number
// of steps, and any split of them gives the same numbers, bit for bit. k2-runs-worker.ts runs it off the page's thread;
// the records are looked up by src/data/k2-car.ts. The lanes it compares are k2-lanes.ts.
//
// Not runs.ts: src/drivetrain/runs.ts and awd-runs.ts are the gearbox section's, and a car's absolute 0–100 km/h shown
// on the site is theirs. No DOM, no text.

import { CENTRE_LOCK, FRONT_SHAFT, REAR_SHAFT, type AwdDrive } from '../drivetrain/awd.ts';
import { vehicleLoadSpec } from '../drivetrain/car-load.ts';
import { PROPSHAFT, type CarDrive } from '../drivetrain/car-model.ts';
import { launchSpecOf } from '../drivetrain/launch-spec.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import type { LoadCommand } from '../engine/load.ts';
import { EngineSim, type SimParams } from '../engine/sim.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import type { Chassis } from '../suspension/chassis.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import { ROLLOVER_RAD } from '../suspension/chassis-sim.ts';
import { newBodyPose, type RoadChassis } from '../vehicle/road-chassis.ts';
import { LOW_SPEED_MS } from '../vehicle/tyre.ts';
import { CRANK_SLOT, VehicleLoad, type VehicleLoadSpec, type VehicleReadings } from '../vehicle/vehicle-load.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { carChannel, K2_STRIDE, wheelChannel, type K2Record } from './k2-record.ts';

/** The car of a run as plain data: its engine and the load that is the rest of it. */
export interface K2Car {
  engine: SimParams;
  map: EngineTorqueMap;
  load: VehicleLoadSpec;
  /** The forward gears, first first. */
  names: string[];
  /** Springs of the shafts to the front and the rear axle, −1 for an axle without one. */
  shafts: [number, number];
}

/** What the run does, besides the car. */
export interface K2Protocol {
  kind: 'launch';
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR (SURFACE_MU, vehicle/surface.ts). */
  surfaceMu: [number, number, number, number];
  /** Locks the centre between the axles before the start; only a car with such a lock takes it. */
  lockCentre: boolean;
  /** The run ends once both are behind, km/h and m, or after `maxS` seconds from the start, or with the car on its back. */
  toKmh: number;
  toM: number;
  maxS: number;
}

/** The race's launch: 100 km/h and the 100 m strip, both. A launch on ice needs some 30 s for them. */
export const LAUNCH_RUN: Omit<K2Protocol, 'surfaceMu' | 'lockCentre'> = Object.freeze({ kind: 'launch', toKmh: 100, toM: 100, maxS: 40 });

/** Seconds between samples of the record: a frame of a 60 Hz picture. */
export const K2_SAMPLE_S = 1 / 60;
/** The run's step, s; the stiffest drivetrain steps at its own stable step if that is shorter. */
export const K2_STEP_S = 1 / 3000;
/** Steps of one portion: some 10–30 ms on a desktop, within the plan's 50 ms on a machine half as fast. */
export const K2_PORTION = 400;
/** The engine settles at idle on the standing car for this long before the driver takes over, s. */
const IDLE_S = 0.5;
/** The launch brakes from its own stop speed; a recorded run ends first. */
const NEVER_KMH = 1e3;
const HUNDRED = 100 / 3.6;
const STRIP_M = 100;

/** The car of a drive (drivelineDrive) on its chassis (buildChassis), with its engine's simulation. */
export function k2CarOf(d: CarDrive | AwdDrive, chassis: Chassis, engine: SimParams): K2Car {
  const base = vehicleLoadSpec(d);
  const names = d.gears.map((g) => g.name);
  const spring = (id: string): number => base.drivetrain.springs.ids.indexOf(id);
  const front = d.car.drive === 'fwd';
  return {
    engine,
    map: d.map,
    load: {
      ...base,
      chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre: d.tyre, radius: Array.from(d.radius) } },
      launch: { ...launchSpecOf(d, base), stopKmh: NEVER_KMH },
    },
    names,
    shafts: 'awd' in d ? [spring(FRONT_SHAFT), spring(REAR_SHAFT)] : front ? [spring(PROPSHAFT), -1] : [-1, spring(PROPSHAFT)],
  };
}

/** One run, worked out by portions: advance() until it says true, then `record`. */
export class K2Run {
  readonly car: K2Car;
  readonly protocol: K2Protocol;
  readonly load: VehicleLoad;
  readonly sim: EngineSim;
  readonly stepS: number;
  done = false;
  /** Ended by the car going over backwards. */
  overturned = false;
  /** Seconds since the clutch began to pass torque; NaN before that. */
  t = Number.NaN;
  private readonly chassis: RoadChassis;
  private readonly every: number;
  private readonly rows: Float64Array[] = [];
  private readonly body = newBodyPose();
  /** The spring to the crank: what the car takes from the engine. */
  private readonly damper: number;
  /** Steps since the engine was put on the car, and since the start. */
  private steps = 0;
  private since = 0;
  private asked = false;
  private x0 = 0;
  private lastV = 0;
  private lastX = 0;
  private to100KmhS: number | null = null;
  private to100MS: number | null = null;

  /** `stepS` asks for a step of its own, taken even past the drivetrain's stable one: the convergence test. */
  constructor(car: K2Car, protocol: K2Protocol, stepS?: number) {
    if (car.load.chassis.kind !== 'road' || !car.load.launch) throw new Error('k2: the run needs the whole chassis and a launch');
    if (protocol.lockCentre && !(car.load.driveline && car.load.driveline.lock >= 0)) throw new Error(`k2: the car has no ${CENTRE_LOCK}`);
    this.car = car;
    this.protocol = protocol;
    this.load = new VehicleLoad(car.load);
    this.chassis = this.load.chassis as RoadChassis;
    this.damper = car.load.drivetrain.springs.anchor.indexOf(CRANK_SLOT);
    this.sim = new EngineSim(car.engine);
    // A whole number of steps per sample.
    this.every = Math.ceil(K2_SAMPLE_S / (stepS ?? Math.min(K2_STEP_S, this.load.maxStepS())) - 1e-9);
    this.stepS = K2_SAMPLE_S / this.every;
    this.sim.attach(new LoadedCrank<VehicleReadings>(car.map, this.load));
    this.sim.startImmediately();
    this.command({ kind: 'vehicle', action: 'road', gradeRad: 0, surfaceMu: protocol.surfaceMu });
    if (protocol.lockCentre) this.command({ kind: 'vehicle', action: 'centreLock', locked: true });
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
    return { sampleS: K2_SAMPLE_S, samples: this.rows.length, data, gears: [...this.car.names], to100KmhS: this.to100KmhS, to100MS: this.to100MS, overturned: this.overturned };
  }

  private command(cmd: LoadCommand): void {
    this.load.command(cmd);
  }

  private step(): void {
    const h = this.stepS;
    if (!this.asked && this.steps * h >= IDLE_S) {
      this.asked = true;
      this.command({ kind: 'vehicle', action: 'launch', on: true });
    }
    this.steps++;
    this.sim.step(h);
    const phase = this.load.launch!.phase;
    const v = this.chassis.v;
    if (Number.isNaN(this.t)) {
      if (!this.asked || phase === 'off' || phase === 'rev') return;
      this.t = 0;
      this.x0 = this.chassis.x;
      this.lastV = v;
      this.sample();
      return;
    }
    // Past this the small-angle body no longer holds, as in roll (chassis-sim.ts), and a few steps on it is NaN.
    if (!(Math.abs(this.chassis.pose(this.body).pitch) <= ROLLOVER_RAD)) {
      this.done = this.overturned = true;
      return;
    }
    this.since++;
    const from = this.t;
    this.t = this.since * h;
    const x = this.chassis.x - this.x0;
    if (this.to100KmhS === null && v >= HUNDRED) this.to100KmhS = from + (h * (HUNDRED - this.lastV)) / (v - this.lastV);
    if (this.to100MS === null && x >= STRIP_M) this.to100MS = from + (h * (STRIP_M - this.lastX)) / (x - this.lastX);
    this.lastV = v;
    this.lastX = x;
    if (this.since % this.every !== 0) return;
    this.sample();
    const p = this.protocol;
    this.done = this.t >= p.maxS || (v * 3.6 >= p.toKmh && x >= p.toM);
  }

  /** The moment now, as a row of the record. */
  private sample(): void {
    const row = new Float64Array(K2_STRIDE);
    const { load, chassis, sim, car } = this;
    const s = load.vehicle.solver;
    const { bus } = load.vehicle;
    const c = load.control;
    const pose = chassis.pose(this.body);
    row[carChannel('v')] = chassis.v;
    row[carChannel('x')] = pose.x - this.x0;
    for (const k of ['y', 'yaw', 'ax', 'heave', 'roll', 'pitch', 'steer'] as const) row[carChannel(k)] = pose[k];
    row[carChannel('rpm')] = sim.rpm;
    row[carChannel('crankNm')] = -s.springApplied[this.damper]!;
    row[carChannel('clutchSlip')] = s.slip[c.activeClutch]!;
    row[carChannel('shaftFrontNm')] = car.shafts[0] < 0 ? 0 : s.springApplied[car.shafts[0]]!;
    row[carChannel('shaftRearNm')] = car.shafts[1] < 0 ? 0 : s.springApplied[car.shafts[1]]!;
    row[carChannel('gear')] = car.names.indexOf(c.gearIn(s));
    row[carChannel('onLimit')] = load.launch!.onLimit ? 1 : 0;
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
    }
    this.rows.push(row);
  }
}
