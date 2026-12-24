// The differential page's scene (stage K6b, demonstration 6): a car's own rear axle on the longitudinal chassis, with
// the device in its case switched (open, the car's plate pack, helical, locked), each wheel on its own ground (dry,
// ice or in the air), a grade and a turn. The engine is held at a steady speed in first, as in the core's tests, so
// what the axle does is the axle's: the clutch closes over 1.5 s and then the case turns at a fixed speed.
//
// The turn is kinematic: the body goes round a circle of radius R through the middle of the driven axle, so the
// inner wheel's centre moves at v·(1 − w/2R) and the outer one's at v·(1 + w/2R), a difference of v·w/R. The yaw and
// the sideways forces are not modelled; the drive forces still add up along the path.
//
// The limit grade the demonstration sets and the test checks is in limit-grade.ts.
//
// No DOM and no text: the page and the tests run it. The car's drive comes from a builder (src/data/car-drive.ts),
// so this core file imports no data.

import {
  CrankRpm, type KilogramSquareMetres, type Metres, type MetresPerS, type MetresPerS2, type NewtonMetres, type Newtons, type PerMetre, type Plain,
  RAD_S_PER_RPM, type Radians, type RadPerS, Seconds, type WheelNm, type WheelRadPerS,
} from '../shared/units.ts';
import { type CarDrive, carVehicle, gearHeld } from './car-model.ts';
import type { RigMass } from './limit-grade.ts';
import { BrakeControl, brakeControlSpec, type BrakeControlSpec } from './control/brakes.ts';
import { CRANK, DISC, elementIndex, memberIndex } from './core.ts';
import type { BrakeControlDef } from './driveline-record.ts';
import {
  DIFF_CASE, HELICAL_TBR_ESTIMATE, LSD, PINION, PROP_FRONT, SIDE_LEFT, SIDE_RIGHT,
} from './final-drive.ts';
import { handOverNm } from './held-engine.ts';
import { LOCKED, SLIP } from './solver.ts';
import type { DifferentialDef } from './spec.ts';
import { G } from '../vehicle/constants.ts';
import { LongitudinalChassis, longitudinalSpec, type LongitudinalSpec } from '../vehicle/longitudinal.ts';
import { roadLoadN } from '../vehicle/road-load.ts';
import { SURFACE_MU, type RoadSurfaceId, type SurfaceId } from '../vehicle/surface.ts';
import type { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR, type WheelBus } from '../vehicle/wheel-bus.ts';

export { biasRatio, limitGrade, type LimitGrade, type RigMass } from './limit-grade.ts';

/** The devices the page's switch offers on the same axle. */
export type DiffDevice = 'open' | 'plate' | 'helical' | 'locked';
export const DIFF_DEVICES: readonly DiffDevice[] = ['open', 'plate', 'helical', 'locked'];

/** What a wheel stands on; the differential page offers dry, ice and air, the drivetrains' pages all of them. */
export type WheelGround = RoadSurfaceId | 'air';

/** The scene's step, s: the core tests' 1/3000 s. @source drivetrains/numerics */
export const RIG_STEP = Seconds(1 / 3000);
/** The engine's held speed, rpm, and the time the clutch takes to close, s (the core tests' launch). @source drivetrains/rig-drivers */
export const RIG_RPM = CrankRpm(2000);
/** @source drivetrains/rig-drivers */
export const CLUTCH_CLOSE_S = Seconds(1.5);
/**
 * On a grade the front brakes hold the car while the clutch closes and the spinning wheel comes up to speed, s: that
 * spin-up passes extra torque to the other wheel for a moment, which the steady picture is not about.
 * @source drivetrains/rig-drivers
 */
export const HILL_HOLD_S = Seconds(3);
/** Brake torque on each wheel while the car stands, N·m. @source drivetrains/rig-drivers */
const HOLD_NM = 3000;
/** Clamping of the sleeve in first, N; a dual-clutch box's waiting sleeve too. @source drivetrains/rig-drivers */
const SLEEVE_N = 600;

/**
 * The device as the core builds it. The plate pack is the car's own (its published locking value; a preload only
 * where a demonstration asks for one, as an example); the helical one is a generic one at the estimated bias ratio.
 */
export function deviceDef(device: DiffDevice, factory: DifferentialDef, preloadNm?: NewtonMetres): DifferentialDef {
  switch (device) {
    case 'open':
      return { kind: 'open' };
    case 'locked':
      return { kind: 'locked' };
    case 'helical':
      return { kind: 'helical', tbr: HELICAL_TBR_ESTIMATE, ...(preloadNm ? { preloadNm } : {}) };
    case 'plate':
      if (factory.kind !== 'plate') throw new Error(`diff rig: the car's own differential is ${factory.kind}, not a plate pack`);
      return preloadNm === undefined ? factory : { ...factory, preloadNm };
  }
}

/** The body going round a circle as well as along the road: the driven wheels' centres move at their own speeds. */
export class TurningChassis extends LongitudinalChassis {
  /** 1/R of the path through the middle of the axles, 1/m; positive turns left, 0 runs straight. */
  curvature = 0 as PerMetre;
  /**
   * Both axles drive: the turn's centre lies on the rear axle's line, `v` is the speed of that axle's middle, and the
   * front axle's middle goes round √(R² + L²), its two wheels steered along that path. Off, the scenes of one driven
   * axle: both axles go round R.
   */
  frontAhead = false;
  readonly trackFront: Metres;
  readonly trackRear: Metres;

  constructor(spec: LongitudinalSpec, trackFront: Metres, trackRear: Metres) {
    super(spec);
    this.trackFront = trackFront;
    this.trackRear = trackRear;
  }

  override preStep(bus: WheelBus): void {
    super.preStep(bus);
    if (this.curvature === 0) return;
    const stretch = this.frontAhead ? Math.hypot(1, this.curvature * this.spec.wheelbaseM) : 1;
    // Along the steered wheels lies cos δ = R/√(R² + L²) of the speed the yaw gives each of them.
    const front = (this.curvature * this.trackFront) / 2 / stretch;
    const rear = (this.curvature * this.trackRear) / 2;
    bus.vx[FL] = this.v * (stretch - front);
    bus.vx[FR] = this.v * (stretch + front);
    bus.vx[RL] = this.v * (1 - rear);
    bus.vx[RR] = this.v * (1 + rear);
  }
}

/** What the page reads from the scene each frame. */
export interface RigReadings {
  time: Seconds;
  /** Speed along the road, m/s, and the acceleration of the last step, m/s². */
  v: MetresPerS;
  ax: MetresPerS2;
  /** Left and right driven wheels: spin, rad/s; their centres' speed along the road, m/s; halfshaft torque, N·m; tyre force, N. */
  omega: [WheelRadPerS, WheelRadPerS];
  ground: [MetresPerS, MetresPerS];
  torque: [WheelNm, WheelNm];
  force: [Newtons, Newtons];
  /** The differential case and the side gears, rad/s. */
  caseOmega: RadPerS;
  sideOmega: [RadPerS, RadPerS];
  /** The plate pack or the helical gears slipping, and the torque they pass from the faster side gear to the slower, N·m. */
  slipping: boolean;
  lsdNm: NewtonMetres;
  /** Speed of each wheel's centre minus the road under it, ω·r − v_wheel, m/s. */
  wheelSlip: [MetresPerS, MetresPerS];
}

/** Angles the 3D turns its parts by, rad. */
export interface RigAngles {
  /** The gearbox output with the front half of the propshaft. */
  propFront: Radians;
  pinion: Radians;
  diffCase: Radians;
  sides: [Radians, Radians];
  wheels: [Radians, Radians];
  /** Distance each driven wheel's centre has gone along its own path, m. */
  roads: [Metres, Metres];
}

export interface DiffRigOptions {
  /** The car's own drive with another differential: buildCarDrive(car, { differential }). */
  build(differential: DifferentialDef): CarDrive;
  /** The car's own differential, which the plate device stands for. */
  factory: DifferentialDef;
  /** The device the scene starts with, as setDef takes it; absent: the plate device. */
  start?: DifferentialDef;
}

/**
 * The scene: one car on its axle, rebuilt when the device changes, standing until it is told to go. Changing the
 * grounds, the grade or the turn keeps the motion going; a new device starts again from rest (its drivetrain differs).
 */
export class DiffRig {
  private readonly o: DiffRigOptions;
  device: DiffDevice = 'plate';
  /** A preload on the device, N·m, for a demonstration's example; undefined keeps the device's own. */
  preloadNm: NewtonMetres | undefined = undefined;
  cd!: CarDrive;
  veh!: VehicleStep;
  chassis!: TurningChassis;
  /** What the brakes do for the axle (control/brakes.ts), with their heat; null without it. */
  brakes: BrakeControl | null = null;
  private brakeDef: BrakeControlDef | null = null;
  private grounds: [WheelGround, WheelGround] = ['dry', 'dry'];
  private shareOf: (surface: SurfaceId) => number = (surface) => SURFACE_MU[surface];
  /** The free axle's wheels, left and right. */
  private freeGrounds: [WheelGround, WheelGround] = ['dry', 'dry'];
  /** A device with figures of the visitor's own, in place of `device`. */
  private custom: DifferentialDef | null = null;
  private mass: RigMass = {};
  private inputNm: number | null = null;
  /** The hill hold lets go as soon as the axle pulls more than the grade, not after HILL_HOLD_S. */
  holdToPull = false;
  /** The foot eases the clutch in over the last of its slip (held-engine.ts), so the car settles at the engine's speed without a jolt; off where the scene measures how hard it pulls. */
  easesIn = false;
  private gradeValue = 0;
  private radius: number | null = null;
  private going = false;
  private goneAt = 0;
  private holdS = 0;
  private readonly roads: [number, number] = [0, 0];
  /** Time asked for that did not make a whole step yet, s. */
  private carryS = 0;
  private ix!: { prop: number; pinion: number; diffCase: number; left: number; right: number; clutch: number; /** The clutch's kinetic torque at full clamp, N·m. */ clutchNm: number; lsd: number };

  constructor(o: DiffRigOptions) {
    this.o = o;
    this.custom = o.start ?? null;
    this.rebuild();
  }

  /** The driven wheels' slots, left and right. */
  get driven(): [number, number] {
    return this.cd.driven;
  }

  /** The clutch is up (or coming up) and the brakes off. */
  get isGoing(): boolean {
    return this.going;
  }

  /** Switches the device: the car stands again with the new drivetrain, the road kept. */
  setDevice(device: DiffDevice, preloadNm?: NewtonMetres): void {
    if (device === this.device && preloadNm === this.preloadNm) return;
    this.device = device;
    this.preloadNm = preloadNm;
    this.custom = null;
    this.restart();
  }

  /** Puts in a device with figures of its own (any bias ratio, any locking values); null: `device` again. */
  setDef(def: DifferentialDef | null): void {
    this.custom = def;
    this.restart();
  }

  /**
   * The brakes' traction control and vectoring, or null for none; the motion goes on. The vectoring takes the steer angle
   * of the turn from its radius, δ = atan(L/R).
   */
  setBrakeControl(def: BrakeControlDef | null): void {
    this.brakeDef = def;
    this.brakes = def && new BrakeControl(this.brakeSpec(def));
  }

  /** The control's data with the mass where the page has it: its limit is what the driven tyres carry. */
  private brakeSpec(def: BrakeControlDef): BrakeControlSpec {
    const { car } = this.cd;
    const { frontShare } = this.mass;
    return brakeControlSpec(frontShare === undefined ? car : { ...car, body: { ...car.body, frontShare } }, def);
  }

  setGround(side: 0 | 1, ground: WheelGround): void {
    this.grounds[side] = ground;
    this.applyRoad();
  }

  ground(side: 0 | 1): WheelGround {
    return this.grounds[side];
  }

  /** What each surface holds as a share of the car's dry friction: SURFACE_MU until a scene puts other tyres on. */
  setRoadShare(of: (surface: SurfaceId) => number): void {
    this.shareOf = of;
    this.applyRoad();
  }

  /** The ground under a wheel of the axle that is not driven. */
  setFreeGround(side: 0 | 1, ground: WheelGround): void {
    this.freeGrounds[side] = ground;
    this.applyRoad();
  }

  /** Moves the car's mass; the car goes on driving. */
  setMass(mass: RigMass): void {
    this.mass = mass;
    this.applyMass();
    if (this.brakeDef) this.brakes?.setLimits(this.brakeSpec(this.brakeDef));
  }

  /**
   * The torque the clutch lets into the gearbox while it slips, N·m: the scene's stand-in for a pedal, since the engine
   * is held at its speed. Null closes the clutch with all it has. A closed clutch passes what the road asks, up to this.
   */
  setInput(nm: NewtonMetres | null): void {
    this.inputNm = nm;
  }

  /** Grade as tan θ, uphill positive. */
  setGrade(grade: number): void {
    this.gradeValue = grade;
    this.applyRoad();
  }

  get grade(): number {
    return this.gradeValue;
  }

  /** Radius of the turn through the middle of the axle, m, turning left; null runs straight. */
  setTurn(radiusM: Metres | null): void {
    this.radius = radiusM;
    this.chassis.curvature = (radiusM ? 1 / radiusM : 0) as PerMetre;
  }

  get turnRadius(): Metres | null {
    return this.radius as Metres | null;
  }

  /** Lets the clutch up and the brakes off (true), or opens the clutch and brakes the car to a stop (false). */
  go(on: boolean): void {
    if (on === this.going) return;
    this.going = on;
    this.goneAt = this.veh.time;
    this.holdS = on && this.gradeValue > 0 ? HILL_HOLD_S : 0;
  }

  /** Starts the car afresh, standing, with the same device and road. */
  restart(): void {
    const wasGoing = this.going;
    this.rebuild();
    if (wasGoing) this.go(true);
  }

  /**
   * Steps the scene by `seconds` at the fixed step. What does not make a whole step is kept for the next call, so a
   * frame rate that is no divisor of 3000 neither slows nor speeds the scene.
   */
  advance(seconds: Seconds): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
  }

  step(): void {
    const veh = this.veh;
    const since = veh.time - this.goneAt;
    veh.solver.command[this.ix.clutch] = this.going ? Math.min(this.inputNm === null ? 1 : this.letInNm(this.inputNm) / this.ix.clutchNm, since / CLUTCH_CLOSE_S) : 0;
    if (this.holdToPull && this.holdS > 0 && this.pulls()) this.holdS = 0;
    // The hill hold is the free axle's: brakes on the driven one would hold the wheels the scene is about.
    const hold = !this.going ? HOLD_NM : 0;
    const free = !this.going || since < this.holdS ? HOLD_NM : 0;
    const fwd = this.cd.driven[0] === FL;
    veh.bus.brakeNm[FL] = veh.bus.brakeNm[FR] = fwd ? hold : free;
    veh.bus.brakeNm[RL] = veh.bus.brakeNm[RR] = fwd ? free : hold;
    const [l, r] = this.cd.driven;
    const b = veh.bus;
    const v0l = b.vx[l]!;
    const v0r = b.vx[r]!;
    const ch = this.chassis;
    // Whoever holds the car on the hill has a foot on the pedal: these controls wait until it is off.
    this.brakes?.step(b, RIG_STEP, ch.v, Math.atan(ch.spec.wheelbaseM * ch.curvature) as Radians, free > 0 ? 1 : 0);
    veh.step(RIG_STEP);
    this.brakes?.afterStep(b, RIG_STEP);
    this.roads[0] += RIG_STEP * v0l;
    this.roads[1] += RIG_STEP * v0r;
  }

  /** What the clutch lets in of the pedal's torque, N·m: up to all of it, less while the foot eases it in (easesIn). */
  private letInNm(inputNm: number): number {
    const { solver, bus } = this.veh;
    const { clutch } = this.ix;
    if (!this.easesIn || solver.state[clutch] === LOCKED) return inputNm;
    const { chassis, cd } = this;
    const { roadLoad } = chassis.spec;
    // How far the car goes for a radian of the crank, m.
    const reach = bus.rEff[cd.driven[0]]! / (cd.gears[0]!.ratio * cd.axle.ratio);
    return handOverNm(inputNm as NewtonMetres, (roadLoadN(roadLoad, chassis.v, chassis.gradeRad) * reach) as NewtonMetres, solver.slip[clutch]! as RadPerS, (RIG_RPM * RAD_S_PER_RPM) as RadPerS, (roadLoad.massKg * reach * reach) as KilogramSquareMetres);
  }

  /** Whether the driven tyres push harder than the grade and the rolling resistance hold the car back. */
  private pulls(): boolean {
    const b = this.veh.bus;
    const [l, r] = this.cd.driven;
    const { massKg, a } = this.chassis.spec.roadLoad;
    return b.fx[l]! + b.fx[r]! > massKg * G * Math.sin(this.chassis.gradeRad) + a;
  }

  readings(out?: RigReadings): RigReadings {
    const veh = this.veh;
    const s = veh.solver;
    const b = veh.bus;
    const [l, r] = this.cd.driven;
    // The wheel centres' speeds now, from the body's speed at the end of the step (the bus holds the step's start).
    const ch = this.chassis;
    const half = (ch.curvature * (this.cd.car.drive === 'fwd' ? ch.trackFront : ch.trackRear)) / 2;
    const ground = (i: number) => ch.v * (i === l ? 1 - half : 1 + half);
    const res = out ?? ({
      time: 0, v: 0, ax: 0, omega: [0, 0], ground: [0, 0], torque: [0, 0], force: [0, 0], caseOmega: 0, sideOmega: [0, 0], slipping: false, lsdNm: 0,
      wheelSlip: [0, 0],
    } satisfies Plain<RigReadings> as RigReadings);
    res.time = veh.time as Seconds;
    res.v = this.chassis.v;
    res.ax = this.chassis.ax;
    res.omega[0] = b.omega[l]! as WheelRadPerS;
    res.omega[1] = b.omega[r]! as WheelRadPerS;
    res.ground[0] = ground(l) as MetresPerS;
    res.ground[1] = ground(r) as MetresPerS;
    res.torque[0] = b.driveNm[l]! as WheelNm;
    res.torque[1] = b.driveNm[r]! as WheelNm;
    res.force[0] = b.fx[l]! as Newtons;
    res.force[1] = b.fx[r]! as Newtons;
    res.caseOmega = s.memberSpeed(this.ix.diffCase);
    res.sideOmega[0] = s.memberSpeed(this.ix.left);
    res.sideOmega[1] = s.memberSpeed(this.ix.right);
    res.slipping = this.ix.lsd >= 0 && s.state[this.ix.lsd] === SLIP;
    res.lsdNm = (this.ix.lsd >= 0 ? Math.abs(s.torque[this.ix.lsd]!) : 0) as NewtonMetres;
    res.wheelSlip[0] = (b.omega[l]! * b.rEff[l]! - res.ground[0]) as MetresPerS;
    res.wheelSlip[1] = (b.omega[r]! * b.rEff[r]! - res.ground[1]) as MetresPerS;
    return res;
  }

  angles(out?: RigAngles): RigAngles {
    const s = this.veh.solver;
    const b = this.veh.bus;
    const [l, r] = this.cd.driven;
    const res = out ?? ({ propFront: 0, pinion: 0, diffCase: 0, sides: [0, 0], wheels: [0, 0], roads: [0, 0] } satisfies Plain<RigAngles> as RigAngles);
    res.propFront = s.memberAngle(this.ix.prop);
    res.pinion = s.memberAngle(this.ix.pinion);
    res.diffCase = s.memberAngle(this.ix.diffCase);
    res.sides[0] = s.memberAngle(this.ix.left);
    res.sides[1] = s.memberAngle(this.ix.right);
    res.wheels[0] = b.angle[l]! as Radians;
    res.wheels[1] = b.angle[r]! as Radians;
    res.roads[0] = this.roads[0] as Metres;
    res.roads[1] = this.roads[1] as Metres;
    return res;
  }

  /** The device as built now. */
  get def(): DifferentialDef {
    return this.custom ?? deviceDef(this.device, this.o.factory, this.preloadNm);
  }

  private rebuild(): void {
    this.cd = this.o.build(this.def);
    const car = this.cd.car;
    this.chassis = new TurningChassis(longitudinalSpec(car), car.body.trackFrontM, car.body.trackRearM);
    this.chassis.curvature = (this.radius ? 1 / this.radius : 0) as PerMetre;
    this.veh = carVehicle(this.cd, this.chassis);
    const s = this.veh.solver;
    const core = s.core;
    const w = RIG_RPM * RAD_S_PER_RPM;
    s.drive[memberIndex(core, CRANK)] = w;
    core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = w;
    });
    // First with its sleeve in, and in a dual-clutch box second's as well, waiting on the free side.
    for (const id of gearHeld(this.cd, 0, false)) s.command[elementIndex(core, id)] = SLEEVE_N;
    const clutch = elementIndex(core, this.cd.gears[0]!.clutch);
    const output = this.cd.box.spec.output;
    const has = (id: string) => core.members.includes(id);
    this.ix = {
      prop: memberIndex(core, has(PROP_FRONT) ? PROP_FRONT : output),
      pinion: memberIndex(core, has(PINION) ? PINION : output),
      diffCase: memberIndex(core, has(DIFF_CASE) ? DIFF_CASE : output),
      left: memberIndex(core, SIDE_LEFT),
      right: memberIndex(core, SIDE_RIGHT),
      clutch,
      clutchNm: core.elements.scale[clutch]! * core.elements.muKinetic[clutch]!,
      lsd: core.elements.ids.indexOf(LSD),
    };
    this.setBrakeControl(this.brakeDef);
    this.going = false;
    this.goneAt = 0;
    this.holdS = 0;
    this.roads[0] = this.roads[1] = 0;
    this.carryS = 0;
    this.applyMass();
    this.applyRoad();
  }

  private applyMass(): void {
    const own = longitudinalSpec(this.cd.car);
    this.chassis.spec.frontShare = this.mass.frontShare ?? own.frontShare;
    this.chassis.spec.cgHeightM = (this.mass.cgHeightM ?? own.cgHeightM);
  }

  private applyRoad(): void {
    const ch = this.chassis;
    ch.gradeRad = Math.atan(this.gradeValue) as Radians;
    const [l, r] = this.cd.driven;
    const [fl, fr] = l === FL ? [RL, RR] : [FL, FR];
    const put = (slot: number, g: WheelGround): void => {
      ch.surfaceMu[slot] = this.shareOf(g === 'air' ? 'dry' : g);
      ch.lifted[slot] = g === 'air' ? 1 : 0;
    };
    put(l, this.grounds[0]);
    put(r, this.grounds[1]);
    put(fl, this.freeGrounds[0]);
    put(fr, this.freeGrounds[1]);
  }
}
