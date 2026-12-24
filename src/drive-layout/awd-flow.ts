// The scene 'Power flow' of a car with both axles driven (stage V7a): the meter of flow-rig.ts over the rig of the
// four-wheel drives (AwdRig), the car's own driveline through drivelineDraft (twoAxleDrive). The engine is held at
// 2000 rpm in first and the clutch lets in the torque the visitor asks for, as on the pages of one driven axle.
//
// The powers come from the solver's own counters, one line longer than there:
//   the crank's hold ─ clutch heat ─ gearbox (meshes, spin) ─ centre device ─ the shafts to the two axles ─ final drives
//   ─ each axle's device ─ T·ω at the hubs ─ the brakes that work for the driveline ─ sliding ─ F_x·v.
// Friction counts by the element's id, so another device between the axles needs no row here.
//
// No DOM, no text.

import { AWD_RIG_RPM, AWD_RIG_STEP, AwdRig, type AwdReadings } from '../drivetrain/awd-rig.ts';
import { CENTRE_FRONT, CENTRE_LOCK, CENTRE_REAR, CENTRE_VISCOUS, FRONT, FRONT_SHAFT, REAR, REAR_SHAFT, type AwdDrive } from '../drivetrain/awd.ts';
import type { AxleName, CentreDef } from '../drivetrain/awd-car.ts';
import { CLUTCH, CRANK, FRICTION, memberIndex } from '../drivetrain/core.ts';
import { twoAxleDrive, type DrivelineRecords, type TwoAxleDrive } from '../drivetrain/driveline.ts';
import { PINION } from '../drivetrain/final-drive.ts';
import { SLIP } from '../drivetrain/solver.ts';
import type { CentreLevels } from '../drivetrain/control/centre-level.ts';
import { mapValue } from '../engine/torque-map.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT, sideClutchMaxNm } from '../drivetrain/vectoring-axle.ts';
import { type Metres, type MetresPerS, type NewtonMetres, type NewtonMetresPerRad, type Newtons, RAD_S_PER_RPM, type RadPerS, type Seconds, type Watts } from '../shared/units.ts';
import { wheelEnergy } from '../vehicle/wheel.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { buildOf, fourStock, type FourWheelSetup } from './edit-awd.ts';
import type { DrivelineFrame } from './driveline-frame.ts';
import { isStock, stockSetup, type DrivelineSetup } from './edit-driveline.ts';
import type { FlowReadings, FlowRig, PowerFlow } from './flow-rig.ts';
import { driveYawNm, PeakSlip, twistEnergyJ, wheelsFromBus, type OverlayFrame } from './overlay-frame.ts';

/** The meter of a car with both axles driven: PowerFlow, whose `deviceW` is both axles' devices, with the centre and the brakes. */
export interface FourPowerFlow extends PowerFlow {
  /** Friction in whatever stands between the axles. */
  centreW: Watts;
  /** T·ω at the pinions of the front and the rear axle: the way the power divides. */
  axleW: Float64Array;
  /** What each axle's final drive loses; their sum is finalDriveW. */
  axleFinalW: Float64Array;
  axleDeviceW: Float64Array;
  /** What the brakes take from each wheel. */
  brakeW: Float64Array;
}

const newFlow = (): FourPowerFlow => ({
  engineW: 0 as Watts, clutchW: 0 as Watts, gearboxW: 0 as Watts, finalDriveW: 0 as Watts, deviceW: 0 as Watts, wheelW: new Float64Array(WHEELS), tyreW: new Float64Array(WHEELS), pushW: new Float64Array(WHEELS), storedW: 0 as Watts, spinW: 0 as Watts, propW: 0 as Watts,
  centreW: 0 as Watts, axleW: new Float64Array(2), axleFinalW: new Float64Array(2), axleDeviceW: new Float64Array(2), brakeW: new Float64Array(WHEELS),
});
const NUMBERS = ['engineW', 'clutchW', 'gearboxW', 'finalDriveW', 'deviceW', 'storedW', 'spinW', 'propW', 'centreW'] as const;
const ARRAYS = ['wheelW', 'tyreW', 'pushW', 'brakeW', 'axleW', 'axleFinalW', 'axleDeviceW'] as const;

export interface FourFlowReadings extends FlowReadings {
  /** Torque in the shaft to each axle, N·m, and the front one's share of it; NaN while the two carry next to nothing. */
  frontNm: NewtonMetres;
  rearNm: NewtonMetres;
  frontPart: number;
  /** The centre outputs, rad/s. */
  frontOmega: RadPerS;
  rearOmega: RadPerS;
  /** Torque the device between the axles passes from the faster output to the slower one now, N·m, and whether it slips. */
  centreNm: NewtonMetres;
  centreSlips: boolean;
  /** What a Haldex-type coupling can hold now, N·m; 0 without one. */
  couplingNm: NewtonMetres;
  locked: boolean;
  /** What the clutches of the rear wheels may hold now, left and right, N·m; null on a car without them. */
  sideNm: readonly [NewtonMetres, NewtonMetres] | null;
}

/** The clutches the overlays light, in the order of OverlayFrame.clutchW; behind them each rear wheel's own, on a car that has them. */
export const FOUR_CLUTCHES = ['clutch', 'centre', 'front-device', 'rear-device'] as const;

/** The clutch of each rear wheel in the core. */
const REAR_SIDES = [REAR + SIDE_CLUTCH_LEFT, REAR + SIDE_CLUTCH_RIGHT] as const;

/** The least window the powers are averaged over, s, as in flow-rig.ts. */
const WINDOW_S = 1 / 60;
/** The setup of a car with both axles driven as it is made, on a level dry road. */
export function fourStockOf(records: DrivelineRecords, cgHeightM: Metres, levels: CentreLevels | null): DrivelineSetup {
  const { car } = records;
  return { ...stockSetup({ def: { kind: 'open' }, cgHeightM, frontShare: car.body.frontShare }), four: fourStock(twoAxleDrive(records), levels, records.driveline.brake) };
}

/** @source drivetrains/rig-drivers */
export class TwoAxleFlow implements FlowRig {
  readonly rig: AwdRig;
  readonly stock: DrivelineSetup;
  readonly axle = 'both' as const;
  readonly flow = newFlow();
  readonly fullW: Watts;
  readonly fullNm: NewtonMetres;
  /** The axles whose shaft the picture shows, in the order of its shafts: the page sets it from the model's plan. */
  props: readonly AxleName[] = ['rear'];
  /** Another centre in place of the setup's, for a scene that compares devices (split-run.ts); the next apply() takes it. */
  centre: Partial<CentreDef> | null = null;
  private readonly own: AwdDrive;
  private current: DrivelineSetup;
  private readonly sum = newFlow();
  private windowS = 0;
  private carryS = 0;
  private readonly peak: PeakSlip;
  private readonly now: AwdReadings;
  private ix!: { solver: object; crank: number; clutches: number[]; lock: number; centre: number[]; fluid: number; outputs: [number, number]; axles: [number[], number[]]; finals: [number, number]; shafts: [number, number]; pinions: [number, number] };

  /** `stock`: the height of the car's centre of mass and the levels of its centre lock, which its records do not hold. */
  constructor(records: DrivelineRecords, stock: { cgHeightM: Metres; levels: CentreLevels | null }) {
    this.own = twoAxleDrive(records);
    this.stock = fourStockOf(records, stock.cgHeightM, stock.levels);
    this.current = this.stock;
    this.rig = new AwdRig({ build: (o) => twoAxleDrive(records, o) });
    this.peak = new PeakSlip(this.own.tyre.set);
    this.fullNm = mapValue(this.own.map, this.own.map.wotNm, AWD_RIG_RPM) as NewtonMetres;
    this.fullW = (this.fullNm * AWD_RIG_RPM * RAD_S_PER_RPM) as Watts;
    this.rig.holdToPull = true;
    this.write(null);
    this.settle();
    this.now = this.rig.readings();
  }

  get setup(): DrivelineSetup {
    return this.current;
  }

  get four(): FourWheelSetup {
    return this.current.four!;
  }

  /** Whether the car's devices and masses are the ones it is made with. */
  get asMade(): boolean {
    return isStock(this.current, this.stock);
  }

  get isGoing(): boolean {
    return this.rig.isGoing;
  }

  get hangs(): boolean {
    return this.current.grounds.every((g) => g === 'air');
  }

  /** Another device or other figures of one are another drivetrain, which starts from rest; the rest changes under the moving car. */
  apply(setup: DrivelineSetup): void {
    const was = this.current;
    this.current = setup;
    this.write(was);
  }

  private write(was: DrivelineSetup | null): void {
    const { rig, current: s } = this;
    const four = s.four!;
    const stock = this.stock.four!;
    const build = buildOf(four, this.own, stock);
    const { veh } = rig;
    // The level goes in with a build or under the moving car alike.
    rig.setCentreLevel(this.centre ? 0 : build.level);
    if (this.centre) rig.setBuild({ ...build.options, centre: this.centre }, 'torsen');
    else rig.setBuild(build.options, build.mode);
    // The coupling of another axle or range winds nothing up standing still: the range changes only there, as in the car.
    if (rig.hasLowRange && rig.range !== four.range) {
      rig.setRange(four.range);
      if (was) this.again();
    }
    rig.setRearLock(four.rearLock);
    // A creeper goes in standing, as the range does.
    rig.setGear(four.creeper ? rig.ad.crawler!.name : null);
    if (rig.veh !== veh) this.settle();
    rig.setMass({ frontShare: s.frontShare, cgHeightM: s.cgHeightM });
    if ((rig.brakes !== null) !== four.edl) rig.setBrakeControl(four.edl ? { edl: true, vectoring: false } : null);
    s.grounds.forEach((g, k) => rig.setGround(k, g));
    // With every wheel in the air nothing is left for the grade to act through: the car hangs still, as on a lift.
    const { hangs } = this;
    if (hangs) rig.chassis.v = 0 as MetresPerS;
    rig.setGrade(hangs ? 0 : s.grade);
    rig.setInput((s.input * this.fullNm) as NewtonMetres);
  }

  /** From rest again, going if it went. */
  private again(): void {
    const { isGoing } = this;
    this.rig.restart();
    this.settle();
    if (isGoing) this.rig.go(true);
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
  }

  private indices(): TwoAxleFlow['ix'] {
    const { solver } = this.rig.veh;
    if (this.ix?.solver === solver) return this.ix;
    const { core } = solver;
    const finalOf = (prefix: string): number => core.losses.findIndex((l) => core.members[l.member]!.startsWith(prefix));
    const friction = (which: (id: string) => boolean): number[] => core.elements.ids.flatMap((id, e) => (core.elements.kind[e] === FRICTION && which(id) ? [e] : []));
    const axle = (id: string, prefix: string): boolean => id.startsWith(prefix);
    // The engine's clutch, or both of a dual-clutch box, which are parts of the box.
    const launch = new Set([CLUTCH, ...this.rig.ad.gears.map((g) => g.clutch)]);
    const own = (id: string): boolean => launch.has(id) || axle(id, FRONT) || axle(id, REAR);
    this.ix = {
      solver,
      crank: memberIndex(core, CRANK),
      clutches: friction((id) => launch.has(id)),
      lock: core.elements.ids.indexOf(CENTRE_LOCK),
      centre: friction((id) => !own(id)),
      fluid: core.springs.ids.indexOf(CENTRE_VISCOUS),
      outputs: [memberIndex(core, CENTRE_FRONT), memberIndex(core, CENTRE_REAR)],
      axles: [friction((id) => axle(id, FRONT)), friction((id) => axle(id, REAR))],
      finals: [finalOf(FRONT), finalOf(REAR)],
      shafts: [core.springs.ids.indexOf(FRONT_SHAFT), core.springs.ids.indexOf(REAR_SHAFT)],
      pinions: [memberIndex(core, FRONT + PINION), memberIndex(core, REAR + PINION)],
    };
    return this.ix;
  }

  advance(seconds: Seconds): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / AWD_RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * AWD_RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
    if (this.windowS < WINDOW_S - AWD_RIG_STEP / 2) return;
    const { sum, flow } = this;
    const per = 1 / this.windowS;
    for (const key of NUMBERS) flow[key] = (sum[key] * per) as Watts;
    for (const key of ARRAYS) for (let i = 0; i < flow[key].length; i++) flow[key][i] = sum[key][i]! * per;
    this.reset(sum);
    this.windowS = 0;
  }

  /** One step of the rig with its energies added to the window's. */
  private step(): void {
    const { rig, sum } = this;
    const ix = this.indices();
    const { solver, bus } = rig.veh;
    const h = AWD_RIG_STEP;
    let clutch = 0;
    let centre = 0;
    let front = 0;
    let rear = 0;
    for (const e of ix.clutches) clutch -= solver.energy[e]!;
    for (const e of ix.centre) centre -= solver.energy[e]!;
    for (const e of ix.axles[0]) front -= solver.energy[e]!;
    for (const e of ix.axles[1]) rear -= solver.energy[e]!;
    const lost = solver.lossEnergy;
    const spin = wheelEnergy(bus, rig.veh.wheelInertia);
    rig.step();
    for (const e of ix.clutches) clutch += solver.energy[e]!;
    for (const e of ix.centre) centre += solver.energy[e]!;
    if (ix.fluid >= 0) centre += h * solver.springApplied[ix.fluid]! * (solver.memberSpeed(ix.outputs[0]) - solver.memberSpeed(ix.outputs[1]));
    for (const e of ix.axles[0]) front += solver.energy[e]!;
    for (const e of ix.axles[1]) rear += solver.energy[e]!;
    const engine = h * solver.driveTorque[ix.crank]! * solver.memberSpeed(ix.crank);
    let final = 0;
    for (const k of [0, 1] as const) {
      const i = ix.finals[k];
      const w = i < 0 ? 0 : -h * solver.lossApplied[i]! * solver.memberSpeed(solver.core.losses[i]!.member);
      sum.axleFinalW[k]! += w;
      final += w;
    }
    const gearbox = solver.lossEnergy - lost - final;
    let hubs = 0;
    for (let i = 0; i < WHEELS; i++) {
      const wheel = h * bus.driveNm[i]! * bus.omega[i]!;
      hubs += wheel;
      sum.wheelW[i]! += wheel;
      sum.pushW[i]! += h * bus.fx[i]! * bus.vx[i]!;
      sum.tyreW[i]! += h * bus.fx[i]! * (bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!);
      sum.brakeW[i]! += h * bus.brakeNm[i]! * Math.abs(bus.omega[i]!);
    }
    for (const k of [0, 1] as const) {
      const w = h * solver.springApplied[ix.shafts[k]]! * solver.memberSpeed(ix.pinions[k]);
      sum.axleW[k]! += w;
      sum.propW = (sum.propW + w) as Watts;
    }
    sum.axleDeviceW[0]! += front;
    sum.axleDeviceW[1]! += rear;
    sum.spinW = (sum.spinW + (wheelEnergy(bus, rig.veh.wheelInertia) - spin)) as Watts;
    sum.engineW = (sum.engineW + engine) as Watts;
    sum.clutchW = (sum.clutchW + clutch) as Watts;
    sum.gearboxW = (sum.gearboxW + gearbox) as Watts;
    sum.finalDriveW = (sum.finalDriveW + final) as Watts;
    sum.centreW = (sum.centreW + centre) as Watts;
    sum.deviceW = (sum.deviceW + (front + rear)) as Watts;
    sum.storedW = (sum.storedW + (engine - clutch - gearbox - final - centre - front - rear - hubs)) as Watts;
    this.windowS += h;
  }

  private reset(f: FourPowerFlow): void {
    for (const key of NUMBERS) f[key] = 0 as Watts;
    for (const key of ARRAYS) f[key].fill(0);
  }

  readings(out?: FlowReadings): FourFlowReadings {
    const { rig, current: s } = this;
    const { bus, solver } = rig.veh;
    const ix = this.indices();
    const d = rig.readings(this.now);
    const weight = drivingMassKg(rig.ad.car) * G;
    const res = (out ?? {}) as FourFlowReadings;
    res.v = d.v;
    res.ax = d.ax;
    const loads = rig.chassis.axleLoads();
    res.frontN = Math.max(0, loads.front) as Newtons;
    res.rearN = Math.max(0, loads.rear) as Newtons;
    res.restFrontN = (weight * s.frontShare) as Newtons;
    res.restRearN = (weight * (1 - s.frontShare)) as Newtons;
    const passes = (e: number): number => Math.abs(solver.torque[e]!);
    const works = (e: number): boolean => solver.state[e] === SLIP && passes(e) > 1;
    // Of a dual-clutch box the one the car pulls away on: the other stands open.
    res.clutchSlips = rig.isGoing && solver.state[ix.clutches[0]!] === SLIP;
    res.locked = d.locked;
    res.couplingNm = d.couplingNm;
    res.centreNm = ((ix.lock >= 0 ? passes(ix.lock) : 0) + ix.centre.reduce((sum, e) => sum + passes(e), 0)) as NewtonMetres;
    res.centreSlips = ix.centre.some(works);
    res.deviceSlips = ix.axles.some((list) => list.some(works));
    res.deviceNm = Math.max(0, ...ix.axles.flat().map(passes)) as NewtonMetres;
    res.fullNm = this.fullNm;
    res.inputNm = (s.input * this.fullNm) as NewtonMetres;
    res.held = rig.isGoing && bus.brakeNm[2]! >= 4000;
    res.frontNm = d.frontShaftNm;
    res.rearNm = d.rearShaftNm;
    const both = Math.abs(d.frontShaftNm) + Math.abs(d.rearShaftNm);
    res.frontPart = both > 5 ? Math.abs(d.frontShaftNm) / both : Number.NaN;
    res.frontOmega = d.frontOmega;
    res.rearOmega = d.rearOmega;
    res.sideNm = rig.vectoring && [rig.vectoring.left, rig.vectoring.right];
    return res;
  }

  frame(out: DrivelineFrame): void {
    const { flow, fullW } = this;
    awdPose(this.rig, out);
    const glow = out.glowWheels as number[];
    for (let i = 0; i < WHEELS; i++) glow[i] = shareOf(flow.wheelW[i]!, fullW / 2);
    out.glowFront = shareOf(flow.axleW[0]!, fullW);
    out.glowRear = shareOf(flow.axleW[1]!, fullW);
    const devices = (out.devices ??= [null, null]) as unknown as Array<FourWheelSetup['frontDevice'] | null>;
    devices[0] = this.four.frontDevice;
    devices[1] = this.four.rearLock ? 'locked' : this.four.rearDevice === 'twin-clutch' ? null : this.four.rearDevice;
    const { vectoring } = this.rig;
    if (!vectoring) return;
    const most = sideClutchMaxNm(vectoring.unit);
    const pressed = (out.sideClutches ??= [0, 0, 0, 0]) as number[];
    pressed[2] = vectoring.left / most;
    pressed[3] = vectoring.right / most;
  }

  overlay(out: OverlayFrame): void {
    const { flow } = this;
    awdOverlay(this.rig, this.peak, this.props, out);
    out.clutchW[0] = flow.clutchW;
    out.clutchW[1] = flow.centreW;
    out.clutchW[2] = flow.axleDeviceW[0]!;
    out.clutchW[3] = this.rig.vectoring ? 0 : flow.axleDeviceW[1]!;
    if (!this.rig.vectoring) return;
    const { solver } = this.rig.veh;
    const { ids } = solver.core.elements;
    for (const s of [0, 1] as const) {
      const e = ids.indexOf(REAR_SIDES[s]);
      out.clutchW[FOUR_CLUTCHES.length + s] = Math.abs(solver.torque[e]! * solver.slip[e]!);
    }
  }
}

const shareOf = (w: number, full: number): number => Math.min(1, Math.abs(w) / full);

/** The angles, the grounds and the state of the centre of an AwdRig, for DrivelineModel; the glow and the axles' devices are the caller's. */
export function awdPose(rig: AwdRig, out: DrivelineFrame): void {
  rig.frame(out);
  // Only a page of a car whose axle hangs on a coupling puts a viscous one in its place, and builds its body for that.
  if (rig.mode === 'viscous') out.centre = 'viscous';
  else delete out.centre;
  const { hump } = rig;
  if (hump) out.coupling = hump.capacity / hump.hump.maxNm;
}

/** Forces, slips, loads and the shafts' torques of an AwdRig for DrivelineOverlays: the halfshafts front and rear, then the shafts to `props`. */
export function awdOverlay(rig: AwdRig, peak: PeakSlip, props: readonly AxleName[], out: OverlayFrame): void {
  const { bus, solver } = rig.veh;
  const { ad } = rig;
  const { car } = ad;
  wheelsFromBus(bus, ad.tyre.set, peak, out);
  out.yawNm = driveYawNm(out.fx, [car.body.trackFrontM, car.body.trackRearM]);
  for (let i = 0; i < WHEELS; i++) {
    const axle = i < 2 ? ad.front : ad.rear;
    // The bus has the torque at the wheel: ahead of a hub reduction the halfshaft carries that much less.
    const nm = bus.driveNm[i]! / (axle.hubRatio ?? 1);
    out.shaftNm[i] = nm;
    out.shaftJ[i] = twistEnergyJ(nm as NewtonMetres, axle.halfshaftStiffness);
  }
  props.forEach((axle, k) => {
    const spring = solver.core.springs.ids.indexOf(axle === 'front' ? FRONT_SHAFT : REAR_SHAFT);
    const nm = solver.springApplied[spring]!;
    out.shaftNm[WHEELS + k] = nm;
    out.shaftJ[WHEELS + k] = twistEnergyJ(nm as NewtonMetres, solver.core.springs.stiffness[spring]! as NewtonMetresPerRad);
  });
  // The centre's own friction, for a scene without a meter: capacity times slip.
  out.clutchW.fill(0);
}

/** The most torque each kind of shaft carries in first behind the car's own centre, N·m, and how stiff it is: shaftScales() for both axles. */
export function fourShaftScales(ad: TwoAxleDrive): { fullNm: { half: NewtonMetres; prop: NewtonMetres }; stiffness: { half: NewtonMetresPerRad; prop: NewtonMetresPerRad } } {
  const input = mapValue(ad.map, ad.map.wotNm, AWD_RIG_RPM);
  const box = Math.abs(ad.gears[0]!.ratio) * (ad.awd.transfer?.high ?? 1);
  return {
    fullNm: { half: ((input * box * ad.rear.ratio) / (4 * (ad.rear.hubRatio ?? 1))) as NewtonMetres, prop: (input * box) as NewtonMetres },
    stiffness: { half: ad.rear.halfshaftStiffness, prop: ad.rear.propshaft!.stiffness },
  };
}
