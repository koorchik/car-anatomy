// The scene 'Power flow' of a car with a motor on each axle (stage V8d): the meter of awd-flow.ts over ElectricRig. The
// power starts at the battery, goes to the motors apart and never meets again before the road:
//   battery ─ motor and inverter ─ T·ω at the rotor ─ gears of the reduction ─ T·ω at the hubs ─ brakes ─ sliding ─ F_x·v
// once per axle. With the pedal up everything runs the other way, and the powers come out negative: the road turns the
// wheels, and what the losses leave of it returns to the battery.
//
// The electric powers are the core's (battery.ts), the rest are the solver's own counters, so the strip on the page and
// the glow of the motors agree with the car that drives. No DOM, no text.

import { electricPower } from '../drivetrain/battery.ts';
import { dynamicFrontShare, type MotorAxle } from '../drivetrain/control/motors.ts';
import { electricBodyOf, electricDriveOf, type ElectricDrive } from '../drivetrain/electric.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { FRONT } from '../drivetrain/awd.ts';
import {
  type Joules, type Kilowatts, type Metres, type MetresPerS, type MetresPerS2, type NewtonMetres, type NewtonMetresPerRad, type Newtons, type Plain,
  RAD_S_PER_RPM, type Rpm, type Seconds, type Watts,
} from '../shared/units.ts';
import type { ElectricCar } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { wheelEnergy } from '../vehicle/wheel.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { motorPowerShare, type DrivelineFrame, type DrivelineGround } from './driveline-frame.ts';
import { electricStock } from './edit-electric.ts';
import { isStock, stockSetup, type DrivelineSetup } from './edit-driveline.ts';
import { ELECTRIC_STEP, ElectricRig } from './electric-rig.ts';
import { driveYawNm, PeakSlip, twistEnergyJ, wheelsFromBus, type OverlayFrame } from './overlay-frame.ts';

/** The records of a car with motors, as DrivelineRecords are those of a car with a gearbox (src/data/electric-records.ts finds them). */
export interface ElectricRecords {
  readonly car: ElectricCar;
  readonly driveline: Driveline;
}

/** The powers of the last window, W; pairs are front, rear. Positive from the battery to the road. */
export interface ElectricPowerFlow {
  /** What each motor draws from the battery, or gives it. */
  batteryW: Float64Array;
  /** Heat of each motor with its inverter, never negative. */
  motorLossW: Float64Array;
  /** T·ω at each rotor. */
  motorW: Float64Array;
  /** Heat in each reduction. */
  gearW: Float64Array;
  /** T·ω at the hubs. */
  wheelW: Float64Array;
  /** What the friction brakes take from each wheel. */
  brakeW: Float64Array;
  /** What each tyre turns into heat by sliding, F_x·(ω·r − v). */
  tyreW: Float64Array;
  /** What each tyre pushes the car with, F_x·v. */
  pushW: Float64Array;
  /** Into the spin of each axle's shafts and gears and the twist of its halfshafts. */
  storedW: Float64Array;
  /** Into the spin of the wheels, past the hubs. */
  spinW: Watts;
}

const newFlow = (): ElectricPowerFlow => {
  const [axles, wheels] = [(): Float64Array => new Float64Array(2), (): Float64Array => new Float64Array(WHEELS)];
  return { batteryW: axles(), motorLossW: axles(), motorW: axles(), gearW: axles(), wheelW: wheels(), brakeW: wheels(), tyreW: wheels(), pushW: wheels(), storedW: axles(), spinW: 0 as Watts };
};
const ARRAYS = ['batteryW', 'motorLossW', 'motorW', 'gearW', 'wheelW', 'brakeW', 'tyreW', 'pushW', 'storedW'] as const;

export interface MotorReading {
  /** Torque at the rotor, N·m, its speed, rpm, and the power there, W. */
  nm: NewtonMetres;
  rpm: Rpm;
  powerW: Watts;
  /** The slip loop holds the axle; the motor gives all its map has at this speed. */
  limiting: boolean;
  full: boolean;
}

export interface ElectricReadings {
  v: MetresPerS;
  ax: MetresPerS2;
  /** Axle loads now and at rest on the level, N. */
  frontN: Newtons;
  rearN: Newtons;
  restFrontN: Newtons;
  restRearN: Newtons;
  /** The front axle's share of the load, of what the program asks for and of the force the motors give now; NaN while they give next to nothing. */
  loadShare: number;
  shareTarget: number;
  share: number;
  front: MotorReading;
  rear: MotorReading;
  /** The brakes hold the car on the hill. */
  held: boolean;
  /** The motors brake the car. */
  recovers: boolean;
  /** The friction brakes work on the wheels. */
  brakes: boolean;
}

/** The least window the powers are averaged over, s, as in flow-rig.ts. */
const WINDOW_S = 1 / 60;
/** Below this force of both motors a share of it says nothing, N. */
const LITTLE_N = 60;

const newMotor = (): MotorReading => ({ nm: 0 as NewtonMetres, rpm: 0 as Rpm, powerW: 0 as Watts, limiting: false, full: false });

/** The setup of a car with motors as it is made, on a level dry road. */
export function electricStockOf({ car, driveline: { power } }: ElectricRecords, cgHeightM: Metres): DrivelineSetup {
  if (!('motors' in power)) throw new Error(`${car.id}: no motors`);
  const { frontShare } = car.body;
  return { ...stockSetup({ def: { kind: 'open' }, cgHeightM, frontShare }), electric: electricStock(power.motors) };
}

/** @source drivetrains/electric-scene */
export class ElectricFlow {
  readonly rig: ElectricRig;
  readonly drive: ElectricDrive;
  readonly stock: DrivelineSetup;
  readonly axle = 'both' as const;
  readonly flow = newFlow();
  /** Energy the battery has given and got back since the car stood at the start, J. */
  usedJ = 0 as Joules;
  returnedJ = 0 as Joules;
  private current: DrivelineSetup;
  private readonly sum = newFlow();
  private windowS = 0;
  private carryS = 0;
  private readonly peak: PeakSlip;
  readonly tracksM: readonly [Metres, Metres];
  /** Peak power of each motor, for the glow and the strip, kW; 0 without a motor. */
  readonly peakKw: readonly [Kilowatts, Kilowatts];
  /** Of each loss of the core, whose axle it is on. */
  private readonly lossAxle: Uint8Array;

  /** `stock`: the height of the car's centre of mass, which its record does not hold. */
  constructor(records: ElectricRecords, stock: { cgHeightM: Metres }) {
    const { car } = records;
    const drive = electricDriveOf(electricBodyOf(car), records.driveline);
    this.drive = drive;
    this.tracksM = [car.body.trackFrontM, car.body.trackRearM];
    this.stock = electricStockOf(records, stock.cgHeightM);
    this.current = this.stock;
    this.rig = new ElectricRig(drive, this.stock);
    this.peak = new PeakSlip(drive.tyre.set);
    const kw = (axle: 'front' | 'rear'): number => (drive.control[axle]?.limits.maxW ?? 0) / 1000;
    this.peakKw = [kw('front') as Kilowatts, kw('rear') as Kilowatts];
    this.lossAxle = Uint8Array.from(drive.core.losses, (l) => (drive.core.members[l.member]!.startsWith(FRONT) ? 0 : 1));
    this.settle();
  }

  get setup(): DrivelineSetup {
    return this.current;
  }

  get asMade(): boolean {
    return isStock(this.current, this.stock);
  }

  get isGoing(): boolean {
    return this.rig.isGoing;
  }

  get hangs(): boolean {
    return this.rig.hangs;
  }

  /** Changes the car and the road under it; it goes on driving. */
  apply(setup: DrivelineSetup): void {
    this.current = setup;
    this.rig.apply(setup);
  }

  go(on: boolean): void {
    this.rig.go(on);
  }

  restart(): void {
    this.rig.restart();
    this.settle();
  }

  /** One step, so that the loads and the grounds of a car that has not moved yet can be read. */
  private settle(): void {
    this.rig.step();
    this.reset(this.sum);
    this.reset(this.flow);
    this.windowS = 0;
    this.carryS = 0;
    this.usedJ = this.returnedJ = 0 as Joules;
  }

  private reset(f: ElectricPowerFlow): void {
    for (const key of ARRAYS) f[key].fill(0);
    f.spinW = 0 as Watts;
  }

  advance(seconds: Seconds): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / ELECTRIC_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * ELECTRIC_STEP);
    for (let k = 0; k < n; k++) this.step();
    if (this.windowS < WINDOW_S - ELECTRIC_STEP / 2) return;
    const { sum, flow } = this;
    const per = 1 / this.windowS;
    for (const key of ARRAYS) for (let i = 0; i < flow[key].length; i++) flow[key][i] = sum[key][i]! * per;
    flow.spinW = (sum.spinW * per) as Watts;
    this.reset(sum);
    this.windowS = 0;
  }

  /** One step of the rig with its energies added to the window's. */
  private step(): void {
    const { rig, sum, lossAxle } = this;
    const { solver, bus, wheelInertia } = rig.veh;
    const h = ELECTRIC_STEP;
    const spin = wheelEnergy(bus, wheelInertia);
    rig.step();
    let battery = 0;
    for (const a of [0, 1] as const) {
      const motor = rig.motor(a);
      if (!motor) continue;
      const mechanical = h * motor.nm * solver.memberSpeed(motor.spec.motor);
      const electric = electricPower(mechanical as Watts);
      battery += electric;
      sum.motorW[a]! += mechanical;
      sum.batteryW[a]! += electric;
      sum.motorLossW[a]! += electric - mechanical;
      sum.storedW[a]! += mechanical;
    }
    // One motor may drive while the other recovers: the battery sees only the sum.
    if (battery > 0) this.usedJ = (this.usedJ + battery) as Joules;
    else this.returnedJ = (this.returnedJ - battery) as Joules;
    for (let i = 0; i < lossAxle.length; i++) {
      const a = lossAxle[i]!;
      const w = -h * solver.lossApplied[i]! * solver.memberSpeed(solver.core.losses[i]!.member);
      sum.gearW[a]! += w;
      sum.storedW[a]! -= w;
    }
    for (let i = 0; i < WHEELS; i++) {
      const wheel = h * bus.driveNm[i]! * bus.omega[i]!;
      sum.wheelW[i]! += wheel;
      sum.storedW[i >> 1]! -= wheel;
      sum.pushW[i]! += h * bus.fx[i]! * bus.vx[i]!;
      sum.tyreW[i]! += h * bus.fx[i]! * (bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!);
      sum.brakeW[i]! += h * bus.brakeNm[i]! * Math.abs(bus.omega[i]!);
    }
    sum.spinW = (sum.spinW + (wheelEnergy(bus, wheelInertia) - spin)) as Watts;
    this.windowS += h;
  }

  readings(out?: ElectricReadings): ElectricReadings {
    const { rig, current: s } = this;
    const { chassis, control } = rig;
    const res = out ?? ({ v: 0, ax: 0, frontN: 0, rearN: 0, restFrontN: 0, restRearN: 0, loadShare: 0, shareTarget: 0, share: 0, front: newMotor(), rear: newMotor(), held: false, recovers: false, brakes: false } satisfies Plain<ElectricReadings> as ElectricReadings);
    const weight = chassis.spec.roadLoad.massKg * G;
    const loads = chassis.axleLoads();
    res.v = chassis.v;
    res.ax = chassis.ax;
    res.frontN = Math.max(0, loads.front) as Newtons;
    res.rearN = Math.max(0, loads.rear) as Newtons;
    res.restFrontN = (weight * s.frontShare) as Newtons;
    res.restRearN = (weight * (1 - s.frontShare)) as Newtons;
    res.loadShare = dynamicFrontShare(control.spec.layout, chassis.ax, chassis.gradeRad);
    res.shareTarget = control.shareTarget;
    const force = (a: MotorAxle | null): number => (a ? a.nm * a.gain : 0);
    const [f, r] = [force(control.front), force(control.rear)];
    res.share = Math.abs(f) + Math.abs(r) > LITTLE_N ? f / (f + r) : Number.NaN;
    res.recovers = f + r < -LITTLE_N;
    res.held = rig.isHeld;
    res.brakes = rig.veh.bus.brakeNm.some((nm) => nm > 1);
    this.motor(control.front, res.front);
    this.motor(control.rear, res.rear);
    return res;
  }

  private motor(axle: MotorAxle | null, out: MotorReading): void {
    out.nm = axle?.nm ?? 0 as NewtonMetres;
    out.rpm = ((axle?.omega ?? 0) / RAD_S_PER_RPM) as Rpm;
    out.powerW = (out.nm * out.rpm * RAD_S_PER_RPM) as Watts;
    out.limiting = axle?.limiting ?? false;
    out.full = !!axle && Math.abs(out.nm) > 1 && Math.abs(out.nm) * axle.gain > 0.98 * axle.mapForce(Math.sign(out.nm));
  }

  frame(out: DrivelineFrame): void {
    electricPose(this.rig, out);
    const { flow, peakKw } = this;
    const glow = out.glowWheels as number[];
    for (let i = 0; i < WHEELS; i++) glow[i] = Math.min(1, Math.abs(flow.wheelW[i]!) / (500 * peakKw[i >> 1]! || 1));
  }

  overlay(out: OverlayFrame): void {
    electricOverlay(this.rig, this.peak, this.tracksM, out);
  }
}

/** The angles, the grounds and the motors' power of an ElectricRig, for DrivelineModel; the shafts' glow is the caller's. */
export function electricPose(rig: ElectricRig, out: DrivelineFrame): void {
  rig.angles(out.angles);
  const grounds = out.grounds as DrivelineGround[];
  for (let k = 0; k < WHEELS; k++) grounds[k] = rig.chassis.lifted[k] ? 'air' : rig.ground(k);
  const motors = (out.motors ??= [0, 0]) as [number, number];
  for (const a of [0, 1] as const) {
    const m = rig.motor(a);
    motors[a] = m ? motorPowerShare(m.nm, m.omega, (m.spec.limits.maxW / 1000) as Kilowatts) : 0;
  }
}

/** Forces, slips, loads and the halfshafts' torques of an ElectricRig for DrivelineOverlays. */
export function electricOverlay(rig: ElectricRig, peak: PeakSlip, tracksM: readonly [Metres, Metres], out: OverlayFrame): void {
  const { bus } = rig.veh;
  const { drive } = rig;
  wheelsFromBus(bus, drive.tyre.set, peak, out);
  out.yawNm = driveYawNm(out.fx, tracksM);
  for (let i = 0; i < WHEELS; i++) {
    const parts = i < 2 ? drive.front : drive.rear;
    out.shaftNm[i] = bus.driveNm[i]!;
    out.shaftJ[i] = parts ? twistEnergyJ(bus.driveNm[i]! as NewtonMetres, parts.halfshaftStiffness) : 0;
  }
}

/** The most torque a halfshaft carries, N·m, and how stiff it is, for the overlays' scales; `prop` is there for the shafts this car has not. */
export function electricShaftScales({ control, front, rear }: ElectricDrive): { fullNm: { half: NewtonMetres; prop: NewtonMetres }; stiffness: { half: NewtonMetresPerRad; prop: NewtonMetresPerRad } } {
  const of = (spec: typeof control.front): number => (spec ? (spec.limits.maxNm * spec.ratio) / 2 : 0);
  const half = Math.max(of(control.front), of(control.rear));
  const stiffness = (rear ?? front)!.halfshaftStiffness;
  return { fullNm: { half: half as NewtonMetres, prop: half as NewtonMetres }, stiffness: { half: stiffness, prop: stiffness } };
}
