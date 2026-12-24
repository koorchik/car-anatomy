// Four-wheel drive in the core (stage K16a; gearbox plan, the final drive, differential and halfshafts; research §13,
// §14): the gearbox output, a two-speed transfer case, the centre device and two axles, each the axle draft of
// final-drive.ts under its own prefix. Nothing new in the solver: the transfer case is two meshes and two dogs, the
// centre differential a Willis row with unequal shares, and its locks are the elements and the torque-sensing law the
// axle differentials already use. The chassis (longitudinal.ts) carries all four wheels already; here every one of
// them ends a halfshaft.
//
//   gearbox output ─(transfer: high or low dog)─ centre case ─┬─ front output ─ shaft ─ front pinion ─ front axle
//                                                            └─ rear output ── propshaft ─ rear pinion ── rear axle
//
// The centre gears: ω_case = s_f·ω_front + s_r·ω_rear with s_f + s_r = 1, so the outputs turn together when nothing
// slips and, the gears being light, the torques split s_f : s_r. Between the outputs sit what the maker fits: a lock
// the driver closes (a dog), a torque-sensing lock (Torsen, plates) whose capacity follows the torque on the case by
// the axle's law T_f = (preload + S·|T_front + T_rear|)/2 with S = (TBR − 1)/(TBR + 1), read from the two shafts, a
// viscous coupling (a damper), a set clutch (the DCCD) or, with no gears at all, a Haldex-type coupling whose
// capacity a control sets (control/coupling.ts).
//
// Stage V1b adds, as drafts and elements alone (drivetrains plan, the new devices):
//   - no gears with either axle driven directly (frontShare 1 or 0): the same coupling, a viscous one, or the dog of a
//     part-time drive (CENTRE_LOCK) between the outputs. A clutch passes torque only from its faster side, so an axle
//     behind a coupling may be geared to run ahead (CentreDef.overspeed): the coupling then slips a known way and its
//     capacity is the torque, for as long as the driven axle's tyres do not slip less than the other's by more than that.
//   - a torque-sensing lock with its own value each way, T_front = (s_f ± k)·T_case: two friction elements side by side,
//     each behind a one-way clutch, so that one can only add torque to the front output and the other only take it
//     (biasDraft). The mechanism picks its value itself, by the way the torque goes.
//   - a viscous coupling's hump: a friction element beside the damper that control/viscous-hump.ts closes when hot.
//
// Main thread, scripts and tests: it derives the gearbox (topology.ts); the worklet would get the flat core.

import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import { FrictionCoefficient, KilogramSquareMetres, type Metres, type NewtonMetres, type NewtonMetreSecondsPerRad, type NewtonMetresPerRad, type Newtons } from '../shared/units.ts';
import { tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { longitudinalOf, tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { primaryAxle, type AwdAxle, type AwdCar, type AxleName, type CentreDef } from './awd-car.ts';
import type { CarGear } from './car-model.ts';
import type { CouplingIds } from './control/coupling.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { CLUTCH, buildCore, elementIndex, engineLaunch, gearboxDraft, gearLossDraft, launchDraft, mergeDrafts, type CoreDraft, type DrivetrainCore, type LaunchParts } from './core.ts';
import { DISC_DAMPER, dryClutch, MANUAL_SPIN_LOSS } from './elements.ts';
import {
  axleDraft, axleRatio, DECOUPLED_DRAG, DIFF_LOCK, FINAL_DRIVE_EFFICIENCY, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, HELICAL_TBR_ESTIMATE, HUB_LOCK_LEFT, HUB_LOCK_RIGHT, hubParts, lashOf, lockOfTbr, PLATE_ARM_M, PLATE_UNIT, PROPSHAFT, PROPSHAFT_FITTINGS,
  seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion, type AxleParts,
} from './final-drive.ts';
import type { DrivetrainSolver } from './solver.ts';
import type { DifferentialDef, GearboxSpec, SpinLossDef, ViscousHumpDef } from './spec.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import { checkTwinClutches, type VectoringUnit } from './vectoring-axle.ts';

/** Prefixes of the two axles' ids (final-drive.ts). */
export const FRONT = 'front-';
export const REAR = 'rear-';
/** The shafts from the centre outputs to the pinions: the springs the torque-sensing centre lock reads. */
export const FRONT_SHAFT = FRONT + PROPSHAFT;
export const REAR_SHAFT = REAR + PROPSHAFT;
export const FRONT_HALFSHAFTS = [FRONT + HALFSHAFT_LEFT, FRONT + HALFSHAFT_RIGHT] as const;
export const REAR_HALFSHAFTS = [REAR + HALFSHAFT_LEFT, REAR + HALFSHAFT_RIGHT] as const;

/** Members of the transfer case and the centre device. */
export const RANGE_HIGH_GEAR = 'range-high-gear';
export const RANGE_LOW_GEAR = 'range-low-gear';
export const CENTRE_CASE = 'centre-case';
export const CENTRE_FRONT = 'centre-front';
export const CENTRE_REAR = 'centre-rear';
/** Elements: the range dogs, the driver's lock, the torque-sensing lock, the set clutch and the coupling. */
export const RANGE_HIGH = 'range-high';
export const RANGE_LOW = 'range-low';
export const CENTRE_LOCK = 'centre-lock';
export const CENTRE_LSD = 'centre-lsd';
export const CENTRE_CLUTCH = 'centre-clutch';
export const COUPLING = 'coupling';
export const CENTRE_VISCOUS = 'centre-viscous';
/** A viscous coupling's plates once the hump makes them touch: a friction element whose command is its capacity, N·m. */
export const CENTRE_HUMP = 'centre-hump';
/**
 * A torque-sensing lock with a value each way (biasDraft): the friction element that can only add torque to the front
 * output and the one that can only add it to the rear one, each with the member between it and its one-way clutch.
 */
export const CENTRE_BIAS_FRONT = 'centre-bias-front';
export const CENTRE_BIAS_REAR = 'centre-bias-rear';
export const CENTRE_BIAS_FRONT_WAY = 'centre-bias-front-way';
export const CENTRE_BIAS_REAR_WAY = 'centre-bias-rear-way';

/**
 * Inertias of the centre case with its planet carrier or spider, each output with its gear, and each range gear of
 * the transfer case, kg·m² [estimates of the order of the axle's own, final-drive.ts].
 * @source drivetrains/awd-inertias
 */
export const CENTRE_CASE_INERTIA = KilogramSquareMetres(0.01);
/** @source drivetrains/awd-inertias */
export const CENTRE_OUTPUT_INERTIA = KilogramSquareMetres(0.003);
/** @source drivetrains/awd-inertias */
export const RANGE_GEAR_INERTIA = KilogramSquareMetres(0.005);
/** What turns between a one-way bias's plates and its one-way clutch, kg·m² [a modelling mass: small beside an output, big enough to divide by]. @source drivetrains/awd-inertias */
const BIAS_INERTIA = 0.0005;
/**
 * Largest difference between the overall axle ratios a car ties together: through gears (Audi's own pairs of the first Q5,
 * 35:31 × 33:8 in front and 42:9 behind, are 0.21 % apart) and through a part-time dog, whose drive is wound up by it.
 * @source drivetrains/axle-mismatch
 */
export const GEARED_MISMATCH = 2.5e-3;
/** @source drivetrains/axle-mismatch */
export const PART_TIME_MISMATCH = 0.02;
/**
 * The same of an axle that its coupling cuts off. The dog's halves differ by twice the mismatch of the wheels' speed, so
 * this keeps them within the dog's window (DECOUPLER_IN_SLIP) up to some 280 km/h on a 0.32 m tyre.
 * @source drivetrains/axle-mismatch
 */
export const DECOUPLED_MISMATCH = 0.004;
/**
 * The plates of a coupling that an overspeed keeps slipping for good, and of a viscous one in its hump, in the same
 * torque units as PLATE_UNIT. A tenth of static excess, harmless on plates that lock or spin, would make these stick
 * and slip at the few rad/s they run at, around a torque above the capacity; packs made to slip steadily are chosen for
 * a flat friction curve, so what is left is the hair the lock needs [estimate].
 * @source drivetrains/slipping-plates
 */
const SLIPPING_PLATES = { ...PLATE_UNIT, muStatic: FrictionCoefficient(1.005) };

export type Range = 'high' | 'low';

export interface AwdDriveOptions {
  /** Another centre device than the car's (the open centre of the ice demonstration, a Torsen, a coupling). */
  centre?: Partial<CentreDef>;
  /** Other axle differentials (the open ones of the diagonal lift). */
  frontDifferential?: DifferentialDef;
  rearDifferential?: DifferentialDef;
  /** Another rear unit with a clutch for each wheel in place of the car's own one (twoAxleDrive). */
  rearUnit?: VectoringUnit;
  /** Backlash of both axles, times a usual driveline's (lashOf); absent or 0: none, as in the runs. */
  lashScale?: number;
}

export interface AwdDrive {
  car: CarRecord;
  awd: AwdCar;
  gearbox: GearboxRecord;
  /** The gearbox as the drivetrain runs it: a transaxle's own final drive taken out (withoutFinalDrive). */
  box: Gearbox;
  map: EngineTorqueMap;
  launch: LaunchParts;
  centre: CentreDef;
  front: AxleParts;
  rear: AxleParts;
  spinLoss: SpinLossDef;
  draft: CoreDraft;
  core: DrivetrainCore;
  /** Per wheel, FL, FR, RL, RR: inertia, kg·m², and rolling radius, m. */
  wheelInertia: Float64Array;
  radius: Float64Array;
  tyre: Tyre;
  /** Forward gears, first first: magnitude of the box's own ratio. */
  gears: CarGear[];
  /** The gear below first of a box that has one (GearboxSpec.crawler): engaged standing, never part of a run's shifts. */
  crawler?: CarGear;
}

/** The records an AWD car's drive is built from, found by the car's id in src/data/car-drive.ts. */
export interface AwdDriveRecords {
  car: CarRecord;
  awd: AwdCar;
  gearbox: GearboxRecord;
  map: EngineTorqueMap;
}

/**
 * A transaxle's spec with its final drive taken out: the output shaft becomes the output, its pinion stays on it as
 * mass, the ring gear and the differential case go. In a four-wheel-drive transaxle (the WRX STI's) the centre
 * differential sits on the output shaft and the front final drive comes after it, so the record keeps the real unit
 * for the 3D and the drivetrain puts the final drives behind the centre device. A spec without one is returned as is.
 */
export function withoutFinalDrive(spec: GearboxSpec): GearboxSpec {
  const fd = spec.finalDrive;
  if (!fd) return spec;
  const caseMember = spec.output;
  const caseAxis = spec.members.find((m) => m.id === caseMember)!.axis;
  const { finalDrive: _, ...rest } = spec;
  return {
    ...rest,
    axes: spec.axes.filter((a) => a.id !== caseAxis || spec.members.some((m) => m.id !== caseMember && m.axis === a.id)),
    members: spec.members.filter((m) => m.id !== caseMember),
    gears: spec.gears.filter((g) => g.id !== fd.ring),
    meshes: spec.meshes.filter((m) => m.a !== fd.ring && m.b !== fd.ring),
    output: fd.shaft,
  };
}

/** The ratio an axle runs with: the one behind a coupling is geared ahead by the centre's overspeed. */
export function drivenRatio(axle: Pick<AwdAxle, 'finalDrive' | 'hubRatio'>, name: AxleName, centre: CentreDef): number {
  const primary = primaryAxle(centre);
  return centre.overspeed && primary !== null && primary !== name ? axleRatio(axle) / (1 + centre.overspeed) : axleRatio(axle);
}

/** Whether an axle's hubs can let go: only behind a part-time dog, since any device put in its place keeps them locked. */
export const freewheels = (axle: Pick<AwdAxle, 'freewheelHubs'>, centre: CentreDef): boolean => !!centre.partTime && !!axle.freewheelHubs;

/**
 * The halfshaft of an axle that its coupling can cut off, if it has one: any other device in the coupling's place has
 * nobody to work the dog, so the shaft is whole there.
 */
export const decouplerOf = (axle: Pick<AwdAxle, 'decoupler'>, centre: CentreDef): AwdAxle['decoupler'] => (centre.device.kind === 'coupling' ? axle.decoupler : undefined);

/**
 * Refuses two axles geared apart where the device ties them: centre gears turn both outputs together, so unequal
 * ratios would wind the locked centre up, and overallRatio takes them as one; a part-time dog bears what real pairs
 * differ by. A coupling, which slips by design, may join any two. Refuses freewheeling hubs on the axle always driven.
 * `roll` is the front tyres' rolling radius over the rear ones': ratios in that proportion wind nothing up either, since
 * the two shafts then turn alike on a straight road (a car on staggered tyres, stage V2c1). Refuses, too, a cut halfshaft
 * on the axle always driven, and a coupling whose rule cuts off an axle that has none or one geared apart: the driven
 * shaft could not bring a slower-geared one up to its wheels' speed for the dog, and any lead reads as slip.
 */
export function checkAxles(carId: string, awd: Pick<AwdCar, 'front' | 'rear'>, centre: CentreDef, roll = 1): void {
  const primary = primaryAxle(centre);
  if (primary && freewheels(awd[primary], centre)) throw new Error(`${carId}: freewheeling hubs on the axle that is always driven`);
  if (primary && centre.device.kind === 'coupling') {
    if (awd[primary].decoupler) throw new Error(`${carId}: a decoupler on the axle that is always driven`);
    if (centre.device.decouple) {
      if (!awd[primary === 'front' ? 'rear' : 'front'].decoupler) throw new Error(`${carId}: a coupling that cuts its axle off needs a decoupler on a halfshaft of it`);
      const lead = drivenRatio(awd.front, 'front', centre) / drivenRatio(awd.rear, 'rear', centre) / roll - 1;
      if (Math.abs(lead) > DECOUPLED_MISMATCH) throw new Error(`${carId}: an axle that its coupling cuts off must be geared to turn its shaft like the driven one's, not ${(100 * lead).toFixed(2)} % apart`);
    }
  }
  const tied = centre.partTime ? PART_TIME_MISMATCH : primary === null ? GEARED_MISMATCH : Number.POSITIVE_INFINITY;
  const [front, rear] = [axleRatio(awd.front), axleRatio(awd.rear)];
  if (Math.abs(front / rear - 1) > tied && Math.abs(front / rear / roll - 1) > tied) {
    throw new Error(`${carId}: front and rear final drives ${front} and ${rear} differ behind ${centre.partTime ? 'a part-time dog' : 'centre gears'}`);
  }
}

/** An axle's parts from its record: the shaft as a tube with its coupling in series, the hypoid's loaded loss. */
function axleParts(axle: AwdAxle, name: AxleName, centre: CentreDef, other: DifferentialDef | undefined, wheelInertia: number, slots: [number, number]): AxleParts {
  const s = axle.shaft;
  const tube = tubeTorsion(s.tubeOuterMm, s.tubeWallMm, s.lengthM);
  return {
    ratio: drivenRatio(axle, name, centre),
    ...hubParts({ hubRatio: axle.hubRatio, freewheelHubs: freewheels(axle, centre), decoupler: decouplerOf(axle, centre) }),
    efficiency: FINAL_DRIVE_EFFICIENCY[axle.finalDrive.kind],
    differential: other ?? axle.differential,
    // Another differential takes the whole device's place.
    ...(axle.vectoring && !other ? { vectoring: axle.vectoring } : {}),
    propshaft: {
      stiffness: s.couplingNmPerRad === null ? tube : seriesStiffness(tube, s.couplingNmPerRad),
      inertia: (tubeInertia(s.tubeOuterMm, s.tubeWallMm, s.lengthM) + 2 * PROPSHAFT_FITTINGS) as KilogramSquareMetres,
    },
    halfshaftStiffness: shaftTorsion(axle.halfshaft.diameterMm, axle.halfshaft.lengthM),
    wheelInertia: wheelInertia as KilogramSquareMetres,
    slots,
  };
}

/**
 * A torque-sensing lock between the outputs that may give the front output `toFront` of the case torque on top of the
 * gears' share and take `toRear` from it: T_front between (s_f − k⁻) and (s_f + k⁺) of T_case, on drive and on coast.
 * Two friction elements stand side by side, each behind a one-way clutch: the first can only push the front output
 * forward, the second only the rear one, so the way the torque goes picks the element. On coast the case torque is
 * negative and pushing the front output forward makes its share smaller, so each element takes the other's value there.
 */
function biasDraft(toFront: number, toRear: number, preloadNm: NewtonMetres): CoreDraft {
  const plates = (id: string, a: string, b: string) => ({ id, kind: 'friction', a, b, friction: PLATE_UNIT }) as const;
  // The law holds (preload + S·|T_case|)/2 (DraftDiff), so S is twice the share.
  const law = (element: string, drive: number, coast: number) => ({ element, left: FRONT_SHAFT, right: REAR_SHAFT, lockDrive: 2 * drive, lockCoast: 2 * coast, preloadNm });
  return {
    members: [{ id: CENTRE_BIAS_FRONT, inertia: BIAS_INERTIA as KilogramSquareMetres }, { id: CENTRE_BIAS_REAR, inertia: BIAS_INERTIA as KilogramSquareMetres }],
    links: [], springs: [], prefer: [], drag: null, meshes: [], losses: [],
    elements: [
      plates(CENTRE_BIAS_FRONT, CENTRE_BIAS_FRONT, CENTRE_REAR),
      { id: CENTRE_BIAS_FRONT_WAY, kind: 'oneway', a: CENTRE_FRONT, b: CENTRE_BIAS_FRONT },
      plates(CENTRE_BIAS_REAR, CENTRE_BIAS_REAR, CENTRE_FRONT),
      { id: CENTRE_BIAS_REAR_WAY, kind: 'oneway', a: CENTRE_REAR, b: CENTRE_BIAS_REAR },
    ],
    diffs: [law(CENTRE_BIAS_FRONT, toFront, toRear), law(CENTRE_BIAS_REAR, toRear, toFront)],
  };
}

/** A centre's own values each way, checked; null when the device's one law stands. */
function biasOf(centre: CentreDef): { toFront: number; toRear: number; preloadNm: number } | null {
  const { lockToFront: toFront, lockToRear: toRear, device, frontShare: s } = centre;
  if (toFront === undefined && toRear === undefined) return null;
  if (toFront === undefined || toRear === undefined) throw new Error('awd: a centre lock with its own value each way needs both, lockToFront and lockToRear');
  if (device.kind !== 'torsen' && device.kind !== 'helical' && device.kind !== 'plate') throw new Error(`awd: lock values each way need a torque-sensing centre, not a ${device.kind} one`);
  if (!(toFront >= 0 && toRear >= 0 && s + toFront <= 1 && s - toRear >= 0)) {
    throw new Error(`awd: a front share of ${s} cannot move by +${toFront} and −${toRear}: it stays between 0 and 1`);
  }
  return { toFront, toRear, preloadNm: device.preloadNm ?? 0 };
}

/**
 * The transfer case and the centre device on gearbox output `output`, which turns `dir` (±1) times the centre case's
 * way. With a transfer case each range is a mesh to its own gear and a dog to the case: neither dog closed is the
 * transfer case's neutral.
 * @source drivetrains/centre-gears, drivetrains/centre-lock
 */
export function centreDraft(output: string, dir: number, centre: CentreDef, transfer: AwdCar['transfer']): CoreDraft {
  const d: CoreDraft = { members: [], links: [], springs: [], elements: [], prefer: [], drag: null, meshes: [], diffs: [], losses: [] };
  d.members.push({ id: CENTRE_CASE, inertia: CENTRE_CASE_INERTIA }, { id: CENTRE_FRONT, inertia: CENTRE_OUTPUT_INERTIA }, { id: CENTRE_REAR, inertia: CENTRE_OUTPUT_INERTIA });
  if (transfer) {
    if (!(transfer.high > 0 && transfer.low > transfer.high)) throw new Error(`awd: a transfer case needs 0 < high < low, not ${transfer.high} and ${transfer.low}`);
    // ω_output = dir·i·ω_gear: each range gear turns at the case's speed once its dog is closed.
    d.members.push({ id: RANGE_HIGH_GEAR, inertia: RANGE_GEAR_INERTIA }, { id: RANGE_LOW_GEAR, inertia: RANGE_GEAR_INERTIA });
    d.links.push([[output, 1], [RANGE_HIGH_GEAR, -dir * transfer.high]], [[output, 1], [RANGE_LOW_GEAR, -dir * transfer.low]]);
    d.elements.push({ id: RANGE_HIGH, kind: 'dog', a: RANGE_HIGH_GEAR, b: CENTRE_CASE }, { id: RANGE_LOW, kind: 'dog', a: RANGE_LOW_GEAR, b: CENTRE_CASE });
  } else {
    d.links.push([[output, 1], [CENTRE_CASE, -dir]]);
  }
  const device = centre.device;
  const primary = primaryAxle(centre);
  const driven = primary === 'rear' ? CENTRE_REAR : CENTRE_FRONT;
  if (centre.partTime && !(primary && device.kind === 'open' && centre.lock && centre.clutchNm === undefined)) {
    throw new Error('awd: a part-time drive has no centre gears, device or clutch, only its dog: frontShare 1 or 0, an open device and a lock');
  }
  if (centre.overspeed !== undefined) {
    if (!(centre.overspeed >= 0 && centre.overspeed < 1)) throw new Error(`awd: an overspeed of ${centre.overspeed}`);
    if (centre.overspeed > 0 && (!primary || centre.partTime)) throw new Error('awd: only an axle behind a coupling can be geared ahead: gears and a dog would wind up');
  }
  const bias = biasOf(centre);
  if (device.kind === 'coupling') {
    // No gears: one axle is driven, the other through the coupling, whose command is its capacity in N·m.
    if (!primary) throw new Error('awd: a Haldex-type coupling drives one axle directly: the front (frontShare 1) or the rear (frontShare 0)');
    if (!(device.maxNm > 0 && device.lagS > 0)) throw new Error('awd: a coupling needs a positive capacity and lag');
    d.links.push([[driven, 1], [CENTRE_CASE, -1]]);
    d.elements.push({ id: COUPLING, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: centre.overspeed ? SLIPPING_PLATES : PLATE_UNIT });
  } else if (centre.partTime || (device.kind === 'viscous' && primary)) {
    // No gears either: the part-time dog (CENTRE_LOCK below) or the viscous coupling is all that joins the outputs.
    d.links.push([[driven, 1], [CENTRE_CASE, -1]]);
  } else {
    const s = centre.frontShare;
    if (!(s > 0 && s < 1)) throw new Error(`awd: a centre differential's front share must lie between 0 and 1, not ${s}`);
    d.links.push([[CENTRE_CASE, 1], [CENTRE_FRONT, -s], [CENTRE_REAR, -(1 - s)]]);
  }
  const sensing = (lockDrive: number, lockCoast: number, preloadNm: number) => {
    d.elements.push({ id: CENTRE_LSD, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: PLATE_UNIT });
    d.diffs!.push({ element: CENTRE_LSD, left: FRONT_SHAFT, right: REAR_SHAFT, lockDrive, lockCoast, preloadNm: preloadNm as NewtonMetres });
  };
  // Alike both ways, the two values are the one law below and need one element.
  if (bias && bias.toFront === bias.toRear) sensing(2 * bias.toFront, 2 * bias.toFront, bias.preloadNm);
  else if (bias) {
    const b = biasDraft(bias.toFront, bias.toRear, bias.preloadNm as NewtonMetres);
    d.members.push(...b.members);
    d.elements.push(...b.elements);
    d.diffs!.push(...b.diffs!);
  } else switch (device.kind) {
    case 'open':
    case 'coupling':
      break;
    case 'locked':
      d.links.push([[CENTRE_FRONT, 1], [CENTRE_REAR, -1]]);
      break;
    case 'torsen':
    case 'helical': {
      const tbr = device.tbr ?? HELICAL_TBR_ESTIMATE;
      if (!(tbr >= 1)) throw new Error(`awd: a torque bias ratio of ${tbr} is below 1`);
      sensing(lockOfTbr(tbr), lockOfTbr(tbr), device.preloadNm ?? 0);
      break;
    }
    case 'plate':
      if (device.lockDrive === undefined || device.lockCoast === undefined) throw new Error('awd: a plate centre lock needs its locking values to drive');
      sensing(device.lockDrive, device.lockCoast, device.preloadNm ?? 0);
      break;
    case 'viscous':
      if (!(device.nmPerRadS > 0)) throw new Error('awd: a viscous centre coupling needs a positive coefficient');
      d.springs.push({ id: CENTRE_VISCOUS, a: CENTRE_FRONT, b: CENTRE_REAR, stiffness: 0 as NewtonMetresPerRad, damping: device.nmPerRadS });
      if (device.hump) d.elements.push({ id: CENTRE_HUMP, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: SLIPPING_PLATES });
      break;
  }
  if (centre.lock) d.elements.push({ id: CENTRE_LOCK, kind: 'dog', a: CENTRE_FRONT, b: CENTRE_REAR });
  if (centre.clutchNm !== undefined) {
    if (!(centre.clutchNm > 0)) throw new Error('awd: a centre clutch needs a positive capacity');
    // Command 0–1 like the gearbox clutch's: at 1 it slips at clutchNm (setCentreClutch).
    d.elements.push({ id: CENTRE_CLUTCH, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: { ...PLATE_UNIT, clampN: (centre.clutchNm / PLATE_ARM_M) as Newtons } });
  }
  return d;
}

/** Puts the backlash of a driveline of `scale` times the usual play into its axles; nothing at 0 or none given. */
export function addLash(axles: readonly AxleParts[], scale = 0): void {
  if (scale > 0) for (const axle of axles) axle.lash = lashOf(axle.ratio, axle.propshaft !== null, scale);
}

/** An AWD car ready to drive from its records, in the transfer case's neutral until a range is set (setRange). */
export function awdDriveOf(records: AwdDriveRecords, o: AwdDriveOptions = {}): AwdDrive {
  const { car, awd, gearbox, map } = records;
  if (car.drive !== 'awd') throw new Error(`${car.id}: an AWD record for a car with ${car.drive} drive`);
  const box = buildGearbox(withoutFinalDrive(gearboxSpec(gearbox)));
  // Forward is the way first gear turns the output: a layshaft box's output turns with the crank, a two-shaft box's
  // against it (its final drive turned it back).
  const first = box.states.find((s) => s.name === '1');
  if (!first?.ratio) throw new Error(`${car.id}: gearbox ${gearbox.id} has no first gear`);
  const dir = Math.sign(first.ratio);

  if (!awd.clutch) throw new Error(`${awd.car}: a dual-clutch box in front of two driven axles goes through twoAxleDrive (driveline.ts)`);
  const clutch = dryClutch(peakTorque(map).nm, awd.clutch.outerMm, awd.clutch.innerMm);
  if (awd.clutch.clampN !== null) clutch.clampN = awd.clutch.clampN;
  const launch = engineLaunch(map.inertia, DISC_DAMPER, clutch);
  const centre: CentreDef = { ...awd.centre, ...o.centre };
  const r = tyreRadiiM(car);
  checkAxles(car.id, awd, centre, r.front / r.rear);
  const front = axleParts(awd.front, 'front', centre, o.frontDifferential, awd.wheelInertia, [FL, FR]);
  const rear = axleParts(awd.rear, 'rear', centre, o.rearDifferential, awd.wheelInertia, [RL, RR]);
  checkTwinClutches(car.id, centre.device, front.vectoring, rear.vectoring);
  addLash([front, rear], o.lashScale);
  const draft = mergeDrafts(
    launchDraft(box.spec.input, launch),
    gearboxDraft(box),
    gearLossDraft(box),
    centreDraft(box.spec.output, dir, centre, awd.transfer),
    axleDraft(CENTRE_FRONT, front, FRONT),
    axleDraft(CENTRE_REAR, rear, REAR),
  );
  const gears = box.states
    .filter((s) => s.kind === 'gear' && s.ratio !== null && dir * s.ratio > 0)
    .map((s) => ({ name: s.name, element: s.closed[0]!, clutch: CLUTCH, ratio: Math.abs(s.ratio!), efficiency: s.efficiency ?? 1 }));
  return {
    car, awd, gearbox, box, map, launch, centre, front, rear, spinLoss: box.spec.spinLoss ?? MANUAL_SPIN_LOSS, draft, core: buildCore(draft),
    wheelInertia: Float64Array.of(awd.wheelInertia, awd.wheelInertia, awd.wheelInertia, awd.wheelInertia),
    radius: Float64Array.of(r.front, r.front, r.rear, r.rear),
    tyre: tyreFor(car), gears,
  };
}

/** Closes one range dog and opens the other; a car without a transfer case is always in its one range. */
export function setRange(solver: DrivetrainSolver, range: Range): void {
  const ids = solver.core.elements.ids;
  if (!ids.includes(RANGE_HIGH)) {
    if (range === 'low') throw new Error('awd: this car has no low range');
    return;
  }
  solver.command[elementIndex(solver.core, RANGE_HIGH)] = range === 'high' ? 1 : 0;
  solver.command[elementIndex(solver.core, RANGE_LOW)] = range === 'low' ? 1 : 0;
}

/** The driver's centre lock (or the DCCD's top manual level): throws on a car without one. */
export function setCentreLock(solver: DrivetrainSolver, locked: boolean): void {
  solver.command[elementIndex(solver.core, CENTRE_LOCK)] = locked ? 1 : 0;
}

/**
 * The centre clutch (the DCCD) at `level` of its capacity, 0 open to 1 at the car's clutchNm; throws on a car without
 * one. The level is the driver's dial or the control's output, never a torque above what the clutch holds.
 */
export function setCentreClutch(solver: DrivetrainSolver, level: number): void {
  solver.command[elementIndex(solver.core, CENTRE_CLUTCH)] = Math.min(1, Math.max(0, level));
}

/**
 * A part-time drive in or out: the dog between the axles and, on a car with freewheeling hubs, both hubs with it. The
 * dog closes on whatever speeds it finds, as in the car: engage it standing still or with both shafts turning alike.
 */
export function setPartTime(solver: DrivetrainSolver, engaged: boolean): void {
  setCentreLock(solver, engaged);
  setFreewheelHubs(solver, engaged);
}

/** The freewheeling hubs alone, both together: locked to their halfshafts or let go. Nothing on a car without them. */
export function setFreewheelHubs(solver: DrivetrainSolver, locked: boolean): void {
  solver.core.elements.ids.forEach((id, e) => {
    if (HUB_LOCKS.includes(id)) solver.command[e] = locked ? 1 : 0;
  });
}

/**
 * The driver's lock of an axle's differential in or out: a dog between its side gears, on whatever slip it finds, as in
 * the car: engage it standing still or straight ahead. Nothing on an axle whose differential has none.
 */
export function setDiffLock(solver: DrivetrainSolver, axle: AxleName, locked: boolean): void {
  const e = solver.core.elements.ids.indexOf((axle === 'front' ? FRONT : REAR) + DIFF_LOCK);
  if (e >= 0) solver.command[e] = locked ? 1 : 0;
}

/**
 * The dog that joins the halves of a cut halfshaft (AwdAxle.decoupler), in or out, on whatever slip it finds. In the car
 * the coupling's control works it (control/coupling.ts). Nothing on a car without one.
 */
export function setDecoupler(solver: DrivetrainSolver, ad: Pick<AwdDrive, 'centre' | 'front' | 'rear'>, joined: boolean): void {
  const dog = couplingIds(ad).decoupler?.dog;
  if (dog) solver.command[elementIndex(solver.core, dog)] = joined ? 1 : 0;
}

/** What the control of the car's coupling works on (control/coupling.ts), as ids of the core. */
export function couplingIds({ centre, front, rear }: Pick<AwdDrive, 'centre' | 'front' | 'rear'>): CouplingIds {
  const byFront = primaryAxle(centre) === 'front';
  const [prefix, hung] = byFront ? [REAR, rear] : [FRONT, front];
  const ids: CouplingIds = { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR, shafts: byFront ? { driven: FRONT_SHAFT, hung: REAR_SHAFT, primary: 'front' } : { driven: REAR_SHAFT, hung: FRONT_SHAFT, primary: 'rear' } };
  if (!hung.decoupler) return ids;
  return { ...ids, decoupler: { dog: prefix + (hung.decoupler === 'left' ? HUB_LOCK_LEFT : HUB_LOCK_RIGHT), drag: prefix + DECOUPLED_DRAG, hung: prefix === REAR ? 'rear' : 'front', ratio: hung.ratio } };
}

/** The dogs of the freewheeling hubs, both axles'. A cut halfshaft's is the same part on one side (couplingIds). */
export const HUB_LOCKS: readonly string[] = [FRONT + HUB_LOCK_LEFT, FRONT + HUB_LOCK_RIGHT, REAR + HUB_LOCK_LEFT, REAR + HUB_LOCK_RIGHT];

/**
 * How much the axle behind a coupling runs ahead of the road with the coupling closed and no tyre slipping, by the
 * gearing it has and the tyres' rolling radii: the coupling slips the known way while its tyres slip less than this more
 * than the driven axle's. Null behind centre gears or a dog.
 * @source drivetrains/coupling-lead
 */
export function couplingLead(ad: AwdDrive): number | null {
  const primary = primaryAxle(ad.centre);
  if (!primary || ad.centre.partTime) return null;
  const lead = (ad.front.ratio / ad.radius[FL]!) / (ad.rear.ratio / ad.radius[RL]!) - 1;
  return primary === 'front' ? lead : 1 / (1 + lead) - 1;
}

/**
 * Radius of the wheels that overallRatio turns, m: the directly driven axle's; behind centre gears the rear's. On a car
 * with other tyres at the front the two axles turn at different speeds on a straight road.
 */
export const primaryRadius = (ad: AwdDrive): Metres => ad.radius[primaryAxle(ad.centre) === 'front' ? FL : RL]! as Metres;

/**
 * Front share of the torque that centre gears hold with nothing across them to move it: an axle that lets go leaves the
 * other its share and no more. Null for a car whose centre has a device of its own or no gears. A clutch the driver sets
 * (`clutchNm`) leaves the gears free while it is open, as it is unless something commands it: whoever does, asks its
 * command too (LaunchSpec.freeCentre).
 */
export const freeCentreShare = (centre: CentreDef): number | null =>
  centre.device.kind === 'open' && primaryAxle(centre) === null ? centre.frontShare : null;

/** The hump of the car's viscous centre coupling, for its control (control/viscous-hump.ts); null without one. */
export const humpOf = (centre: CentreDef): { nmPerRadS: NewtonMetreSecondsPerRad; hump: ViscousHumpDef } | null =>
  centre.device.kind === 'viscous' && centre.device.hump ? { nmPerRadS: centre.device.nmPerRadS, hump: centre.device.hump } : null;

/**
 * The overall ratio from the crank to the wheels in a gear and range: gear · range · final drive · hubs. Alike front and
 * rear behind centre gears; without them, the directly driven axle's.
 */
export function overallRatio(ad: AwdDrive, gear: string, range: Range = 'high'): number {
  const g = ad.gears.find((x) => x.name === gear) ?? (ad.crawler?.name === gear ? ad.crawler : undefined);
  if (!g) throw new Error(`${ad.car.id}: no forward gear ${gear}`);
  const t = ad.awd.transfer;
  if (!t && range === 'low') throw new Error(`${ad.car.id}: no low range`);
  return g.ratio * (t ? t[range] : 1) * axleRatio(primaryAxle(ad.centre) === 'front' ? ad.awd.front : ad.awd.rear);
}

/** The car on the longitudinal chassis, standing still, in the high range; a part-time drive in or out as its record starts it. */
export function awdVehicle(ad: AwdDrive, chassis = new LongitudinalChassis(longitudinalSpec(ad.car))): VehicleStep {
  const tyre = longitudinalOf(ad.tyre);
  const veh = new VehicleStep({ core: ad.core, chassis, tyres: [tyre, tyre, tyre, tyre], wheelInertia: ad.wheelInertia, propshaft: ad.core.springs.ids.indexOf(REAR_SHAFT) });
  setRange(veh.solver, 'high');
  if (ad.centre.partTime) setPartTime(veh.solver, ad.centre.partTime.engaged);
  setDecoupler(veh.solver, ad, true);
  return veh;
}
