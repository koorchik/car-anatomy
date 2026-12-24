// The scene 'One wheel on ice' of the pages of a car with one driven axle (stage V5e): the brakes' traction control (EDL,
// src/drivetrain/control/brakes.ts) on the axle with the device the car has. How the device itself shares the torque is
// the differential page's demonstration 6; here the brake holds the wheel that spins, the device takes that for torque and
// passes it on.
//
// Two rigs run side by side, the car with the control and the same car without it, so that what the brake adds is always
// a difference of two runs of the model. The share of the dry wheel's torque that is the brake's is read off the axle:
// the braked halfshaft carries T_ice + T_b, the device passes k times that, whatever its k is, so k·T_b of the dry
// wheel's torque is there because of the brake: T_dry·T_b/(T_ice + T_b). With an open differential k = 1 and it is T_b.
// What a preload gives the dry wheel, P·(k + 1)/2, is there without the brake and is taken off first.
//
// The figures the captions quote have closed forms: the limit grades (limitGrade) and the speed the car settles at on a
// grade. There the dry wheel needs the brake all the time, the control's integral stops where the wheel on ice runs
// exactly the threshold ahead of the mean, and the mean is the differential case, which the closed clutch ties to the
// held engine:  v = (ω_case − threshold)·r.  tests/drive-layout-ice.test.ts holds the rig to both. No DOM, no text.

import { EDL_THRESHOLD } from '../drivetrain/control/brakes.ts';
import { limitGrade, RIG_RPM } from '../drivetrain/diff-rig.ts';
import type { DrivelineRecords } from '../drivetrain/driveline.ts';
import { setState, stateOf } from '../shared/state.ts';
import { type Joules, type Metres, type MetresPerS, type NewtonMetres, type Newtons, type Radians, RadPerS, type Seconds, type Watts, type WheelNm } from '../shared/units.ts';
import { icyRoadShare } from '../tyres/shoes.ts';
import { G } from '../vehicle/constants.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import { longitudinalPeakN } from '../vehicle/tyre.ts';
import { defOf, setupBias, type DrivelineSetup, type FourGrounds } from './edit-driveline.ts';
import { OneAxleFlow } from './flow-rig.ts';

const RAD = Math.PI / 30;
/** Below this the braked halfshaft carries too little to share the dry wheel's torque by, N·m. */
const LEAST_NM = 1;

export interface IceReadings {
  /** Since the car was let go of the start, s. */
  time: Seconds;
  /** Speed, m/s, and way gone, m: this car, and the same one without the control. */
  v: MetresPerS;
  x: Metres;
  plainV: MetresPerS;
  plainX: Metres;
  /** Torque of the halfshaft to the wheel on ice, N·m, and the brake's part of it. */
  iceNm: WheelNm;
  brakeNm: WheelNm;
  /** Torque of the halfshaft to the other wheel, the part of it that is there because of the brake, and what it is without the control. */
  dryNm: WheelNm;
  gainNm: NewtonMetres;
  plainDryNm: WheelNm;
  /** The most torque the other wheel's tyre holds now, N·m. */
  dryHoldsNm: NewtonMetres;
  /** How far the wheel on ice runs ahead of its axle's mean, rad/s. */
  aheadRad: Radians;
  /** Heat of that wheel's brake, J, its power now, W, and what the car itself has gained in speed and height, J. */
  heatJ: Joules;
  heatW: Watts;
  carJ: Joules;
  /** The hill hold still keeps the car, and the control waits for it. */
  held: boolean;
}

export class IceRun {
  /** The car with the control, which the page draws, and the same one without. */
  readonly own: OneAxleFlow;
  readonly plain: OneAxleFlow;
  /** The driven wheels' slots, left and right; the left one stands on ice. */
  readonly slots: readonly [number, number];
  private brakes = '';
  private heightM = 0;
  /** What the device's preload alone gives the dry wheel, N·m. */
  private preloadedNm = 0;

  constructor(records: DrivelineRecords, stock: { cgHeightM: Metres }) {
    this.own = new OneAxleFlow(records, stock);
    this.plain = new OneAxleFlow(records, stock);
    this.slots = this.own.rig.driven;
    this.control(this.own.setup);
  }

  get stock(): DrivelineSetup {
    return this.own.stock;
  }

  get isGoing(): boolean {
    return this.own.isGoing;
  }

  /** The most the EDL brakes a wheel with, N·m. */
  get brakeMaxNm(): WheelNm {
    return this.own.rig.brakes!.spec.axles[0]!.edlNm;
  }

  /** The case's speed with the clutch closed, rad/s: the mean of the two wheels. */
  get caseRad(): Radians {
    const { cd } = this.own.rig;
    return Math.abs((RIG_RPM * RAD) / (cd.gears[0]!.ratio * cd.axle.ratio)) as Radians;
  }

  apply(setup: DrivelineSetup): void {
    const { chassis } = this.own.rig;
    this.own.apply(setup);
    this.plain.apply(setup);
    for (const { rig } of [this.own, this.plain]) rig.setRoadShare(this.share);
    this.control(setup);
    // Another device builds another car, which stands where it started.
    if (this.own.rig.chassis !== chassis) this.heightM = 0;
  }

  /** What a surface holds under the tyres of the setup, as a share of the car's dry friction. */
  readonly share = (surface: SurfaceId): number => icyRoadShare(this.own.setup.tyre ?? 'weather', this.own.rig.cd.car.tyre.id)(surface);

  /** The control as the setup has it; the car goes on, and so do its heat and the torque the control holds. */
  private control(setup: DrivelineSetup): void {
    const device = defOf(setup);
    const preloadNm = 'preloadNm' in device ? (device.preloadNm ?? (0 as NewtonMetres)) : (0 as NewtonMetres);
    const def = { edl: setup.edl, vectoring: false, edlThreshold: setup.edlThreshold, bias: setupBias(setup), preloadNm };
    const key = JSON.stringify([def.edl, def.edlThreshold, String(def.bias), def.preloadNm]);
    this.preloadedNm = def.bias === Number.POSITIVE_INFINITY ? 0 : (def.preloadNm * (def.bias + 1)) / 2;
    if (key === this.brakes) return;
    this.brakes = key;
    const { rig } = this.own;
    const was = rig.brakes && stateOf(rig.brakes);
    rig.setBrakeControl(def);
    if (was) setState(rig.brakes!, was);
    rig.brakes!.edl = setup.edl;
  }

  go(on: boolean): void {
    this.own.go(on);
    this.plain.go(on);
  }

  restart(): void {
    this.own.restart();
    this.plain.restart();
    this.heightM = 0;
  }

  advance(seconds: Seconds): void {
    const { chassis } = this.own.rig;
    const from = chassis.x;
    this.own.advance(seconds);
    this.plain.advance(seconds);
    this.heightM += (chassis.x - from) * Math.sin(chassis.gradeRad);
  }

  readings(out?: IceReadings): IceReadings {
    const r = out ?? ({} as IceReadings);
    const { rig } = this.own;
    const { bus } = rig.veh;
    const [ice, dry] = this.slots;
    const { chassis } = rig;
    const brakes = rig.brakes!;
    const mass = chassis.spec.roadLoad.massKg;
    r.time = rig.veh.time as Seconds;
    r.v = chassis.v;
    r.x = chassis.x;
    r.plainV = this.plain.rig.chassis.v;
    r.plainX = this.plain.rig.chassis.x;
    r.iceNm = bus.driveNm[ice]! as WheelNm;
    r.brakeNm = brakes.torque[ice]! as WheelNm;
    r.dryNm = bus.driveNm[dry]! as WheelNm;
    r.gainNm = (r.iceNm > LEAST_NM && r.dryNm > this.preloadedNm ? (r.dryNm - this.preloadedNm) * Math.min(1, r.brakeNm / r.iceNm) : 0) as NewtonMetres;
    r.plainDryNm = this.plain.rig.veh.bus.driveNm[dry]! as WheelNm;
    r.dryHoldsNm = this.holds(dry) as NewtonMetres;
    r.aheadRad = ((bus.omega[ice]! - bus.omega[dry]!) / 2) as Radians;
    r.heatJ = brakes.heatJ[ice]! as Joules;
    r.heatW = (r.brakeNm > 0 ? brakes.powerW[ice]! : 0) as Watts;
    r.carJ = ((mass * r.v * r.v) / 2 + mass * G * this.heightM) as Joules;
    r.held = this.isGoing && bus.brakeNm[ice === 0 ? 2 : 0]! > 0;
    return r;
  }

  private holds(slot: number): number {
    const { rig } = this.own;
    const { bus } = rig.veh;
    return longitudinalPeakN(rig.cd.tyre.set, bus.fz[slot]! as Newtons, 0, bus.surfaceMu[slot]!) * bus.rEff[slot]!;
  }
}

/** The figures of a car the captions quote, on the axle and the masses it is made with and the tyres its run is on. */
export interface IceFacts {
  /** How many times the braked wheel's torque the car's own device passes on; 1 for an open differential. */
  bias: number;
  /** The most the control brakes with, and what the dry wheel gets of it, N·m. */
  brakeNm: WheelNm;
  gainNm: NewtonMetres;
  /** The steepest grade the car climbs with one wheel on ice, without the control and with it, tan θ. */
  limit: number;
  edlLimit: number;
  /** The grade the steps climb: past the first limit and short of the second. */
  grade: number;
  /** The speed the car settles at on that grade, m/s, by the control's threshold in rad/s. */
  settles(threshold: RadPerS): MetresPerS;
}

/**
 * How much steeper than the car's own limit the steps' grade is, and the share of the way to the limit with the brake it
 * takes at most: studs on a front-driven car hold the ice so well that the two limits stand close, and a hill right under
 * the second is climbed too slowly to come to the speeds the captions name.
 * @source drivetrains/ice-scene
 */
const PAST_LIMIT = 0.05;
/** @source drivetrains/ice-scene */
const MOST_OF_WAY = 0.5;

export function iceFacts(run: IceRun): IceFacts {
  const { cd } = run.own.rig;
  const { stock, share } = run;
  const bias = setupBias(stock);
  const mass = { frontShare: stock.frontShare, cgHeightM: stock.cgHeightM };
  const limit = limitGrade(cd, defOf(stock), { mass, share }).grade;
  const { caseRad, brakeMaxNm } = run;
  const edlLimit = limitGrade(cd, defOf(stock), { mass, brakeNm: brakeMaxNm, share }).grade;
  return {
    bias,
    brakeNm: brakeMaxNm,
    gainNm: (bias * brakeMaxNm) as NewtonMetres,
    limit,
    edlLimit,
    grade: Math.round(100 * (limit + Math.min(PAST_LIMIT, MOST_OF_WAY * (edlLimit - limit)))) / 100,
    settles: (threshold) => ((caseRad - threshold) * cd.radius[run.slots[0]]!) as MetresPerS,
  };
}

export type IceStepId = 'catch' | 'climb' | 'late';

/** What a step of the demonstration sets; everything else is the car as made. */
export interface IceStep {
  readonly id: IceStepId;
  readonly change: Pick<DrivelineSetup, 'grounds' | 'grade' | 'input' | 'edl' | 'edlThreshold'>;
}

/** A threshold twice the control's own, for the step that shows what it does, rad/s. */
export const LATE_THRESHOLD = RadPerS(2 * EDL_THRESHOLD);

/** The left driven wheel on ice, the others on a dry road. */
export const iceUnder = (slot: number): FourGrounds => [0, 1, 2, 3].map((k) => (k === slot ? 'ice' : 'dry')) as unknown as FourGrounds;

/** The steps: each with the control on, on the car's own device. What the devices do without it is demonstration 6 of the differential page. */
export function iceSteps(facts: Pick<IceFacts, 'grade'>, slot: number): readonly IceStep[] {
  const step = (id: IceStepId, grade: number, edlThreshold: number): IceStep => ({ id, change: { grounds: iceUnder(slot), grade, input: 1, edl: true, edlThreshold: edlThreshold as RadPerS } });
  return [step('catch', 0, EDL_THRESHOLD), step('climb', facts.grade, EDL_THRESHOLD), step('late', facts.grade, LATE_THRESHOLD)];
}
