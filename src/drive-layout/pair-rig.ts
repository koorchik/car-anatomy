// The cars of the scene «Two layouts side by side» (stage W6): one interface over the live rigs of the section, so that the
// same pedal, the same road and the same hill act on whatever two cars stand there. A car with both axles driven runs on
// AwdRig, one with a single driven axle on OneAxleFlow, one with motors on the electric drive of the core. The mechanical
// ones hold their engine at the same speed in first; a car with motors has no speed to hold and keeps to CRUISE_MS, about
// where the others end up.
//
// What a card or a panel says of a car is read here and nowhere else: the front axle's share of the pull from the
// torque at the hubs, whether the shaft along the car turns, and what the driveline loses between the gearbox's input
// (a motor's rotor) and the hubs, from the solver's own counters.
//
// No DOM, no text.

import { AWD_RIG_RPM, AWD_RIG_STEP, AwdRig } from '../drivetrain/awd-rig.ts';
import { CENTRE_FRONT, CENTRE_REAR, FRONT, overallRatio, REAR, type AwdDrive } from '../drivetrain/awd.ts';
import { VectoringControl, vectoringBodyOf, type VectoringInput } from '../drivetrain/control/vectoring.ts';
import { MotorControl } from '../drivetrain/control/motors.ts';
import { FRICTION, CRANK, elementIndex, memberIndex } from '../drivetrain/core.ts';
import { LOCKED } from '../drivetrain/solver.ts';
import type { AxleName, DrivelineRecords } from '../drivetrain/driveline.ts';
import { electricVehicle, type ElectricDrive } from '../drivetrain/electric.ts';
import { DIFF_CASE, PINION, PROP_FRONT, SIDE_LEFT, SIDE_RIGHT } from '../drivetrain/final-drive.ts';
import { mapValue } from '../engine/torque-map.ts';
import { sideClutchMaxNm } from '../drivetrain/vectoring-axle.ts';
import type { CarBody } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis } from '../vehicle/longitudinal.ts';
import { SURFACE_MU } from '../vehicle/surface.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { motorPowerShare, type DrivelineFrame } from './driveline-frame.ts';
import { OneAxleFlow } from './flow-rig.ts';

/** What both cars stand on. */
export type PairRoad = 'dry' | 'ice-front' | 'ice-rear';
export const PAIR_ROADS: readonly PairRoad[] = ['dry', 'ice-front', 'ice-rear'];

type Ground = 'dry' | 'ice';
const GROUNDS: Readonly<Record<PairRoad, readonly [Ground, Ground, Ground, Ground]>> = {
  dry: ['dry', 'dry', 'dry', 'dry'],
  'ice-front': ['ice', 'ice', 'dry', 'dry'],
  'ice-rear': ['dry', 'dry', 'ice', 'ice'],
};

/** What acts on both cars alike. */
export interface PairDrive {
  /** The pedal: the share of the engine's full torque the clutch lets in, or of the motors' full pull, 0–1. */
  throttle: number;
  road: PairRoad;
  /** The hill as tan θ, up. */
  grade: number;
}

/** A gentle hill, on which the drive goes on pulling after the car has caught up with its engine, and a light pedal. */
export const PAIR_START: Readonly<PairDrive> = { throttle: 0.2, road: 'dry', grade: 0.06 };
export const PAIR_RANGES = { throttle: { min: 0.05, max: 1, step: 0.05 }, grade: { min: 0, max: 0.3, step: 0.01 } } as const;

export interface PairReadings {
  /** Speed over the road, m/s. */
  v: number;
  /** What each axle's shafts bring to its hubs, as a force at the tyres, N. */
  frontN: number;
  rearN: number;
  /** The front axle's part of what pulls; NaN while nothing does. */
  frontShare: number;
  /** Speed of the shaft along the car, to the axle away from the engine, rpm of its own; null where no such shaft is. */
  propRpm: number | null;
  /** The axle that shaft goes to. */
  propFar: AxleName;
  /** Lost between the gearbox's input (a motor's rotor) and the hubs, W, and as a share of the power that came in; NaN without any. */
  lossW: number;
  lossShare: number;
}

/** A car of the pair on its rig. */
export interface PairCar {
  readonly id: string;
  /** The driver has a lever that brings the second axle in, and it is in. */
  readonly lever: boolean | null;
  setLever(on: boolean): void;
  readonly isGoing: boolean;
  apply(drive: PairDrive): void;
  go(on: boolean): void;
  restart(): void;
  advance(seconds: number): void;
  readings(out?: PairReadings): PairReadings;
  /** Angles, grounds, the devices' state and the glow of the shafts for DrivelineModel. */
  frame(out: DrivelineFrame): void;
}

/** The driver of a car with motors is off the pedal at this speed, m/s, and comes off it over EASE_MS before: the car settles near the speed of the others in first. */
export const CRUISE_MS = 5;
const EASE_MS = 2.5;
/** Of the weight, the pull at which an axle's shafts glow fully: a hill of 10 % climbed by one axle [illustration]. */
const GLOW_G = 0.1;
/** Less pull than this at the hubs, N, has no share to speak of. */
const LITTLE_N = 60;
/** The least window the losses are averaged over, s. */
const WINDOW_S = 1 / 60;
/** Over the rule's own time, for the plates to open and the dog to come out, s. */
const STAND_S = 0.3;
/**
 * A control that shares out the engine's torque is told a mean over this time, s [illustration]. A closed clutch at a held
 * engine speed carries whatever the driveline twists back with, and clamping by that swings the car to and fro for ever.
 */
const ENGINE_MEAN_S = 1;
const KEEP_ENGINE = Math.exp(-AWD_RIG_STEP / ENGINE_MEAN_S);
const HOLD_NM = 4000;
const HILL_HOLD_S = 3;
const RAD = Math.PI / 30;

const share = (v: number): number => Math.min(1, Math.max(0, v));

/** The axle the shaft along the car goes to: the one away from the engine. */
export const farAxle = (car: Pick<DrivelineRecords['car'], 'mount'>): AxleName => (car.mount.position === 'front' ? 'rear' : 'front');

/** Losses and power of the steps since the last window. */
class Meter {
  lossW = 0;
  inW = 0;
  private lossJ = 0;
  private inJ = 0;
  private s = 0;

  add(lossJ: number, inJ: number, h: number): void {
    this.lossJ += lossJ;
    this.inJ += inJ;
    this.s += h;
    if (this.s < WINDOW_S - h / 2) return;
    this.lossW = this.lossJ / this.s;
    this.inW = this.inJ / this.s;
    this.lossJ = this.inJ = this.s = 0;
  }

  reset(): void {
    this.lossW = this.inW = this.lossJ = this.inJ = this.s = 0;
  }
}

/** What every car reads alike off its wheels' bus. */
function readHubs(veh: VehicleStep, v: number, meter: Pick<Meter, 'lossW' | 'inW'>, propRpm: number | null, propFar: AxleName, out?: PairReadings): PairReadings {
  const { driveNm, rEff } = veh.bus;
  const res = out ?? ({} as PairReadings);
  const at = (i: number): number => driveNm[i]! / rEff[i]!;
  res.v = v;
  res.frontN = at(0) + at(1);
  res.rearN = at(2) + at(3);
  const [f, r] = [Math.max(0, res.frontN), Math.max(0, res.rearN)];
  res.frontShare = f + r > LITTLE_N ? f / (f + r) : Number.NaN;
  res.propRpm = propRpm;
  res.propFar = propFar;
  res.lossW = meter.lossW;
  res.lossShare = meter.inW > 50 ? share(meter.lossW / meter.inW) : Number.NaN;
  return res;
}

/** The shafts' glow from the same hubs: a halfshaft by its wheel, the shaft to an axle by both. */
function glow(veh: VehicleStep, massKg: number, out: DrivelineFrame): void {
  const { driveNm, rEff } = veh.bus;
  const full = massKg * G * GLOW_G;
  const wheels = out.glowWheels as number[];
  for (let i = 0; i < WHEELS; i++) wheels[i] = share(Math.abs(driveNm[i]! / rEff[i]!) / (full / 2));
  out.glowFront = (wheels[0]! + wheels[1]!) / 2;
  out.glowRear = (wheels[2]! + wheels[3]!) / 2;
}

/** A car whose engine turns both axles, or with a lever, one of them until it is pulled. */
export class BothAxlesCar implements PairCar {
  readonly id: string;
  readonly rig: AwdRig;
  private readonly far: AxleName;
  private readonly meter = new Meter();
  private carryS = 0;
  private solver: object | null = null;
  private friction: number[] = [];
  private crank = 0;
  private clutch = 0;
  /** What the shaft to the far axle turns with. */
  private prop = 0;
  private vectoring: Array<{ control: VectoringControl; axle: 0 | 1; max: number }> = [];
  /** The engine's torque as a control of side clutches is told it, N·m. */
  private engineNm = 0;
  private readonly asked: VectoringInput = { v: 0, ax: 0, ay: 0, steerRad: 0, driveNm: 0 };

  /** `build` gives the car as made: nothing here puts another device between its axles. */
  constructor(build: () => AwdDrive) {
    this.rig = new AwdRig({ build });
    this.rig.holdToPull = true;
    const { car } = this.rig.ad;
    this.id = car.id;
    this.far = farAxle(car);
    this.settle();
  }

  get lever(): boolean | null {
    return this.rig.ad.awd.centre.partTime === undefined ? null : this.rig.mode === 'locked';
  }

  setLever(on: boolean): void {
    if (this.lever !== null) this.rig.setMode(on ? 'locked' : 'open');
  }

  get isGoing(): boolean {
    return this.rig.isGoing;
  }

  apply({ throttle, road, grade }: PairDrive): void {
    const { rig } = this;
    GROUNDS[road].forEach((g, k) => rig.setGround(k, g));
    rig.setGrade(grade);
    rig.setInput(throttle * mapValue(rig.ad.map, rig.ad.map.wotNm, AWD_RIG_RPM));
  }

  go(on: boolean): void {
    this.rig.go(on);
  }

  restart(): void {
    const going = this.rig.isGoing;
    this.rig.go(false);
    this.rig.restart();
    this.settle();
    this.rig.go(going);
  }

  /**
   * One step, so that a car that has not moved yet has its loads. One that lets an axle go while nobody needs it stands
   * for that long first, as at a kerb: with a light foot it then moves off on its own axle alone.
   */
  private settle(): void {
    const { device } = this.rig.ad.centre;
    const rule = device.kind === 'coupling' ? (device.decouple ?? device.letGo) : undefined;
    this.meter.reset();
    this.carryS = 0;
    for (let n = rule ? Math.ceil((rule.holdS + STAND_S) / AWD_RIG_STEP) : 1; n > 0; n--) this.step();
  }

  advance(seconds: number): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / AWD_RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * AWD_RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
  }

  /** The controls and the elements of the drivetrain the rig has now: a restart builds another. */
  private take(): void {
    const { rig } = this;
    const { solver } = rig.veh;
    if (this.solver === solver) return;
    this.solver = solver;
    const { core } = solver;
    this.crank = memberIndex(core, CRANK);
    this.clutch = elementIndex(core, rig.ad.gears[0]!.clutch);
    this.friction = core.elements.ids.flatMap((_, e) => (core.elements.kind[e] === FRICTION && e !== this.clutch ? [e] : []));
    const { centre } = rig.ad;
    const far = this.far === 'front' ? FRONT : REAR;
    // Ahead of a coupling on the far axle's nose the shaft turns with the near axle.
    const id = centre.device.kind === 'coupling' && centre.place !== 'gearbox' ? (this.far === 'front' ? CENTRE_REAR : CENTRE_FRONT) : core.members.includes(far + PROP_FRONT) ? far + PROP_FRONT : far + PINION;
    this.prop = memberIndex(core, id);
    this.vectoring = ([[rig.ad.front, 'front', FRONT, 0], [rig.ad.rear, 'rear', REAR, 1]] as const).flatMap(([parts, name, prefix, axle]) =>
      parts.vectoring ? [{ control: new VectoringControl(solver, parts.vectoring, vectoringBodyOf(rig.ad.car, name), prefix), axle, max: sideClutchMaxNm(parts.vectoring) }] : []);
  }

  private step(): void {
    this.take();
    const { rig, friction, clutch, crank, vectoring, asked } = this;
    const { solver } = rig.veh;
    if (vectoring.length) {
      asked.v = rig.chassis.v;
      asked.ax = rig.chassis.ax;
      const nm = rig.isGoing ? Math.abs(solver.torque[clutch]!) : 0;
      this.engineNm = solver.state[clutch] === LOCKED ? nm + (this.engineNm - nm) * KEEP_ENGINE : nm;
      asked.driveNm = this.engineNm * overallRatio(rig.ad, rig.ad.gears[0]!.name);
      for (const { control } of vectoring) control.step(solver, AWD_RIG_STEP, asked);
    }
    const slipped = solver.energy[clutch]!;
    let loss = -solver.lossEnergy;
    for (const e of friction) loss -= solver.energy[e]!;
    rig.step();
    loss += solver.lossEnergy;
    for (const e of friction) loss += solver.energy[e]!;
    const engine = AWD_RIG_STEP * solver.driveTorque[crank]! * solver.memberSpeed(crank);
    this.meter.add(loss, engine - (solver.energy[clutch]! - slipped), AWD_RIG_STEP);
  }

  /** Speed of the shaft to the far axle, rpm. */
  private get propRpm(): number {
    this.take();
    return Math.abs(this.rig.veh.solver.memberSpeed(this.prop)) / RAD;
  }

  readings(out?: PairReadings): PairReadings {
    return readHubs(this.rig.veh, this.rig.chassis.v, this.meter, this.propRpm, this.far, out);
  }

  frame(out: DrivelineFrame): void {
    this.rig.frame(out);
    glow(this.rig.veh, this.rig.massKg, out);
    if (!this.vectoring.length) return;
    const held = (out.sideClutches ??= [0, 0, 0, 0]) as number[];
    for (const { control, axle, max } of this.vectoring) {
      held[2 * axle] = control.left / max;
      held[2 * axle + 1] = control.right / max;
    }
  }
}

/** A car with one driven axle. */
export class OneAxleCar implements PairCar {
  readonly id: string;
  readonly lever = null;
  readonly flow: OneAxleFlow;
  /** The rear final drive's pinion, on the shaft along the car; −1 without one. */
  private readonly pinion: number;
  private readonly power = { lossW: 0, inW: 0 };

  constructor(records: DrivelineRecords, cgHeightM: number) {
    this.flow = new OneAxleFlow(records, { cgHeightM });
    this.id = records.car.id;
    const { veh } = this.flow.rig;
    this.pinion = veh.propshaft >= 0 ? memberIndex(veh.solver.core, PINION) : -1;
  }

  setLever(): void {}

  get isGoing(): boolean {
    return this.flow.isGoing;
  }

  apply({ throttle, road, grade }: PairDrive): void {
    this.flow.apply({ ...this.flow.stock, grounds: GROUNDS[road], grade, input: throttle });
  }

  go(on: boolean): void {
    this.flow.go(on);
  }

  restart(): void {
    this.flow.restart();
  }

  advance(seconds: number): void {
    this.flow.advance(seconds);
  }

  readings(out?: PairReadings): PairReadings {
    const { power, pinion } = this;
    const { flow, rig } = this.flow;
    power.lossW = flow.gearboxW + flow.finalDriveW + flow.deviceW;
    power.inW = flow.engineW - flow.clutchW;
    return readHubs(rig.veh, rig.chassis.v, power, pinion < 0 ? null : Math.abs(rig.veh.solver.memberSpeed(pinion)) / RAD, 'rear', out);
  }

  frame(out: DrivelineFrame): void {
    this.flow.frame(out);
    const { veh, chassis } = this.flow.rig;
    glow(veh, chassis.spec.roadLoad.massKg, out);
    if (this.flow.axle === 'front') out.glowRear = 0;
    else out.glowFront = 0;
  }
}

/** A car with a motor on each axle that has one. */
export class MotorsCar implements PairCar {
  readonly id: string;
  readonly lever = null;
  private readonly drive: ElectricDrive;
  private veh!: VehicleStep;
  private chassis!: LongitudinalChassis;
  private control!: MotorControl;
  private readonly meter = new Meter();
  private pedal: PairDrive = PAIR_START;
  private going = false;
  private goneAt = 0;
  private holding = false;
  private carryS = 0;
  private readonly roads: [number, number, number, number] = [0, 0, 0, 0];
  /** The members the model turns by, an axle with a motor each. */
  private axles: Array<{ a: 0 | 1; pinion: number; diffCase: number; left: number; right: number }> = [];

  constructor(car: CarBody, drive: ElectricDrive) {
    this.id = car.id;
    this.drive = drive;
    this.restart();
  }

  setLever(): void {}

  get isGoing(): boolean {
    return this.going;
  }

  apply(drive: PairDrive): void {
    this.pedal = drive;
    const { chassis } = this;
    chassis.gradeRad = Math.atan(drive.grade);
    GROUNDS[drive.road].forEach((g, k) => (chassis.surfaceMu[k] = SURFACE_MU[g]));
  }

  go(on: boolean): void {
    if (on === this.going) return;
    this.going = on;
    this.goneAt = this.veh.time;
    this.holding = on && this.pedal.grade > 0;
  }

  restart(): void {
    const { going } = this;
    this.chassis = new LongitudinalChassis({ ...this.drive.body.chassis });
    this.veh = electricVehicle(this.drive, this.chassis);
    this.control = new MotorControl(this.drive.control);
    const { core } = this.veh.solver;
    this.axles = ([[0, FRONT, this.control.front], [1, REAR, this.control.rear]] as const).flatMap(([a, prefix, motor]) => {
      const at = (id: string): number => memberIndex(core, prefix + id);
      return motor ? [{ a, pinion: at(PINION), diffCase: at(DIFF_CASE), left: at(SIDE_LEFT), right: at(SIDE_RIGHT) }] : [];
    });
    this.meter.reset();
    this.roads.fill(0);
    this.carryS = 0;
    this.going = false;
    this.apply(this.pedal);
    this.step();
    if (going) this.go(true);
  }

  advance(seconds: number): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / AWD_RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * AWD_RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
  }

  private step(): void {
    const { veh, chassis, control } = this;
    const { solver, bus } = veh;
    const h = AWD_RIG_STEP;
    control.pedal = this.going ? this.pedal.throttle * share((CRUISE_MS - chassis.v) / EASE_MS) : 0;
    if (this.holding && (this.pulls() || veh.time - this.goneAt >= HILL_HOLD_S)) this.holding = false;
    bus.brakeNm.fill(this.going ? 0 : HOLD_NM);
    if (this.holding) bus.brakeNm[2] = bus.brakeNm[3] = HOLD_NM;
    control.step(solver, bus, { v: chassis.v, ax: chassis.ax, gradeRad: chassis.gradeRad }, h);
    const lost = solver.lossEnergy;
    for (let k = 0; k < WHEELS; k++) this.roads[k]! += h * chassis.v;
    veh.step(h);
    this.meter.add(solver.lossEnergy - lost, h * control.powerW, h);
  }

  /** Whether the motors would push harder than the hill holds the car back, each wheel up to about what its tyre holds. */
  private pulls(): boolean {
    const { bus } = this.veh;
    const { a, massKg } = this.chassis.spec.roadLoad;
    let push = 0;
    for (let i = 0; i < WHEELS; i++) if (bus.fz[i]! > 0) push += Math.min(bus.driveNm[i]! / bus.rEff[i]!, bus.surfaceMu[i]! * bus.fz[i]!);
    return push > a + massKg * G * Math.sin(this.chassis.gradeRad);
  }

  readings(out?: PairReadings): PairReadings {
    return readHubs(this.veh, this.chassis.v, this.meter, null, 'rear', out);
  }

  frame(out: DrivelineFrame): void {
    const { solver, bus } = this.veh;
    const { angles } = out;
    const motors = (out.motors ??= [0, 0]) as [number, number];
    motors.fill(0);
    for (const ix of this.axles) {
      const motor = (ix.a === 0 ? this.control.front : this.control.rear)!;
      motors[ix.a] = motorPowerShare(motor.nm, motor.omega, motor.spec.limits.maxW / 1000);
      const axle = angles.axles[ix.a]!;
      axle.prop = solver.memberAngle(motor.spec.motor);
      axle.pinion = solver.memberAngle(ix.pinion);
      axle.diffCase = solver.memberAngle(ix.diffCase);
      axle.sides[0] = solver.memberAngle(ix.left);
      axle.sides[1] = solver.memberAngle(ix.right);
    }
    for (let k = 0; k < WHEELS; k++) {
      angles.wheels[k] = bus.angle[k]!;
      angles.roads[k] = this.roads[k]!;
    }
    out.grounds = GROUNDS[this.pedal.road];
    glow(this.veh, this.chassis.spec.roadLoad.massKg, out);
  }
}
