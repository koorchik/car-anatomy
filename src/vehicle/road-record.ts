// A recorded run of a whole car on the road (the beginner's route, docs/superpowers/plans/2026-12-23-how-a-car-works.md,
// decision 6; stage H4): the drive's car (src/car-designer/drive.ts), its engine, drivetrain and whole chassis, is
// driven by a short script over a flat road or over a hump, and written down whole before it is shown. A scene then plays
// it at any speed, as often as it likes, and the picture, the figures and the tests read the same numbers.
//
// The car is the one of «the drive»: EngineSim with a LoadedCrank and a VehicleLoad on the whole chassis (RoadChassis),
// stepped at the load's stable step or a little under it, so that a whole number of steps makes a sample. Nothing here
// adds to the physics; besides what the car has, the record keeps where the energy of a stop goes, step by step:
//
//   brake of wheel i    ∫ T_i·|ω_i| dt            T_i: what the pads hold, less than their capacity once the wheel stands
//   road load           ∫ (rolling + drag)·|u| dt
//   sliding of a tyre   ∫ (F_x·(ω·r − v_x) − F_y·v_y) dt
//
// A run may begin on the move: the car is put on the road rolling, out of gear, with its engine idling and every shaft
// behind the gearbox at the speed its wheels give it, so nothing is shaken by the start.
//
// The run is worked out in portions: advance() takes the wall time it may use, and however it is cut the record is the
// same, bit for bit. The runs of the route are route-runs.ts. No DOM, no text.

import { synthConfig } from '../audio/synth-config.ts';
import { solveMinNorm } from '../drivetrain/linalg.ts';
import type { Engine } from '../engine/kinematics.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { EngineSim } from '../engine/sim.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import { CrankRpm, Joules, Metres, MetresPerS, MetresPerS2, RAD_S_PER_RPM, Radians, RadPerS, Seconds } from '../shared/units.ts';
import type { PathEvents } from '../suspension/road.ts';
import { newBodyPose, type RoadChassis } from './road-chassis.ts';
import { roadLoadN } from './road-load.ts';
import { CRANK_SLOT, VehicleLoad, type VehicleLoadSpec, type VehicleReadings } from './vehicle-load.ts';
import { WHEELS } from './wheel-bus.ts';

/** The car of a run: a DriveBuild is one. */
export interface RoadCar {
  engine: Engine;
  map: EngineTorqueMap;
  /** The car on the crank, on the whole chassis and the straight. */
  spec: VehicleLoadSpec;
}

/** When a step of the script comes: at a time, or once the car is at least or at most this fast. */
export type RoadCue = { atS: Seconds } | { fromMs: MetresPerS } | { downToMs: MetresPerS };

/** What the driver does at one moment; what is left out stays as it was. */
export interface RoadStep {
  /** Absent: at once. A step waits for the one before it. */
  when?: RoadCue;
  /** The gas and the brake pedal, 0…1. */
  throttle?: number;
  brake?: number;
  /** As in the gear matrix: 'N', '1' … */
  gear?: string;
  /** The driver's own clutch pedal, 0 released … 1 floored, or back to the automatic clutch the run begins with. */
  clutch?: number | 'auto';
}

export interface RoadRun {
  /** Speed the run begins at, m/s: 0 is a car standing, any other one rolling out of gear. */
  startMs: MetresPerS;
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR (SURFACE_MU, surface.ts). */
  surfaceMu: readonly [number, number, number, number];
  /** What stands under the left and the right wheels, along the way of the centre of mass from 0; absent: a flat road. */
  paths?: PathEvents;
  /** The dampers' force as a share of the car's own (RoadSpec.damperShare); absent: as built. */
  damperShare?: number;
  script: readonly RoadStep[];
  /** The record's length, s, or up to this long after a car that was moving has stopped, whichever comes first. */
  maxS: Seconds;
  afterStopS?: Seconds;
}

/** Seconds between samples. @source vehicle/numerics */
export const ROAD_SAMPLE_S = Seconds(0.005);
/** Slower than this the car has stopped, m/s [our choice]. @source vehicle/numerics */
export const STILL_MS = MetresPerS(0.05);

/** Where each channel stands within a sample. @source vehicle/numerics */
const CAR = {
  speed: 0, distance: 1, y: 2, yaw: 3, heave: 4, roll: 5, pitch: 6, steer: 7, ax: 8, ay: 9, rpm: 10, crank: 11,
  throttle: 12, brake: 13, clutch: 14, gear: 15, lever: 16, roadLoadJ: 17, slideJ: 18,
} as const;
/** @source vehicle/numerics */
const WHEEL = { travel: 19, omega: 23, angle: 27, fz: 31, fx: 35, driveNm: 39, brakeNm: 43, brakeJ: 47 } as const;
/** The drivetrain's base coordinates come last: their number is the car's. @source vehicle/numerics */
const PHI = 51;

export interface RoadRecord {
  sampleS: Seconds;
  samples: number;
  /** Numbers in a sample. */
  stride: number;
  /** `samples` rows of `stride` numbers; read them by sampleRoad(). */
  data: Float64Array;
  /** Names of the gears that `gear` and `lever` count, reverse among them. */
  gears: readonly string[];
  /** The front and the rear axle ahead of the centre of mass, m: under them the road events come at distance + axleX. */
  axleX: readonly [Metres, Metres];
  /** Each wheel's rolling radius, m. */
  radius: readonly number[];
  /** When and where a car that was moving stopped, from the start of the run; null: it did not. */
  stop: { t: Seconds; distance: Metres } | null;
  /** The car went over, and the record ends there. */
  overturned: boolean;
}

/** One moment of a record. Signs and axes are BodyPose's (road-chassis.ts); wheels go FL, FR, RL, RR. */
export interface RoadMoment {
  t: Seconds;
  /** Speed along the car, and the centre of mass on the road: along the straight from the start, and to the left. */
  speed: MetresPerS;
  distance: Metres;
  y: Metres;
  yaw: Radians;
  /** The sprung body from design (the first sample is the car at rest), and the front wheels' steer. */
  heave: Metres;
  roll: Radians;
  pitch: Radians;
  steer: Radians;
  ax: MetresPerS2;
  ay: MetresPerS2;
  rpm: CrankRpm;
  /** Angle the crank has turned since the start. */
  crank: Radians;
  /** The gas as the engine has it, the brake pedal, and the share of its full clamp the clutch has, 0…1. */
  throttle: number;
  brake: number;
  clutch: number;
  /** The gear that holds and the one whose sleeve is pushed in, indices into RoadRecord.gears; −1 none. */
  gear: number;
  lever: number;
  /** Energy the road load and the sliding tyres have taken since the start. */
  roadLoadJ: Joules;
  slideJ: Joules;
  /** Travel from design, bump positive, m; spin, rad/s, and angle turned, rad. */
  readonly travel: Float64Array;
  readonly omega: Float64Array;
  readonly angle: Float64Array;
  /** Load and force along the road, N: positive pushes the car forward. */
  readonly fz: Float64Array;
  readonly fx: Float64Array;
  /** Torque of the halfshaft on the hub, and what the pads hold the disc with, without a sign, N·m. */
  readonly driveNm: Float64Array;
  readonly brakeNm: Float64Array;
  /** Heat each brake has taken since the start, J. */
  readonly brakeJ: Float64Array;
  /** The drivetrain's base coordinates, rad (VehicleFrame.phi): what DrivePose turns the gearbox by. */
  readonly phi: Float64Array;
  /** The whole sample, which the arrays above are parts of. */
  readonly row: Float64Array;
}

/** A moment to read `record` into. */
export function newRoadMoment(record: Pick<RoadRecord, 'stride'>): RoadMoment {
  const row = new Float64Array(record.stride);
  const four = (at: number): Float64Array => row.subarray(at, at + WHEELS);
  return {
    t: Seconds(0), speed: MetresPerS(0), distance: Metres(0), y: Metres(0), yaw: Radians(0),
    heave: Metres(0), roll: Radians(0), pitch: Radians(0), steer: Radians(0), ax: MetresPerS2(0), ay: MetresPerS2(0),
    rpm: CrankRpm(0), crank: Radians(0), throttle: 0, brake: 0, clutch: 0, gear: -1, lever: -1, roadLoadJ: Joules(0), slideJ: Joules(0),
    travel: four(WHEEL.travel), omega: four(WHEEL.omega), angle: four(WHEEL.angle), fz: four(WHEEL.fz), fx: four(WHEEL.fx),
    driveNm: four(WHEEL.driveNm), brakeNm: four(WHEEL.brakeNm), brakeJ: four(WHEEL.brakeJ), phi: row.subarray(PHI), row,
  };
}

export const roadDuration = (r: RoadRecord): Seconds => Seconds((r.samples - 1) * r.sampleS);

/**
 * The moment `t` seconds into the run, between two samples, written into `out` (newRoadMoment of this record); before the
 * start the first sample, past the end the last. A gear is the earlier sample's. Makes no objects.
 */
export function sampleRoad(r: RoadRecord, t: Seconds, out: RoadMoment): RoadMoment {
  const last = r.samples - 1;
  const at = Math.min(Math.max(t / r.sampleS, 0), last);
  const i = Math.floor(at);
  const f = at - i;
  const { data, stride } = r;
  const { row } = out;
  const a = i * stride;
  const b = Math.min(i + 1, last) * stride;
  for (let k = 0; k < stride; k++) row[k] = data[a + k]! + (data[b + k]! - data[a + k]!) * f;
  row[CAR.gear] = data[a + CAR.gear]!;
  row[CAR.lever] = data[a + CAR.lever]!;
  // By name: a write under a key that changes would make an object of every number.
  out.t = (at * r.sampleS) as Seconds;
  out.speed = row[CAR.speed] as MetresPerS;
  out.distance = row[CAR.distance] as Metres;
  out.y = row[CAR.y] as Metres;
  out.yaw = row[CAR.yaw] as Radians;
  out.heave = row[CAR.heave] as Metres;
  out.roll = row[CAR.roll] as Radians;
  out.pitch = row[CAR.pitch] as Radians;
  out.steer = row[CAR.steer] as Radians;
  out.ax = row[CAR.ax] as MetresPerS2;
  out.ay = row[CAR.ay] as MetresPerS2;
  out.rpm = row[CAR.rpm] as CrankRpm;
  out.crank = row[CAR.crank] as Radians;
  out.throttle = row[CAR.throttle]!;
  out.brake = row[CAR.brake]!;
  out.clutch = row[CAR.clutch]!;
  out.gear = row[CAR.gear]!;
  out.lever = row[CAR.lever]!;
  out.roadLoadJ = row[CAR.roadLoadJ] as Joules;
  out.slideJ = row[CAR.slideJ] as Joules;
  return out;
}

/** The load of the run: the car's own, without the drivers that sit in it, on the run's road. */
function loadOf(car: RoadCar, run: RoadRun): VehicleLoad {
  const { launch: _launch, lap: _lap, ...spec } = car.spec;
  const { chassis } = spec;
  if (chassis.kind !== 'road' || chassis.core.track || chassis.core.circle) throw new Error('road record: the run needs the whole chassis on the straight');
  return new VehicleLoad({ ...spec, chassis: { kind: 'road', core: { ...chassis.core, paths: run.paths, damperShare: run.damperShare } } });
}

/**
 * Puts the car on the road rolling at `v` out of gear, its crank at `crank`: no shaft twists, the clutch slips not, and
 * what nothing drives stands.
 */
function setRolling(load: VehicleLoad, v: MetresPerS, crank: RadPerS): void {
  const chassis = load.chassis as RoadChassis;
  chassis.car.place(0, 0, 0, v, 0);
  const s = load.vehicle.solver;
  const { n, springs, elements } = s.core;
  const row = (rows: Float64Array, j: number): number[] => Array.from(rows.subarray(j * n, (j + 1) * n));
  const speedAt = (slot: number): number => (slot < 0 ? 0 : slot === CRANK_SLOT ? crank : chassis.bus.omega[slot]!);
  const { x } = solveMinNorm(
    [...springs.ids.map((_, j) => row(springs.rows, j)), row(elements.rows, load.control.spec.clutch)],
    [...springs.ids.map((_, j) => speedAt(springs.anchor[j]!)), 0],
  );
  s.phiDot.set(x);
}

/** One run, worked out by portions: advance() until it says true, then `record`. */
export class RoadRecorder {
  readonly run: RoadRun;
  readonly load: VehicleLoad;
  readonly sim: EngineSim;
  readonly stepS: Seconds;
  done = false;
  private readonly chassis: RoadChassis;
  /** Steps in a sample. */
  private readonly every: number;
  private readonly stride: number;
  private readonly data: Float64Array;
  private samples = 0;
  /** The script's next step. */
  private next = 0;
  /** The car has moved, so that it may stop. */
  private moved = false;
  private stop: RoadRecord['stop'] = null;
  private overturned = false;
  private readonly body = newBodyPose();
  /** Every wheel's spin before the step, and its brake: what it holds now and what heat it has taken. */
  private readonly before = new Float64Array(WHEELS);
  private readonly brakeNm = new Float64Array(WHEELS);
  private readonly brakeJ = new Float64Array(WHEELS);
  private roadLoadJ = 0;
  private slideJ = 0;

  constructor(car: RoadCar, run: RoadRun) {
    this.run = run;
    this.load = loadOf(car, run);
    this.chassis = this.load.chassis as RoadChassis;
    this.sim = new EngineSim(synthConfig(car.engine).sim);
    this.every = Math.ceil(ROAD_SAMPLE_S / this.load.maxStepS() - 1e-9);
    this.stepS = Seconds(ROAD_SAMPLE_S / this.every);
    this.sim.attach(new LoadedCrank<VehicleReadings>(car.map, this.load));
    this.sim.startImmediately();
    const [fl, fr, rl, rr] = run.surfaceMu;
    this.load.command({ kind: 'vehicle', action: 'road', gradeRad: 0, surfaceMu: [fl, fr, rl, rr] });
    if (run.startMs > 0) setRolling(this.load, run.startMs, RadPerS(this.sim.rpm * RAD_S_PER_RPM));
    this.stride = PHI + this.load.vehicle.solver.phi.length;
    this.data = new Float64Array((Math.round(run.maxS / ROAD_SAMPLE_S) + 1) * this.stride);
    this.write();
  }

  /** Runs on for up to `budgetMs` of wall time (one sample at least); returns whether the run has ended. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      for (let k = 0; k < this.every; k++) this.step();
      this.write();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  /** Runs to the end. */
  finish(): RoadRecord {
    while (!this.advance(1000));
    return this.record;
  }

  /** What is recorded so far: a copy. */
  get record(): RoadRecord {
    const { chassis } = this.chassis.car;
    return {
      sampleS: ROAD_SAMPLE_S,
      samples: this.samples,
      stride: this.stride,
      data: this.data.slice(0, this.samples * this.stride),
      gears: this.load.control.spec.gears.map((g) => g.name),
      axleX: [Metres(chassis.axleX[0]), Metres(chassis.axleX[1])],
      radius: [...this.chassis.spec.radius],
      stop: this.stop,
      overturned: this.overturned,
    };
  }

  /** The script's steps whose moment has come. */
  private drive(): void {
    const { script } = this.run;
    for (; this.next < script.length; this.next++) {
      const s = script[this.next]!;
      const w = s.when;
      // Half a step early, so that a moment is not missed by the rounding of the clock.
      if (w && !('atS' in w ? this.load.time + this.stepS / 2 >= w.atS : 'fromMs' in w ? this.chassis.v >= w.fromMs : this.chassis.v <= w.downToMs)) return;
      if (s.throttle !== undefined) this.sim.pedal = s.throttle;
      if (s.brake !== undefined) this.load.command({ kind: 'vehicle', action: 'brake', value: s.brake });
      if (s.gear !== undefined) this.load.command({ kind: 'vehicle', action: 'gear', gear: s.gear });
      if (s.clutch !== undefined) {
        this.load.command({ kind: 'vehicle', action: 'autoClutch', on: s.clutch === 'auto' });
        if (s.clutch !== 'auto') this.load.command({ kind: 'vehicle', action: 'clutch', pedal: s.clutch });
      }
    }
  }

  private step(): void {
    this.drive();
    const h = this.stepS;
    const { car, bus } = this.chassis;
    const from = car.u;
    this.before.set(bus.omega);
    this.sim.step(h);
    this.energy(h, from);
  }

  /** Where the energy went in the step just made. */
  private energy(h: number, from: number): void {
    const { car, bus } = this.chassis;
    const inertia = this.load.vehicle.wheelInertia;
    this.roadLoadJ += roadLoadN(car.chassis.spec.longitudinal.roadLoad, MetresPerS(from), Radians(0)) * Math.abs(from) * h;
    for (let i = 0; i < WHEELS; i++) {
      const r = bus.rEff[i]!;
      const was = this.before[i]!;
      const is = bus.omega[i]!;
      const spin = (was + is) / 2;
      // A wheel that turns is held by all the pads can do; one that stands, by what it takes to keep or bring it there.
      const cap = bus.brakeNm[i]!;
      const nm = is !== 0 ? cap : Math.min(cap, Math.abs((inertia[i]! * was) / h + bus.driveNm[i]! - bus.fx[i]! * r));
      this.brakeNm[i] = nm;
      this.brakeJ[i]! += nm * Math.abs(spin) * h;
      this.slideJ += (bus.fx[i]! * (spin * r - bus.vx[i]!) - bus.fy[i]! * bus.vy[i]!) * h;
    }
  }

  /** The moment now, as the next row, and whether the run ends with it. */
  private write(): void {
    const { load, sim, chassis, data } = this;
    const { control, vehicle } = load;
    const { bus, solver } = vehicle;
    const o = this.samples * this.stride;
    const p = chassis.pose(this.body);
    data[o + CAR.speed] = chassis.v;
    data[o + CAR.distance] = p.x;
    data[o + CAR.y] = p.y;
    data[o + CAR.yaw] = p.yaw;
    data[o + CAR.heave] = p.heave;
    data[o + CAR.roll] = p.roll;
    data[o + CAR.pitch] = p.pitch;
    data[o + CAR.steer] = p.steer;
    data[o + CAR.ax] = p.ax;
    data[o + CAR.ay] = p.ay;
    data[o + CAR.rpm] = sim.rpm;
    data[o + CAR.crank] = load.crankAngle;
    data[o + CAR.throttle] = sim.throttle;
    data[o + CAR.brake] = control.brake;
    data[o + CAR.clutch] = control.clamp;
    data[o + CAR.gear] = control.gearIndex(control.gearIn(solver)) ?? -1;
    data[o + CAR.lever] = control.sleeve;
    data[o + CAR.roadLoadJ] = this.roadLoadJ;
    data[o + CAR.slideJ] = this.slideJ;
    const fz = chassis.car.sim.out.fz;
    for (let i = 0; i < WHEELS; i++) {
      data[o + WHEEL.travel + i] = p.travel[i]!;
      data[o + WHEEL.omega + i] = bus.omega[i]!;
      data[o + WHEEL.angle + i] = bus.angle[i]!;
      data[o + WHEEL.fz + i] = fz[i]!;
      data[o + WHEEL.fx + i] = bus.fx[i]!;
      data[o + WHEEL.driveNm + i] = bus.driveNm[i]!;
      data[o + WHEEL.brakeNm + i] = this.brakeNm[i]!;
      data[o + WHEEL.brakeJ + i] = this.brakeJ[i]!;
    }
    data.set(solver.phi, o + PHI);
    const t = Seconds(this.samples * ROAD_SAMPLE_S);
    this.samples++;
    const v = Math.abs(chassis.v);
    if (v > 2 * STILL_MS) this.moved = true;
    if (this.moved && !this.stop && v < STILL_MS) this.stop = { t, distance: Metres(p.x) };
    this.overturned = chassis.car.sim.rolledOver;
    const after = this.run.afterStopS;
    this.done = this.overturned || this.samples * this.stride >= data.length || (after !== undefined && this.stop !== null && t >= this.stop.t + after);
  }
}
