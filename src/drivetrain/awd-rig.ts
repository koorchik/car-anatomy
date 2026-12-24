// The rig of the four-wheel drives (stage K16b, demonstration 14; the scenes of #/drivetrains/<layout> now): an AWD car's own drive on the longitudinal chassis,
// each of the four wheels on its own ground (dry, ice or in the air), a grade, the centre device switched (the gears
// alone, locked, a Torsen or a coupling for comparison) and, on a car with a transfer case, the range. As on the
// differential page (diff-rig.ts) the engine is held at a steady speed in first, so what happens to the wheels is the
// driveline's: the clutch closes over CLUTCH_CLOSE_S and then the gearbox output turns at a fixed speed. On a grade the
// rear brakes hold the car while the clutch closes, so the front wheels on ice are spinning before it is let go, as in
// the core's tests (drivetrain-awd).
//
// The layout pages (src/drive-layout/awd-flow.ts) ask more of it than the demonstration does: the torque at the
// gearbox's input in place of the clutch closed for good (setInput), the visitor's masses (setMass), any driveline of
// the car instead of a centre mode's (setBuild), the DCCD's level, and a hill hold that lets go as soon as the car
// pulls. The pair of cars side by side asks for a foot that eases the clutch in (easesIn). The scene of the couplings (coupling-timeline.ts) adds the driver's brake pedal (setPedal) and a viscous coupling
// with its hump. All of it is off until it is asked for, so that the demonstration's figures stay what they were.
//
// The limit grade with the front axle on ice is iceFrontLimitGrade (awd-figures.ts), the number the core's test holds
// the dynamics to; the page reads it from here for each centre device.
//
// No DOM and no text: the page and the tests run it. The car's drive comes from a builder (src/data/car-drive.ts), so
// this core file imports no data.

import { mapValue } from '../engine/torque-map.ts';
import {
  CrankRpm, JoulesPerKelvin, KelvinDifference, type Kilograms, type KilogramSquareMetres, type Metres, MetresPerS, MetresPerS2, NewtonMetres,
  NewtonMetreSecondsPerRad, type Newtons, type Plain, RAD_S_PER_RPM, Radians, type RadPerS, Seconds, type WheelNm, type WheelRadPerS,
} from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import {
  awdVehicle, CENTRE_CASE, CENTRE_CLUTCH, CENTRE_FRONT, CENTRE_HUMP, CENTRE_LOCK, CENTRE_REAR, COUPLING, couplingIds, FRONT, FRONT_SHAFT, humpOf, overallRatio, primaryRadius, RANGE_HIGH_GEAR, RANGE_LOW_GEAR, REAR, REAR_SHAFT, setCentreClutch, setCentreLock,
  setDiffLock, setPartTime, setRange, type AwdDrive, type AwdDriveOptions, type Range,
} from './awd.ts';
import { awdWheelForceN, iceFrontLimitGrade } from './awd-figures.ts';
import type { CarGear } from './car-model.ts';
import { primaryAxle, type CentreDef } from './awd-car.ts';
import { BrakeControl, brakeControlSpec } from './control/brakes.ts';
import { CouplingControl, type AxleHold } from './control/coupling.ts';
import type { CouplingMode } from './control/drive-mode.ts';
import { ViscousHumpControl } from './control/viscous-hump.ts';
import { directSpin, VectoringControl, vectoringBodyOf, type VectoringInput } from './control/vectoring.ts';
import { CRANK, DISC, elementIndex, memberIndex } from './core.ts';
import type { RigMass, WheelGround } from './diff-rig.ts';
import type { BrakeControlDef } from './driveline-record.ts';
import { DIFF_CASE, PINION, PROP_FRONT, SIDE_LEFT, SIDE_RIGHT } from './final-drive.ts';
import { handOverNm } from './held-engine.ts';
import { LOCKED } from './solver.ts';

/** What a wheel stands on. */
export type AwdGround = WheelGround;

/**
 * The centre device in the scene: the car's gears with the lock open or closed, a Torsen 50:50 (TORSEN_TBR) or a
 * Haldex-type coupling for comparison. A coupling car (the GR Yaris) has only its coupling, or it held open; a layout page may put a
 * viscous coupling in its place (edit-awd.ts), which nothing commands. 'self-locking' is the car's own gears with their own
 * torque-sensing lock, as Audi's planetary centre has it: only a car made with one offers it, and 'open' is then the same
 * gears without the lock.
 */
export type CentreMode = 'open' | 'locked' | 'torsen' | 'coupling' | 'viscous' | 'self-locking';

/** What the rig writes into the frame of a drawn driveline (DrivelineFrame of src/drive-layout/driveline-frame.ts). */
export interface RigFrame {
  angles: { engine?: Radians; centreCase: Radians; axles: { prop: Radians }[] };
  grounds: readonly string[];
  mode?: CentreMode;
  range: Range;
  locked: boolean;
  coupling: number;
  decoupled?: boolean;
}

/** The scene's step, s, the engine's held speed, rpm, and the clutch's closing time, s (the core tests' launch). @source drivetrains/numerics */
export const AWD_RIG_STEP = Seconds(1 / 3000);
/** @source drivetrains/rig-drivers */
export const AWD_RIG_RPM = CrankRpm(2000);
/** @source drivetrains/rig-drivers */
export const AWD_CLUTCH_CLOSE_S = Seconds(1.5);
/** On a grade the rear brakes hold the car this long, s (drivetrain-awd: the front is spinning before it is let go). @source drivetrains/rig-drivers */
export const AWD_HILL_HOLD_S = Seconds(3);
/**
 * The Torsen centre of the comparison: 50:50 gears that give the axle with grip up to three times the other's torque, the
 * 75 % Audi states for the Torsen of its first cars, the 80 quattro of 1986 (docs/research/drivetrains.md §6.4). Its later
 * centres, the planetary ones with up to 80 and 85 %, are not 50:50.
 * @source drivetrains/torsen-centre
 */
export const TORSEN_TBR = 3;
/** The comparison coupling on a car with centre gears: capacity at the gearbox output, N·m, and lag, s [estimates]. @source drivetrains/comparison-coupling */
export const DEMO_COUPLING = { maxNm: NewtonMetres(1200), lagS: Seconds(0.15), control: 'slip' } as const;
/** The time of the engine's mean torque (AwdRig.meanDrive), s [illustration]. */
const ENGINE_MEAN_S = 1;
const KEEP_ENGINE = Math.exp(-AWD_RIG_STEP / ENGINE_MEAN_S);
/** @source drivetrains/rig-drivers */
const HOLD_NM = 4000;
const SLOTS = [FL, FR, RL, RR] as const;

export interface AwdRigOptions {
  /** The car's drive with other options: buildAwdDrive(car, o). */
  build(o: AwdDriveOptions): AwdDrive;
}

/** A forward gear by its name, the creeper of a box that has one among them. */
export const gearNamed = (ad: AwdDrive, name: string): CarGear | undefined => ad.gears.find((g) => g.name === name) ?? (ad.crawler?.name === name ? ad.crawler : undefined);

/** Whether the car's own centre gears lock by themselves, by shares of the torque they carry that its record has. */
const locksItself = ({ lockToFront }: CentreDef): boolean => lockToFront !== undefined;

/** The centre devices a car offers: a coupling car its coupling and the coupling held open; a car with gears all four, after its own when they lock themselves. */
export function centreModes(ad: AwdDrive): CentreMode[] {
  if (locksItself(ad.awd.centre)) return ['self-locking', 'open', ...(ad.awd.centre.lock ? (['locked'] as const) : []), 'torsen', 'coupling'];
  // One shaft to both axles (THROUGH_SHAFT): the clutches of the rear wheels take the place of any centre.
  if (ad.awd.centre.device.kind === 'locked') return ['locked'];
  if (ad.awd.centre.device.kind === 'coupling') return ['coupling', 'open'];
  return ad.awd.centre.lock ? ['open', 'locked', 'torsen', 'coupling'] : ['open', 'torsen', 'coupling'];
}

/** The car's own centre device, as the page names it first; a part-time car starts with its dog as the record has it. */
export function ownCentreMode(ad: AwdDrive): CentreMode {
  if (ad.awd.centre.partTime?.engaged || ad.awd.centre.device.kind === 'locked') return 'locked';
  if (locksItself(ad.awd.centre)) return 'self-locking';
  return ad.awd.centre.device.kind === 'coupling' ? 'coupling' : 'open';
}

/**
 * The viscous coupling a page puts between the axles. No maker publishes these [estimates]: the coefficient gives the
 * front axle about 200 N·m while the rear one spins on ice in first, and the heat capacity is that of the plates and
 * the fluid alone, so that the hump comes after a couple of seconds of such slip.
 * @source drivetrains/viscous-figures
 */
export const DEMO_VISCOUS = {
  kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(5),
  hump: { maxNm: NewtonMetres(700), onK: KelvinDifference(40), offK: KelvinDifference(15), heatJPerK: JoulesPerKelvin(300), coolingS: Seconds(20) },
} as const;

/** The build options of a centre mode on this car. */
export function centreOptions(ad: AwdDrive, mode: CentreMode): Partial<CentreDef> | undefined {
  const own = ad.awd.centre;
  if (own.device.kind === 'coupling' || own.device.kind === 'locked') return undefined;
  // The comparison takes the place of whatever the car has between its outputs: its lock's own values, its overspeed, its dog.
  const bare = { lockToFront: undefined, lockToRear: undefined, overspeed: undefined };
  switch (mode) {
    case 'self-locking':
      return undefined;
    case 'open':
    case 'locked':
      // The car's own gears; the lock is a command (setCentreLock).
      if (primaryAxle(own) === null) return { ...bare, device: { kind: 'open' }, lock: own.lock || mode === 'locked' };
      // No gears: with nothing between the outputs one axle drives alone, and the lock is a part-time dog.
      return { ...bare, device: { kind: 'open' }, lock: true, clutchNm: undefined, partTime: own.partTime ?? { engaged: false } };
    case 'torsen':
      return { ...bare, device: { kind: 'torsen', tbr: TORSEN_TBR }, frontShare: 0.5, lock: false, partTime: undefined };
    case 'coupling':
      return { ...bare, device: { kind: 'coupling', ...DEMO_COUPLING }, frontShare: 1, lock: false, partTime: undefined };
    case 'viscous':
      return { ...bare, device: DEMO_VISCOUS, frontShare: 1, lock: false, partTime: undefined };
  }
}

/** The front shares the car's own centre gears can come to: the one they are cut for, or as far as their lock moves it each way. */
export function ownShareRange({ frontShare, lockToFront = 0, lockToRear = 0 }: Pick<CentreDef, 'frontShare' | 'lockToFront' | 'lockToRear'>): readonly [number, number] {
  return [frontShare - lockToRear, frontShare + lockToFront];
}

/**
 * The steepest grade the car climbs with its front axle on ice and the rear dry, for a centre mode: the open gears
 * give the rear s_r/s_f of the front's ice force, gears that lock themselves the most their lock adds to the rear, the
 * Torsen TBR times the ice force, the locked centre all the rear tyres hold.
 * `share`: what a surface holds under other tyres, of the car's own dry friction (SURFACE_MU without them).
 * Null for a coupling, whose rear gets the coupling's capacity rather than a share.
 */
export function iceLimitGrade(ad: AwdDrive, mode: CentreMode, share: (surface: SurfaceId) => number = (s) => SURFACE_MU[s]): number | null {
  const limit = (frontShare = ad.centre.frontShare): number => iceFrontLimitGrade(ad, frontShare, share('ice'), share('dry'));
  switch (mode) {
    case 'self-locking':
      return limit(ownShareRange(ad.awd.centre)[0]);
    case 'open':
      return ad.awd.centre.device.kind === 'coupling' ? limit(ad.awd.centre.frontShare === 0 ? 0 : 1 - 1e-9) : limit();
    case 'locked':
      return limit(1e-9);
    case 'torsen':
      return limit(1 / (1 + TORSEN_TBR));
    case 'coupling':
    case 'viscous':
      return null;
  }
}

/** The steady force at the four tyres at full load in first at the held engine speed, high and low range, N. */
export function rangeForces(ad: AwdDrive, rpm = AWD_RIG_RPM): { high: Newtons; low: Newtons | null } {
  const first = ad.gears[0]!;
  const v = (range: Range) => ((rpm * RAD_S_PER_RPM) / overallRatio(ad, first.name, range)) * primaryRadius(ad);
  return {
    high: awdWheelForceN(ad, first, v('high') as MetresPerS, 'high')!,
    low: ad.awd.transfer ? awdWheelForceN(ad, first, v('low') as MetresPerS, 'low')! : null,
  };
}

/** The driver's brake pedal: what it puts on each wheel of the front and of the rear axle, N·m. The clutch is let out with it. */
export interface RigPedal {
  readonly frontNm: NewtonMetres;
  readonly rearNm: NewtonMetres;
}

/** What the page reads from the scene each frame; wheels in the order FL, FR, RL, RR. */
export interface AwdReadings {
  time: Seconds;
  v: MetresPerS;
  ax: MetresPerS2;
  omega: [WheelRadPerS, WheelRadPerS, WheelRadPerS, WheelRadPerS];
  torque: [WheelNm, WheelNm, WheelNm, WheelNm];
  force: [Newtons, Newtons, Newtons, Newtons];
  /** Wheel centre speed minus the road under it, ω·r − v, m/s. */
  slip: [MetresPerS, MetresPerS, MetresPerS, MetresPerS];
  /** The centre outputs, rad/s, and the torque in the shafts to each axle, N·m. */
  frontOmega: RadPerS;
  rearOmega: RadPerS;
  frontShaftNm: NewtonMetres;
  rearShaftNm: NewtonMetres;
  /** The driver's lock closed and holding. */
  locked: boolean;
  /** The coupling’s capacity, N·m; zero without one. */
  couplingNm: NewtonMetres;
  range: Range;
}

/** Angles the 3D turns its parts by, rad: the centre and both axles (pinion, case, side gears), the wheels. */
export interface AwdAngles {
  output: Radians;
  rangeHigh: Radians;
  rangeLow: Radians;
  centreCase: Radians;
  centreFront: Radians;
  centreRear: Radians;
  axles: Array<{ prop: Radians; pinion: Radians; diffCase: Radians; sides: [Radians, Radians] }>;
  wheels: [Radians, Radians, Radians, Radians];
  /** Distance each wheel's centre has gone along the road, m. */
  roads: [Metres, Metres, Metres, Metres];
}

export const newAwdAngles = (): AwdAngles => ({
  output: 0 as Radians, rangeHigh: 0 as Radians, rangeLow: 0 as Radians, centreCase: 0 as Radians, centreFront: 0 as Radians, centreRear: 0 as Radians,
  axles: [0, 1].map(() => ({ prop: 0 as Radians, pinion: 0 as Radians, diffCase: 0 as Radians, sides: [0 as Radians, 0 as Radians] })),
  wheels: [0 as Radians, 0 as Radians, 0 as Radians, 0 as Radians],
  roads: [0 as Metres, 0 as Metres, 0 as Metres, 0 as Metres],
});

/**
 * The scene: one AWD car, rebuilt when the centre device or the axle differentials change, standing until it is told
 * to go. The grounds, the grade and the range keep the motion going; a new device starts again from rest.
 * @source drivetrains/rig-drivers
 */
export class AwdRig {
  private readonly o: AwdRigOptions;
  mode: CentreMode;
  /** The axles' own differentials, or open ones on both (demonstration 14, the diagonal lift). */
  openAxles = false;
  ad!: AwdDrive;
  veh!: VehicleStep;
  chassis!: LongitudinalChassis;
  /** What the brakes do for the driveline (control/brakes.ts), with their heat; null without it. */
  brakes: BrakeControl | null = null;
  private brakeDef: BrakeControlDef | null = null;
  /** The engine's held speed, rpm. */
  rpm = AWD_RIG_RPM;
  /** The hill hold lets go as soon as the drive can beat the grade (pulls), not after AWD_HILL_HOLD_S. */
  holdToPull = false;
  /** The foot eases the clutch in over the last of its slip (held-engine.ts), so the car settles at the engine's speed without a jolt; off where the scene measures how hard it pulls. */
  easesIn = false;
  /**
   * The control of the clutches for each wheel is told the engine's torque as a mean over ENGINE_MEAN_S, not the shafts'
   * at each step: at a held engine speed a closed clutch carries whatever the driveline twists back with, and with a
   * light foot clamping by that swings the car to and fro for ever.
   */
  meanDrive = false;
  private engineNm = 0;
  private coupling: CouplingControl | null = null;
  private couplingMode: CouplingMode | null = null;
  /** The heat and the touching plates of a viscous coupling between the axles; null without one that has a hump. */
  hump: ViscousHumpControl | null = null;
  private pedal: RigPedal | null = null;
  /** The control of a rear axle with a clutch for each wheel, going straight; null without one. */
  vectoring: VectoringControl | null = null;
  /** What it reads: the shafts' torque at the wheels is the last step's. */
  private readonly turn: VectoringInput = { v: MetresPerS(0), ax: MetresPerS2(0), ay: MetresPerS2(0), steerRad: Radians(0), driveNm: NewtonMetres(0), spin: 0, throttle: 0 };
  /** A driveline of the caller's in place of a centre mode's, the torque let in, the masses, the centre clutch's level. */
  private custom: AwdDriveOptions | null = null;
  private inputNm: number | null = null;
  private mass: RigMass = {};
  private level = 0;
  /** The gear the rig drives in, null for first, and the driver's lock of the rear differential. */
  private gearName: string | null = null;
  private rearLockValue = false;
  private axleHoldValue: AxleHold = null;
  private readonly grounds: [AwdGround, AwdGround, AwdGround, AwdGround] = ['dry', 'dry', 'dry', 'dry'];
  private shareOf: (surface: SurfaceId) => number = (surface) => SURFACE_MU[surface];
  private gradeValue = 0;
  private rangeValue: Range = 'high';
  private going = false;
  private goneAt = 0;
  private holdS = 0;
  private readonly roads: [number, number, number, number] = [0, 0, 0, 0];
  private carryS = 0;
  private ix!: {
    output: number; rangeHigh: number; rangeLow: number; centreCase: number; front: number; rear: number; clutch: number; /** The clutch's kinetic torque at full clamp, N·m. */ clutchNm: number;
    lock: number; centreClutch: number; coupling: number;
    frontShaft: number; rearShaft: number; axles: Array<{ prop: number; pinion: number; diffCase: number; left: number; right: number }>;
  };

  constructor(o: AwdRigOptions) {
    this.o = o;
    this.ad = o.build({});
    this.mode = ownCentreMode(this.ad);
    this.rebuild();
  }

  get isGoing(): boolean {
    return this.going;
  }

  get modes(): CentreMode[] {
    return centreModes(this.ad);
  }

  get hasLowRange(): boolean {
    return this.ad.awd.transfer !== null;
  }

  /** Switches the centre device (and the axle differentials): the car stands again on the same road. */
  setMode(mode: CentreMode, openAxles = this.openAxles): void {
    if (!this.modes.includes(mode)) throw new Error(`awd rig: ${this.ad.car.id} has no ${mode} centre`);
    if (mode === this.mode && openAxles === this.openAxles) return;
    const rebuildNeeded = !(this.sameBuild(mode, this.mode) && openAxles === this.openAxles);
    this.mode = mode;
    this.openAxles = openAxles;
    if (rebuildNeeded) {
      const wasGoing = this.going;
      this.rebuild();
      if (wasGoing) this.go(true);
    } else this.applyCommands();
  }

  /**
   * A driveline of the caller's own making, with `mode` for the commands: 'locked' closes the lock, 'coupling' lets the
   * coupling work. Other options are another drivetrain, and the car stands again; null goes back to the centre modes.
   */
  setBuild(o: AwdDriveOptions | null, mode: CentreMode): void {
    const same = JSON.stringify(o) === JSON.stringify(this.custom);
    this.custom = o;
    this.mode = mode;
    if (same) {
      this.applyCommands();
      return;
    }
    const wasGoing = this.going;
    this.rebuild();
    if (wasGoing) this.go(true);
  }

  /** The set centre clutch's level, 0 to 1 of its capacity (the DCCD's dial); a car without one has nothing to set. */
  setCentreLevel(level: number): void {
    this.level = level;
    if (this.ix.centreClutch >= 0) setCentreClutch(this.veh.solver, level);
  }

  /** The drive mode's part in the coupling's control (control/drive-mode.ts), or null for the car's own; the motion goes on. */
  setCouplingMode(mode: CouplingMode | null): void {
    this.couplingMode = mode;
    if (this.coupling) this.coupling.mode = mode;
  }

  /** What the coupling's control asks for now, N·m; 0 without one or while it is held open. */
  get couplingAim(): NewtonMetres {
    return this.coupling && this.mode === 'coupling' ? this.coupling.aim : 0 as NewtonMetres;
  }

  /**
   * The gear the car drives in, by its name: a forward gear or the creeper of a box that has one; null is first. It
   * changes only standing, as a creeper does: the car starts again from rest, going if it went.
   */
  setGear(name: string | null): void {
    if (name === this.gearName) return;
    if (name !== null && !gearNamed(this.ad, name)) throw new Error(`awd rig: ${this.ad.car.id} has no forward gear ${name}`);
    this.gearName = name;
    this.restart();
  }

  get gear(): string {
    return this.gearName ?? this.ad.gears[0]!.name;
  }

  /** The driver's lock of the rear differential, on whatever slip it finds; nothing on a car without one. */
  setRearLock(on: boolean): void {
    this.rearLockValue = on;
    setDiffLock(this.veh.solver, 'rear', on);
  }

  get rearLock(): boolean {
    return this.rearLockValue;
  }

  /** Keeps the axle behind the coupling cut off or tied in, whatever its control would do (null: the control decides); nothing on a car without the dog. */
  setAxleHold(hold: AxleHold): void {
    this.axleHoldValue = hold;
    if (this.coupling) this.coupling.hold = hold;
  }

  get axleHold(): AxleHold {
    return this.axleHoldValue;
  }

  /** Whether the axle behind the coupling is cut off now; null on a car that cannot do it. */
  get axleApart(): boolean | null {
    return this.coupling?.cuts ? this.coupling.apart : null;
  }

  /** The most torque the clutch lets into the gearbox, N·m; null: it closes and holds, as in the demonstration. */
  setInput(nm: NewtonMetres | null): void {
    this.inputNm = nm;
  }

  /** The visitor's masses in place of the record's; the motion goes on. */
  setMass(mass: RigMass): void {
    this.mass = mass;
    this.applyMass();
  }

  /** The brakes' traction control on both axles, or null for none; the motion goes on. The scene has no turn to vector in. */
  setBrakeControl(def: BrakeControlDef | null): void {
    this.brakeDef = def;
    this.brakes = def && new BrakeControl(brakeControlSpec(this.ad.car, def));
  }

  /** The driver's foot on the brake with the clutch let out, or off it (null); a coupling with openOnBrake lets go under it. */
  setPedal(pedal: RigPedal | null): void {
    this.pedal = pedal;
  }

  /** What each surface holds as a share of the car's dry friction: SURFACE_MU until a scene puts other tyres on. */
  setRoadShare(of: (surface: SurfaceId) => number): void {
    this.shareOf = of;
    this.applyRoad();
  }

  setGround(slot: number, ground: AwdGround): void {
    if (this.grounds[slot] !== ground) this.coupling?.forgetRoad();
    this.grounds[slot] = ground;
    this.applyRoad();
  }

  ground(slot: number): AwdGround {
    return this.grounds[slot]!;
  }

  setGrade(grade: number): void {
    this.gradeValue = grade;
    this.applyRoad();
  }

  get grade(): number {
    return this.gradeValue;
  }

  /** The transfer case's range; a car without one stays in high. */
  setRange(range: Range): void {
    if (range === 'low' && !this.hasLowRange) throw new Error(`awd rig: ${this.ad.car.id} has no low range`);
    this.rangeValue = range;
    setRange(this.veh.solver, range);
  }

  get range(): Range {
    return this.rangeValue;
  }

  go(on: boolean): void {
    if (on === this.going) return;
    this.going = on;
    this.goneAt = this.veh.time;
    this.holdS = on && this.gradeValue > 0 ? AWD_HILL_HOLD_S : 0;
  }

  restart(): void {
    const wasGoing = this.going;
    this.rebuild();
    if (wasGoing) this.go(true);
  }

  advance(seconds: Seconds): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / AWD_RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * AWD_RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
  }

  step(): void {
    const veh = this.veh;
    const since = veh.time - this.goneAt;
    const s = veh.solver;
    s.command[this.ix.clutch] = this.going ? Math.min(this.inputNm === null ? 1 : this.letInNm(this.inputNm) / this.ix.clutchNm, since / AWD_CLUTCH_CLOSE_S) : 0;
    if (this.holdToPull && this.holdS > 0 && this.pulls()) this.holdS = 0;
    const { pedal } = this;
    if (pedal) s.command[this.ix.clutch] = 0;
    const all = !this.going ? HOLD_NM : (pedal?.frontNm ?? 0);
    const rear = !this.going || since < this.holdS ? HOLD_NM : (pedal?.rearNm ?? 0);
    veh.bus.brakeNm[FL] = veh.bus.brakeNm[FR] = all;
    veh.bus.brakeNm[RL] = veh.bus.brakeNm[RR] = rear;
    // A coupling held open (the GR Yaris's 'open') keeps no capacity; its own control otherwise.
    if (this.coupling) {
      if (this.mode === 'coupling') this.coupling.step(s, AWD_RIG_STEP, this.going && !pedal ? this.throttle : 0, pedal ? 1 : 0, this.chassis.v);
      else s.command[this.ix.coupling] = 0;
    }
    this.hump?.step(s, AWD_RIG_STEP);
    if (this.vectoring) {
      this.turn.v = this.chassis.v;
      this.turn.ax = this.chassis.ax;
      this.turn.throttle = this.going ? this.throttle : 0;
      if (this.meanDrive) this.turn.driveNm = (this.meanEngineNm() * overallRatio(this.ad, this.gear)) as NewtonMetres;
      this.vectoring.step(s, AWD_RIG_STEP, this.turn);
    }
    const b = veh.bus;
    for (let k = 0; k < 4; k++) this.roads[k]! += AWD_RIG_STEP * b.vx[SLOTS[k]!]!;
    // Whoever holds the car on the hill has a foot on the pedal: the control waits until it is off.
    this.brakes?.step(b, AWD_RIG_STEP, this.chassis.v, 0 as Radians, rear > 0 ? 1 : 0);
    veh.step(AWD_RIG_STEP);
    this.brakes?.afterStep(b, AWD_RIG_STEP);
    if (!this.vectoring) return;
    if (!this.meanDrive) this.turn.driveNm = (s.springApplied[this.ix.frontShaft]! * this.ad.front.ratio + s.springApplied[this.ix.rearShaft]! * this.ad.rear.ratio) as NewtonMetres;
    this.turn.spin = directSpin(b, FL);
  }

  /** What the clutch lets in of the pedal's torque, N·m: up to all of it, less while the foot eases it in (easesIn). */
  private letInNm(inputNm: number): number {
    const { solver, bus } = this.veh;
    const { clutch } = this.ix;
    if (!this.easesIn || solver.state[clutch] === LOCKED) return inputNm;
    const { chassis } = this;
    const { roadLoad } = chassis.spec;
    // How far the car goes for a radian of the crank, m.
    const reach = bus.rEff[primaryAxle(this.ad.centre) === 'front' ? FL : RL]! / overallRatio(this.ad, this.gear, this.rangeValue);
    return handOverNm(inputNm as NewtonMetres, (roadLoadN(roadLoad, chassis.v, chassis.gradeRad) * reach) as NewtonMetres, solver.slip[clutch]! as RadPerS, (this.rpm * RAD_S_PER_RPM) as RadPerS, (roadLoad.massKg * reach * reach) as KilogramSquareMetres);
  }

  /** The engine's torque through its clutch, N·m: its mean once the clutch is closed. */
  private meanEngineNm(): number {
    const s = this.veh.solver;
    const nm = this.going ? Math.abs(s.torque[this.ix.clutch]!) : 0;
    this.engineNm = s.state[this.ix.clutch] === LOCKED ? nm + (this.engineNm - nm) * KEEP_ENGINE : nm;
    return this.engineNm;
  }

  readings(out?: AwdReadings): AwdReadings {
    const veh = this.veh;
    const s = veh.solver;
    const b = veh.bus;
    const res = out ?? ({
      time: 0, v: 0, ax: 0, omega: [0, 0, 0, 0], torque: [0, 0, 0, 0], force: [0, 0, 0, 0], slip: [0, 0, 0, 0], frontOmega: 0, rearOmega: 0, frontShaftNm: 0, rearShaftNm: 0,
      locked: false, couplingNm: 0, range: 'high',
    } satisfies Plain<AwdReadings> as AwdReadings);
    res.time = veh.time as Seconds;
    res.v = this.chassis.v;
    res.ax = this.chassis.ax;
    for (let k = 0; k < 4; k++) {
      const slot = SLOTS[k]!;
      res.omega[k] = b.omega[slot]! as WheelRadPerS;
      res.torque[k] = b.driveNm[slot]! as WheelNm;
      res.force[k] = b.fx[slot]! as Newtons;
      res.slip[k] = (b.omega[slot]! * b.rEff[slot]! - this.chassis.v) as MetresPerS;
    }
    res.frontOmega = s.memberSpeed(this.ix.front);
    res.rearOmega = s.memberSpeed(this.ix.rear);
    res.frontShaftNm = s.springTorque(this.ix.frontShaft);
    res.rearShaftNm = s.springTorque(this.ix.rearShaft);
    res.locked = this.ix.lock >= 0 && s.state[this.ix.lock] === LOCKED;
    res.couplingNm = (this.coupling && this.mode === 'coupling' ? this.coupling.capacity : 0) as NewtonMetres;
    res.range = this.rangeValue;
    return res;
  }

  angles(out: AwdAngles = newAwdAngles()): AwdAngles {
    const s = this.veh.solver;
    const b = this.veh.bus;
    const ix = this.ix;
    out.output = s.memberAngle(ix.output);
    out.rangeHigh = ix.rangeHigh >= 0 ? s.memberAngle(ix.rangeHigh) : out.output;
    out.rangeLow = ix.rangeLow >= 0 ? s.memberAngle(ix.rangeLow) : out.output;
    out.centreCase = s.memberAngle(ix.centreCase);
    out.centreFront = s.memberAngle(ix.front);
    out.centreRear = s.memberAngle(ix.rear);
    for (let k = 0; k < ix.axles.length; k++) {
      const a = ix.axles[k]!;
      const o = out.axles[k]!;
      o.prop = s.memberAngle(a.prop);
      o.pinion = s.memberAngle(a.pinion);
      o.diffCase = s.memberAngle(a.diffCase);
      o.sides[0] = s.memberAngle(a.left);
      o.sides[1] = s.memberAngle(a.right);
    }
    for (let k = 0; k < 4; k++) {
      out.wheels[k] = b.angle[SLOTS[k]!]! as Radians;
      out.roads[k] = this.roads[k]! as Metres;
    }
    return out;
  }

  /**
   * The angles, the grounds and the state between the axles for the car as drawn (DrivelineModel); how much each shaft
   * carries and the axles' devices are the caller's. A coupling at its axle, wet or viscous, has the shaft ahead of it turn
   * with the other axle, so the frame's `prop` there is that output of the gearbox and not the core's member behind the plates.
   */
  frame<F extends RigFrame>(out: F): F {
    const { solver } = this.veh;
    const { device, place } = this.ad.centre;
    this.angles(out.angles as AwdAngles);
    out.angles.engine = solver.memberAngle(memberIndex(solver.core, CRANK));
    const own = this.ad.awd.centre;
    const primary = own.device.kind === 'coupling' || own.device.kind === 'viscous' ? primaryAxle(own) : null;
    if (primary && place !== 'gearbox') {
      out.angles.axles[primary === 'front' ? 1 : 0]!.prop = solver.memberAngle(primary === 'front' ? this.ix.front : this.ix.rear);
    }
    const grounds = out.grounds as AwdGround[];
    for (let k = 0; k < SLOTS.length; k++) grounds[k] = this.grounds[k]!;
    out.mode = this.mode;
    out.range = this.rangeValue;
    out.locked = this.mode === 'locked';
    out.coupling = device.kind === 'coupling' && this.mode === 'coupling' ? this.coupling!.capacity / device.maxNm : 0;
    out.decoupled = this.coupling?.apart ?? false;
    return out;
  }

  /** The mass the road load carries, kg. */
  get massKg(): Kilograms {
    return this.chassis.spec.roadLoad.massKg;
  }

  /** The weight down the grade plus rolling, N: what the drive must beat to climb. */
  get climbN(): Newtons {
    const rl = this.chassis.spec.roadLoad;
    return (rl.a + rl.massKg * G * Math.sin(Math.atan(this.gradeValue))) as Newtons;
  }

  /** The pedal a predictive coupling reads: the torque asked for as a share of the engine's most. */
  private get throttle(): number {
    return this.inputNm === null ? 1 : Math.min(1, this.inputNm / mapValue(this.ad.map, this.ad.map.wotNm, this.rpm));
  }

  /**
   * Whether the drive would push harder than the grade holds the car back: the torque at the four hubs, each up to about
   * what its tyre holds. The tyres' own forces cannot say it, since the rear ones, on the brakes, carry the car's weight.
   * A coupling brings the second axle in when the driven one slips, which the brakes do not let it do: there the drive
   * counts whole, up to what all four tyres hold, as a real hill hold goes by the engine's torque.
   */
  private pulls(): boolean {
    const b = this.veh.bus;
    let push = 0;
    let drive = 0;
    let holds = 0;
    for (let i = 0; i < 4; i++) {
      if (!(b.fz[i]! > 0)) continue;
      const hub = b.driveNm[i]! / b.rEff[i]!;
      const tyre = b.surfaceMu[i]! * b.fz[i]!;
      push += Math.min(hub, tyre);
      drive += hub;
      holds += tyre;
    }
    return (this.coupling ? Math.min(drive, holds) : push) > this.climbN;
  }

  private sameBuild(a: CentreMode, b: CentreMode): boolean {
    const gears = (m: CentreMode) => m === 'open' || m === 'locked';
    return a === b || (gears(a) && gears(b) && this.ad.awd.centre.lock) || this.ad.awd.centre.device.kind === 'coupling';
  }

  private rebuild(): void {
    if (this.custom) this.ad = this.o.build(this.custom);
    else {
      const own = this.o.build({});
      const centre = centreOptions(own, this.mode);
      this.ad = this.o.build({
        ...(centre ? { centre } : {}),
        ...(this.openAxles ? { frontDifferential: { kind: 'open' }, rearDifferential: { kind: 'open' } } : {}),
      });
    }
    this.veh = awdVehicle(this.ad);
    this.chassis = this.veh.chassis as LongitudinalChassis;
    const s = this.veh.solver;
    const core = s.core;
    const w = this.rpm * RAD_S_PER_RPM;
    s.drive[memberIndex(core, CRANK)] = w;
    core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = w;
    });
    s.command[elementIndex(core, gearNamed(this.ad, this.gear)!.element)] = 600;
    const has = (id: string) => core.members.includes(id);
    const member = (id: string) => (has(id) ? memberIndex(core, id) : -1);
    const axle = (prefix: string) => ({
      prop: memberIndex(core, has(prefix + PROP_FRONT) ? prefix + PROP_FRONT : prefix + PINION),
      pinion: memberIndex(core, prefix + PINION),
      diffCase: memberIndex(core, prefix + DIFF_CASE),
      left: memberIndex(core, prefix + SIDE_LEFT),
      right: memberIndex(core, prefix + SIDE_RIGHT),
    });
    // First gear's own: a dual-clutch box drives it through one of its two.
    const clutch = elementIndex(core, this.ad.gears[0]!.clutch);
    this.ix = {
      output: memberIndex(core, this.ad.box.spec.output),
      rangeHigh: member(RANGE_HIGH_GEAR),
      rangeLow: member(RANGE_LOW_GEAR),
      centreCase: memberIndex(core, CENTRE_CASE),
      front: memberIndex(core, CENTRE_FRONT),
      rear: memberIndex(core, CENTRE_REAR),
      clutch,
      clutchNm: core.elements.scale[clutch]! * core.elements.muKinetic[clutch]!,
      lock: core.elements.ids.indexOf(CENTRE_LOCK),
      centreClutch: core.elements.ids.indexOf(CENTRE_CLUTCH),
      coupling: core.elements.ids.indexOf(COUPLING),
      frontShaft: core.springs.ids.indexOf(FRONT_SHAFT),
      rearShaft: core.springs.ids.indexOf(REAR_SHAFT),
      axles: [axle(FRONT), axle(REAR)],
    };
    const dev = this.ad.centre.device;
    this.coupling = dev.kind === 'coupling' ? new CouplingControl(s, dev, couplingIds(this.ad)) : null;
    if (this.coupling) {
      this.coupling.hold = this.axleHoldValue;
      this.coupling.mode = this.couplingMode;
    }
    const hump = humpOf(this.ad.centre);
    this.hump = hump && new ViscousHumpControl(s, hump, { element: CENTRE_HUMP, front: CENTRE_FRONT, rear: CENTRE_REAR });
    this.pedal = null;
    const unit = this.ad.rear.vectoring;
    this.vectoring = unit ? new VectoringControl(s, unit, vectoringBodyOf(this.ad.car, 'rear'), REAR) : null;
    this.turn.driveNm = (this.turn.spin = this.engineNm = 0) as NewtonMetres;
    if (this.rangeValue === 'low' && !this.hasLowRange) this.rangeValue = 'high';
    setRange(s, this.rangeValue);
    this.applyCommands();
    this.setBrakeControl(this.brakeDef);
    this.going = false;
    this.goneAt = 0;
    this.holdS = 0;
    this.roads.fill(0);
    this.carryS = 0;
    this.applyMass();
    this.applyRoad();
  }

  private applyCommands(): void {
    setDiffLock(this.veh.solver, 'rear', this.rearLockValue);
    if (this.ad.centre.partTime) setPartTime(this.veh.solver, this.mode === 'locked');
    else if (this.ix.lock >= 0) setCentreLock(this.veh.solver, this.mode === 'locked');
    if (this.ix.centreClutch >= 0) setCentreClutch(this.veh.solver, this.level);
  }

  private applyMass(): void {
    const own = longitudinalSpec(this.ad.car);
    Object.assign(this.chassis.spec, { frontShare: this.mass.frontShare ?? own.frontShare, cgHeightM: this.mass.cgHeightM ?? own.cgHeightM });
    // The control shares the drive by the weight the axle carries.
    if (this.vectoring) Object.assign(this.vectoring.body, { weightShare: 1 - this.chassis.spec.frontShare, cgHeightM: this.chassis.spec.cgHeightM });
  }

  private applyRoad(): void {
    const ch = this.chassis;
    ch.gradeRad = Math.atan(this.gradeValue) as Radians;
    SLOTS.forEach((slot, k) => {
      const g = this.grounds[k]!;
      ch.surfaceMu[slot] = this.shareOf(g === 'air' ? 'dry' : g);
      ch.lifted[slot] = g === 'air' ? 1 : 0;
    });
  }
}
