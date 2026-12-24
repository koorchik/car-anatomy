// A catalogue car as a drivetrain the solver steps and a vehicle the tests and tables drive: the engine's torque map
// and inertia, the clutch and damper, the gearbox, the axle from its DriveCar record, the wheels and the tyre from
// its CarRecord. Main thread, scripts and tests only: it derives (topology.ts), and the worklet gets the flat core.
// It takes the records themselves: buildCarDrive in src/data/car-drive.ts finds them by the car's id, so this core
// file imports no text data (tests/worklet-imports.test.ts).

import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import type { Kilograms, KilogramSquareMetres, Metres, WheelRadPerS } from '../shared/units.ts';
import { drivingMassKg, tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { LongitudinalChassis, longitudinalSpec } from '../vehicle/longitudinal.ts';
import { longitudinalOf, tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { DCT_SLEEVE_N, type DctControlSpec, type DctGear } from './control/dct.ts';
import { buildCore, CLUTCH, CRANK, DAMPER, DISC_HUB_MEMBER, elementIndex, engineLaunch, gearboxDraft, memberIndex, gearLossDraft, launchDraft, mergeDrafts, type CoreDraft, type DrivetrainCore, type LaunchParts } from './core.ts';
import type { DriveCar } from './drive-car.ts';
import { DISC_DAMPER, DMF_DAMPER, dryClutch, MANUAL_SPIN_LOSS } from './elements.ts';
import {
  axleDraft, axleRatio, FINAL_DRIVE_EFFICIENCY, HALFSHAFT_LEFT, hubParts, lashOf, HALFSHAFT_RIGHT, PROPSHAFT, PROPSHAFT_FITTINGS, seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion,
  type AxleParts,
} from './final-drive.ts';
import { type Matrix, nullSpace } from './linalg.ts';
import type { DamperDef, DifferentialDef, SpinLossDef } from './spec.ts';
import { buildGearbox, type Gearbox, type StateInfo } from './topology.ts';

export interface CarDriveOptions {
  /** Another differential than the car's (the open one of the ice demonstration). */
  differential?: DifferentialDef;
  /** False bolts the pinion to the gearbox output: what the propshaft adds to the shunt. */
  propshaft?: boolean;
  damper?: DamperDef;
  /**
   * The driveline's backlash, times the usual (final-drive.ts, lashOf; stage K18b). Default 0, none: the car on the
   * page and the shunt's lab ask for it, while the tables, the runs and the tests of the steady laws drive without.
   */
  lashScale?: number;
}

export interface CarGear {
  name: string;
  /** The shift element that selects it: its sleeve's synchroniser (a dual-clutch box's too). */
  element: string;
  /** The clutch it drives through: the one clutch (CLUTCH), or its side's of a dual-clutch box (K1, K2). */
  clutch: string;
  ratio: number;
  /** 1 − Σ(1 − η_m)·P_rolling/P_in of its power path. */
  efficiency: number;
}

export interface CarDrive {
  car: CarRecord;
  drive: DriveCar;
  gearbox: GearboxRecord;
  box: Gearbox;
  map: EngineTorqueMap;
  launch: LaunchParts;
  axle: AxleParts;
  spinLoss: SpinLossDef;
  /** The drivetrain with its halfshafts anchored to the wheel slots. */
  draft: CoreDraft;
  core: DrivetrainCore;
  /** Per wheel, FL, FR, RL, RR: inertia, kg·m², and rolling radius, m. */
  wheelInertia: Float64Array;
  radius: Float64Array;
  /** Wheel slots of the left and right driven wheels. */
  driven: [number, number];
  tyre: Tyre;
  /** Forward gears, first first. */
  gears: CarGear[];
}

const pathLength = (points: readonly (readonly number[])[]): number =>
  points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0]! - points[i]![0]!, p[1]! - points[i]![1]!, p[2]! - points[i]![2]!), 0);

/** A box whose two clutches are its own (layouts/dct.ts): no clutch in the launch, each gear on its side's. */
export const isDualClutch = (box: Gearbox): boolean => box.spec.kind === 'dct';

/**
 * The elements a gear state closes, as the car takes them: its sleeve and the clutch it drives through. A dual-clutch
 * state closes its side's clutch and its sleeve (gearElements in layouts/dct.ts); any other box's gear is its sleeve
 * (or band, dog) behind the one CLUTCH of the launch.
 */
export function gearParts(box: Gearbox, s: Pick<StateInfo, 'closed'>): { element: string; clutch: string } {
  if (isDualClutch(box)) return { clutch: s.closed[0]!, element: s.closed[1]! };
  return { element: s.closed[0]!, clutch: CLUTCH };
}

/** The forward gears of a box as the car drives them, first first. */
export const carGears = (box: Gearbox): CarGear[] =>
  box.states
    .filter((s) => s.kind === 'gear' && s.ratio! > 0)
    .map((s) => ({ name: s.name, ...gearParts(box, s), ratio: s.ratio!, efficiency: s.efficiency ?? 1 }));

/**
 * A dual-clutch box's control data (control/dct.ts) on a core built from this car's draft (`cd.core`, or the car load's
 * with the crank anchored): its forward gears and reverse, each on its side's clutch and its sleeve, the basket, the
 * output and what turns with the basket while a clutch slips (the crank, the flywheel's secondary, the hub, the basket).
 * A box without its final drive (withoutFinalDrive, a drive that leaves ahead of it) turns its output against the crank,
 * so its forward ratios are negative here and reverse's positive, as in the lever's data (car-load.ts).
 */
export function dctControlSpecOf(cd: Pick<CarDrive, 'box' | 'gears' | 'map' | 'launch'>, core: DrivetrainCore): DctControlSpec {
  const box = cd.box;
  const dir = Math.sign(box.states.find((s) => s.name === '1')?.ratio ?? 1);
  const reverse = box.states.find((s) => s.kind === 'gear' && s.ratio !== null && dir * s.ratio < 0);
  if (!isDualClutch(box) || !reverse) throw new Error(`${box.spec.id}: not a dual-clutch box with a reverse`);
  const k1 = cd.gears[0]!.clutch;
  const gear = (g: { name: string; ratio: number; clutch: string; element: string }): DctGear => ({
    name: g.name, ratio: g.ratio, side: g.clutch === k1 ? 0 : 1, clutch: elementIndex(core, g.clutch), synchro: elementIndex(core, g.element),
  });
  const input = box.spec.input;
  return {
    kind: 'dct',
    gears: cd.gears.map((g) => gear({ ...g, ratio: dir * g.ratio })),
    reverse: gear({ name: reverse.name, ratio: reverse.ratio!, ...gearParts(box, reverse) }),
    basket: memberIndex(core, input),
    output: memberIndex(core, box.spec.output),
    engineInertia: (cd.map.inertia + cd.launch.damper.inertia + core.inertia[core.members.indexOf(DISC_HUB_MEMBER)]! + box.inertia[box.members.indexOf(input)]!) as KilogramSquareMetres,
    sleeveN: DCT_SLEEVE_N,
  };
}

/**
 * The elements that hold the box in forward gear `k` (an index into `cd.gears`): its clutch, if asked, and its sleeve.
 * A dual-clutch box runs with another gear's sleeve in on the free side (pre-selection: the next one up, or below top),
 * which holds the free input shaft; without it that shaft would turn on its own and the motion would not be one.
 */
export function gearHeld(cd: Pick<CarDrive, 'box' | 'gears'>, k: number, clutch = true): string[] {
  const g = cd.gears[k]!;
  const own = clutch ? [g.clutch, g.element] : [g.element];
  if (!isDualClutch(cd.box)) return own;
  const other = cd.gears[k + 1] ?? cd.gears[k - 1];
  return other ? [...own, other.element] : own;
}

/** The records a car's drive is built from, found by the car's id in src/data/car-drive.ts. */
export interface CarDriveRecords {
  car: CarRecord;
  drive: DriveCar;
  gearbox: GearboxRecord;
  /** The engine's torque map, catalogueTorqueMap of the car's engine. */
  map: EngineTorqueMap;
}

/** A car ready to drive from its records: throws when its DriveCar has no dynamics yet. */
export function carDriveOf(records: CarDriveRecords, o: CarDriveOptions = {}): CarDrive {
  const { car, drive, gearbox, map } = records;
  const carId = car.id;
  const dyn = drive.dynamics;
  if (!dyn) throw new Error(`${carId}: its DriveCar has no dynamics yet (stage K2b)`);
  if (car.drive === 'awd') throw new Error(`${carId}: four-wheel drive comes with stage K16a`);
  const box = buildGearbox(gearboxSpec(gearbox));
  // A dual-clutch box has its two clutches in its case and a dual-mass flywheel ahead of them (Porsche's PDK; the dct
  // page's lab, lab/dct-shift.ts): nothing slips between the flywheel and the basket.
  const dual = isDualClutch(box);
  if (dual !== (dyn.clutch === null)) throw new Error(`${carId}: a dual-clutch box and only it takes its clutches from the gearbox record`);
  let clutch: LaunchParts['clutch'] = null;
  if (dyn.clutch) {
    clutch = dryClutch(peakTorque(map).nm, dyn.clutch.outerMm, dyn.clutch.innerMm);
    if (dyn.clutch.clampN !== null) clutch.clampN = dyn.clutch.clampN;
  }
  const launch = engineLaunch(map.inertia, o.damper ?? (dual ? DMF_DAMPER : DISC_DAMPER), clutch);

  const prop = dyn.propshaft;
  const points = drive.driveline.propshaft?.points ?? [];
  let propshaft: AxleParts['propshaft'] = null;
  if (prop && o.propshaft !== false) {
    if (points.length < 2) throw new Error(`${carId}: a propshaft needs its points`);
    const length = pathLength(points);
    const tube = tubeTorsion(prop.tubeOuterMm, prop.tubeWallMm, length as Metres);
    propshaft = {
      stiffness: prop.couplingNmPerRad === null ? tube : seriesStiffness(tube, prop.couplingNmPerRad),
      inertia: (tubeInertia(prop.tubeOuterMm, prop.tubeWallMm, length as Metres) + 2 * PROPSHAFT_FITTINGS) as KilogramSquareMetres,
    };
  }
  const driven: [number, number] = car.drive === 'fwd' ? [FL, FR] : [RL, RR];
  // A transaxle's final drive is in its case (spec.finalDrive): its states' ratios are overall already and its mesh
  // loss is the gearbox's, so the axle starts at the side gears with ratio and efficiency 1.
  const inBox = !!box.spec.finalDrive || dual;
  if (inBox && prop) throw new Error(`${carId}: a transaxle drives its wheels without a propshaft`);
  const axle: AxleParts = {
    ratio: inBox ? (dyn.hubRatio ?? 1) : axleRatio({ finalDrive: drive.finalDrive, hubRatio: dyn.hubRatio }),
    ...hubParts(dyn),
    efficiency: inBox ? 1 : FINAL_DRIVE_EFFICIENCY[drive.finalDrive.kind],
    ...(inBox ? { inBox } : {}),
    differential: o.differential ?? drive.differential,
    // Another differential takes the whole device's place.
    ...(drive.vectoring && !o.differential ? { vectoring: drive.vectoring } : {}),
    propshaft,
    halfshaftStiffness: shaftTorsion(dyn.halfshaft.diameterMm, dyn.halfshaft.lengthM),
    wheelInertia: dyn.wheelInertia,
    slots: driven,
  };
  const lashScale = o.lashScale ?? 0;
  if (lashScale > 0) axle.lash = lashOf(axle.ratio, propshaft !== null, lashScale);
  const draft = mergeDrafts(launchDraft(box.spec.input, launch), gearboxDraft(box), gearLossDraft(box), axleDraft(box.spec.output, axle));
  const r = tyreRadiiM(car);
  const gears = carGears(box);
  return {
    car, drive, gearbox, box, map, launch, axle, spinLoss: box.spec.spinLoss ?? MANUAL_SPIN_LOSS, draft, core: buildCore(draft),
    wheelInertia: Float64Array.of(dyn.wheelInertia, dyn.wheelInertia, dyn.wheelInertia, dyn.wheelInertia),
    radius: Float64Array.of(r.front, r.front, r.rear, r.rear),
    driven, tyre: tyreFor(car), gears,
  };
}

/** The car on the longitudinal chassis of the gearbox pages, standing still. */
export function carVehicle(cd: CarDrive, chassis = new LongitudinalChassis(longitudinalSpec(cd.car))): VehicleStep {
  const tyre = longitudinalOf(cd.tyre);
  return new VehicleStep({
    core: cd.core, chassis, tyres: [tyre, tyre, tyre, tyre], wheelInertia: cd.wheelInertia, propshaft: cd.core.springs.ids.indexOf(PROPSHAFT),
  });
}

export const WHEEL_LEFT = 'wheel-left';
export const WHEEL_RIGHT = 'wheel-right';

/**
 * The drivetrain with rigid tyres for its natural frequencies and equivalent masses: the halfshafts end on two wheel
 * members that roll together on the body, the body's mass and the undriven wheels on them as m·r² (the left one;
 * the right is linked to it). Built from the same draft, so it is the same drivetrain.
 */
export function modalCore(cd: CarDrive): DrivetrainCore {
  const base = cd.draft;
  const [l, r] = cd.driven;
  const rd = cd.radius[l]!;
  const undriven = [FL, FR, RL, RR].filter((i) => i !== l && i !== r);
  const body = drivingMassKg(cd.car) + undriven.reduce((s, i) => s + cd.wheelInertia[i]! / cd.radius[i]! ** 2, 0);
  const wheelOf = (slot: number | undefined) => (slot === l ? WHEEL_LEFT : slot === r ? WHEEL_RIGHT : null);
  const draft: CoreDraft = {
    ...base,
    members: [...base.members, { id: WHEEL_LEFT, inertia: (cd.wheelInertia[l]! + body * rd * rd) as KilogramSquareMetres }, { id: WHEEL_RIGHT, inertia: cd.wheelInertia[r]! as KilogramSquareMetres }],
    links: [...base.links, [[WHEEL_LEFT, 1], [WHEEL_RIGHT, -1]]],
    springs: base.springs.map((s) => (s.anchor === undefined ? s : { id: s.id, a: s.a, b: wheelOf(s.anchor), stiffness: s.stiffness, damping: s.damping })),
  };
  return buildCore(draft);
}

/**
 * The base speeds of `cd.core` with the car rolling at wheel speed `wheel` (rad/s) and these elements locked, the springs
 * and the tyres taken as rigid: the motion modalCore leaves, read back by coordinate id. For a box whose members the
 * plain list of setRolling (runs.ts) does not name, a dual-clutch box's two input shafts and free loose gears.
 */
export function rollingSpeeds(cd: CarDrive, locked: string[], wheel: WheelRadPerS): Float64Array {
  const core = modalCore(cd);
  const { n, P } = core;
  const rows: Matrix = [
    ...locked.map((id) => {
      const e = core.elements.ids.indexOf(id);
      if (e < 0) throw new Error(`rollingSpeeds: no element ${id}`);
      return Array.from(core.elements.rows.subarray(e * n, (e + 1) * n));
    }),
    ...core.springs.ids.map((_, j) => Array.from(core.springs.rows.subarray(j * n, (j + 1) * n))),
  ];
  const N = nullSpace(rows, n).basis;
  if ((N[0]?.length ?? 0) !== 1) throw new Error(`rollingSpeeds: ${N[0]?.length ?? 0} motions left, not one`);
  const v = N.map((row) => row[0]!);
  const w = core.members.indexOf(WHEEL_LEFT);
  let ww = 0;
  for (let k = 0; k < n; k++) ww += P[w * n + k]! * v[k]!;
  const out = new Float64Array(cd.core.n);
  cd.core.coords.forEach((id, k) => {
    const j = core.coords.indexOf(id);
    if (j < 0) throw new Error(`rollingSpeeds: coordinate ${id} is not the modal core's`);
    out[k] = (v[j]! * wheel) / ww;
  });
  return out;
}

/**
 * Mass at the tyres of everything that moves as one with these elements locked and these members held, the springs
 * taken as rigid, kg: 2·(kinetic energy) at 1 m/s. The rigid motion must be the only one left.
 */
export function rigidMass(cd: { radius: ArrayLike<number>; driven: readonly number[] }, core: DrivetrainCore, locked: string[], held: string[] = []): Kilograms {
  const { n, P } = core;
  const rows: Matrix = [
    ...locked.map((id) => Array.from(core.elements.rows.subarray(core.elements.ids.indexOf(id) * n, (core.elements.ids.indexOf(id) + 1) * n))),
    ...core.springs.ids.map((_, j) => Array.from(core.springs.rows.subarray(j * n, (j + 1) * n))),
    ...held.map((id) => Array.from(P.subarray(core.members.indexOf(id) * n, (core.members.indexOf(id) + 1) * n))),
  ];
  for (const id of locked) if (!core.elements.ids.includes(id)) throw new Error(`rigidMass: no element ${id}`);
  const N = nullSpace(rows, n).basis;
  if ((N[0]?.length ?? 0) !== 1) throw new Error(`rigidMass: ${N[0]?.length ?? 0} motions left, not one`);
  const v = N.map((row) => row[0]!);
  const wheel = core.members.indexOf(WHEEL_LEFT);
  let ww = 0;
  for (let k = 0; k < n; k++) ww += P[wheel * n + k]! * v[k]!;
  let e = 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) e += v[a]! * core.mass[a * n + b]! * v[b]!;
  const speed = ww * cd.radius[cd.driven[0]!]!;
  return (e / (speed * speed)) as Kilograms;
}

export { CLUTCH, CRANK, DAMPER, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, PROPSHAFT };
