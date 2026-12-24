// A K2 run of any driveline (drivetrains plan, «the car's path»; stage V2c1): the whole free car (RoadChassis, fourteen
// degrees of freedom) with its real engine on the crank and the whole drivetrain, held straight by the site's driver
// (PathFollower), each wheel on its own surface. The launch is the driver's of «the drive» (vehicle/launch-driver.ts),
// which is the protocol of runs.ts and awd-runs.ts: change one of the three and change the others.
//
// Two runs turn left on a circle the driver holds the middle of the rear axle on (stage V2c2, turn-driver.ts):
//   - the circle: the car gathers the speed asked for before the record begins, and the record starts in the steady state;
//     then the gas goes to a set pedal, with the steering held where it was or still following the circle, and which axle
//     drives shows in the understeer angle;
//   - the tight turn: from rest at a walking pace, the front wheels turned by some 27–35°, on a dry road or a slippery one. With the axles tied
//     the shafts wind up against the tyres (windup.ts); the car may be let to roll at the end, which shows what that costs.
//
// One run goes straight, up a ramp under the front left wheel (stage V8b, ramp-driver.ts): at a walking pace until the car
// is well past the point where a wheel left the ground, or has stood for a while because its drive holds it no further.
// The handbrake may come once it stands, no harder than it takes.
//
// One run is only a foot on the gas (stage W10): from rest at idle, the pedal goes to one place and stays there, and the
// gearbox's own control shifts by its map. The same pedal in two drive modes is two such runs (K2Ground.mode).
//
// The run is worked out ahead and recorded at a fixed sample step (k2-record.ts), in portions: advance() takes a number
// of steps, and any split of them gives the same numbers, bit for bit. k2-runs-worker.ts runs it off the page's thread;
// the records are looked up by src/data/k2-car.ts. The lanes it compares are k2-lanes.ts.
//
// Not runs.ts: src/drivetrain/runs.ts and awd-runs.ts are the gearbox section's, and a car's absolute 0–100 km/h shown
// on the site is theirs. No DOM, no text.

import { CENTRE_LOCK, COUPLING, FRONT, FRONT_SHAFT, REAR, REAR_SHAFT, type AwdDrive } from '../drivetrain/awd.ts';
import { vehicleLoadSpec } from '../drivetrain/car-load.ts';
import { PROPSHAFT, type CarDrive } from '../drivetrain/car-model.ts';
import { PINION } from '../drivetrain/final-drive.ts';
import { launchSpecOf } from '../drivetrain/launch-spec.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import type { LoadCommand } from '../engine/load.ts';
import { EngineSim, type SimParams } from '../engine/sim.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import type { Chassis } from '../suspension/chassis.ts';
import { chassisCore } from '../suspension/chassis-core.ts';
import type { VectoringSplit } from '../drivetrain/control/vectoring.ts';
import { SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT } from '../drivetrain/vectoring-axle.ts';
import { type Joules, KmPerH, Metres, MetresPerS, type NewtonMetres, type NewtonMetresPerRad, type Newtons, Radians, Seconds, type WheelNm } from '../shared/units.ts';
import type { DriverParams } from '../suspension/driver.ts';
import { rampPaths } from '../suspension/road.ts';
import { G } from '../vehicle/constants.ts';
import { newBodyPose, type RoadChassis, type RoadSpec } from '../vehicle/road-chassis.ts';
import { LOW_SPEED_MS } from '../vehicle/tyre.ts';
import { CRANK_SLOT, VehicleLoad, type VehicleLoadSpec, type VehicleReadings } from '../vehicle/vehicle-load.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { carChannel, K2_STRIDE, wheelChannel, type K2Knock, type K2Record } from './k2-record.ts';
import { LEVER_NM_S, RampDriver } from './ramp-driver.ts';
import { CIRCLE_DRIVER, TIGHT_DRIVER, TurnDriver } from './turn-driver.ts';
import { windupEnergy, windupTorque } from './windup.ts';

/** The car of a run as plain data: its engine and the load that is the rest of it. */
export interface K2Car {
  engine: SimParams;
  map: EngineTorqueMap;
  load: VehicleLoadSpec;
  /** The forward gears, first first. */
  names: string[];
  /** Springs of the shafts to the front and the rear axle, −1 for an axle without one. */
  shafts: [number, number];
  /** The members at those shafts' axle ends, −1 for none: their speeds are the shafts'. */
  pinions: [number, number];
  /** What the axles hold against each other is read with (windup.ts): the front share of the gears between them, if any,
   *  and the shafts' stiffness, N·m/rad; null with one driven axle. */
  windup: { frontShare: number; stiffness: [NewtonMetresPerRad, NewtonMetresPerRad] } | null;
}

/** What the run does, besides the car. */
export type K2Protocol = K2Ground & K2RunSpec;
export type K2RunSpec = LaunchRun | CircleRun | TightTurnRun | RampRun | PedalRun;
export type K2RunKind = K2Protocol['kind'];

export interface K2Ground {
  /** Each wheel's surface as a share of dry friction, FL, FR, RL, RR (SURFACE_MU, vehicle/surface.ts). */
  surfaceMu: [number, number, number, number];
  /** Ties the axles before the start or leaves them free: the centre's lock, or a part-time drive's dog. Only a car with
   *  one takes it; absent, the car starts as its record has it. */
  lockCentre?: boolean;
  /** How far the clutch beside the centre gears is closed, 0 to 1 (a DCCD's level); absent: open. A car without one has nothing to close. */
  centreClutch?: number;
  /** The split a twin-clutch axle is asked for in place of its control's own law (control/vectoring.ts); a car without one ignores it. */
  sideSplit?: VectoringSplit;
  /** The drive mode by its id (VehicleLoadSpec.modes); absent: the car runs as it did before there were modes. */
  mode?: string;
}

export interface LaunchRun {
  kind: 'launch';
  /** The run ends once both are behind, km/h and m, or after `maxS` seconds from the start, or with the car on its back. */
  toKmh: KmPerH;
  toM: Metres;
  maxS: Seconds;
}

export interface CircleRun {
  kind: 'circle';
  /** Radius of the rear axle's middle, m, and the steady speed on it, km/h. */
  radiusM: Metres;
  speedKmh: KmPerH;
  /** The gas `atS` seconds into the record: to this pedal, 0…1, with the steering held where it was, or the driver still
   *  on the circle. `pullG` asks for the pedal at which the driven wheels push with so much of the car's weight, in
   *  place of `pedal`: the same thrust in every gear, on circles of different radii. null: the car goes round steadily to the end. */
  step: { atS: Seconds; pedal: number; hands: 'held' | 'path'; pullG?: number } | null;
  maxS: Seconds;
  /** The hands on the circle; absent: CIRCLE_DRIVER. */
  driver?: DriverParams;
}

export interface TightTurnRun {
  kind: 'tight-turn';
  radiusM: Metres;
  speedKmh: KmPerH;
  /** The driver takes it out of gear this long after the start and the car rolls to its stop; null: drives to the end. */
  coastAtS: Seconds | null;
  maxS: Seconds;
}

export interface RampRun {
  kind: 'ramp';
  /** The way of the front axle from its start to the foot of the ramp, m; the ramp rises by RAMP_RAD to `heightM`. */
  footM: Metres;
  heightM: Metres;
  speedKmh: KmPerH;
  /** Once the car has stood for `afterS` the driver pulls the handbrake until the car goes, to `nm` at each rear wheel at the most; null: never. */
  brake: { afterS: Seconds; nm: WheelNm } | null;
  /** The run ends this far, m, past the point where a wheel left the ground, or after the car has stood this long, s, and
   *  rocks no more or only in place; with a handbrake, this long since that was pulled all the way. */
  pastM: Metres;
  standsS: Seconds;
  maxS: Seconds;
}

/** From rest with the pedal at one place, in the automatic mode of a dual-clutch box. */
export interface PedalRun {
  kind: 'pedal';
  /** Travel of the pedal, 0…1. */
  pedal: number;
  /** The car stays in first, so that nobody has to shift: a start on a slippery road. Any gearbox does then. */
  inFirst?: boolean;
  maxS: Seconds;
}

/** The race's launch: 100 km/h and the 100 m strip, both. A launch on ice needs some 30 s for them. @source drivetrains/k2-runs */
export const LAUNCH_RUN: LaunchRun = Object.freeze({ kind: 'launch', toKmh: KmPerH(100), toM: Metres(100), maxS: Seconds(40) });

/** The gas in a turn: half a g at 50 km/h, then the floor with the steering held [our choice]. @source drivetrains/k2-runs */
export const CIRCLE_RUN: CircleRun = Object.freeze({ kind: 'circle', radiusM: Metres(40), speedKmh: KmPerH(50), step: Object.freeze({ atS: Seconds(1), pedal: 1, hands: 'held' as const }), maxS: Seconds(4) });
/** The research's tight turn (§4.1, §6.1): the rear axle's middle on 6 m, in first gear at a walking pace, where the clutch
 *  of the gearbox pages still slips. */
export const TIGHT_TURN_RUN: TightTurnRun = Object.freeze({ kind: 'tight-turn', radiusM: Metres(6), speedKmh: KmPerH(8), coastAtS: null, maxS: Seconds(6) });

/** The wheel on a ramp: slower than a walk, as a car goes over an obstacle, and long enough past the lifted wheel to see that
 *  it goes on [our choice]. @source drivetrains/k2-runs */
export const RAMP_RUN: RampRun = Object.freeze({ kind: 'ramp', footM: Metres(0.4), heightM: Metres(1), speedKmh: KmPerH(1), brake: null, pastM: Metres(0.3), standsS: Seconds(3), maxS: Seconds(25) });

/** Two fifths of the pedal, a brisk start in town, for as long as the box takes through its lower gears [our choice]. @source drivetrains/k2-runs */
export const PEDAL_RUN: PedalRun = Object.freeze({ kind: 'pedal', pedal: 0.4, maxS: Seconds(12) });

/** Seconds between samples of the record: a frame of a 60 Hz picture. */
export const K2_SAMPLE_S = Seconds(1 / 60);
/** The run's step, s; the stiffest drivetrain steps at its own stable step if that is shorter. @source drivetrains/numerics */
export const K2_STEP_S = Seconds(1 / 3000);
/** Steps of one portion: some 10–30 ms on a desktop, within the plan's 50 ms on a machine half as fast. @source drivetrains/numerics */
export const K2_PORTION = 400;
/** The engine settles at idle on the standing car for this long before the driver takes over, s. @source drivetrains/numerics */
const IDLE_S = 0.5;
/** The launch brakes from its own stop speed; a recorded run ends first. */
const NEVER_KMH = 1e3;
const HUNDRED = 100 / 3.6;
const STRIP_M = 100;
/** A circle whose speed the car does not reach in this time starts its record as it is, s. @source drivetrains/numerics */
const GATHER_MAX_S = 40;
/** Sideways to its way by more than this, rad, the car has spun [our choice: no driver brings it back]. */
export const SPUN_RAD = Radians(Math.PI / 4);
/** The understeer angle of a car slower than this is read at it, m/s, as skidpad.ts has it. @source drivetrains/numerics */
export const UNDERSTEER_MIN_MS = MetresPerS(0.1);
/** A car that stands on the ramp has settled on its springs after this long without moving, s: what the record ends on is
 *  held on the screen, and must not be a moment of a swing. @source drivetrains/numerics */
const SETTLED_S = 0.5;
/** Some cars never settle: where the spinning wheel just grazes the road, each touch pushes all four through the open gears
 *  and rocks the car by a few millimetres (the Land Cruiser). It has stood long enough after this much more, s. @source drivetrains/numerics */
const ROCKS_S = 5;
/** Below this a rolling car has stopped, m/s. @source drivetrains/numerics */
const STILL_MS = 0.02;

/** The car of a drive (drivelineDrive) on its chassis (buildChassis), with its engine's simulation. `tyre` gives each axle a tyre of its own; absent: the drivetrain's on all wheels. */
export function k2CarOf(d: CarDrive | AwdDrive, chassis: Chassis, engine: SimParams, tyre: RoadSpec['tyre'] = d.tyre): K2Car {
  const base = vehicleLoadSpec(d);
  const names = d.gears.map((g) => g.name);
  const spring = (id: string): number => base.drivetrain.springs.ids.indexOf(id);
  const front = d.car.drive === 'fwd';
  const shafts: [number, number] = 'awd' in d ? [spring(FRONT_SHAFT), spring(REAR_SHAFT)] : front ? [spring(PROPSHAFT), -1] : [-1, spring(PROPSHAFT)];
  const ends = 'awd' in d ? [FRONT + PINION, REAR + PINION] : [PINION, PINION];
  const { stiffness } = base.drivetrain.springs;
  return {
    engine,
    map: d.map,
    load: {
      ...base,
      chassis: { kind: 'road', core: { chassis: chassisCore(chassis), tyre, radius: Array.from(d.radius) as Metres[] } },
      launch: { ...launchSpecOf(d, base), stopKmh: NEVER_KMH as KmPerH },
    },
    names,
    shafts,
    pinions: [0, 1].map((k) => (shafts[k]! < 0 ? -1 : base.drivetrain.members.indexOf(ends[k]!))) as [number, number],
    windup: 'awd' in d ? { frontShare: d.centre.frontShare, stiffness: [stiffness[shafts[0]]! as NewtonMetresPerRad, stiffness[shafts[1]]! as NewtonMetresPerRad] } : null,
  };
}

/** The load of a car on the run's circle. */
const onCircle = (load: VehicleLoadSpec, core: RoadSpec, p: CircleRun | TightTurnRun): VehicleLoadSpec => ({
  ...load,
  chassis: { kind: 'road', core: { ...core, circle: { radiusM: p.radiusM, driver: p.kind === 'tight-turn' ? TIGHT_DRIVER : (p.driver ?? CIRCLE_DRIVER) } } },
});

/** The load of a car with the ramp ahead of its front left wheel. */
const beforeRamp = (load: VehicleLoadSpec, core: RoadSpec, p: RampRun): VehicleLoadSpec => ({
  ...load,
  chassis: { kind: 'road', core: { ...core, paths: rampPaths(core.chassis.a + p.footM, { heightM: p.heightM }) } },
});

/** One run, worked out by portions: advance() until it says true, then `record`. */
export class K2Run {
  readonly car: K2Car;
  readonly protocol: K2Protocol;
  readonly load: VehicleLoad;
  readonly sim: EngineSim;
  readonly stepS: Seconds;
  done = false;
  /** Ended by the car going over backwards. */
  overturned = false;
  /** Ended by the car turning round, on the circle or on the straight of a launch. */
  spun = false;
  /** The circle's speed was held when its record began. */
  steady = true;
  /** Seconds since the record's first sample; NaN before it. */
  t = Number.NaN;
  private readonly chassis: RoadChassis;
  private readonly every: number;
  private readonly rows: Float64Array[] = [];
  /** The backlash's blows so far; null for a drivetrain without any. */
  private readonly knocks: K2Knock[] | null;
  private readonly body = newBodyPose();
  /** The spring to the crank: what the car takes from the engine. */
  private readonly damper: number;
  /** Each wheel's own clutch, an element of the drivetrain; −1 for none. */
  private readonly sides: readonly number[];
  /** The coupling between the axles, an element of the drivetrain; −1 for none. */
  private readonly coupling: number;
  /** The brakes' heat at the record's first sample, J. */
  private readonly coldJ = new Float64Array(WHEELS);
  /** The driver in a turn; null at the launch, whose driver sits in the load. */
  private readonly turn: TurnDriver | null;
  /** The driver on the ramp; null at every other run. */
  private readonly ramp: RampDriver | null;
  /** Where the car was when a wheel left the ground on the ramp, m; NaN before that. */
  private liftedX = Number.NaN;
  /** When the handbrake came, s since the record's start. */
  private brakedAt = Infinity;
  /** The steering a step of gas leaves where it was, rad. */
  private heldSteer: number | null = null;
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
  constructor(car: K2Car, protocol: K2Protocol, stepS?: Seconds) {
    if (car.load.chassis.kind !== 'road' || !car.load.launch) throw new Error('k2: the run needs the whole chassis and a launch');
    const tie = car.load.driveline;
    if (protocol.lockCentre && !(tie && (tie.lock >= 0 || tie.dog >= 0))) throw new Error(`k2: the car has no ${CENTRE_LOCK}`);
    this.car = car;
    this.protocol = protocol;
    if (protocol.kind === 'pedal' && !protocol.inFirst && !car.load.control.dct) throw new Error('k2: nobody shifts for a foot on the gas alone, the car needs a box that does');
    if (protocol.mode && !car.load.modes?.some((m) => m.id === protocol.mode)) throw new Error(`k2: the car has no mode ${protocol.mode}`);
    this.load = new VehicleLoad(
      protocol.kind === 'launch' || protocol.kind === 'pedal' ? car.load : protocol.kind === 'ramp' ? beforeRamp(car.load, car.load.chassis.core, protocol) : onCircle(car.load, car.load.chassis.core, protocol),
    );
    this.chassis = this.load.chassis as RoadChassis;
    this.damper = car.load.drivetrain.springs.anchor.indexOf(CRANK_SLOT);
    const { ids } = car.load.drivetrain.elements;
    const one = car.load.driveline?.vectoring?.[0];
    const prefixes = one?.prefix === '' ? (one.body.axle === 'front' ? ['', null] : [null, '']) : [FRONT, REAR];
    this.sides = prefixes.flatMap((p) => [SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT].map((id) => (p === null ? -1 : ids.indexOf(p + id))));
    this.coupling = ids.indexOf(COUPLING);
    this.knocks = Array.from(car.load.drivetrain.springs.lash).some((lash) => lash > 0) ? [] : null;
    this.sim = new EngineSim(car.engine);
    // A whole number of steps per sample.
    this.every = Math.ceil(K2_SAMPLE_S / (stepS ?? Math.min(K2_STEP_S, this.load.maxStepS())) - 1e-9);
    this.stepS = (K2_SAMPLE_S / this.every) as Seconds;
    this.sim.attach(new LoadedCrank<VehicleReadings>(car.map, this.load));
    this.sim.startImmediately();
    this.command({ kind: 'vehicle', action: 'road', gradeRad: 0 as Radians, surfaceMu: protocol.surfaceMu });
    if (protocol.lockCentre !== undefined) {
      this.command({ kind: 'vehicle', action: 'centreLock', locked: protocol.lockCentre });
      this.command({ kind: 'vehicle', action: 'axleDog', engaged: protocol.lockCentre });
    }
    if (protocol.centreClutch !== undefined) this.command({ kind: 'vehicle', action: 'centreClutch', level: protocol.centreClutch });
    if (protocol.sideSplit) this.command({ kind: 'vehicle', action: 'sideSplit', split: protocol.sideSplit });
    if (protocol.mode) this.command({ kind: 'vehicle', action: 'driveMode', mode: protocol.mode });
    this.ramp = protocol.kind === 'ramp' ? new RampDriver(this.load, car.map, (protocol.speedKmh / 3.6) as MetresPerS) : null;
    this.turn = protocol.kind === 'launch' || protocol.kind === 'ramp' || protocol.kind === 'pedal' ? null : new TurnDriver(this.load, car.map, (protocol.speedKmh / 3.6) as MetresPerS, protocol.kind === 'circle');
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
    return { sampleS: K2_SAMPLE_S, samples: this.rows.length, data, gears: [...this.car.names], to100KmhS: this.to100KmhS as Seconds | null, to100MS: this.to100MS as Seconds | null, overturned: this.overturned, spun: this.spun, steady: this.steady, ...(this.knocks ? { knocks: this.knocks } : {}) };
  }

  private command(cmd: LoadCommand): void {
    this.load.command(cmd);
  }

  private step(): void {
    if (this.turn) this.turnStep(this.turn);
    else if (this.ramp) this.rampStep(this.ramp);
    else if (this.protocol.kind === 'pedal') this.pedalStep(this.protocol);
    else this.launchStep();
  }

  private launchStep(): void {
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
    if (this.overturns()) return;
    this.since++;
    const from = this.t;
    this.t = this.since * h;
    const x = this.chassis.x - this.x0;
    if (this.to100KmhS === null && v >= HUNDRED) this.to100KmhS = from + (h * (HUNDRED - this.lastV)) / (v - this.lastV);
    if (this.to100MS === null && x >= STRIP_M) this.to100MS = from + (h * (STRIP_M - this.lastX)) / (x - this.lastX);
    this.lastV = v;
    this.lastX = x;
    if (this.slidOff()) {
      this.done = this.spun = true;
      return;
    }
    if (this.since % this.every !== 0) return;
    this.sample();
    const p = this.protocol as LaunchRun;
    this.done = this.t >= p.maxS || (v * 3.6 >= p.toKmh && x >= p.toM);
  }

  /** A step of the held pedal: first gear once the engine idles, and the foot down with the record's first sample. */
  private pedalStep(p: PedalRun): void {
    const h = this.stepS;
    if (!this.asked && this.steps * h >= IDLE_S) {
      this.asked = true;
      if (p.inFirst) this.command({ kind: 'vehicle', action: 'dctAuto', on: false });
      this.command({ kind: 'vehicle', action: 'gear', gear: this.car.names[0]! });
    }
    this.steps++;
    this.sim.step(h);
    if (Number.isNaN(this.t)) {
      const { control, vehicle } = this.load;
      if (!this.asked || control.gearIn(vehicle.solver) !== this.car.names[0]) return;
      this.sim.pedal = p.pedal;
      this.x0 = this.chassis.x;
      this.begin(true);
      return;
    }
    if (this.overturns()) return;
    this.since++;
    this.t = this.since * h;
    if (this.since % this.every !== 0) return;
    this.sample();
    this.done = this.t >= p.maxS - 1e-9;
  }

  /** Over on its side or its tail, by the lean from the plane of the road (ChassisSim.rolledOver): a steep ramp is neither. */
  private overturns(): boolean {
    if (!this.chassis.car.sim.rolledOver) return false;
    this.done = this.overturned = true;
    return true;
  }

  /** A step of the circle or the tight turn: the pedal, the car, and the moments of the protocol. */
  private turnStep(driver: TurnDriver): void {
    const h = this.stepS;
    const p = this.protocol as CircleRun | TightTurnRun;
    const { car } = this.chassis;
    if (this.steps * h >= IDLE_S) driver.step(this.sim, h);
    this.steps++;
    this.sim.step(h);
    // The hands stay where they are: the follower's steer for the next step is put aside.
    if (this.heldSteer !== null) car.steer = this.heldSteer;
    if (this.overturns()) {
      // Before the record: it is that one moment.
      if (Number.isNaN(this.t)) this.begin(false);
      return;
    }
    if (Number.isNaN(this.t)) {
      if (p.kind === 'circle') {
        const late = this.steps * h >= IDLE_S + GATHER_MAX_S;
        if (!driver.settled && !driver.lost && !late && !this.slidOff()) return;
      } else if (this.steps * h < IDLE_S || !(this.load.control.clamp > 0 && this.load.control.gearIn(this.load.vehicle.solver) !== 'N')) return;
      this.begin(p.kind !== 'circle' || driver.settled);
      return;
    }
    this.since++;
    this.t = this.since * h;
    if (p.kind === 'circle' && p.step && driver.foot === null && this.t >= p.step.atS) {
      driver.foot = p.step.pullG === undefined ? p.step.pedal : driver.pedalForThrust((p.step.pullG * G * car.chassis.massKg) as Newtons, this.sim.rpm);
      if (p.step.hands === 'held') this.heldSteer = car.steer;
    }
    if (p.kind === 'tight-turn' && p.coastAtS !== null && driver.foot === null && this.t >= p.coastAtS) driver.coast();
    if (p.kind === 'circle' && this.slidOff()) {
      this.done = this.spun = true;
      return;
    }
    if (this.since % this.every !== 0) return;
    this.sample();
    this.done = this.t >= p.maxS - 1e-9 || (p.kind === 'tight-turn' && driver.foot !== null && Math.abs(car.u) < STILL_MS);
  }

  /** A step up the ramp: the feet, the car, and what ends the run. */
  private rampStep(driver: RampDriver): void {
    const h = this.stepS;
    const p = this.protocol as RampRun;
    if (this.steps * h >= IDLE_S) driver.step(this.sim, h);
    this.steps++;
    this.sim.step(h);
    if (Number.isNaN(this.t)) {
      if (this.steps * h >= IDLE_S && this.load.control.clamp > 0 && this.load.control.gearIn(this.load.vehicle.solver) !== 'N') this.begin(true);
      return;
    }
    if (this.overturns()) return;
    this.since++;
    this.t = this.since * h;
    if (p.brake && this.brakedAt === Infinity && driver.stoodS >= p.brake.afterS) {
      this.brakedAt = this.t;
      driver.handbrake(p.brake.nm);
    }
    if (this.since % this.every !== 0) return;
    this.sample();
    const { bus } = this.load.vehicle;
    if (Number.isNaN(this.liftedX) && bus.fz.some((n) => n <= 0)) this.liftedX = this.chassis.x;
    const settled = driver.quietS >= SETTLED_S || driver.stoodS >= p.standsS + ROCKS_S;
    const stands = driver.stoodS >= p.standsS && settled && (!p.brake || this.t >= this.brakedAt + p.brake.nm / LEVER_NM_S + p.standsS);
    this.done = this.t >= p.maxS - 1e-9 || stands || this.chassis.x >= this.liftedX + p.pastM;
  }

  /** The record's first sample; `steady`: the car does what the protocol asks. */
  private begin(steady: boolean): void {
    this.steady = steady;
    this.t = 0;
    this.sample();
  }

  /** The car goes sideways past SPUN_RAD. */
  private slidOff(): boolean {
    const { car } = this.chassis;
    return Math.abs(car.v) > Math.abs(car.u) * Math.tan(SPUN_RAD) && Math.hypot(car.u, car.v) > 1;
  }

  /** The moment now, as a row of the record. */
  private sample(): void {
    const row = new Float64Array(K2_STRIDE);
    const { load, chassis, sim, car } = this;
    const s = load.vehicle.solver;
    const { bus } = load.vehicle;
    // The blows before the first sample are the standing car's.
    if (this.knocks && this.rows.length > 0 && s.lashEnergy > 0) this.knocks.push({ t: this.t as Seconds, joules: s.lashEnergy });
    s.lashEnergy = 0 as Joules;
    s.lashHits = 0;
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
    const heat = load.driveline?.brakes?.heatJ;
    if (heat && this.rows.length === 0) this.coldJ.set(heat);
    const body = chassis.car;
    row[carChannel('ay')] = pose.ay;
    row[carChannel('yawRate')] = body.r;
    row[carChannel('beta')] = body.sideSlip;
    row[carChannel('understeer')] = pose.steer - (body.chassis.wheelbaseM * body.r) / Math.max(chassis.v, UNDERSTEER_MIN_MS);
    row[carChannel('offset')] = chassis.driver.offset;
    row[carChannel('pedal')] = this.turn || this.ramp || this.protocol.kind === 'pedal' ? sim.pedal : 0;
    row[carChannel('shaftFrontRad')] = car.pinions[0] < 0 ? 0 : s.memberSpeed(car.pinions[0]);
    row[carChannel('shaftRearRad')] = car.pinions[1] < 0 ? 0 : s.memberSpeed(car.pinions[1]);
    row[carChannel('slopeN')] = this.ramp ? this.ramp.slopeN : 0;
    row[carChannel('pullN')] = this.ramp ? this.ramp.pullN : 0;
    const coupling = load.driveline?.coupling;
    if (coupling && this.coupling >= 0) {
      row[carChannel('couplingNm')] = coupling.capacity;
      row[carChannel('couplingSlip')] = s.slip[this.coupling]!;
      row[carChannel('apart')] = coupling.apart ? 1 : 0;
    }
    if (car.windup) {
      const nm = windupTorque(row[carChannel('shaftFrontNm')]! as NewtonMetres, row[carChannel('shaftRearNm')]! as NewtonMetres, car.windup.frontShare);
      row[carChannel('windupNm')] = nm;
      row[carChannel('windupJ')] = windupEnergy(nm, ...car.windup.stiffness);
    }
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
      row[wheelChannel('brakeNm', i)] = bus.brakeNm[i]!;
      row[wheelChannel('road', i)] = body.sim.road[i]!;
      if (heat) row[wheelChannel('brakeJ', i)] = heat[i]! - this.coldJ[i]!;
      const side = this.sides[i]!;
      if (side < 0) continue;
      row[wheelChannel('sideNm', i)] = s.command[side]!;
      row[wheelChannel('sideW', i)] = Math.abs(s.torque[side]! * s.slip[side]!);
    }
    this.rows.push(row);
  }
}
