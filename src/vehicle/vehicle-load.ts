// The whole car as a load on the crank (whole-car plan, the chain of force; the skeleton is geared-load.ts). In a step:
//   1. the controls set the clutch, the sleeves and the brakes (control/manual.ts, or control/amt.ts during an
//      automated manual's shift, or control/dct-car.ts, a dual-clutch box's unit over the manual control), and on a car
//      with both axles driven what sits between them (control/driveline.ts: the coupling, the range, the locks);
//      The car's own brakes (src/brakes/live.ts), where the spec has them, turn the pedal into torque by their heat, and
//      their traction control (LiveBrakesSpec.traction) brakes a spinning wheel and bounds the engine's torque, and
//      their stability control (LiveBrakesSpec.stability) brakes one wheel of a car that turns off its steering;
//   2. VehicleStep steps the chassis, the tyres, the drivetrain and the wheels.
// What the visitor may ask of it is vehicle-command.ts, what it asks of the engine engine-ask.ts, what a page shows of it
// vehicle-frame.ts.
//
// The chassis is the road's (longitudinal.ts), the lift's (lift.ts, stage C2: the wheels hang, and one wheel may be
// braked on its own for the differential's demonstration) or the whole chassis on the road (road-chassis.ts, stage
// C6a: the suspension's free car with its combined tyres, the steering held by the automatic driver); the rest of the
// step is the same on all three. On the whole chassis the road may be the test circuit, and then the lap's driver
// (lap-driver.ts, stage C6b) works the pedals and the lever under the visitor's. The spec is built on the main thread by
// car-load.ts. No DOM and no text.

import { AmtControl } from '../drivetrain/control/amt.ts';
import { DctDrive } from '../drivetrain/control/dct-car.ts';
import { DrivelineControl, type DrivelineControlSpec } from '../drivetrain/control/driveline.ts';
import { pedalThrottle, type DriveModeSpec } from '../drivetrain/control/drive-mode.ts';
import { ManualControl, type ManualSpec, type ShiftPhase } from '../drivetrain/control/manual.ts';
import { LiveBrakes, type LiveBrakesSpec } from '../brakes/live.ts';
import type { TractionControl } from '../brakes/traction.ts';
import type { State } from '../shared/state.ts';
import type { Celsius, CrankRpm, Joules, MetresPerS2, NewtonMetres, RadPerS, Seconds, WheelNm } from '../shared/units.ts';
import { GearRattle, type RattleSpec } from '../drivetrain/gear-rattle.ts';
import { GearWhine, holdingGear, type WhineSpec } from '../drivetrain/gear-whine.ts';
import type { GearSound } from '../drivetrain/synchro.ts';
import type { CrankInput, EngineRequest, Engagement, LoadCommand } from '../engine/load.ts';
import type { CarHeat, CarHeatSpec } from '../tyres/car-heat.ts';
import { EngineAsk } from './engine-ask.ts';
import { carCrankEnd, type CarSpec } from './car-on-crank.ts';
import { GearedLoad, type GearedReadings, type GearedSnapshot } from './geared-load.ts';
import { LapDriver, type LapDriverSpec } from './lap-driver.ts';
import { type BrakingMu, LaunchDriver, type LaunchSpec } from './launch-driver.ts';
import { LiftChassis, type LiftSpec } from './lift.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { RoadChassis, type RoadSpec } from './road-chassis.ts';
import { StraightClock } from './straight-clock.ts';
import { takeCommand } from './vehicle-command.ts';
import { vehicleFrame, type VehicleFrame } from './vehicle-frame.ts';
import { longitudinalOf, type LongitudinalTyre } from './tyre.ts';
import { newTyreSlip, tyreSlip, type TyreSlip } from './tyre-slip.ts';
import { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

export { CRANK_SLOT } from './car-on-crank.ts';
export type { VehicleCommand } from './vehicle-command.ts';

export interface VehicleLoadSpec extends CarSpec<'vehicle'> {
  /** On the road (the gearbox pages), or hanging on a lift (the car's «On the lift», lift.ts). */
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec } | { kind: 'lift'; core: LiftSpec } | { kind: 'road'; core: RoadSpec };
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

export interface VehicleReadings extends GearedReadings<'vehicle'> {
  /** The gear that holds ('N' while none does) and the one the lever asks for, at the end. */
  gear: string;
  selected: string;
  shift: ShiftPhase;
  /** Clutch clamp share, slip, rad/s, and plate temperature, °C, at the end. */
  clutch: number;
  clutchSlip: RadPerS;
  clutchC: Celsius;
  /** Heat the clutch has taken since the car was put on the crank, J, at the end. */
  clutchJ: Joules;
  /** Mean drive torque on the driven hubs together, N·m. */
  wheelNm: WheelNm;
}

export type VehicleSnapshot = GearedSnapshot<'vehicle'>;

/** @source gearboxes/numerics */
export class VehicleLoad extends GearedLoad<VehicleLoadSpec, VehicleReadings> {
  readonly vehicle: VehicleStep;
  readonly chassis: LongitudinalChassis | LiftChassis | RoadChassis;
  readonly control: ManualControl;
  /** The automated manual's actuator, on a box that has one (ManualSpec.amt); it drives `control` (control/amt.ts). */
  readonly amt: AmtControl | null;
  /** A dual-clutch box's control unit (ManualSpec.dct); it drives `control` (control/dct-car.ts). */
  readonly dct: DctDrive | null;
  /** The four-wheel drive's control, on a car with both axles driven (control/driveline.ts). */
  readonly driveline: DrivelineControl | null;
  /** Each wheel's own brake, 0…1 (the 'wheelBrake' command): it travels in the snapshot, as the pedal does. */
  readonly wheelBrake = new Float64Array(WHEELS);
  private readonly ask = new EngineAsk(this);
  /** The drive mode, an index into spec.modes; −1 on a car without modes. */
  modeIndex = -1;
  /** The driver's pedal on the last step: a blip never closes the throttle the driver holds open. */
  private pedal = 0;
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
    const c = spec.chassis;
    const chassis = c.kind === 'lift' ? new LiftChassis(c.core) : c.kind === 'road' ? new RoadChassis(spec.heat ? { ...c.core, heat: spec.heat } : c.core) : new LongitudinalChassis(c.core);
    const road = chassis instanceof RoadChassis ? chassis : null;
    const tyres = spec.tyres.map(longitudinalOf);
    // The whole chassis keeps the wheels' bus itself: the wheel step shares it.
    const vehicle = new VehicleStep({ core: spec.drivetrain, chassis, tyres, wheelInertia: spec.wheelInertia, propshaft: spec.propshaft, bus: road?.bus, heat: c.kind === 'longitudinal' ? spec.heat : undefined });
    super(spec, carCrankEnd(vehicle, spec.kind));
    this.chassis = chassis;
    this.vehicle = vehicle;
    this.launch = spec.launch ? new LaunchDriver(spec.launch) : null;
    this.clock = spec.launch ? new StraightClock() : null;
    this.drivenTyre = tyres[spec.launch?.driven[0] ?? 0]!;
    this.brakingMu = road ? (i, fz) => road.brakingMu(i, fz) : (i, fz) => tyres[i]!.peakMu(fz);
    this.control = new ManualControl(spec.control);
    this.whine = spec.whine ? new GearWhine(spec.whine) : null;
    this.amt = spec.control.amt ? new AmtControl(spec.control.amt) : null;
    this.dct = spec.control.dct ? new DctDrive(spec.control.dct) : null;
    this.driveline = spec.driveline ? new DrivelineControl(this.vehicle.solver, spec.driveline) : null;
    this.rattle = spec.rattle ? new GearRattle(spec.rattle) : null;
    if (spec.lap && !road) throw new Error('vehicle: the lap driver needs the whole chassis on a track');
    this.slip = road && newTyreSlip();
    this.brakes = spec.brakes ? new LiveBrakes(spec.brakes, road?.car ?? null) : null;
    this.traction = this.brakes?.traction ?? null;
    this.lap = spec.lap ? new LapDriver(spec.lap, road!, this.brakes) : null;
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
  get sideways(): MetresPerS2 {
    return this.chassis instanceof RoadChassis ? this.chassis.car.ay as MetresPerS2 : 0 as MetresPerS2;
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
  takeMode(index: number): void {
    this.modeIndex = index;
    const { mode } = this;
    this.dct?.setMode(mode);
    if (this.driveline?.coupling) this.driveline.coupling.mode = mode && mode.coupling;
    this.control.idleRaiseRpm = mode?.idleRaiseRpm ?? 0 as CrankRpm;
    if (this.brakes?.stability) this.brakes.stability.bands = mode?.espBands ?? 1;
    if (!this.launch) return;
    this.launch.how = mode?.launch ?? null;
    this.launch.swapTime = (mode?.shift.time ?? 1) as Seconds;
  }

  /** The throttle a travel of the driver's pedal asks for in this mode. */
  throttleOf(pedal: number): number {
    const { mode } = this;
    return mode ? pedalThrottle(mode.pedalPower, pedal) : pedal;
  }

  wantsRipple(): boolean {
    return this.spec.ripple === true;
  }

  protected move(input: CrankInput, dt: Seconds): void {
    const veh = this.vehicle;
    const s = veh.solver;
    // What the last step's torque left for the car once it had turned the engine up.
    const passedNm = input.engineNm - (input.engineInertia * (input.omega - this.crankSpeed)) / dt;
    this.pedal = input.pedal;
    this.launch?.beforeControl(this.control, s, veh.bus, input, this.chassis.v, dt);
    this.lap?.beforeControl(this.control, veh.bus, input, this.time, dt);
    // The pedals of whoever drives: the straight's run and the lap's driver ask for their own throttle.
    const run = this.launch?.engineRequest() ?? this.lap?.engineRequest();
    const foot = run?.throttle ?? this.throttleOf(input.pedal);
    const { sideways } = this;
    if (this.dct) this.dct.step(this.control, s, veh.bus, input, dt, this.leverHeld, this.chassis.v, foot, sideways);
    else if (this.amt) this.amt.step(this.control, s, veh.bus, input, dt);
    else this.control.step(s, veh.bus, input, dt);
    const bus = veh.bus;
    // In place of the pedal's torque that the control has just written.
    if (this.brakes) {
      // One of the two brakes a spinning wheel: the car's own EDL, where it has it switched on, or the traction control.
      if (this.traction) this.traction.locks = !this.driveline?.brakes?.edl;
      // The straight's run holds the tyres at their limit itself, and its figures are the car's without electronics.
      if (this.brakes.aids) this.brakes.aids.asleep = !!this.launch?.on;
      this.brakes.step(this.control.brake, bus, dt, input.engineNm, passedNm as NewtonMetres);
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
    this.brakes?.afterStep(bus, this.chassis.v, dt);
    this.launch?.afterStep(this.control, bus, this.drivenTyre, this.brakingMu, this.chassis.v, this.chassis.ax, dt);
    this.lap?.afterStep(this.control, bus, this.drivenTyre, dt, this.amt?.active);
    this.clock?.step(this.time, this.chassis.v, this.chassis.x, this.control.brake);
    this.rattle?.update(s, dt);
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
      sound.rattle = ((sound.rattle ?? 0) + rattle.impactSpeed) as RadPerS;
      rattle.impactSpeed = 0 as RadPerS;
      rattle.impacts = 0;
    }
    const s = this.vehicle.solver;
    if (s.lashHits > 0) {
      sound.lashJ = ((sound.lashJ ?? 0) + s.lashEnergy) as Joules;
      s.lashEnergy = 0 as Joules;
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

  engineRequest(): EngineRequest | null {
    return this.ask.now();
  }

  command(cmd: LoadCommand): void {
    if (cmd.kind === 'vehicle') takeCommand(this, cmd);
  }

  /**
   * The crank angle moves on every step, on the engine's free path too, so there is nothing to catch up, except for a
   * car never stepped put on a crank already turning (the car mode entered with the engine running, a demonstration's
   * variant, stage K18b): what turns with the damper's far end starts at the crank's speed rather than at rest, so a
   * dual-mass flywheel's secondary does not drag the idling engine down to a few hundred rpm.
   */
  override engage(state: Engagement): void {
    if (this.time !== 0 || !(state.omega > 0)) return;
    const s = this.vehicle.solver;
    const n = s.core.n;
    const row = s.core.springs.rows;
    const o = this.crank.damper * n;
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
    return {
      kind: 'vehicle',
      ...this.mean(),
      speed: this.chassis.v,
      distance: this.chassis.x,
      gear: c.gearIn(s),
      selected: c.target < 0 ? 'N' : c.spec.gears[c.target]!.name,
      shift: c.phase,
      clutch: c.clamp,
      clutchSlip: s.slip[clutch]! as RadPerS,
      clutchC: s.temperature[clutch]! as Celsius,
      clutchJ: s.energy[clutch]! as Joules,
    };
  }

  /** The dash's figures and the angles of the drivetrain and the wheels (vehicle-frame.ts), new or into `into`. */
  override frame(into?: VehicleFrame): VehicleFrame {
    return vehicleFrame(this, into);
  }

  override carry(state: State): void {
    super.carry(state);
    this.pedal = state.num(this.pedal);
    if (this.whine) this.whine.spur = state.flag(this.whine.spur);
    this.vehicle.carry(state);
    this.control.carry(state);
    state.array(this.wheelBrake);
    this.launch?.carry(state);
    this.clock?.carry(state);
    this.lap?.carry(state);
    this.amt?.carry(state);
    this.dct?.carry(state);
    this.brakes?.carry(state);
    if (this.spec.modes) this.modeIndex = state.num(this.modeIndex);
    this.driveline?.carry(state);
    if (!state.reading) return;
    if (this.spec.modes) this.takeMode(this.modeIndex);
    // What the boxes plan for the next step is planned in the mode.
    const { solver } = this.vehicle;
    this.amt?.plan(this.control, solver, this.crankSpeed, this.spec.maxStepS);
    this.dct?.plan(solver, this.crankSpeed);
    this.rattle?.reset();
  }
}
