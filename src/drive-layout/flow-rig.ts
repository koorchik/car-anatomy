// The scene 'Power flow' of the drivetrains section (stage V5b1): where the engine's power goes on its way to the
// road. The rig is the live scene of the differential page (diff-rig.ts): the engine held at 2000 rpm in first, stepped
// at 1/3000 s by the page itself; the clutch lets in the torque the visitor asks for in place of a pedal.
//
// The meter adds up the energies of every step and gives the powers of a short window, from the solver's own counters:
//   the crank's hold ─ clutch heat ─ gearbox (meshes, spin) ─ axle (its final drive, the plate pack) ─ T·ω at the hubs ─
//   sliding of the tyres ─ F_x·v, what pushes the car.
// What is left over went into the spin of the shafts and the wheels and into the twist of the shafts (`storedW`), and it
// is negative when they give it back. Nothing here is a formula of its own, so the strip on the page, the glow of the
// shafts and the solver agree by construction, and tests/drive-layout-pages.test.ts holds the leftover to the kinetic
// and spring energy the solver has.
//
// FlowRig is what a page needs of a rig: the all-wheel-drive pages bring their own over AwdRig. No DOM, no text.

import { CRANK, FRICTION, memberIndex } from '../drivetrain/core.ts';
import { DiffRig, RIG_RPM, RIG_STEP, type RigAngles, type RigReadings, type WheelGround } from '../drivetrain/diff-rig.ts';
import { oneAxleDrive, type AxleName, type DrivelineRecords, type OneAxleDrive } from '../drivetrain/driveline.ts';
import { LSD, PINION } from '../drivetrain/final-drive.ts';
import { SLIP } from '../drivetrain/solver.ts';
import type { DifferentialDef } from '../drivetrain/spec.ts';
import { mapValue } from '../engine/torque-map.ts';
import { type Metres, type MetresPerS, type MetresPerS2, type NewtonMetres, type NewtonMetresPerRad, type Newtons, RAD_S_PER_RPM, type Seconds, type Watts } from '../shared/units.ts';
import { drivingMassKg, tyreRadiiM } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { wheelEnergy } from '../vehicle/wheel.ts';
import { FL, WHEELS } from '../vehicle/wheel-bus.ts';
import { oneAxleAngles, type DrivelineFrame } from './driveline-frame.ts';
import { defOf, isStock, stockSetup, type DrivelineSetup } from './edit-driveline.ts';
import { driveYawNm, PeakSlip, twistEnergyJ, wheelsFromBus, type OverlayFrame } from './overlay-frame.ts';

/** The powers of the last window, W, from the engine to the road. */
export interface PowerFlow {
  engineW: Watts;
  /** Friction of the slipping clutch. */
  clutchW: Watts;
  gearboxW: Watts;
  /** The final drive where it stands apart from the gearbox; a transaxle's is among the gearbox's own meshes. */
  finalDriveW: Watts;
  /** Friction between the plates or the gears of the self-locking differential. */
  deviceW: Watts;
  /** What each halfshaft brings to its hub, T·ω. */
  wheelW: Float64Array;
  /** What each tyre turns into heat by sliding, F_x·(ω·r − v). */
  tyreW: Float64Array;
  /** What each tyre pushes the car with, F_x·v. */
  pushW: Float64Array;
  /** Into the spin and the twist of the driveline, the engine's flywheel apart: it is held. */
  storedW: Watts;
  /** Into the spin of the wheels themselves, past the hubs. */
  spinW: Watts;
  /** The propshaft's, T·ω; 0 without one. */
  propW: Watts;
}

const newFlow = (): PowerFlow => ({
  engineW: 0 as Watts, clutchW: 0 as Watts, gearboxW: 0 as Watts, finalDriveW: 0 as Watts, deviceW: 0 as Watts, wheelW: new Float64Array(WHEELS), tyreW: new Float64Array(WHEELS), pushW: new Float64Array(WHEELS), storedW: 0 as Watts, spinW: 0 as Watts, propW: 0 as Watts,
});

export interface FlowReadings {
  v: MetresPerS;
  ax: MetresPerS2;
  /** Axle loads now and at rest on the level, N. */
  frontN: Newtons;
  rearN: Newtons;
  restFrontN: Newtons;
  restRearN: Newtons;
  /** The clutch slips; the self-locking device slips. */
  clutchSlips: boolean;
  deviceSlips: boolean;
  /** Torque the differential passes to the slower side, N·m. */
  deviceNm: NewtonMetres;
  /** The torque the clutch may let in now, N·m, and the engine's full one at the held speed. */
  inputNm: NewtonMetres;
  fullNm: NewtonMetres;
  /** The hill hold still keeps the car. */
  held: boolean;
}

/** A scene of the layout pages that shows the flow of power. */
export interface FlowRig {
  readonly setup: DrivelineSetup;
  /** The axle that is driven, for the page's words; both on a four-wheel drive (awd-flow.ts). */
  readonly axle: AxleName | 'both';
  readonly flow: Readonly<PowerFlow>;
  /** The engine's power at full torque and the held speed: what a glow of 1 stands for, W. */
  readonly fullW: Watts;
  apply(setup: DrivelineSetup): void;
  readonly isGoing: boolean;
  go(on: boolean): void;
  restart(): void;
  advance(seconds: Seconds): void;
  readings(out?: FlowReadings): FlowReadings;
  /** Angles, grounds and glows for DrivelineModel. */
  frame(out: DrivelineFrame): void;
  /** Forces, slips, loads and heat for DrivelineOverlays; shafts and clutches as flowShafts and FLOW_CLUTCHES list them. */
  overlay(out: OverlayFrame): void;
}

/** The clutches the overlays light, in the order of OverlayFrame.clutchW. */
export const FLOW_CLUTCHES = ['clutch', 'device'] as const;

/** The least window the powers are averaged over, s: a frame of slow motion alone is a few steps. */
const WINDOW_S = 1 / 60;

/** The device between the driven wheels as the car is made. */
function factoryDevice({ car, driveline }: DrivelineRecords): DifferentialDef {
  const { device } = driveline.driven === 'front' ? driveline.front! : driveline.rear!;
  if (device.kind === 'twin-clutch' || device.kind === 'superposition') throw new Error(`${car.id}: the flow scene has no ${device.kind} axle`);
  return device;
}

/** The setup of a car with one driven axle as it is made, on a level dry road. */
export const stockOf = (records: DrivelineRecords, cgHeightM: Metres): DrivelineSetup => stockSetup({ def: factoryDevice(records), cgHeightM, frontShare: records.car.body.frontShare });

export class OneAxleFlow implements FlowRig {
  readonly rig: DiffRig;
  readonly stock: DrivelineSetup;
  readonly axle: AxleName;
  readonly flow = newFlow();
  readonly fullW: Watts;
  readonly fullNm: NewtonMetres;
  private current: DrivelineSetup;
  private readonly sum = newFlow();
  private windowS = 0;
  private carryS = 0;
  private readonly peak: PeakSlip;
  private readonly diff: RigReadings;
  private readonly angles: RigAngles;
  private readonly radii: [Metres, Metres];
  private readonly slots: [number, number];
  /** Solver indices, found again whenever the rig builds another drivetrain. */
  private ix!: { solver: object; crank: number; lsd: number; friction: number[]; finalLoss: number; prop: number; pinion: number };

  constructor(records: DrivelineRecords, stock: { cgHeightM: Metres }) {
    const factory = factoryDevice(records);
    this.stock = stockOf(records, stock.cgHeightM);
    this.current = this.stock;
    this.axle = records.driveline.driven === 'front' ? 'front' : 'rear';
    this.rig = new DiffRig({ build: (differential) => oneAxleDrive(records, { differential }), factory, start: factory });
    const cd = this.rig.cd as OneAxleDrive;
    this.slots = cd.driven;
    const r = tyreRadiiM(cd.car);
    this.radii = [r.front, r.rear];
    this.peak = new PeakSlip(cd.tyre.set);
    this.fullNm = mapValue(cd.map, cd.map.wotNm, RIG_RPM) as NewtonMetres;
    this.fullW = (this.fullNm * RIG_RPM * RAD_S_PER_RPM) as Watts;
    this.rig.holdToPull = true;
    this.diff = this.rig.readings();
    this.angles = this.rig.angles();
    this.write(null);
    this.settle();
  }

  get setup(): DrivelineSetup {
    return this.current;
  }

  /** Whether the car's device and masses are the ones it is made with. */
  get asMade(): boolean {
    return isStock(this.current, this.stock);
  }

  get isGoing(): boolean {
    return this.rig.isGoing;
  }

  /** No wheel stands on anything. */
  get hangs(): boolean {
    return this.current.grounds.every((g) => g === 'air');
  }

  /** A device with other figures is another drivetrain and starts from rest; the rest changes under the moving car. */
  apply(setup: DrivelineSetup): void {
    const was = this.current;
    this.current = setup;
    this.write(was);
  }

  private write(was: DrivelineSetup | null): void {
    const { rig, current: s } = this;
    const [l, r] = this.slots;
    const free = l === FL ? 2 : 0;
    const def = defOf(s);
    if (JSON.stringify(def) !== JSON.stringify(was ? defOf(was) : rig.def)) {
      rig.setDef(def);
      this.settle();
    }
    rig.setMass({ frontShare: s.frontShare, cgHeightM: s.cgHeightM });
    rig.setGround(0, s.grounds[l]!);
    rig.setGround(1, s.grounds[r]!);
    rig.setFreeGround(0, s.grounds[free]!);
    rig.setFreeGround(1, s.grounds[free + 1]!);
    // With every wheel in the air nothing is left for the grade to act through: the car hangs still, as on a lift.
    const hangs = this.hangs;
    if (hangs) rig.chassis.v = 0 as MetresPerS;
    rig.setGrade(hangs ? 0 : s.grade);
    rig.setInput((s.input * this.fullNm) as NewtonMetres);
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

  private indices(): OneAxleFlow['ix'] {
    const { solver } = this.rig.veh;
    if (this.ix?.solver === solver) return this.ix;
    const { core } = solver;
    const input = memberIndex(core, this.rig.cd.box.spec.input);
    const lsd = core.elements.ids.indexOf(LSD);
    this.ix = {
      solver,
      crank: memberIndex(core, CRANK),
      lsd,
      friction: core.elements.ids.flatMap((_, e) => (e !== lsd && core.elements.kind[e] === FRICTION ? [e] : [])),
      finalLoss: core.losses.findIndex((l) => l.member !== input),
      prop: this.rig.veh.propshaft,
      pinion: core.members.indexOf(PINION),
    };
    return this.ix;
  }

  advance(seconds: Seconds): void {
    this.carryS += seconds;
    const n = Math.floor(this.carryS / RIG_STEP + 1e-6);
    this.carryS = Math.max(0, this.carryS - n * RIG_STEP);
    for (let k = 0; k < n; k++) this.step();
    if (this.windowS < WINDOW_S - RIG_STEP / 2) return;
    const { sum, flow } = this;
    const per = 1 / this.windowS;
    for (const key of ['engineW', 'clutchW', 'gearboxW', 'finalDriveW', 'deviceW', 'storedW', 'spinW', 'propW'] as const) flow[key] = (sum[key] * per) as Watts;
    for (let i = 0; i < WHEELS; i++) {
      flow.wheelW[i] = sum.wheelW[i]! * per;
      flow.tyreW[i] = sum.tyreW[i]! * per;
      flow.pushW[i] = sum.pushW[i]! * per;
    }
    this.reset(sum);
    this.windowS = 0;
  }

  /** One step of the rig with its energies added to the window's. */
  private step(): void {
    const { rig, sum } = this;
    const ix = this.indices();
    const { solver, bus } = rig.veh;
    const h = RIG_STEP;
    let clutch = 0;
    for (const e of ix.friction) clutch -= solver.energy[e]!;
    const lsd = ix.lsd >= 0 ? solver.energy[ix.lsd]! : 0;
    const lost = solver.lossEnergy;
    const spin = wheelEnergy(bus, rig.veh.wheelInertia);
    rig.step();
    for (const e of ix.friction) clutch += solver.energy[e]!;
    const device = ix.lsd >= 0 ? solver.energy[ix.lsd]! - lsd : 0;
    const engine = h * solver.driveTorque[ix.crank]! * solver.memberSpeed(ix.crank);
    const final = ix.finalLoss >= 0 ? -h * solver.lossApplied[ix.finalLoss]! * solver.memberSpeed(solver.core.losses[ix.finalLoss]!.member) : 0;
    const gearbox = solver.lossEnergy - lost - final;
    let hubs = 0;
    for (let i = 0; i < WHEELS; i++) {
      const wheel = h * bus.driveNm[i]! * bus.omega[i]!;
      hubs += wheel;
      sum.wheelW[i]! += wheel;
      // The road speed the tyre worked against is the step's own (bus.vx), as is its force.
      sum.pushW[i]! += h * bus.fx[i]! * bus.vx[i]!;
      if (this.slots.includes(i)) sum.tyreW[i]! += h * bus.fx[i]! * (bus.omega[i]! * bus.rEff[i]! - bus.vx[i]!);
    }
    if (ix.prop >= 0) sum.propW = (sum.propW + h * bus.propNm * solver.memberSpeed(ix.pinion)) as Watts;
    sum.spinW = (sum.spinW + (wheelEnergy(bus, rig.veh.wheelInertia) - spin)) as Watts;
    sum.engineW = (sum.engineW + engine) as Watts;
    sum.clutchW = (sum.clutchW + clutch) as Watts;
    sum.gearboxW = (sum.gearboxW + gearbox) as Watts;
    sum.finalDriveW = (sum.finalDriveW + final) as Watts;
    sum.deviceW = (sum.deviceW + device) as Watts;
    sum.storedW = (sum.storedW + (engine - clutch - gearbox - final - device - hubs)) as Watts;
    this.windowS += h;
  }

  private reset(f: PowerFlow): void {
    f.engineW = f.clutchW = f.gearboxW = f.finalDriveW = f.deviceW = f.storedW = f.spinW = f.propW = 0 as Watts;
    f.wheelW.fill(0);
    f.tyreW.fill(0);
    f.pushW.fill(0);
  }

  readings(out?: FlowReadings): FlowReadings {
    const { rig, current: s } = this;
    const { bus, solver } = rig.veh;
    const d = rig.readings(this.diff);
    const weight = drivingMassKg(rig.cd.car) * G;
    const res = out ?? ({} as FlowReadings);
    res.v = d.v;
    res.ax = d.ax;
    const loads = rig.chassis.axleLoads();
    res.frontN = Math.max(0, loads.front) as Newtons;
    res.rearN = Math.max(0, loads.rear) as Newtons;
    res.restFrontN = (weight * s.frontShare) as Newtons;
    res.restRearN = (weight * (1 - s.frontShare)) as Newtons;
    res.clutchSlips = rig.isGoing && this.indices().friction.some((e) => solver.state[e] === SLIP);
    res.deviceSlips = d.slipping;
    res.deviceNm = d.lsdNm;
    res.fullNm = this.fullNm;
    res.inputNm = (s.input * this.fullNm) as NewtonMetres;
    res.held = rig.isGoing && bus.brakeNm.some((nm) => nm > 0);
    return res;
  }

  frame(out: DrivelineFrame): void {
    const { flow, fullW } = this;
    const a = oneAxleAngles(this.rig.angles(this.angles), this.axle, this.radii, out.angles);
    // The crankshaft's own angle: the engine is held at its speed, clutch open or not.
    a.engine = this.rig.veh.solver.memberAngle(this.indices().crank);
    out.grounds = this.current.grounds;
    const glow = out.glowWheels as number[];
    // Half of the engine's power is the whole of what an open axle gives one halfshaft.
    for (let i = 0; i < WHEELS; i++) glow[i] = shareOf(flow.wheelW[i]!, fullW / 2);
    const prop = shareOf(flow.propW, fullW);
    out.glowFront = this.axle === 'front' ? prop : 0;
    out.glowRear = this.axle === 'rear' ? prop : 0;
    const devices = (out.devices ??= [null, null]) as unknown as Array<DrivelineSetup['device'] | null>;
    devices[this.axle === 'front' ? 0 : 1] = this.current.device;
  }

  overlay(out: OverlayFrame): void {
    const { rig, flow } = this;
    const { bus, solver } = rig.veh;
    const car = rig.cd.car;
    wheelsFromBus(bus, rig.cd.tyre.set, this.peak, out);
    out.yawNm = driveYawNm(out.fx, [car.body.trackFrontM, car.body.trackRearM]);
    const half = rig.cd.axle.halfshaftStiffness;
    this.slots.forEach((slot, i) => {
      out.shaftNm[i] = bus.driveNm[slot]!;
      out.shaftJ[i] = twistEnergyJ(bus.driveNm[slot]! as NewtonMetres, half);
    });
    const prop = this.indices().prop;
    if (prop >= 0 && out.shaftNm.length > 2) {
      out.shaftNm[2] = bus.propNm;
      out.shaftJ[2] = twistEnergyJ(bus.propNm, solver.core.springs.stiffness[prop]! as NewtonMetresPerRad);
    }
    out.clutchW[0] = flow.clutchW;
    out.clutchW[1] = flow.deviceW;
  }

  /** Every wheel's ground as the rig has it. */
  ground(k: number): WheelGround {
    return this.current.grounds[k]!;
  }
}

const shareOf = (w: number, full: number): number => Math.min(1, Math.abs(w) / full);

/** The most torque each kind of shaft carries in first with an open axle, N·m, and how stiff it is, N·m/rad: the scales the overlays light the shafts on. */
export function shaftScales(cd: OneAxleDrive): { fullNm: { half: NewtonMetres; prop: NewtonMetres }; stiffness: { half: NewtonMetresPerRad; prop: NewtonMetresPerRad } } {
  const input = mapValue(cd.map, cd.map.wotNm, RIG_RPM);
  const box = Math.abs(cd.gears[0]!.ratio);
  const prop = cd.axle.propshaft?.stiffness ?? cd.axle.halfshaftStiffness;
  return { fullNm: { half: ((input * box * cd.axle.ratio) / 2) as NewtonMetres, prop: (input * box) as NewtonMetres }, stiffness: { half: cd.axle.halfshaftStiffness, prop } };
}
