// The drivetrain designer's figures (stage V9a; the designer of the drivetrains plan): quasi-static answers to the
// questions the section's K2 runs ask, on the same protocols (k2-runs.ts), a few milliseconds for a changed design:
//   the launch      0–100 km/h on a dry road and on snow (quasi-launch.ts)
//   the hill        the steepest grade with one driven wheel on ice, by the axles' devices and the link between them
//   the circle      which way full gas pushes the car at 50 km/h on 40 m, rung K0 (gas-step.ts)
//   the tight turn  the wind-up of tied axles at 8 km/h on 6 m of asphalt (tight-turn.ts)
// with what the layout costs: the losses on the way to the wheels, and its mass.
//
// 0–100 shown on the site for one car is one number (decision 18): the caller hands in the site's own figure of the
// donor as made, `siteTo100S`, and a design's time is that figure times the model's ratio of the design to the donor, so
// the donor shows exactly the site's. Without it the model's own time stands and `anchored` is false.
//
// It takes a resolved design. Main thread. No DOM, no text.

import { SURFACE_MU, type SurfaceId } from '../../vehicle/surface.ts';
import { biasRatio } from '../../drivetrain/diff-rig.ts';
import { sideClutchMaxNm } from '../../drivetrain/vectoring-axle.ts';
import { fullLoadTorque } from '../../drivetrain/engine-stub.ts';
import { FINAL_DRIVE_EFFICIENCY } from '../../drivetrain/final-drive.ts';
import { BRAKE_GRIP, BRAKE_YAW_PER_TURN } from '../../drivetrain/control/brakes.ts';
import { YAW_PER_TURN } from '../../drivetrain/control/vectoring.ts';
import { COUPLING_FULL_SLIP } from '../../drivetrain/control/coupling.ts';
import type { AxleName } from '../../drivetrain/awd-car.ts';
import type { AxleDevice, DrivenAxle, Driveline } from '../../drivetrain/driveline-record.ts';
import { REDUCTION_MESHES } from '../../drivetrain/electric.ts';
import { drivingMassKg, tyreRadiiM, type CarBody } from '../../vehicle/car.ts';
import { G } from '../../vehicle/constants.ts';
import { roadLoadCoeffs, roadLoadN, type RoadLoadCoeffs } from '../../vehicle/road-load.ts';
import type { Tyre } from '../../vehicle/tyre.ts';
import { idealFrontShare } from '../launch-bound.ts';
import type { LaneCar } from '../k2-lanes.ts';
import { CIRCLE_RUN, TIGHT_TURN_RUN } from '../k2-runs.ts';
import { superpositionMinRadius, twinClutchNoDrive, withFrontSlip, type NoDriveInterval } from '../vectoring-limits.ts';
import { axleSpeedRatio, windupTorque } from '../windup.ts';
import { factoryDesign, resolveDriveline } from './constraints.ts';
import { drives, hasCentreGears, otherAxle, twinClutchAxle, type DrivelineDesign } from './design.ts';
import { donorOf, type Donor } from './donors.ts';
import { gain, linkLawOf, linkPartsOf, type LinkParts, type LinkState } from './drive-law.ts';
import { GAS_S, gasStep, type GasStep } from './gas-step.ts';
import { frontForceN, mostThrustN, ONE_AXLE, type LinkLaw } from './link-law.ts';
import { farShaft, layoutChange } from './layout-mass.ts';
import { powerOf } from './power.ts';
import { gearedForceN, quasiLaunch, tyreTable, type GearedPower, type MotorPower, type QuasiLaunch, type TyreTable } from './quasi-launch.ts';
import { tightTurn } from './tight-turn.ts';
import { designToDriveline } from './to-driveline.ts';

const RPM = 30 / Math.PI;
const AXLES: readonly AxleName[] = ['front', 'rear'];

/** The design's car: the donor's body with the driveline's own mass and the visitor's height of the centre of mass. */
export interface DesignCar {
  body: CarBody;
  driveline: Driveline;
  /** With the driver, kg, and what the driveline adds to the donor as made. */
  massKg: number;
  addedKg: number;
  frontShare: number;
  cgHeightM: number;
  radii: Record<AxleName, number>;
  roadLoad: RoadLoadCoeffs;
  tyre: Tyre;
  table: TyreTable;
}

export interface LaunchFigures extends QuasiLaunch {
  surface: SurfaceId;
  /** The time is the site's figure of the donor, scaled by the model. */
  anchored: boolean;
}

/** What ends the climb with a wheel on ice. */
export type GradeLimit = 'grip' | 'power';

export interface IceGrade {
  /** tan θ for the worst driven wheel on ice, with every lock the driver has closed. */
  grade: number;
  /** The wheel's axle, and what stops the car. */
  axle: AxleName;
  by: GradeLimit;
}

/** What winds the axles up in a tight turn: the driver's dog, a clutch that holds, or nothing. */
export type WindupBy = 'dog' | 'clutch' | 'none';

export interface Windup {
  /** Torque the shafts hold each other with, N·m on a shaft and at the wheels; 0 when nothing ties them. */
  shaftNm: number;
  wheelNm: number;
  by: WindupBy;
  /** How much faster one shaft wants to turn than the other, as a share. */
  speedGap: number;
}

/** What the coupling of a hung-on axle, or its two clutches, has to hold and can. */
export interface ClutchDemand {
  axle: AxleName;
  /** Torque that would load the second axle's tyres as the first one's at the start, and the capacity, N·m on its shaft. */
  needNm: number;
  capacityNm: number;
  /** The most of the drive the second axle gets at that start, and what its load would ask. */
  share: number;
  idealShare: number;
  /** Time its clutches take to nine tenths of their capacity, s; null for a fluid, which waits for nobody. */
  readyS: number | null;
  /** How far the second axle runs ahead of the road with its clutches shut, by its gears and both axles' tyres, as a share; 0 for a fluid. */
  lead: number;
  /** Heat its clutches make on a motorway for that lead, W. */
  heatW: number;
}

export interface Vectoring {
  kind: 'twin-clutch' | 'superposition';
  axle: AxleName;
  /** Radii at which the unit cannot push the outer wheel ahead, m; null: it always can. */
  dead: NoDriveInterval | null;
  /** Yaw moment into the turn on the 40 m circle at full gas, N·m. */
  yawNm: number;
}

export interface DrivelinePerformance {
  design: DrivelineDesign;
  car: DesignCar;
  dry: LaunchFigures;
  snow: LaunchFigures;
  ice: IceGrade;
  /** Force at the tyres in the lowest gear and range over the weight, and the road speed there at 1000 rpm, km/h (null for motors). */
  pullG: number;
  crawlKmh: number | null;
  gas: GasStep;
  windup: Windup;
  /** How much longer the dry launch takes than with the tyres free to settle the split, as a share: what the centre gears cost. 0 without them. */
  splitCost: number;
  /** Front share of the drive the link holds while everything slips freely, and the ones the tyres would like. */
  split: number;
  idealSplit: { dry: number; snow: number };
  clutch: ClutchDemand | null;
  vectoring: Vectoring | null;
  /** Share of the gearbox's (or the motors') torque that reaches the wheels on a level road. */
  efficiency: number;
  /** Place of that share among the donor's ways to drive, this design standing for its own: 1 the least lost, of `of`. */
  efficiencyRank: { place: number; of: number };
}

/** The donor with this driveline under it. */
export function designCar(d: DrivelineDesign): DesignCar {
  const donor = donorOf(d.donor);
  const driveline = designToDriveline(d);
  const { car } = donor;
  const kerb = drivingMassKg(car);
  const { frontKg: front, middleKg: middle, rearKg: rear } = layoutChange(donor.own, driveline, laneCar(donor));
  const addedKg = front + middle + rear;
  const massKg = kerb + addedKg;
  const own = roadLoadCoeffs(car);
  const k = massKg / kerb;
  const { tyre } = donor;
  return {
    body: car, driveline, massKg, addedKg,
    // The shafts between the axles lie on both alike.
    frontShare: addedKg === 0 && driveline === donor.own ? car.body.frontShare : (kerb * car.body.frontShare + front + middle / 2) / massKg,
    cgHeightM: d.cgHeightM,
    radii: tyreRadiiM(car),
    roadLoad: k === 1 ? own : { ...own, a: own.a * k, b: own.b * k, massKg },
    tyre,
    table: tyreTable(tyre, (kerb * G) / 4),
  };
}

/** The donor as the layout's mass and shafts read it; null for a car with motors. */
const laneCar = (donor: Donor): LaneCar | null => (donor.kind === 'engine' ? donor : null);

const OPEN: LinkLaw = { lo: 0, hi: 1, extraN: 0, capFrontN: Number.POSITIVE_INFINITY, capRearN: Number.POSITIVE_INFINITY };

/** The bounds of the design's link at a moment: of one axle, of two motors, or of what stands between two shafts. */
function lawOf(d: DrivelineDesign, parts: LinkParts | null, at: LinkState): LinkLaw {
  if (d.driven !== 'both') return ONE_AXLE[d.driven];
  return parts ? linkLawOf(parts, at) : OPEN;
}

/** The front share the link holds of a drive that nothing disturbs. */
function splitOf(d: DrivelineDesign, power: GearedPower | MotorPower): number {
  if (d.driven !== 'both') return d.driven === 'front' ? 1 : 0;
  if (power.kind === 'motors') return power.frontN(0) / (power.frontN(0) + power.rearN(0));
  return d.cls === 'permanent' ? d.centreSplit : d.primary === 'front' ? 1 : 0;
}

/** The low range over the high one of the transfer case the car has: with one driven axle it has none, whatever the design's field keeps. */
const lowRange = ({ transfer }: Driveline): number => (transfer ? transfer.low / transfer.high : 1);

/** Force of the engine at the tyres in its lowest gear and the high range at the launch speed, or of the motors at a standstill, N. */
function firstGearN(power: GearedPower | MotorPower): number {
  if (power.kind === 'motors') return power.frontN(0) + power.rearN(0);
  return gearedForceN(power, power.gears[0]!, fullLoadTorque(power.map, power.launchOmega), power.launchOmega);
}

/** An axle with one wheel on ice, as forces at its tyres: what the dry wheel gets, and what the brake takes of the spinning one's halfshaft, N. */
interface IcyAxle {
  dryN: number;
  brakeN: number;
}

/**
 * What an axle's device leaves the dry wheel of an axle whose other one spins on ice; `iceN` and `dryN` are the two tyres'
 * peaks, `brakeN` the most the brake of the spinning wheel can hold, of which it takes what the dry tyre can use.
 * `leverM` turns a torque the device holds at the halfshafts into a force at the tyres: the wheels' radius over the hubs' gears.
 */
function icyAxle(device: AxleDevice, iceN: number, dryN: number, leverM: number, brakeN: number): IcyAxle {
  // The dry wheel gets bias·(ice + brake) + restN.
  const biased = (bias: number, restN: number): IcyAxle => {
    const brake = Math.min(brakeN, Math.max(0, (dryN - restN) / bias - iceN));
    return { dryN: Math.min(dryN, bias * (iceN + brake) + restN), brakeN: brake };
  };
  switch (device.kind) {
    case 'open':
      return device.lock ? { dryN, brakeN: 0 } : biased(1, 0);
    case 'locked':
      return { dryN, brakeN: 0 };
    case 'twin-clutch':
      return { dryN: Math.min(dryN, device.maxNm / leverM), brakeN: 0 };
    case 'superposition':
      return biased(1, device.maxDeltaNm / leverM);
    case 'plate':
    case 'helical':
    case 'torsen': {
      // T_high − T_low = S·(T_high + T_low) + preload, so the bias ratio grows with what a preload holds at rest.
      const bias = biasRatio(device);
      return biased(bias, (((bias + 1) / 2) * (device.preloadNm ?? 0)) / leverM);
    }
    case 'viscous':
    case 'coupling':
      return biased(1, 0);
  }
}

/** Lever of a torque on an axle's halfshafts, m: hub gears multiply it on its way to the tyres. */
const halfshaftLeverM = (axle: DrivenAxle, radiusM: number): number => radiusM / (axle.hubRatio ?? 1);

/** The steepest slope the climb looks at, rad: no tyre holds a car on it. */
const STEEPEST = 1.4;

/** The most of a function that rises to one top and falls after it, for x from 0 to `end`. */
function topOf(f: (x: number) => number, end: number): number {
  let [a, b] = [0, end];
  for (let i = 0; i < 24 && b - a > 1; i++) {
    const third = (b - a) / 3;
    if (f(a + third) < f(b - third)) a += third;
    else b -= third;
  }
  return Math.max(f(0), f((a + b) / 2), f(end));
}

/**
 * The link shares torque, and the brake of a spinning wheel is a part of it: the engine has to bring it, and the gears
 * between the axles give the other axle its share of it as of any other. So the link and the engine bound the drive T with
 * the brake in it, and what climbs is T less the brake.
 */
function iceGrade(d: DrivelineDesign, car: DesignCar, parts: LinkParts | null, power: GearedPower | MotorPower): IceGrade {
  const { massKg, table, driveline, radii } = car;
  const weight = massKg * G;
  const lever = car.cgHeightM / car.body.body.wheelbaseM;
  const pull = firstGearN(power) * lowRange(driveline);
  // The wheels on ice spin, so the clutches have had the slip and the time they need.
  const law = lawOf(d, parts, { t: 60, v: 0, slip: 1, locked: true, clutched: true });
  // An axle has no more than its own motor gives it.
  const most: LinkLaw = power.kind === 'motors' ? { ...law, capFrontN: Math.min(law.capFrontN, power.frontN(0)), capRearN: Math.min(law.capRearN, power.rearN(0)) } : law;
  let worst: IceGrade | null = null;
  for (const icy of AXLES) {
    if (!drives(d, icy)) continue;
    const { device } = driveline[icy]!;
    const shaftM = halfshaftLeverM(driveline[icy]!, radii[icy]);
    const staticShare = icy === 'front' ? car.frontShare : 1 - car.frontShare;
    /** The most of the drive that climbs on the slope `theta` within the bounds of a link and an engine, N. */
    const climbs = (theta: number, bounds: LinkLaw, limitN: number): number => {
      const across = weight * Math.cos(theta);
      const rearLoad = Math.min(across, Math.max(0, across * (1 - car.frontShare) + weight * Math.sin(theta) * lever));
      const dryN = (name: AxleName): number => (drives(d, name) ? table.peakN((name === 'rear' ? rearLoad : across - rearLoad) / 2) : 0);
      const wheelN = dryN(icy);
      const iceN = wheelN * SURFACE_MU.ice;
      const mostBrakeN = d.edl ? icyAxle(device, iceN, wheelN, shaftM, (BRAKE_GRIP * weight * staticShare) / 2).brakeN : 0;
      const otherN = 2 * dryN(otherAxle(icy));
      return topOf((brakeN) => {
        const axle = icyAxle(device, iceN, wheelN, shaftM, brakeN);
        // The ice holds its tyre's peak, or as much as a clutch of its own passes to it.
        const low = device.kind === 'twin-clutch' ? Math.min(iceN, device.maxNm / shaftM) : iceN;
        const icyN = low + axle.brakeN + axle.dryN;
        return Math.min(limitN, icy === 'front' ? mostThrustN(bounds, icyN, otherN) : mostThrustN(bounds, otherN, icyN)) - axle.brakeN;
      }, mostBrakeN);
    };
    // What the car has over its own weight falls as the slope grows, though the slope moves the load to the rear axle and
    // may give the drive more: a search between two signs, for with the loads a step behind the slope passes run away from
    // each other once the drive follows the load nearly as fast as the weight does.
    let [from, to] = [-STEEPEST, STEEPEST];
    while (to - from > 1e-6) {
      const theta = (from + to) / 2;
      if (climbs(theta, most, pull) - car.roadLoad.a > weight * Math.sin(theta)) from = theta;
      else to = theta;
    }
    const theta = (from + to) / 2;
    const by: GradeLimit = climbs(theta, most, pull) < climbs(theta, law, Number.POSITIVE_INFINITY) - 1 ? 'power' : 'grip';
    const grade = Math.tan(theta);
    if (!worst || grade < worst.grade) worst = { grade, axle: icy, by };
  }
  return worst!;
}

/** The gear the circle is driven in, and the engine's share of its shift speed it may turn at there (turn-driver.ts GEAR_SHARE). */
const CIRCLE_GEAR_SHARE = 0.6;
/** Slip of tyres that only hold the speed. */
const HELD_SLIP = 0.005;

interface CircleFigures {
  gas: GasStep;
  vectoring: Vectoring | null;
}

function circle(d: DrivelineDesign, car: DesignCar, parts: LinkParts | null, power: GearedPower | MotorPower): CircleFigures {
  const { radiusM: R } = CIRCLE_RUN;
  const v = CIRCLE_RUN.speedKmh / 3.6;
  const { massKg, table, driveline, body: { body } } = car;
  const ay = (v * v) / R;
  const resist = roadLoadN(car.roadLoad, v, 0);
  let full: number;
  if (power.kind === 'motors') full = power.frontN(v) + power.rearN(v);
  else {
    const turns = (v / power.radiusM) * power.outside;
    let g = 0;
    while (g < power.gears.length - 1 && turns * power.gears[g]!.ratio > (CIRCLE_GEAR_SHARE * power.map.limitRpm) / RPM) g++;
    const omega = turns * power.gears[g]!.ratio;
    full = gearedForceN(power, power.gears[g]!, fullLoadTorque(power.map, omega), omega);
  }
  const share = (total: number, ax: number, t: number, slip: number): { front: number; rear: number } => {
    const loadF = massKg * (G * car.frontShare - (ax * car.cgHeightM) / body.wheelbaseM);
    const [peakF, peakR] = [2 * table.peakN(loadF / 2), 2 * table.peakN((massKg * G - loadF) / 2)];
    const law = lawOf(d, parts, { t, v, slip, locked: false, clutched: false });
    if (power.kind === 'motors') {
      const all = power.frontN(v) + power.rearN(v);
      const each = (axle: 'frontN' | 'rearN'): number => (power[axle](v) / all) * total;
      return { front: Math.min(each('frontN'), peakF), rear: Math.min(each('rearN'), peakR) };
    }
    // The tyres that hold the turn have less left along the road, and that is what they settle a free split by.
    const left = (peak: number, part: number): number => Math.sqrt(Math.max(0.01 * peak * peak, peak * peak - (massKg * ay * part) ** 2));
    const [leftF, leftR] = [left(peakF, car.frontShare), left(peakR, 1 - car.frontShare)];
    const most = Math.min(total, mostThrustN(law, peakF, peakR));
    const front = frontForceN(law, most, peakF, peakR, leftF / (leftF + leftR));
    return { front, rear: most - front };
  };
  const held = share(resist, 0, 60, HELD_SLIP);
  let ax = 0;
  let gas = held;
  for (let pass = 0; pass < 4; pass++) {
    gas = share(full, ax, GAS_S, table.slipAt(1));
    ax = (gas.front + gas.rear - resist) / massKg;
  }
  // The yaw moment the clutches or the brakes add while the car is driven (control/vectoring.ts, control/brakes.ts).
  let vectoring: Vectoring | null = null;
  let yawNm = 0;
  for (const axle of AXLES) {
    const device = driveline[axle]?.device;
    if (!device || (device.kind !== 'twin-clutch' && device.kind !== 'superposition')) continue;
    const trackM = axle === 'front' ? body.trackFrontM : body.trackRearM;
    const radiusM = car.radii[axle];
    const asked = (2 * massKg * body.wheelbaseM * YAW_PER_TURN * ay * radiusM) / trackM;
    const most = sideClutchMaxNm(device);
    let dead: NoDriveInterval | null;
    let delta: number;
    if (device.kind === 'twin-clutch') {
      // The other axle's tyres pull, and their slip is overspeed for the clutches' housing.
      const other = otherAxle(axle);
      const slip = table.slipAt(Math.min(1, gas[other] / (2 * table.peakN((massKg * G * (other === 'front' ? car.frontShare : 1 - car.frontShare)) / 2))));
      const geometry = { overspeed: device.overspeed, trackM, wheelbaseM: body.wheelbaseM };
      dead = twinClutchNoDrive(geometry);
      const now = twinClutchNoDrive(withFrontSlip(geometry, Math.max(0, slip)));
      // Each clutch holds its own wheel's half and what is moved to it, up to its capacity.
      const all = gas[axle] * radiusM;
      const across = Math.min(asked, all);
      delta = now && R > now.from && R < now.to ? 0 : Math.max(0, Math.min(most, (all + across) / 2) - (all - across) / 2);
    } else {
      const least = superpositionMinRadius(device.ratio, trackM);
      dead = { from: 0, to: least };
      delta = R > least ? Math.min(asked, most) : 0;
    }
    const nm = (delta * trackM) / (2 * radiusM);
    yawNm += nm;
    vectoring = { kind: device.kind, axle, dead, yawNm: nm };
  }
  if (d.brakeVectoring) {
    const axle: AxleName = drives(d, 'rear') ? 'rear' : 'front';
    const [trackM, weightShare] = axle === 'front' ? [body.trackFrontM, car.frontShare] : [body.trackRearM, 1 - car.frontShare];
    const most = (BRAKE_GRIP * massKg * G * weightShare * trackM) / 4;
    yawNm += Math.min(massKg * body.wheelbaseM * BRAKE_YAW_PER_TURN * ay, most);
  }
  const gasCar = { massKg, frontShare: car.frontShare, cgHeightM: car.cgHeightM, wheelbaseM: body.wheelbaseM, trackFrontM: body.trackFrontM, trackRearM: body.trackRearM, tyre: car.tyre };
  return { gas: gasStep(gasCar, 1, R, v, { ...held, ax: 0 }, { ...gas, ax }, yawNm), vectoring };
}

/** The lock of a device between two wheels of a turning axle: its share of the torque, and what it holds at rest. */
function wheelLock(device: AxleDevice, leverM: number): { lock: number; preloadN: number } {
  if (device.kind === 'locked') return { lock: 1, preloadN: 0 };
  if (device.kind !== 'plate' && device.kind !== 'helical' && device.kind !== 'torsen') return { lock: 0, preloadN: 0 };
  const bias = biasRatio(device);
  return { lock: (bias - 1) / (bias + 1), preloadN: (device.preloadNm ?? 0) / leverM };
}

/** How far past rolling freely the wheels of a slipping link may go, in the way from tied to free: the axle it drives pulls its part of the car. */
const FREE_END = 1.5;
/** The balance of a slipping link and the tyres is close enough here, as a share of what it holds. */
const BALANCED = 0.01;

function windupOf(car: DesignCar, parts: LinkParts | null): Windup {
  const { body } = car.body;
  const { radiusM: R } = TIGHT_TURN_RUN;
  const v = TIGHT_TURN_RUN.speedKmh / 3.6;
  const ahead = axleSpeedRatio(body.wheelbaseM, R);
  const none: Windup = { shaftNm: 0, wheelNm: 0, by: 'none', speedGap: ahead - 1 };
  if (!parts) return none;
  const { centre, front, rear } = parts;
  const { device } = centre;
  // Two clutches in place of a differential open when the drive asks for nothing; so does a coupling without slip.
  if (front.twin || rear.twin) return none;
  const dog = centre.lock || device.kind === 'locked';
  // Turns of each axle's shaft per metre its wheels roll, and the front wheels' speed over the rear ones' of tied shafts.
  const [perF, perR] = [front.ratio / front.radiusM, rear.ratio / rear.radiusM];
  const tiedRatio = perR / perF;
  const speed = (s: number): number => tiedRatio + s * (ahead - tiedRatio);
  // What the link holds when one shaft runs ahead of the other by this much, N·m.
  const holds = (s: number): number => {
    const gap = v * Math.abs(speed(s) * perF - perR);
    const slipping = device.kind === 'coupling' ? device.maxNm * Math.min(1, gap / COUPLING_FULL_SLIP) : device.kind === 'viscous' ? device.nmPerRadS * gap : 0;
    return slipping + (centre.clutchNm ?? 0);
  };
  if (!dog && !(holds(1) > 0)) return none;
  const axle = (name: AxleName) => ({ trackM: name === 'front' ? body.trackFrontM : body.trackRearM, ...wheelLock(car.driveline[name]!.device, halfshaftLeverM(car.driveline[name]!, car.radii[name])) });
  const turning = { massKg: car.massKg, frontShare: car.frontShare, cgHeightM: car.cgHeightM, wheelbaseM: body.wheelbaseM, rollingN: car.roadLoad.a, tyre: car.tyre, front: axle('front'), rear: axle('rear') };
  // Tyres that push the final drive backwards lose in it, those it drives gain nothing.
  const shaft = (n: number, a: typeof front): number => ((n * a.radiusM) / a.ratio) * (n < 0 ? a.efficiency : 1 / a.efficiency);
  // Wheels turned slower than they roll drag; the axle ahead of the free ratio is the one that does.
  const way = Math.sign(ahead - tiedRatio);
  const tyres = (s: number): number => {
    const turn = tightTurn(turning, 1, R, v, speed(s));
    return way * windupTorque(shaft(turn.frontN, front), shaft(turn.rearN, rear), centre.frontShare);
  };
  let shaftNm = tyres(0);
  if (!dog && shaftNm > holds(0)) {
    // The link slips until it holds no more than the tyres at that slip push with: one grows with it, the other falls.
    let [from, to] = [0, FREE_END];
    let [over, under] = [shaftNm - holds(0), tyres(FREE_END) - holds(FREE_END)];
    let s = FREE_END;
    for (let i = 0; i < 12 && under < 0; i++) {
      s = i % 3 === 2 ? (from + to) / 2 : (from * under - to * over) / (under - over);
      const off = tyres(s) - holds(s);
      if (Math.abs(off) < BALANCED * holds(s)) break;
      if (off > 0) [from, over] = [s, off];
      else [to, under] = [s, off];
    }
    shaftNm = holds(s);
  }
  shaftNm = Math.abs(shaftNm);
  return { shaftNm, wheelNm: shaftNm * rear.ratio, by: dog ? 'dog' : 'clutch', speedGap: ahead - 1 };
}

function clutchDemand(d: DrivelineDesign, car: DesignCar, parts: LinkParts | null, pull: number): ClutchDemand | null {
  if (!parts || d.cls !== 'coupling') return null;
  const axle = otherAxle(d.primary);
  const { table, massKg } = car;
  const lever = car.cgHeightM / car.body.body.wheelbaseM;
  let thrust = Math.min(pull, massKg * G);
  let [front, rear] = [0, 0];
  for (let pass = 0; pass < 6; pass++) {
    const loadF = Math.max(0, massKg * G * car.frontShare - thrust * lever);
    [front, rear] = [2 * table.peakN(loadF / 2), 2 * table.peakN((massKg * G - loadF) / 2)];
    thrust = Math.min(pull, front + rear);
  }
  const law = lawOf(d, parts, { t: 60, v: 0, slip: table.slipAt(1), locked: false, clutched: false });
  const idealShare = (axle === 'front' ? front : rear) / (front + rear);
  const cap = axle === 'front' ? law.capFrontN : law.capRearN;
  const bound = axle === 'front' ? law.hi : 1 - law.lo;
  // A viscous coupling has no capacity of its own: it gives what the slip shears out of it.
  const holds = d.couplingMode === 'viscous' && !twinClutchAxle(d) ? law.extraN : cap;
  const k = gain(parts, axle);
  const lagS = parts[axle].twin?.lagS ?? (parts.centre.device.kind === 'coupling' ? parts.centre.device.lagS : null);
  return {
    axle, idealShare,
    needNm: (idealShare * thrust) / k,
    capacityNm: holds / k,
    share: Math.min(1, bound === 0 ? holds / thrust : bound, holds / thrust),
    readyS: lagS === null ? null : lagS * Math.LN10,
    lead: leadOf(d, parts),
    heatW: roadLoadN(car.roadLoad, CRUISE_MS, 0) * CRUISE_MS * HUNG_SHARE * Math.abs(leadOf(d, parts)),
  };
}

/** Losses a layout puts on the way besides its final drives [estimates]: a universal joint at a few degrees, the pair of
 *  gears that leads to a second axle or out of the case of a transaxle at the car's other end, a hub reduction, and a second axle turned along without load. */
const LOSS = { joint: 0.005, takeOff: 0.02, hub: 0.02, idle: 0.01 } as const;
/** Share of the drive that goes through the clutches of a hung-on axle while cruising [estimate]: what their overspeed takes. */
const HUNG_SHARE = 0.3;
/** Speed of a motorway cruise, m/s. */
const CRUISE_MS = 130 / 3.6;
/**
 * The lead that clutches between the axles run on: a unit's own overspeed, or what the gears of a hung-on axle and the
 * tyres of both make of it (couplingLead in awd.ts); 0 for a fluid and for a link without clutches.
 */
function leadOf(d: DrivelineDesign, parts: LinkParts | null): number {
  if (!parts || d.cls !== 'coupling') return 0;
  if (twinClutchAxle(d)) return d.overspeed;
  if (d.couplingMode === 'viscous') return 0;
  const way = (axle: AxleName): number => parts[axle].radiusM / parts[axle].ratio;
  return way(otherAxle(d.primary)) / way(d.primary) - 1;
}

/** Share of the torque at the gearbox's output (or the motors') that reaches the wheels, cruising; `front`: the axles' split. */
function efficiencyOf(d: DrivelineDesign, driveline: Driveline, parts: LinkParts | null, front: number): number {
  const electric = d.cls === 'electric';
  const both = d.driven === 'both';
  const second: AxleName = d.cls === 'permanent' ? 'rear' : otherAxle(d.primary);
  const at = laneCar(donorOf(d.donor));
  const far = at && farShaft(driveline, at);
  let sum = 0;
  for (const name of AXLES) {
    const axle = driveline[name];
    if (!axle) continue;
    let eta = FINAL_DRIVE_EFFICIENCY[axle.finalDrive.kind] ** (electric ? REDUCTION_MESHES : 1);
    const shaft = axle.shaft ?? far;
    if (shaft) eta *= 1 - LOSS.joint * shaft.ujoints;
    if (axle.hubRatio !== null) eta *= 1 - LOSS.hub;
    if (far || (both && !electric && name === second)) eta *= 1 - LOSS.takeOff;
    sum += (name === 'front' ? front : 1 - front) * eta;
  }
  if (!both || electric || d.cls === 'permanent') return sum;
  return sum - LOSS.idle - HUNG_SHARE * Math.abs(leadOf(d, parts));
}

/** What tells one way to drive from another: the driven axles, and with two of them what stands between. */
const wayOf = ({ driven, cls }: Pick<DrivelineDesign, 'driven' | 'cls'>): string => (driven === 'both' ? cls : driven);

const references = new Map<string, readonly { way: string; eta: number }[]>();

/**
 * Where the efficiency stands beside the donor's plain ways to drive: each axle alone, both for good, one hung on the
 * other. The design stands for its own way itself, so a better or worse unit never makes a car compete with its own layout.
 */
function rankOf(d: DrivelineDesign, own: number): { place: number; of: number } {
  if (d.cls === 'electric') return { place: 1, of: 1 };
  let known = references.get(d.donor);
  if (!known) {
    const plain = { ...factoryDesign(d.donor), deviceF: 'open', deviceR: 'open', overspeed: 0 } as const;
    known = ([['front', 'permanent', 1], ['rear', 'permanent', 0], ['both', 'permanent', 0.5], ['both', 'coupling', null]] as const).flatMap(([driven, cls, front]) => {
      const other = resolveDriveline({ ...plain, driven, cls, centreSplit: 0.5 });
      if (other.driven !== driven) return [];
      const driveline = designToDriveline(other);
      return [{ way: wayOf(other), eta: efficiencyOf(other, driveline, partsOf(other, driveline, tyreRadiiM(donorOf(d.donor).car)), front ?? (other.primary === 'front' ? 1 : 0)) }];
    });
    references.set(d.donor, known);
  }
  const others = known.filter(({ way }) => way !== wayOf(d));
  return { place: others.filter(({ eta }) => eta > own + 1e-4).length + 1, of: others.length + 1 };
}

/** The whole car as the launch takes it, and the run: the driver's dogs are open in it, the clutch beside the centre gears is shut. */
function launchOf(d: DrivelineDesign, car: DesignCar, parts: LinkParts | null, power: GearedPower | MotorPower, surface: SurfaceId): QuasiLaunch {
  const mu = SURFACE_MU[surface];
  const slip = car.table.slipAt(1) * mu;
  const { massKg, frontShare, cgHeightM, roadLoad, table } = car;
  return quasiLaunch({ massKg, frontShare, cgHeightM, wheelbaseM: car.body.body.wheelbaseM, roadLoad, tyre: table }, power, (t, v) => lawOf(d, parts, { t, v, slip, locked: false, clutched: true }), mu);
}

/** What the split of the centre gears costs a launch the tyres limit: it against the same car's on gears that hold nothing. */
function splitCostOf(d: DrivelineDesign, car: DesignCar, power: GearedPower | MotorPower, dry: QuasiLaunch): number {
  if (!hasCentreGears(d) || dry.toHundredS === null || dry.gripShare === 0) return 0;
  const { massKg, frontShare, cgHeightM, roadLoad, table } = car;
  const free = quasiLaunch({ massKg, frontShare, cgHeightM, wheelbaseM: car.body.body.wheelbaseM, roadLoad, tyre: table }, power, () => OPEN, SURFACE_MU.dry);
  return free.toHundredS === null ? 0 : Math.max(0, dry.toHundredS / free.toHundredS - 1);
}

const partsOf = (d: DrivelineDesign, driveline: Driveline, radii: Record<AxleName, number>): LinkParts | null =>
  d.driven === 'both' && d.cls !== 'electric' ? linkPartsOf(driveline, radii) : null;

const factoryRuns = new Map<string, QuasiLaunch>();

/** The model's own dry launch of the donor as made: what the site's figure is scaled from. */
function factoryRun(donor: string): QuasiLaunch {
  let run = factoryRuns.get(donor);
  if (!run) {
    const d = factoryDesign(donor);
    const car = designCar(d);
    factoryRuns.set(donor, (run = launchOf(d, car, partsOf(d, car.driveline, car.radii), powerOf(d, car.massKg, launchShare(d)), 'dry')));
  }
  return run;
}

/** What the final drives' losses are weighed by, as the runs weigh them: the centre's split, or both alike. */
const launchShare = (d: DrivelineDesign): number => (d.driven === 'both' && d.cls === 'permanent' ? d.centreSplit : 0.5);

export interface EvaluateOptions {
  /** 0–100 km/h of the donor as made that the site shows, s (src/data/site-time.ts); null when it does not get there. */
  siteTo100S?: number | null;
}

export function evaluateDriveline(d: DrivelineDesign, { siteTo100S }: EvaluateOptions = {}): DrivelinePerformance {
  const car = designCar(d);
  const { driveline, massKg, table } = car;
  const parts = partsOf(d, car.driveline, car.radii);
  const power = powerOf(d, massKg, launchShare(d));
  const dry = launchOf(d, car, parts, power, 'dry');
  const snow = launchOf(d, car, parts, power, 'snow');
  const model = siteTo100S ? factoryRun(d.donor).toHundredS : null;
  const anchored = model !== null && dry.toHundredS !== null;
  const front = splitOf(d, power);
  const efficiency = efficiencyOf(d, driveline, parts, front);
  const first = firstGearN(power);
  const low = lowRange(driveline);
  const { gas, vectoring } = circle(d, car, parts, power);
  const ideal = (mu: number): number =>
    idealFrontShare({ massKg, frontShare: car.frontShare, wheelbaseM: car.body.body.wheelbaseM, cgHeightM: car.cgHeightM, peakMu: (n) => (mu * table.peakN(n)) / n, wheelPowerW: 0, resistanceN: () => 0 });
  return {
    design: d,
    car,
    dry: { ...dry, surface: 'dry', anchored, ...(anchored ? { toHundredS: siteTo100S! * (dry.toHundredS! / model) } : {}) },
    snow: { ...snow, surface: 'snow', anchored: false },
    ice: iceGrade(d, car, parts, power),
    pullG: (first * low) / (massKg * G),
    crawlKmh: power.kind === 'motors' ? null : ((1000 / RPM) * power.radiusM * 3.6) / (power.outside * power.gears[0]!.ratio * low),
    gas,
    windup: windupOf(car, parts),
    splitCost: splitCostOf(d, car, power, dry),
    split: front,
    idealSplit: { dry: ideal(SURFACE_MU.dry), snow: ideal(SURFACE_MU.snow) },
    clutch: clutchDemand(d, car, parts, first),
    vectoring,
    efficiency,
    efficiencyRank: rankOf(d, efficiency),
  };
}
