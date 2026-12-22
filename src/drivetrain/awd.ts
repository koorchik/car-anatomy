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
// Main thread, scripts and tests: it derives the gearbox (topology.ts); the worklet would get the flat core.

import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import { tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { longitudinalOf, tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import type { AwdAxle, AwdCar, CentreDef } from './awd-car.ts';
import type { CarGear } from './car-model.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { CLUTCH, buildCore, elementIndex, gearboxDraft, gearLossDraft, launchDraft, mergeDrafts, type CoreDraft, type DrivetrainCore, type LaunchParts } from './core.ts';
import { DISC_DAMPER, dryClutch, MANUAL_SPIN_LOSS } from './elements.ts';
import {
  axleDraft, FINAL_DRIVE_EFFICIENCY, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, HELICAL_TBR_ESTIMATE, lockOfTbr, PLATE_UNIT, PROPSHAFT, PROPSHAFT_FITTINGS,
  seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion, type AxleParts,
} from './final-drive.ts';
import type { DrivetrainSolver } from './solver.ts';
import type { DifferentialDef, GearboxSpec, SpinLossDef } from './spec.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import { checkTwinClutches } from './vectoring-axle.ts';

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

/**
 * Inertias of the centre case with its planet carrier or spider, each output with its gear, and each range gear of
 * the transfer case, kg·m² [estimates of the order of the axle's own, final-drive.ts].
 */
export const CENTRE_CASE_INERTIA = 0.01;
export const CENTRE_OUTPUT_INERTIA = 0.003;
export const RANGE_GEAR_INERTIA = 0.005;

export type Range = 'high' | 'low';

export interface AwdDriveOptions {
  /** Another centre device than the car's (the open centre of the ice demonstration, a Torsen, a coupling). */
  centre?: Partial<CentreDef>;
  /** Other axle differentials (the open ones of the diagonal lift). */
  frontDifferential?: DifferentialDef;
  rearDifferential?: DifferentialDef;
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

/** An axle's parts from its record: the shaft as a tube with its coupling in series, the hypoid's loaded loss. */
function axleParts(axle: AwdAxle, other: DifferentialDef | undefined, wheelInertia: number, slots: [number, number]): AxleParts {
  const s = axle.shaft;
  const tube = tubeTorsion(s.tubeOuterMm, s.tubeWallMm, s.lengthM);
  return {
    ratio: axle.finalDrive.ratio,
    efficiency: FINAL_DRIVE_EFFICIENCY[axle.finalDrive.kind],
    differential: other ?? axle.differential,
    // Another differential takes the whole device's place.
    ...(axle.vectoring && !other ? { vectoring: axle.vectoring } : {}),
    propshaft: {
      stiffness: s.couplingNmPerRad === null ? tube : seriesStiffness(tube, s.couplingNmPerRad),
      inertia: tubeInertia(s.tubeOuterMm, s.tubeWallMm, s.lengthM) + 2 * PROPSHAFT_FITTINGS,
    },
    halfshaftStiffness: shaftTorsion(axle.halfshaft.diameterMm, axle.halfshaft.lengthM),
    wheelInertia,
    slots,
  };
}

/**
 * The transfer case and the centre device on gearbox output `output`, which turns `dir` (±1) times the centre case's
 * way. With a transfer case each range is a mesh to its own gear and a dog to the case: neither dog closed is the
 * transfer case's neutral.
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
  if (centre.lockToFront !== undefined || centre.lockToRear !== undefined) throw new Error('awd: a centre lock with its own value each way is not yet in the core (stage V1b)');
  if (device.kind === 'coupling') {
    // No gears: the front is driven, the rear through the coupling, whose command is its capacity in N·m.
    if (centre.frontShare !== 1) throw new Error('awd: a Haldex-type coupling drives the front axle directly (frontShare 1)');
    if (!(device.maxNm > 0 && device.lagS > 0)) throw new Error('awd: a coupling needs a positive capacity and lag');
    d.links.push([[CENTRE_FRONT, 1], [CENTRE_CASE, -1]]);
    d.elements.push({ id: COUPLING, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: PLATE_UNIT });
  } else {
    const s = centre.frontShare;
    if (!(s > 0 && s < 1)) throw new Error(`awd: a centre differential's front share must lie between 0 and 1, not ${s}`);
    d.links.push([[CENTRE_CASE, 1], [CENTRE_FRONT, -s], [CENTRE_REAR, -(1 - s)]]);
  }
  const sensing = (lockDrive: number, lockCoast: number, preloadNm: number) => {
    d.elements.push({ id: CENTRE_LSD, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: PLATE_UNIT });
    d.diffs!.push({ element: CENTRE_LSD, left: FRONT_SHAFT, right: REAR_SHAFT, lockDrive, lockCoast, preloadNm });
  };
  switch (device.kind) {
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
      d.springs.push({ id: CENTRE_VISCOUS, a: CENTRE_FRONT, b: CENTRE_REAR, stiffness: 0, damping: device.nmPerRadS });
      break;
  }
  if (centre.lock) d.elements.push({ id: CENTRE_LOCK, kind: 'dog', a: CENTRE_FRONT, b: CENTRE_REAR });
  if (centre.clutchNm !== undefined) {
    if (!(centre.clutchNm > 0)) throw new Error('awd: a centre clutch needs a positive capacity');
    // Command 0–1 like the gearbox clutch's: at 1 it slips at clutchNm (setCentreClutch).
    d.elements.push({ id: CENTRE_CLUTCH, kind: 'friction', a: CENTRE_FRONT, b: CENTRE_REAR, friction: { ...PLATE_UNIT, clampN: centre.clutchNm } });
  }
  return d;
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

  const clutch = dryClutch(peakTorque(map).nm, awd.clutch.outerMm, awd.clutch.innerMm);
  if (awd.clutch.clampN !== null) clutch.clampN = awd.clutch.clampN;
  const launch: LaunchParts = { engineInertia: map.inertia, damper: DISC_DAMPER, clutch };
  const centre: CentreDef = { ...awd.centre, ...o.centre };
  // Centre gears turn both outputs together: unequal final drives would wind the locked centre up, and overallRatio
  // takes them as one. Only a coupling, which slips by design, may join two (the GR Yaris's).
  if (centre.device.kind !== 'coupling' && Math.abs(awd.front.finalDrive.ratio / awd.rear.finalDrive.ratio - 1) > 1e-3) {
    throw new Error(`${car.id}: front and rear final drives ${awd.front.finalDrive.ratio} and ${awd.rear.finalDrive.ratio} differ behind centre gears`);
  }
  const front = axleParts(awd.front, o.frontDifferential, awd.wheelInertia, [FL, FR]);
  const rear = axleParts(awd.rear, o.rearDifferential, awd.wheelInertia, [RL, RR]);
  checkTwinClutches(car.id, centre.device, front.vectoring, rear.vectoring);
  const draft = mergeDrafts(
    launchDraft(box.spec.input, launch),
    gearboxDraft(box),
    gearLossDraft(box),
    centreDraft(box.spec.output, dir, centre, awd.transfer),
    axleDraft(CENTRE_FRONT, front, FRONT),
    axleDraft(CENTRE_REAR, rear, REAR),
  );
  const r = tyreRadiiM(car);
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

/** The overall ratio from the crank to the wheels in a gear and range, front and rear alike: gear · range · final drive. */
export function overallRatio(ad: AwdDrive, gear: string, range: Range = 'high'): number {
  const g = ad.gears.find((x) => x.name === gear);
  if (!g) throw new Error(`${ad.car.id}: no forward gear ${gear}`);
  const t = ad.awd.transfer;
  if (!t && range === 'low') throw new Error(`${ad.car.id}: no low range`);
  return g.ratio * (t ? t[range] : 1) * ad.awd.rear.finalDrive.ratio;
}

/** The car on the longitudinal chassis, standing still, in the high range. */
export function awdVehicle(ad: AwdDrive, chassis = new LongitudinalChassis(longitudinalSpec(ad.car))): VehicleStep {
  const tyre = longitudinalOf(ad.tyre);
  const veh = new VehicleStep({ core: ad.core, chassis, tyres: [tyre, tyre, tyre, tyre], wheelInertia: ad.wheelInertia, propshaft: ad.core.springs.ids.indexOf(REAR_SHAFT) });
  setRange(veh.solver, 'high');
  return veh;
}
