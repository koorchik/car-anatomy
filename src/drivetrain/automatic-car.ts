// A car with a planetary automatic as a drivetrain the solver steps and a load the engine drives (stage K12b): the
// crank and the converter with its lock-up clutch (converter.ts), the gearbox with its wet packs and mesh losses
// (automatic.ts), the propshaft, the axle with the differential and the halfshafts, the wheels and the tyre from the
// car's record, and the shift control's plain data (control/automatic.ts). Main thread, scripts and tests: it derives
// (topology.ts); the worklet gets the flat core inside AutomaticLoadSpec. It takes the records themselves;
// buildAutomaticDrive in src/data/car-drive.ts finds them by the car's id.
//
// A converter car has no clutch, so it is not a DriveCar (drive-car.ts), whose dynamics start from one: its record,
// AutomaticCar, has the same final drive, differential and driveline and the rest of the dynamics.

import { fullLoadNm, peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import { drivenTyreRadiusM, drivingMassKg, tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { roadLoadCoeffs, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import { longitudinalSpec } from '../vehicle/longitudinal.ts';
import { tyreFor, type Tyre } from '../vehicle/tyre.ts';
import type { AutomaticLoadSpec } from '../vehicle/automatic-load.ts';
import { CRANK_SLOT } from '../vehicle/vehicle-load.ts';
import { RL, RR } from '../vehicle/wheel-bus.ts';
import { elementTorquesByState, withPlanetaryFriction } from './automatic.ts';
import { brakeTorques } from './car-load.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { shiftMap, type AutomaticGear, type AutomaticSpec, type ShiftMap } from './control/automatic.ts';
import { converterDamper, lockupClutch, PUMP_INERTIA, TURBINE_INERTIA } from './converter.ts';
import {
  anchorCrank, buildCore, converterLaunchDraft, elementIndex, gearboxDraft, gearLossDraft, LOCKUP, memberIndex, mergeDrafts, PUMP, TURBINE,
  type ConverterParts, type CoreDraft, type DrivetrainCore,
} from './core.ts';
import type { DrivelineDynamics, DrivelineGeometry, FinalDriveDesc } from './drive-car.ts';
import { axleDraft, FINAL_DRIVE_EFFICIENCY, PROPSHAFT, PROPSHAFT_FITTINGS, seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion, type AxleParts } from './final-drive.ts';
import { nullSpace, type Matrix } from './linalg.ts';
import { stableStep } from './modes.ts';
import type { DifferentialDef } from './spec.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxRecordId } from '../data/ids.ts';
import { CrankRpm, type Kilograms, KilogramSquareMetres, Metres, type MetresPerS, NewtonMetres, Seconds, type WheelNm } from '../shared/units.ts';


/** What the drivetrain needs to know about a car with an automatic, on top of its shared record. */
export interface AutomaticCar {
  /** Shared car id. */
  car: BodyCarId;
  /** Gearbox record of the automatic. */
  gearbox: GearboxRecordId;
  finalDrive: FinalDriveDesc;
  differential: DifferentialDef;
  driveline: DrivelineGeometry;
  /** The driveline's dynamics without a clutch: the converter comes from the gearbox record. */
  dynamics: Omit<DrivelineDynamics, 'clutch'>;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary: readonly Source[];
  /** Field paths not confirmed against a source. */
  unverified: readonly string[];
}

/** The records an automatic car is built from, found by the car's id in src/data/car-drive.ts. */
export interface AutomaticRecords {
  car: CarRecord;
  auto: AutomaticCar;
  gearbox: GearboxRecord;
  /** The engine's torque map, catalogueTorqueMap of the car's engine. */
  map: EngineTorqueMap;
}

export interface AutomaticDrive extends AutomaticRecords {
  box: Gearbox;
  launch: ConverterParts;
  axle: AxleParts;
  /** The drivetrain with the crank as a member and the halfshafts anchored to the wheels. */
  draft: CoreDraft;
  /** Per wheel, FL, FR, RL, RR: inertia, kg·m², and rolling radius, m. */
  wheelInertia: Float64Array;
  radius: Float64Array;
  driven: [number, number];
  tyre: Tyre;
  /** Forward gears, first first, with the efficiency of their power path; and reverse. */
  gears: Array<{ name: string; ratio: number; closed: string[]; efficiency: number }>;
  reverse: { name: string; ratio: number; closed: string[] };
  map: EngineTorqueMap;
  shiftMap: ShiftMap;
}

const pathLength = (points: readonly (readonly number[])[]): number =>
  points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0]! - points[i]![0]!, p[1]! - points[i]![1]!, p[2]! - points[i]![2]!), 0);

/** An automatic car ready to drive from its records. */
export function automaticDriveOf(records: AutomaticRecords): AutomaticDrive {
  const { car, auto, gearbox, map } = records;
  if (car.drive !== 'rwd') throw new Error(`${car.id}: an automatic car here drives its rear wheels`);
  const raw = gearboxSpec(gearbox);
  if (raw.launch?.kind !== 'converter') throw new Error(`${car.id}: gearbox ${gearbox.id} has no torque converter`);
  const box = buildGearbox(withPlanetaryFriction(raw, gearbox.published.ratedTorqueNm ?? peakTorque(map).nm));
  const launch: ConverterParts = {
    engineInertia: map.inertia,
    damper: converterDamper(map.inertia),
    turbineInertia: TURBINE_INERTIA,
    kStall: raw.launch.kStall,
    lockup: lockupClutch(peakTorque(map).nm),
  };
  const dyn = auto.dynamics;
  let propshaft: AxleParts['propshaft'] = null;
  if (dyn.propshaft) {
    const points = auto.driveline.propshaft?.points ?? [];
    if (points.length < 2) throw new Error(`${car.id}: a propshaft needs its points`);
    const length = pathLength(points);
    const p = dyn.propshaft;
    const tube = tubeTorsion(p.tubeOuterMm, p.tubeWallMm, Metres(length));
    propshaft = {
      stiffness: p.couplingNmPerRad === null ? tube : seriesStiffness(tube, p.couplingNmPerRad),
      inertia: KilogramSquareMetres(tubeInertia(p.tubeOuterMm, p.tubeWallMm, Metres(length)) + 2 * PROPSHAFT_FITTINGS),
    };
  }
  const driven: [number, number] = [RL, RR];
  const axle: AxleParts = {
    ratio: auto.finalDrive.ratio,
    efficiency: FINAL_DRIVE_EFFICIENCY[auto.finalDrive.kind],
    differential: auto.differential,
    propshaft,
    halfshaftStiffness: shaftTorsion(dyn.halfshaft.diameterMm, dyn.halfshaft.lengthM),
    wheelInertia: dyn.wheelInertia,
    slots: driven,
  };
  const draft = mergeDrafts(converterLaunchDraft(box.spec.input, launch), gearboxDraft(box), gearLossDraft(box, true), axleDraft(box.spec.output, axle));
  const r = tyreRadiiM(car);
  const { gears, reverse } = boxGears(box);
  const radiusM = drivenTyreRadiusM(car);
  return {
    ...records, box, launch, axle, draft,
    wheelInertia: Float64Array.of(dyn.wheelInertia, dyn.wheelInertia, dyn.wheelInertia, dyn.wheelInertia),
    radius: Float64Array.of(r.front, r.front, r.rear, r.rear),
    driven, tyre: tyreFor(car), gears, reverse,
    shiftMap: shiftMap({
      ratios: gears.map((g) => g.ratio),
      efficiencies: gears.map((g) => g.efficiency * axle.efficiency),
      finalDrive: axle.ratio,
      radiusM,
      idleRpm: map.idleRpm,
      limitRpm: map.limitRpm,
      fullLoadNm: (rpm) => fullLoadNm(map, rpm),
    }),
  };
}

/**
 * The box's inertia in a shift's slipping state, kg·m²: these elements locked leave two motions, the input's and the
 * output's speed, and the box's kinetic energy in those two speeds is ½·[ω_in ω_out]·M·[ω_in ω_out]ᵀ. `input` is M's
 * input entry (the inertia at the input with the output held), `cross` its off-diagonal entry: the torque the output
 * must take per rad/s² of the input's acceleration while the output's speed holds. A box whose members between the
 * slipping element and the output turn the other way as the input slows has a negative `cross`: in an upshift's inertia
 * phase its output then gives less than i_new times the torque that reaches the box. The converter's turbine is not in it.
 */
export function slipInertia(box: Gearbox, locked: string[]): { input: KilogramSquareMetres; cross: KilogramSquareMetres } {
  const core = buildCore(gearboxDraft(box));
  const { n, P } = core;
  const row = (i: number): number[] => Array.from(P.subarray(i * n, (i + 1) * n));
  const rows: Matrix = locked.map((id) => Array.from(core.elements.rows.subarray(elementIndex(core, id) * n, (elementIndex(core, id) + 1) * n)));
  const N = nullSpace(rows, n).basis;
  if ((N[0]?.length ?? 0) !== 2) throw new Error(`slipInertia: ${N[0]?.length ?? 0} motions left, not two`);
  // The basis turned so that its two columns are the input's and the output's unit speeds.
  const pin = row(memberIndex(core, box.spec.input));
  const pout = row(memberIndex(core, box.spec.output));
  const at = (p: number[], j: number): number => p.reduce((s, x, k) => s + x * N[k]![j]!, 0);
  const a = at(pin, 0), b = at(pin, 1), c = at(pout, 0), d = at(pout, 1);
  const det = a * d - b * c;
  const v = N.map((r) => [(r[0]! * d - r[1]! * c) / det, (-r[0]! * b + r[1]! * a) / det]);
  const m = (i: number, j: number): number => {
    let e = 0;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) e += v[x]![i]! * core.mass[x * n + y]! * v[y]![j]!;
    return e;
  };
  return { input: KilogramSquareMetres(m(0, 0)), cross: KilogramSquareMetres(m(1, 0)) };
}

/** Inertia at the gearbox input with the output held and these elements locked, kg·m² (slipInertia's `input`). */
export function heldInputInertia(box: Gearbox, locked: string[]): KilogramSquareMetres {
  return slipInertia(box, locked).input;
}

/** What the shift control's data is made of: the car's, or the shift-quality lab's car as one inertia. */
export interface ControlParts {
  box: Gearbox;
  map: EngineTorqueMap;
  gears: AutomaticDrive['gears'];
  reverse: AutomaticDrive['reverse'];
  finalDrive: number;
  radiusM: Metres;
  shiftMap: ShiftMap;
  brakeNm: WheelNm[];
  driven: [number, number];
  vmaxCap: MetresPerS | null;
  /** The car's mass with its driver, kg. */
  massKg: Kilograms;
  /** Its road load on the level. */
  roadLoad: RoadLoadCoeffs;
}

/** The forward gears and the reverse of a derived planetary box, as AutomaticDrive lists them. */
export function boxGears(box: Gearbox): Pick<AutomaticDrive, 'gears' | 'reverse'> {
  const states = box.states.filter((s) => s.kind === 'gear' && s.ratio !== null);
  const rev = states.find((s) => s.ratio! < 0);
  if (!rev) throw new Error(`${box.spec.id}: no reverse gear`);
  return {
    gears: states.filter((s) => s.ratio! > 0).map((s) => ({ name: s.name, ratio: s.ratio!, closed: s.closed, efficiency: s.efficiency ?? 1 })),
    reverse: { name: rev.name, ratio: rev.ratio!, closed: rev.closed },
  };
}

/** The shift control's plain data for this car on this core. */
export function automaticSpec(ad: AutomaticDrive, core: DrivetrainCore): AutomaticSpec {
  return controlSpec(
    {
      box: ad.box, map: ad.map, gears: ad.gears, reverse: ad.reverse, finalDrive: ad.axle.ratio, radiusM: drivenTyreRadiusM(ad.car), shiftMap: ad.shiftMap,
      brakeNm: brakeTorques(ad), driven: ad.driven, vmaxCap: (ad.car.published.vmaxLimited ? ad.car.published.vmaxKmh / 3.6 : null) as MetresPerS | null, massKg: drivingMassKg(ad.car), roadLoad: roadLoadCoeffs(ad.car),
    },
    core,
  );
}

/** The shift control's plain data from its parts, with element and member indices of `core`. @source gearboxes/shift-map */
export function controlSpec(ad: ControlParts, core: DrivetrainCore): AutomaticSpec {
  const { box, map } = ad;
  const holds = elementTorquesByState(box.spec);
  const gearOf = (g: { name: string; ratio: number; closed: string[] }): AutomaticGear => ({
    name: g.name,
    ratio: g.ratio,
    elements: g.closed.map((id) => elementIndex(core, id)),
    hold: g.closed.map((id) => holds.get(g.name)?.get(id) ?? 0),
  });
  const all = [...ad.gears, ad.reverse];
  const pairInertia: number[] = [];
  const pairCross: number[] = [];
  for (const a of all) {
    for (const b of all) {
      const shared = a.closed.filter((id) => b.closed.includes(id));
      const single = a !== b && shared.length === a.closed.length - 1 && shared.length === b.closed.length - 1;
      const j = single ? slipInertia(box, shared) : null;
      pairInertia.push(j ? j.input + TURBINE_INERTIA : Number.NaN);
      pairCross.push(j ? j.cross / b.ratio : Number.NaN);
    }
  }
  return {
    kind: 'automatic',
    gears: ad.gears.map(gearOf),
    reverse: gearOf(ad.reverse),
    elements: box.spec.elements.filter((e) => e.kind === 'clutch' || e.kind === 'brake').map((e) => elementIndex(core, e.id)),
    lockup: elementIndex(core, LOCKUP),
    pump: memberIndex(core, PUMP),
    turbine: memberIndex(core, TURBINE),
    input: memberIndex(core, box.spec.input),
    output: memberIndex(core, box.spec.output),
    finalDrive: ad.finalDrive,
    radiusM: ad.radiusM,
    map: ad.shiftMap,
    torque: map,
    massKg: ad.massKg,
    roadLoad: ad.roadLoad,
    idleRpm: map.idleRpm,
    limitRpm: map.limitRpm,
    peakNm: NewtonMetres(Math.max(...Array.from({ length: 61 }, (_, i) => fullLoadNm(map, CrankRpm(map.idleRpm + ((map.limitRpm - map.idleRpm) * i) / 60))))),
    pairInertia: pairInertia as KilogramSquareMetres[],
    pairCross: pairCross as KilogramSquareMetres[],
    pumpInertia: KilogramSquareMetres(PUMP_INERTIA + map.inertia),
    brakeNm: ad.brakeNm,
    driven: ad.driven,
    vmaxCap: ad.vmaxCap,
  };
}

/** The car standing in N with the engine off, as plain data for AutomaticLoad on either thread. */
export function automaticLoadSpec(ad: AutomaticDrive): AutomaticLoadSpec {
  const core = buildCore(anchorCrank(ad.draft, CRANK_SLOT));
  return {
    kind: 'automatic',
    drivetrain: core,
    chassis: { kind: 'longitudinal', core: longitudinalSpec(ad.car) },
    tyres: [ad.tyre, ad.tyre, ad.tyre, ad.tyre],
    wheelInertia: Array.from(ad.wheelInertia) as KilogramSquareMetres[],
    propshaft: core.springs.ids.indexOf(PROPSHAFT),
    control: automaticSpec(ad, core),
    maxStepS: Seconds(Math.min(0.001, stableStep(core))),
  };
}

