// The whole car as a load on the crank (whole-car plan, the chain of force; it replaces the gearbox plan's
// DrivelineLoad). LoadedCrank integrates the crank with the engine's torque; the car takes it through the damper
// spring alone, so inertia() is 0 and the crank is an outside angle of the drivetrain (anchorCrank, slot CRANK_SLOT),
// as the wheels are. One step:
//   1. the crank angle moves on with the crank speed of this step (symplectic, as the drivetrain's own angles);
//   2. the controls set the clutch, the sleeves and the brakes (control/manual.ts, or control/amt.ts during an
//      automated manual's shift, or control/dct-car.ts, a dual-clutch box's unit over the manual control), and on a car
//      with both axles driven what sits between them (control/driveline.ts: the coupling, the range, the locks);
//      The car's own brakes (src/brakes/live.ts), where the spec has them, turn the pedal into torque by their heat, and
//      their traction control (LiveBrakesSpec.traction) brakes a spinning wheel and bounds the engine's torque, and
//      their stability control (LiveBrakesSpec.stability) brakes one wheel of a car that turns off its steering;
//   3. VehicleStep steps the chassis, the tyres, the drivetrain and the wheels against that angle and speed;
//   4. the torque the damper passed to the crank goes back, with its slope c + k·dt for the semi-implicit crank.
// active() is always true: the pedal asks the engine for torque, as an electronic throttle does, so in neutral a
// floored pedal takes it to the limiter.
//
// The chassis is the road's (longitudinal.ts), the lift's (lift.ts, stage C2: the wheels hang, and one wheel may be
// braked on its own for the differential's demonstration) or the whole chassis on the road (road-chassis.ts, stage
// C6a: the suspension's free car with its combined tyres, the steering held by the automatic driver); the rest of the
// step is the same on all three. On the whole chassis the road may be the test circuit, and then the lap's driver
// (lap-driver.ts, stage C6b) works the pedals and the lever under the visitor's.
//
// Everything comes in as plain data (VehicleLoadSpec, built on the main thread by car-load.ts), so the audio thread
// derives nothing. snapshot() and restore() carry the whole state between the worklet and the main-thread copy. No DOM
// and no text.

import type { Range } from '../drivetrain/awd.ts';
import type { DrivetrainCore } from '../drivetrain/core.ts';
import { AmtControl } from '../drivetrain/control/amt.ts';
import { DctDrive } from '../drivetrain/control/dct-car.ts';
import { DrivelineControl, type DrivelineControlSpec } from '../drivetrain/control/driveline.ts';
import { pedalThrottle, type DriveModeSpec } from '../drivetrain/control/drive-mode.ts';
import type { VectoringSplit } from '../drivetrain/control/vectoring.ts';
import { ManualControl, type ManualSpec, type ShiftPhase } from '../drivetrain/control/manual.ts';
import { LiveBrakes, type LiveBrakesSpec } from '../brakes/live.ts';
import { engineBound, type TractionControl } from '../brakes/traction.ts';
import type { Celsius, MetresPerS, NewtonMetres, Seconds } from '../shared/units.ts';
import { GearRattle, type RattleSpec } from '../drivetrain/gear-rattle.ts';
import { GearWhine, holdingGear, type WhineSpec } from '../drivetrain/gear-whine.ts';
import type { GearSound } from '../drivetrain/synchro.ts';
import type { CrankInput, CrankLoad, EngineRequest, Engagement, LoadCommand, LoadSnapshot, LoadTorque } from '../engine/load.ts';
import type { CarHeat, CarHeatSpec } from '../tyres/car-heat.ts';
import { LapDriver, type LapDriverSpec } from './lap-driver.ts';
import { type BrakingMu, LaunchDriver, type LaunchSpec } from './launch-driver.ts';
import { LiftChassis, type LiftSpec } from './lift.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { RoadChassis, type RoadSpec } from './road-chassis.ts';
import { StraightClock } from './straight-clock.ts';
import { vehicleFrame, type VehicleFrame } from './vehicle-frame.ts';
import { longitudinalOf, type LongitudinalTyre, type Tyre } from './tyre.ts';
import { newTyreSlip, tyreSlip, type TyreSlip } from './tyre-slip.ts';
import { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

/** The anchor slot of the crank: after the four wheels. */
export const CRANK_SLOT = WHEELS;

export interface VehicleLoadSpec {
  kind: 'vehicle';
  /** The drivetrain with the crank outside it: its damper spring ends on CRANK_SLOT. */
  drivetrain: DrivetrainCore;
  /** On the road (the gearbox pages), or hanging on a lift (the car's «On the lift», lift.ts). */
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec } | { kind: 'lift'; core: LiftSpec } | { kind: 'road'; core: RoadSpec };
  /** Each wheel's tyre, FL, FR, RL, RR. */
  tyres: Tyre[];
  /** Each wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: number[];
  /** The propshaft spring, whose torque reacts on the body; −1 without one. */
  propshaft: number;
  control: ManualSpec;
  /**
   * What sits between the axles of a car that drives both (control/driveline.ts, stage V2a) and what the brakes do for
   * its driveline (stage V2b); absent: one driven axle and no such brakes.
   */
  driveline?: DrivelineControlSpec;
  /** The car's drive modes (drivetrain/control/drive-mode.ts, stage W10), the one it starts in first; absent: none. */
  modes?: DriveModeSpec[];
  /** Longest stable step, s: the drivetrain's stableStep, at most 1 ms. */
  maxStepS: number;
  /** The crank turns with each firing's torque (CrankLoad.wantsRipple): the dual-mass flywheel's demonstration. */
  ripple?: boolean;
  /** The meshes' whine (gear-whine.ts, stage K5); absent: the box makes no whine. */
  whine?: WhineSpec;
  /** The loose gears' rattle (gear-rattle.ts, stage 18b); absent: they make none. */
  rattle?: RattleSpec;
  /** The straight's standing start and stop (launch-driver.ts, stage C6a); absent: the car has no such run. */
  launch?: LaunchSpec;
  /** The lap's driver (lap-driver.ts, stage C6b), on a road with a track; absent: the visitor drives alone. */
  lap?: LapDriverSpec;
  /** The car's own brakes, which heat and fade (src/brakes/live.ts); absent: the pedal holds ManualSpec.brakeNm, always the same. */
  brakes?: LiveBrakesSpec;
  /** The tyres' temperature, pressure and wear (src/tyres/car-heat.ts); absent: tyres of one friction. Not on the lift. */
  heat?: CarHeatSpec;
}

export type VehicleCommand =
  | { kind: 'vehicle'; action: 'gear'; gear: string }
  /** The driver's clutch pedal, 0 released … 1 floored; it acts only with the auto clutch off. */
  | { kind: 'vehicle'; action: 'clutch'; pedal: number }
  | { kind: 'vehicle'; action: 'autoClutch'; on: boolean }
  /** Rev matching: the control blips the throttle for a gear that needs the engine faster (stage K3b). */
  | { kind: 'vehicle'; action: 'revMatch'; on: boolean }
  /** A box with an automated manual (ManualSpec.amt): the actuator shifts (on) or the driver does (stage K17b). */
  | { kind: 'vehicle'; action: 'amt'; on: boolean }
  /** A dual-clutch box (ManualSpec.dct): the box picks the gear by its map (on, D) or the paddles do (off, M). */
  | { kind: 'vehicle'; action: 'dctAuto'; on: boolean }
  | { kind: 'vehicle'; action: 'brake'; value: number }
  /** The drive mode by its id (VehicleLoadSpec.modes). Ignored on a car without it. */
  | { kind: 'vehicle'; action: 'driveMode'; mode: string }
  /** Demonstration 5's switch: the same box with its teeth cut straight, for the whine only (gear-whine.ts). */
  | { kind: 'vehicle'; action: 'teeth'; spur: boolean }
  /** One wheel's own brake, 0…1 of its floored torque, on top of the pedal (the lift's differential demonstration). */
  | { kind: 'vehicle'; action: 'wheelBrake'; wheel: number; value: number }
  /** The straight's standing start and stop (launch-driver.ts): on starts it from a standstill, off gives the car back. */
  | { kind: 'vehicle'; action: 'launch'; on: boolean }
  /** The lap driver's pace, a share of the canonical lap's speed (PACE_RANGE). */
  | { kind: 'vehicle'; action: 'pace'; value: number }
  /** The lap driver takes the lever back (true), or leaves it to the visitor (false). */
  | { kind: 'vehicle'; action: 'lapGears'; driver: boolean }
  /** The transfer case's range: it changes once the car stands (control/driveline.ts). Ignored on a car without one. */
  | { kind: 'vehicle'; action: 'range'; range: Range }
  /** The driver's centre lock. Ignored on a car without one, as the next two are. */
  | { kind: 'vehicle'; action: 'centreLock'; locked: boolean }
  /** The set centre clutch's level (the DCCD's dial), 0 open … 1 at its capacity. */
  | { kind: 'vehicle'; action: 'centreClutch'; level: number }
  /** The part-time dog that ties the second axle to the driven one: it goes in once their shafts turn alike. */
  | { kind: 'vehicle'; action: 'axleDog'; engaged: boolean }
  /** The brakes that work for the driveline (control/brakes.ts): the EDL and the vectoring, each on or off. Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'brakeControl'; edl: boolean; vectoring: boolean }
  /** A twin clutch's split set from outside (control/vectoring.ts), null for its control's own law. Ignored on a car without one. */
  | { kind: 'vehicle'; action: 'sideSplit'; split: VectoringSplit | null }
  /** The car's own brakes keep the temperature they started with (on), or heat from there (off). Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'brakesCold'; on: boolean }
  /** The stability and the traction control (src/brakes/aids.ts) on or off. Ignored on a car without them. */
  | { kind: 'vehicle'; action: 'esp'; on: boolean }
  /** The tyres warm and cool in this weather (on), or keep one friction (off): CarHeat.weather. Ignored on a car without VehicleLoadSpec.heat. */
  | { kind: 'vehicle'; action: 'tyreHeat'; on: boolean; air: Celsius; road: Celsius }
  /** Grade along the road, rad, uphill positive, and each wheel's surface as a share of dry friction. */
  | { kind: 'vehicle'; action: 'road'; gradeRad: number; surfaceMu: [number, number, number, number] };

export interface VehicleReadings {
  kind: 'vehicle';
  /** Steps averaged into this reading, and the seconds they cover. */
  samples: number;
  seconds: number;
  /** Road speed, m/s, and distance, m, at the end. */
  speed: number;
  distance: number;
  /** The gear that holds ('N' while none does) and the one the lever asks for, at the end. */
  gear: string;
  selected: string;
  shift: ShiftPhase;
  /** Clutch clamp share, slip, rad/s, and plate temperature, °C, at the end. */
  clutch: number;
  clutchSlip: number;
  clutchC: number;
  /** Heat the clutch has taken since the car was put on the crank, J, at the end. */
  clutchJ: number;
  /** Mean torque the car took from the crank, N·m, and the mean drive torque on the driven hubs together, N·m. */
  crankNm: number;
  wheelNm: number;
}

/** The car's whole state as flat numbers (VehicleLoad.snapshot): it crosses threads in every report. */
export interface VehicleSnapshot {
  kind: 'vehicle';
  values: Float64Array;
}

/**
 * The snapshot's own values ahead of the vehicle's and the control's: the crank's angle and speed, the clock, the
 * whine's straight-cut switch, and the driver's pedal, which engineRequest() weighs the box's blip against.
 * @source gearboxes/numerics
 */
const HEAD = 5;

/** @source gearboxes/numerics */
export class VehicleLoad implements CrankLoad<VehicleReadings> {
  readonly spec: VehicleLoadSpec;
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis | LiftChassis | RoadChassis;
  readonly control: ManualControl;
  /** The automated manual's actuator, on a box that has one (ManualSpec.amt); it drives `control` (control/amt.ts). */
  readonly amt: AmtControl | null;
  /** A dual-clutch box's control unit (ManualSpec.dct); it drives `control` (control/dct-car.ts). */
  readonly dct: DctDrive | null;
  /** The four-wheel drive's control, on a car with both axles driven (control/driveline.ts). */
  readonly driveline: DrivelineControl | null;
  /** The crank as the drivetrain sees it: angle, rad, unwrapped, and speed, rad/s. */
  crankAngle = 0;
  crankSpeed = 0;
  /** Seconds the car has been on the crank, by the simulation's own clock: the dash times 0–100 km/h by it. */
  time = 0;
  /** Each wheel's own brake, 0…1 (the 'wheelBrake' command): it travels in the snapshot, as the pedal does. */
  readonly wheelBrake = new Float64Array(WHEELS);
  private readonly damper: number;
  private readonly torque: LoadTorque = { torqueNm: 0, dTorque: 0 };
  private readonly request: EngineRequest = {};
  /** A dual-clutch box's shift request laid over a driver's (engineRequest). */
  private readonly merged: EngineRequest = {};
  /** The request with the drive mode's pedal and idle laid under it (engineRequest). */
  private readonly moded: EngineRequest = {};
  /** The request held to what the brakes' electronics allow (engineRequest). */
  private readonly held: EngineRequest = {};
  /** The drive mode, an index into spec.modes; −1 on a car without modes. */
  modeIndex = -1;
  /** The driver's pedal on the last step: a blip never closes the throttle the driver holds open. */
  private pedal = 0;
  private sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };
  /** The meshes' whine, when the spec has it. */
  readonly whine: GearWhine | null;
  /** The loose gears' rattle, when the spec has it. */
  readonly rattle: GearRattle | null;
  /** The tyres' slip for their voice, on the whole chassis (tyreSlip). */
  private readonly slip: TyreSlip | null;
  /** The straight's run, when the spec has one, and the driven wheels' tyre it reads the grip of. */
  readonly launch: LaunchDriver | null;
  private readonly drivenTyre: LongitudinalTyre;
  /** What each wheel's tyre brakes with: the whole chassis's own, or the drivetrain's. */
  private readonly brakingMu: BrakingMu;
  /** The straight's stopwatch, on a car that has the straight's run (straight-clock.ts). */
  readonly clock: StraightClock | null;
  /** The lap's driver, on a car on the test circuit (lap-driver.ts). */
  readonly lap: LapDriver | null;
  /** The car's own brakes, when the spec has them (src/brakes/live.ts). */
  readonly brakes: LiveBrakes | null;
  /** The traction control among their electronics, when the spec has it (LiveBrakesSpec.traction). */
  readonly traction: TractionControl | null;

  constructor(spec: VehicleLoadSpec) {
    this.spec = spec;
    const c = spec.chassis;
    this.chassis = c.kind === 'lift' ? new LiftChassis(c.core) : c.kind === 'road' ? new RoadChassis(spec.heat ? { ...c.core, heat: spec.heat } : c.core) : new LongitudinalChassis(c.core);
    const tyres = spec.tyres.map(longitudinalOf);
    this.launch = spec.launch ? new LaunchDriver(spec.launch) : null;
    this.clock = spec.launch ? new StraightClock() : null;
    this.drivenTyre = tyres[spec.launch?.driven[0] ?? 0]!;
    const road = this.chassis instanceof RoadChassis ? this.chassis : null;
    this.brakingMu = road ? (i, fz) => road.brakingMu(i, fz) : (i, fz) => tyres[i]!.peakMu(fz);
    // The whole chassis keeps the wheels' bus itself: the wheel step shares it.
    const bus = this.chassis instanceof RoadChassis ? this.chassis.bus : undefined;
    this.vehicle = new VehicleStep({ core: spec.drivetrain, chassis: this.chassis, tyres, wheelInertia: spec.wheelInertia, propshaft: spec.propshaft, bus, heat: c.kind === 'longitudinal' ? spec.heat : undefined });
    this.damper = spec.drivetrain.springs.anchor.indexOf(CRANK_SLOT);
    if (this.damper < 0) throw new Error('vehicle: the drivetrain has no spring on the crank slot (anchorCrank)');
    this.control = new ManualControl(spec.control);
    this.whine = spec.whine ? new GearWhine(spec.whine) : null;
    this.amt = spec.control.amt ? new AmtControl(spec.control.amt) : null;
    this.dct = spec.control.dct ? new DctDrive(spec.control.dct) : null;
    this.driveline = spec.driveline ? new DrivelineControl(this.vehicle.solver, spec.driveline) : null;
    this.rattle = spec.rattle ? new GearRattle(spec.rattle) : null;
    if (spec.lap && !(this.chassis instanceof RoadChassis)) throw new Error('vehicle: the lap driver needs the whole chassis on a track');
    this.slip = c.kind === 'road' ? newTyreSlip() : null;
    this.brakes = spec.brakes ? new LiveBrakes(spec.brakes, this.chassis instanceof RoadChassis ? this.chassis.car : null) : null;
    this.traction = this.brakes?.traction ?? null;
    this.lap = spec.lap ? new LapDriver(spec.lap, this.chassis as RoadChassis, this.brakes) : null;
    // The lap's driver downshifts on the move: the rev matching blips for it.
    if (this.lap) this.control.revMatch = true;
    if (spec.modes?.length) this.takeMode(0);
  }

  /** The tyres' heat, when the spec has it, whoever runs the tyres. */
  get heat(): CarHeat | null {
    return this.chassis instanceof RoadChassis ? this.chassis.car.heat : this.vehicle.heat;
  }

  /** The driver's pedal on the last step, 0–1. */
  get pedalNow(): number {
    return this.pedal;
  }

  /** How hard the car pulls sideways, m/s²; 0 on a chassis that only goes straight. */
  get sideways(): number {
    return this.chassis instanceof RoadChassis ? this.chassis.car.ay : 0;
  }

  /** A driver in the load works the lever (the straight's run, the lap's driver): the box's own map waits. */
  get leverHeld(): boolean {
    return !!this.launch?.on || !!this.lap?.ownGears;
  }

  /** The drive mode, null on a car without modes. */
  get mode(): DriveModeSpec | null {
    return this.spec.modes?.[this.modeIndex] ?? null;
  }

  /** Hands a mode's figures to the controls that read them; the pedal and the idle go through engineRequest(). */
  private takeMode(index: number): void {
    this.modeIndex = index;
    const { mode } = this;
    this.dct?.setMode(mode);
    if (this.driveline?.coupling) this.driveline.coupling.mode = mode && mode.coupling;
    this.control.idleRaiseRpm = mode?.idleRaiseRpm ?? 0;
    if (this.brakes?.stability) this.brakes.stability.bands = mode?.espBands ?? 1;
    if (!this.launch) return;
    this.launch.how = mode?.launch ?? null;
    this.launch.swapTime = mode?.shift.time ?? 1;
  }

  /** The throttle a travel of the driver's pedal asks for in this mode. */
  private throttleOf(pedal: number): number {
    const { mode } = this;
    return mode ? pedalThrottle(mode.pedalPower, pedal) : pedal;
  }

  active(): boolean {
    return true;
  }

  inertia(): number {
    return 0;
  }

  maxStepS(): number {
    return this.spec.maxStepS;
  }

  wantsRipple(): boolean {
    return this.spec.ripple === true;
  }

  step(input: CrankInput, dt: number): LoadTorque {
    // A step of no time moves nothing: the solver divides by the step, and one NaN would stay in the car for good.
    if (!(dt > 0)) return this.torque;
    const veh = this.vehicle;
    const s = veh.solver;
    // What the last step's torque left for the car once it had turned the engine up.
    const passedNm = input.engineNm - (input.engineInertia * (input.omega - this.crankSpeed)) / dt;
    this.crankAngle += dt * input.omega;
    this.crankSpeed = input.omega;
    this.time += dt;
    this.pedal = input.pedal;
    s.anchorAngle[CRANK_SLOT] = this.crankAngle;
    s.anchorSpeed[CRANK_SLOT] = input.omega;
    this.launch?.beforeControl(this.control, s, veh.bus, input, this.chassis.v, dt);
    this.lap?.beforeControl(this.control, veh.bus, input, this.time, dt);
    // The pedals of whoever drives: the straight's run and the lap's driver ask for their own throttle.
    const run = this.launch?.engineRequest() ?? this.lap?.engineRequest();
    const foot = run?.throttle ?? this.throttleOf(input.pedal);
    const { sideways } = this;
    if (this.dct) this.dct.step(this.control, s, veh.bus, input, dt, this.leverHeld, foot, sideways);
    else if (this.amt) this.amt.step(this.control, s, veh.bus, input, dt);
    else this.control.step(s, veh.bus, input, dt);
    const bus = veh.bus;
    // In place of the pedal's torque that the control has just written.
    if (this.brakes) {
      // One of the two brakes a spinning wheel: the car's own EDL, where it has it switched on, or the traction control.
      if (this.traction) this.traction.locks = !this.driveline?.brakes?.edl;
      // The straight's run holds the tyres at their limit itself, and its figures are the car's without electronics.
      if (this.brakes.aids) this.brakes.aids.asleep = !!this.launch?.on;
      this.brakes.step(this.control.brake, bus, dt as Seconds, input.engineNm as NewtonMetres, passedNm as NewtonMetres);
    }
    const floored = this.control.spec.brakeNm;
    for (let i = 0; i < WHEELS; i++) {
      const own = this.wheelBrake[i]! * floored[i]!;
      if (own > bus.brakeNm[i]!) bus.brakeNm[i] = own;
    }
    this.launch?.afterControl(bus);
    this.lap?.afterControl(bus);
    this.brakes?.keepRaised(bus);
    // After the drivers' own limit on their pedal: the EDL brakes a spinning wheel with far more than its tyre holds.
    if (this.driveline) {
      const steer = this.chassis instanceof RoadChassis ? this.chassis.car.steer : 0;
      this.driveline.step(s, foot, this.control.brake, this.chassis.v, dt, bus, steer, this.chassis.ax, sideways);
    }
    veh.step(dt);
    this.driveline?.afterStep(s, bus, dt);
    this.brakes?.afterStep(bus, this.chassis.v as MetresPerS, dt as Seconds);
    this.launch?.afterStep(this.control, bus, this.drivenTyre, this.brakingMu, this.chassis.v, this.chassis.ax, dt);
    this.lap?.afterStep(this.control, bus, this.drivenTyre, dt, this.amt?.active);
    this.clock?.step(this.time, this.chassis.v, this.chassis.x, this.control.brake);
    this.rattle?.update(s, dt);
    const S = s.core.springs;
    // springApplied is what the damper passed to its anchor, the crank; braking the crank is positive here.
    const t = this.torque;
    t.torqueNm = -s.springApplied[this.damper]!;
    t.dTorque = S.damping[this.damper]! + S.stiffness[this.damper]! * dt;
    const sum = this.sum;
    sum.samples += 1;
    sum.seconds += dt;
    sum.crankNm += t.torqueNm;
    for (let i = 0; i < WHEELS; i++) sum.wheelNm += veh.bus.driveNm[i]!;
    return t;
  }

  /** The synchroniser's crunch and knocks on this step (control/manual.ts, synchro.ts), and the meshes' whine. */
  gearSound(): GearSound {
    const sound = this.control.synchro.sound;
    const whine = this.whine;
    if (whine) {
      const c = this.control;
      sound.whine = whine.update(this.vehicle.solver, holdingGear(this.vehicle.solver, c.sleeve, c.spec.gears));
    }
    const rattle = this.rattle;
    if (rattle && rattle.impacts > 0) {
      sound.rattle = (sound.rattle ?? 0) + rattle.impactSpeed;
      rattle.impactSpeed = 0;
      rattle.impacts = 0;
    }
    const s = this.vehicle.solver;
    if (s.lashHits > 0) {
      sound.lashJ = (sound.lashJ ?? 0) + s.lashEnergy;
      s.lashEnergy = 0;
      s.lashHits = 0;
    }
    return sound;
  }

  /**
   * How the tyres slide on this step (tyre-slip.ts), for their voice. Only the whole chassis is heard, the overview's drive:
   * the gearbox pages' longitudinal car is about its gears, and the lift has no road.
   */
  tyreSlip(): TyreSlip | null {
    return this.slip && tyreSlip(this.vehicle.bus, this.slip);
  }

  /** What the car asks of the engine, its torque no higher than the brakes' electronics allow (LiveBrakes.engineMax), but for an engine about to stall. */
  engineRequest(): EngineRequest | null {
    const own = this.driversRequest();
    const bound = this.brakes?.engineMax ?? Number.POSITIVE_INFINITY;
    if (bound === Number.POSITIVE_INFINITY) return own;
    const most = engineBound(bound as NewtonMetres, this.crankSpeed / (Math.PI / 30), own?.idleRpm ?? this.spec.control.idleRpm);
    if (most === Number.POSITIVE_INFINITY) return own;
    const m = this.held;
    m.throttle = own?.throttle;
    m.cutFuel = own?.cutFuel;
    m.idleRpm = own?.idleRpm;
    m.maxNm = Math.min(own?.maxNm ?? most, most);
    return m;
  }

  /** What a driver in the load, the box and the rev matching ask, and the drive mode under them all. */
  private driversRequest(): EngineRequest | null {
    const own = this.controlRequest();
    const { mode } = this;
    if (!mode || (mode.pedalPower === 1 && mode.idleRaiseRpm === 0)) return own;
    const m = this.moded;
    m.throttle = own?.throttle ?? this.throttleOf(this.pedal);
    m.maxNm = own?.maxNm;
    m.cutFuel = own?.cutFuel;
    m.idleRpm = this.spec.control.idleRpm + mode.idleRaiseRpm;
    return m;
  }

  /** The rev matching's blip, when it asks for more than the driver's pedal (control/manual.ts). */
  private controlRequest(): EngineRequest | null {
    const run = this.launch?.engineRequest() ?? this.lap?.engineRequest();
    const box = this.dct?.engineRequest();
    if (box) {
      // The box's cut and blip over the driver's request: the throttle the more open, the torque the lower ceiling.
      const m = this.merged;
      const own = run?.throttle ?? this.throttleOf(this.pedal);
      m.throttle = box.throttle !== undefined && box.throttle > own ? box.throttle : run?.throttle;
      m.maxNm = box.maxNm === undefined ? run?.maxNm : run?.maxNm === undefined ? box.maxNm : Math.min(box.maxNm, run.maxNm);
      m.cutFuel = run?.cutFuel;
      return m;
    }
    if (run) return run;
    const shift = this.amt?.engineRequest();
    if (shift) return shift;
    const blip = this.control.blip;
    if (!(blip > this.throttleOf(this.pedal))) return null;
    this.request.throttle = blip;
    return this.request;
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind !== 'vehicle') return;
    const c = this.control;
    // The visitor's own lever, clutch or brake ends the straight's run: the car is theirs again.
    // A dual-clutch box has no clutch pedal: the box works its clutches itself.
    if (this.dct && (cmd.action === 'clutch' || cmd.action === 'autoClutch')) return;
    if (this.launch?.on && (cmd.action === 'gear' || cmd.action === 'clutch' || cmd.action === 'autoClutch' || (cmd.action === 'brake' && cmd.value > 0))) this.launch.stop(c);
    const lap = this.lap;
    // On the lap the driver keeps the brake: the visitor's goes over it (lap-driver.ts), and their gear takes the lever.
    if (lap && cmd.action === 'brake') {
      lap.visitorBrake = Math.min(1, Math.max(0, cmd.value));
      return;
    }
    if (lap && cmd.action === 'gear') lap.ownGears = false;
    switch (cmd.action) {
      case 'pace':
        lap?.setPace(cmd.value);
        break;
      case 'lapGears':
        if (lap) lap.ownGears = cmd.driver;
        break;
      case 'gear': {
        const i = c.gearIndex(cmd.gear);
        if (i !== undefined) c.target = i;
        break;
      }
      case 'clutch':
        c.pedal = Math.min(1, Math.max(0, cmd.pedal));
        break;
      case 'autoClutch':
        c.autoClutch = cmd.on;
        break;
      case 'revMatch':
        c.revMatch = cmd.on;
        if (!cmd.on) c.blip = 0;
        break;
      case 'amt':
        this.amt?.setOn(cmd.on);
        break;
      case 'dctAuto':
        if (this.dct) this.dct.auto = cmd.on;
        break;
      case 'driveMode': {
        const i = this.spec.modes?.findIndex((m) => m.id === cmd.mode) ?? -1;
        if (i >= 0) this.takeMode(i);
        break;
      }
      case 'brake':
        c.brake = Math.min(1, Math.max(0, cmd.value));
        break;
      case 'teeth':
        if (this.whine) this.whine.spur = cmd.spur;
        break;
      case 'wheelBrake':
        if (cmd.wheel >= 0 && cmd.wheel < WHEELS) this.wheelBrake[cmd.wheel] = Math.min(1, Math.max(0, cmd.value));
        break;
      case 'launch':
        if (!this.launch) break;
        if (cmd.on && Math.abs(this.chassis.v) < 0.1) this.launch.start(c);
        else if (!cmd.on) this.launch.stop(c);
        break;
      case 'range':
        this.driveline?.setRange(cmd.range);
        break;
      case 'centreLock':
        this.driveline?.setLock(cmd.locked);
        break;
      case 'centreClutch':
        this.driveline?.setClutchLevel(cmd.level);
        break;
      case 'axleDog':
        this.driveline?.setDog(cmd.engaged);
        break;
      case 'brakeControl':
        this.driveline?.setBrakes(cmd.edl, cmd.vectoring);
        break;
      case 'sideSplit':
        this.driveline?.setSplit(cmd.split);
        break;
      case 'brakesCold':
        if (this.brakes) this.brakes.coldOnly = cmd.on;
        break;
      case 'esp':
        if (this.brakes?.aids) this.brakes.aids.on = cmd.on;
        break;
      case 'tyreHeat':
        this.heat?.weather(cmd.on, cmd.air, cmd.road);
        break;
      case 'road':
        // A car on the lift has no road under it: its chassis keeps the values and nothing reads them.
        this.chassis.gradeRad = cmd.gradeRad;
        if (cmd.surfaceMu.some((mu, i) => mu !== this.chassis.surfaceMu[i])) this.driveline?.coupling?.forgetRoad();
        this.chassis.surfaceMu.set(cmd.surfaceMu);
        break;
    }
  }

  /**
   * The crank angle moves on every step, on the engine's free path too, so there is nothing to catch up, except for a
   * car never stepped put on a crank already turning (the car mode entered with the engine running, a demonstration's
   * variant, stage K18b): what turns with the damper's far end starts at the crank's speed rather than at rest, so a
   * dual-mass flywheel's secondary does not drag the idling engine down to a few hundred rpm.
   */
  engage(state: Engagement): void {
    if (this.time !== 0 || !(state.omega > 0)) return;
    const s = this.vehicle.solver;
    const n = s.core.n;
    const row = s.core.springs.rows;
    const o = this.damper * n;
    let k = -1;
    for (let i = 0; i < n; i++) {
      if (row[o + i] === 0) continue;
      // Only a damper whose far end is a coordinate of its own: anything else is left as it is.
      if (k >= 0) return;
      k = i;
    }
    if (k < 0) return;
    s.phiDot[k] = state.omega / row[o + k]!;
    this.crankSpeed = state.omega;
  }

  readings(): VehicleReadings {
    const s = this.vehicle.solver;
    const c = this.control;
    const clutch = c.activeClutch;
    const sum = this.sum;
    const n = Math.max(1, sum.samples);
    const reading: VehicleReadings = {
      kind: 'vehicle',
      samples: sum.samples,
      seconds: sum.seconds,
      speed: this.chassis.v,
      distance: this.chassis.x,
      gear: c.gearIn(s),
      selected: c.target < 0 ? 'N' : c.spec.gears[c.target]!.name,
      shift: c.phase,
      clutch: c.clamp,
      clutchSlip: s.slip[clutch]!,
      clutchC: s.temperature[clutch]!,
      clutchJ: s.energy[clutch]!,
      crankNm: sum.crankNm / n,
      wheelNm: sum.wheelNm / n,
    };
    this.sum = { samples: 0, seconds: 0, crankNm: 0, wheelNm: 0 };
    return reading;
  }

  /** The dash's figures and the angles of the drivetrain and the wheels (vehicle-frame.ts), new or into `into`. */
  frame(into?: VehicleFrame): VehicleFrame {
    return vehicleFrame(this, into);
  }

  private size(): number {
    return HEAD + this.vehicle.snapshotSize() + this.control.snapshotSize() + WHEELS + (this.amt?.snapshotSize() ?? 0) + (this.dct?.snapshotSize() ?? 0) + (this.launch ? LaunchDriver.SNAPSHOT + StraightClock.SNAPSHOT : 0) + (this.lap ? LapDriver.SNAPSHOT : 0) + (this.spec.modes ? 1 : 0) + (this.brakes?.snapshotSize() ?? 0) + (this.driveline?.snapshotSize() ?? 0);
  }

  /** Where the brakes stand in the snapshot: last but for the driveline, with the drive mode just before them. */
  private brakesAt(): number {
    return this.size() - (this.driveline?.snapshotSize() ?? 0) - (this.brakes?.snapshotSize() ?? 0);
  }

  snapshot(): VehicleSnapshot {
    const values = new Float64Array(this.size());
    values[0] = this.crankAngle;
    values[1] = this.crankSpeed;
    values[2] = this.time;
    values[3] = this.whine?.spur ? 1 : 0;
    values[4] = this.pedal;
    this.vehicle.snapshot(values, HEAD);
    this.control.snapshot(values, HEAD + this.vehicle.snapshotSize());
    const o = HEAD + this.vehicle.snapshotSize() + this.control.snapshotSize();
    values.set(this.wheelBrake, o);
    this.amt?.snapshot(values, o + WHEELS);
    this.dct?.snapshot(values, o + WHEELS + (this.amt?.snapshotSize() ?? 0));
    const run = o + WHEELS + (this.amt?.snapshotSize() ?? 0) + (this.dct?.snapshotSize() ?? 0);
    this.launch?.snapshot(values, run);
    this.clock?.snapshot(values, run + LaunchDriver.SNAPSHOT);
    this.lap?.snapshot(values, run + (this.launch ? LaunchDriver.SNAPSHOT + StraightClock.SNAPSHOT : 0));
    const brakesAt = this.brakesAt();
    if (this.spec.modes) values[brakesAt - 1] = this.modeIndex;
    if (this.driveline) this.driveline.snapshot(values, values.length - this.driveline.snapshotSize());
    this.brakes?.snapshot(values, brakesAt);
    return { kind: 'vehicle', values };
  }

  /** Takes a snapshot of a load built from the same spec; one of another car (another size) is ignored. */
  restore(snap: LoadSnapshot): void {
    if (snap.kind !== 'vehicle' || snap.values.length !== this.size()) return;
    const v = snap.values;
    this.crankAngle = v[0]!;
    this.crankSpeed = v[1]!;
    this.time = v[2]!;
    if (this.whine) this.whine.spur = v[3] === 1;
    this.pedal = v[4]!;
    this.vehicle.restore(v, HEAD);
    this.control.restore(v, HEAD + this.vehicle.snapshotSize());
    const o = HEAD + this.vehicle.snapshotSize() + this.control.snapshotSize();
    this.wheelBrake.set(v.subarray(o, o + WHEELS));
    const run = o + WHEELS + (this.amt?.snapshotSize() ?? 0) + (this.dct?.snapshotSize() ?? 0);
    this.launch?.restore(v, run);
    this.clock?.restore(v, run + LaunchDriver.SNAPSHOT);
    this.lap?.restore(v, run + (this.launch ? LaunchDriver.SNAPSHOT + StraightClock.SNAPSHOT : 0));
    const brakesAt = this.brakesAt();
    // Before the controls below: what they plan for the next step is planned in the mode.
    if (this.spec.modes) this.takeMode(v[brakesAt - 1]!);
    if (this.driveline) this.driveline.restore(v, v.length - this.driveline.snapshotSize());
    this.brakes?.restore(v, brakesAt);
    if (this.amt) {
      this.amt.restore(v, o + WHEELS);
      this.amt.plan(this.control, this.vehicle.solver, this.crankSpeed, this.spec.maxStepS);
    }
    if (this.dct) {
      this.dct.restore(v, o + WHEELS + (this.amt?.snapshotSize() ?? 0));
      this.dct.plan(this.vehicle.solver, this.crankSpeed);
    }
    this.rattle?.reset();
  }
}
