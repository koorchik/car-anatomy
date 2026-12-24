// A CVT car as a drivetrain the solver steps and a load the engine drives (stage K14): the crank and the torque
// converter with its lock-up clutch, the CVT (forward clutch, variator, reduction pair), the front axle and, on an
// all-wheel-drive car, the rear axle behind a propshaft, the wheels and the tyre of the car's record, and the
// control's plain data (control/cvt.ts). Main thread, scripts and tests: it derives (topology.ts); the worklet would
// get the flat core inside CvtLoadSpec. buildCvtDrive in src/data/car-drive.ts finds the records by the car's id.
//
// Each CVT car has its own file in src/data/cvt-cars/, keyed by the shared car id. It is not a DriveCar
// (drive-car.ts), whose dynamics start from a dry clutch.
//
// All-wheel drive: the Forester's transfer clutch (Subaru's Active AWD, an electronically managed multi-plate clutch)
// is taken as locked, the rear propshaft turning with the front drive shaft [model choice until the centre devices of
// stage K16a: in a straight line on a dry road the two axles turn at one speed anyway].

import type { EngineSpec } from '../engine/spec.ts';
import { brakeTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import { drivenTyreRadiusM, tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { longitudinalSpec } from '../vehicle/longitudinal.ts';
import { tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { CRANK_SLOT } from '../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import type { CvtLoadSpec } from '../vehicle/cvt-load.ts';
import { brakeTorques } from './car-load.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { CVT_STEPS, type CvtSpec } from './control/cvt.ts';
import { converterDamper, kForStall, lockupClutch, TURBINE_INERTIA } from './converter.ts';
import { anchorCrank, buildCore, converterLaunchDraft, DAMPER, elementIndex, gearboxDraft, LOCKUP, memberIndex, mergeDrafts, PUMP, TURBINE, type CoreDraft, type DrivetrainCore } from './core.ts';
import type { FinalDriveDesc, PropshaftDef } from './drive-car.ts';
import { axleDraft, FINAL_DRIVE_EFFICIENCY, PROPSHAFT, PROPSHAFT_FITTINGS, seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion, type AxleParts } from './final-drive.ts';
import { FORWARD, PRIMARY, SECONDARY, reductionRatio, type CvtDesc } from './layouts/cvt.ts';
import { stableStep } from './modes.ts';
import { operatingLine } from './power-split-car.ts';
import type { DamperDef, DifferentialDef, VariatorDef } from './spec.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import { ratioLimits } from './variator.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxRecordId } from '../data/ids.ts';
import { CrankNm, CrankRadPerS, CrankRpm, KilogramSquareMetres, type KmPerH, type Metres, MetresPerS, type Millimetres, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';


/** What the drivetrain needs to know about a CVT car on top of its shared record. */
export interface CvtCar {
  /** Shared car id. */
  car: BodyCarId;
  /** Gearbox record of the CVT. */
  gearbox: GearboxRecordId;
  /** Front drive shaft to the front wheels (and, on all-wheel drive, the rear pinion to the rear wheels), as published. */
  finalDrive: FinalDriveDesc;
  differential: DifferentialDef;
  /** The rear axle of an all-wheel-drive car: its differential and the propshaft to it (length from the transfer to the pinion, m). */
  rear: { differential: DifferentialDef; propshaft: PropshaftDef; propshaftLengthM: Metres } | null;
  /** Converter stall speed of the car's engine, rpm: sizes K_stall (kForStall). */
  stallRpm: CrankRpm;
  /** The control locks the converter from this road speed up, km/h. */
  lockupKmh: KmPerH;
  /** One driven halfshaft as a solid steel shaft between its joints, mm and m. */
  halfshaft: { diameterMm: Millimetres; lengthM: Metres };
  /** One wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: KilogramSquareMetres;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary: readonly Source[];
  /** Field paths not confirmed against a source. */
  unverified: readonly string[];
}

/** The records a CVT car is built from, found by the car's id in src/data/car-drive.ts. */
export interface CvtRecords {
  car: CarRecord;
  cvt: CvtCar;
  gearbox: GearboxRecord;
  map: EngineTorqueMap;
  engine: EngineSpec;
}

export interface CvtDrive extends CvtRecords {
  box: Gearbox;
  desc: CvtDesc;
  variator: VariatorDef;
  kStall: number;
  damper: DamperDef;
  /** The drivetrain with the crank as a member and the halfshafts anchored to the wheels. */
  draft: CoreDraft;
  wheelInertia: Float64Array;
  radius: Float64Array;
  tyre: Tyre;
}

/** The member the front axle hangs on: the front drive shaft as its pinion sees it (see cvtDriveOf). */
export const FRONT_SHAFT = 'front-shaft';
/** Prefix of the rear axle's members, springs and elements. */
export const REAR = 'rear-';
export const VARIATOR_ELEMENT = 'variator';

/**
 * The same draft with its own ids prefixed, so a second copy of a part (the rear axle) can sit beside the first. Ids
 * the draft does not own (the member it hangs on) keep their names.
 */
export function prefixDraft(d: CoreDraft, prefix: string): CoreDraft {
  const own = new Set([...d.members.map((m) => m.id)]);
  const m = (id: string) => (own.has(id) ? prefix + id : id);
  const mn = (id: string | null) => (id === null ? null : m(id));
  return {
    members: d.members.map((x) => ({ ...x, id: prefix + x.id })),
    links: d.links.map((l) => l.map(([id, v]): [string, number] => [m(id), v])),
    springs: d.springs.map((s) => ({ ...s, id: prefix + s.id, a: m(s.a), b: mn(s.b) })),
    elements: d.elements.map((e) => ({ ...e, id: prefix + e.id, a: m(e.a), b: mn(e.b) }) as typeof e),
    prefer: d.prefer.map(m),
    drag: d.drag ? { ...d.drag, member: m(d.drag.member) } : null,
    meshes: d.meshes.map((x) => ({ ...x, a: m(x.a), b: m(x.b) })),
    diffs: (d.diffs ?? []).map((x) => ({ ...x, element: prefix + x.element, left: prefix + x.left, right: prefix + x.right })),
    losses: (d.losses ?? []).map((x) => ({ ...x, member: m(x.member), source: x.source.map(([id, g]): [string, number] => [prefix + id, g]), states: x.states?.map((s) => ({ ...s, elements: s.elements.map((e) => prefix + e) })) })),
    converter: d.converter ?? null,
  };
}

/**
 * The variator as one more draft: its element between the pulleys, and its loss on the primary in D, the share 1 − η
 * of what the damper passes on plus the converter's multiplication (the turbine's torque is what the belt carries).
 */
export function variatorDraft(spec: { variator?: VariatorDef }, efficiency: number): CoreDraft {
  const v = spec.variator;
  if (!v) throw new Error('cvt: the spec has no variator');
  return {
    members: [], links: [], springs: [], prefer: [], drag: null, meshes: [], diffs: [],
    elements: [{ id: VARIATOR_ELEMENT, kind: 'variator', a: v.primary, b: v.secondary }],
    losses: [{ member: v.primary, source: [[DAMPER, 1]], share: 0, states: [{ elements: [FORWARD, VARIATOR_ELEMENT], share: 1 - efficiency }], converter: 1 }],
  };
}

/** A CVT car ready to drive from its records. @source gearboxes/cvt-control */
export function cvtDriveOf(records: CvtRecords): CvtDrive {
  const { car, cvt, gearbox, map } = records;
  if (gearbox.layout.kind !== 'cvt') throw new Error(`${gearbox.id}: not a CVT`);
  if (car.drive === 'rwd') throw new Error(`${car.id}: a CVT car here drives its front wheels, or all four`);
  if ((car.drive === 'awd') !== (cvt.rear !== null)) throw new Error(`${car.id}: the rear axle goes with all-wheel drive`);
  const desc = gearbox.layout.desc;
  const box = buildGearbox(gearboxSpec(gearbox));
  const variator = box.spec.variator!;
  const peakNm = Math.max(...Array.from({ length: 61 }, (_, k) => brakeTorque(map, CrankRpm(map.idleRpm + ((map.limitRpm - map.idleRpm) * k) / 60), 1)));
  const kStall = kForStall((rpm) => brakeTorque(map, rpm, 1), cvt.stallRpm);
  const damper = converterDamper(map.inertia);
  const launch = converterLaunchDraft(box.spec.input, { engineInertia: map.inertia, damper, turbineInertia: TURBINE_INERTIA, kStall, lockup: lockupClutch(CrankNm(peakNm)) });
  const r = tyreRadiiM(car);
  const k = shaftTorsion(cvt.halfshaft.diameterMm, cvt.halfshaft.lengthM);
  const efficiency = FINAL_DRIVE_EFFICIENCY[cvt.finalDrive.kind];
  // The front drive shaft turns against the secondary pulley (one external mesh); its bevel pinion is mounted so that
  // the crown wheel turns forward, the sign flip a bevel pair may take (topology.ts): the axle hangs on a member that
  // turns the other way round with the shaft.
  const front: CoreDraft = {
    members: [{ id: FRONT_SHAFT, inertia: KilogramSquareMetres(0) }], links: [[[FRONT_SHAFT, 1], [box.spec.output, 1]]], springs: [], elements: [], prefer: [], drag: null, meshes: [],
  };
  const frontAxle: AxleParts = { ratio: cvt.finalDrive.ratio, efficiency, differential: cvt.differential, propshaft: null, halfshaftStiffness: k, wheelInertia: cvt.wheelInertia, slots: [FL, FR] };
  const parts = [launch, gearboxDraft(box), variatorDraft(box.spec, desc.variatorEfficiency), front, axleDraft(FRONT_SHAFT, frontAxle)];
  if (cvt.rear) {
    const p = cvt.rear.propshaft;
    const tube = tubeTorsion(p.tubeOuterMm, p.tubeWallMm, cvt.rear.propshaftLengthM);
    const stiffness = p.couplingNmPerRad ? seriesStiffness(tube, p.couplingNmPerRad) : tube;
    const inertia = tubeInertia(p.tubeOuterMm, p.tubeWallMm, cvt.rear.propshaftLengthM) + 2 * PROPSHAFT_FITTINGS;
    parts.push(prefixDraft(axleDraft(FRONT_SHAFT, { ...frontAxle, differential: cvt.rear.differential, propshaft: { stiffness, inertia: KilogramSquareMetres(inertia) }, slots: [RL, RR] }), REAR));
  }
  return {
    ...records, box, desc, variator, kStall, damper,
    draft: mergeDrafts(...parts),
    wheelInertia: Float64Array.of(cvt.wheelInertia, cvt.wheelInertia, cvt.wheelInertia, cvt.wheelInertia),
    radius: Float64Array.of(r.front, r.front, r.rear, r.rear),
    tyre: tyreFor(car),
  };
}

/** Engine speed of the map's peak power, rad/s. @source gearboxes/numerics */
export function peakPowerOmega(map: EngineTorqueMap): CrankRadPerS {
  let best = 0;
  let at = map.idleRpm;
  for (let rpm = map.idleRpm; rpm <= map.limitRpm; rpm = CrankRpm(rpm + 25)) {
    const p = brakeTorque(map, rpm, 1) * rpm;
    if (p > best) {
      best = p;
      at = rpm;
    }
  }
  return CrankRadPerS(at / RPM_PER_RAD_S);
}

/** The control's plain data for this car on this core. @source gearboxes/cvt-control */
export function cvtSpec(cd: CvtDrive, core: DrivetrainCore): CvtSpec {
  const { map, variator, desc } = cd;
  const limits = ratioLimits(variator);
  const reduction = reductionRatio(desc);
  const minOmega = map.idleRpm / RPM_PER_RAD_S;
  const powerOmega = peakPowerOmega(map);
  const line = operatingLine(map, CrankRadPerS(minOmega * 1.3), powerOmega);
  const low = limits.low * reduction;
  const high = limits.high * reduction;
  // The steps mode: CVT_STEPS overall ratios spread evenly in ln i over the whole range [ours: Subaru publishes no
  // stepped ratios for this car].
  const steps = Array.from({ length: CVT_STEPS }, (_, k) => low * (high / low) ** (k / (CVT_STEPS - 1)));
  return {
    kind: 'cvt',
    variator: elementIndex(core, VARIATOR_ELEMENT),
    forward: elementIndex(core, FORWARD),
    lockup: elementIndex(core, LOCKUP),
    pump: memberIndex(core, PUMP),
    turbine: memberIndex(core, TURBINE),
    primary: memberIndex(core, PRIMARY),
    secondary: memberIndex(core, SECONDARY),
    damper: core.springs.ids.indexOf(DAMPER),
    reduction,
    ratioLow: limits.low,
    ratioHigh: limits.high,
    maxRate: variator.maxRate,
    capacity: { mu: variator.mu, safety: variator.safety, sheaveHalfAngle: variator.sheaveHalfAngle },
    stepRatios: steps,
    idleOmega: CrankRadPerS(minOmega),
    powerOmega,
    limitOmega: CrankRadPerS(map.limitRpm / RPM_PER_RAD_S),
    map,
    fullLoadNm: Array.from({ length: 25 }, (_, k) => brakeTorque(map, CrankRpm(map.idleRpm + ((map.limitRpm - map.idleRpm) * k) / 24), 1)),
    ...line,
    powerW: line.lineW[line.lineW.length - 1]!,
    lockupSpeed: MetresPerS(cd.cvt.lockupKmh / 3.6),
    radius: drivenTyreRadiusM(cd.car),
    finalDrive: cd.cvt.finalDrive.ratio,
    brakeNm: brakeTorques(cd),
  };
}

/** The car standing in D with the brake on and the engine off, as plain data for CvtLoad on either thread. */
export function cvtLoadSpec(cd: CvtDrive): CvtLoadSpec {
  const core = buildCore(anchorCrank(cd.draft, CRANK_SLOT));
  return {
    kind: 'cvt',
    drivetrain: core,
    chassis: { kind: 'longitudinal', core: longitudinalSpec(cd.car) },
    tyres: [cd.tyre, cd.tyre, cd.tyre, cd.tyre],
    wheelInertia: Array.from(cd.wheelInertia) as KilogramSquareMetres[],
    propshaft: core.springs.ids.indexOf(REAR + PROPSHAFT),
    control: cvtSpec(cd, core),
    maxStepS: Seconds(Math.min(0.001, stableStep(core))),
  };
}
