// The car a design drives (gearbox plan, the designer's car group): the catalogue engine's torque map, the base car's body with
// the design's mass, weight split, tyres and drag, the clutch and damper the design chose, and the inertias the
// quasi-static model needs. Built from the same parts and constants as car-model.ts, so a copy of a catalogue car is
// that car: the same road load, tyre, wheels, propshaft and final drive efficiency (drivetrain-vehicle 7 holds it).

import { CARS } from '../data/cars.ts';
import { driveCarById } from '../data/drive-cars.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { DISC_DAMPER, DISC_HUB, DISC_REFERENCE_MM, discInertia, DMF_DAMPER, DRY_ORGANIC, DRY_STRIBECK, MANUAL_SPIN_LOSS, meanRadius, staticCapacity, stiffDisc, WET_PACK } from '../drivetrain/elements.ts';
import { CASE_INERTIA, FINAL_DRIVE_EFFICIENCY, PINION_INERTIA, PROPSHAFT_FITTINGS, SIDE_INERTIA, tubeInertia } from '../drivetrain/final-drive.ts';
import type { DamperDef, DifferentialDef, FrictionDef, SpinLossDef } from '../drivetrain/spec.ts';
import type { EngineTorqueMap } from '../engine/torque-map.ts';
import { FrictionCoefficient, G, Kilograms, KilogramSquareMetres, Metres, Millimetres, NewtonMetres, Newtons, NewtonS2PerM2, NewtonSecondsPerMetre } from '../shared/units.ts';
import { cgHeightM, type CarRecord } from '../vehicle/car.ts';
import { AIR_DENSITY } from '../vehicle/constants.ts';
import { roadLoadCoeffs, type RoadLoadCoeffs } from '../vehicle/road-load.ts';
import { parseTyreSize, rollingRadiusM } from '../vehicle/tyre-size.ts';
import { refit } from '../tyres/refit.ts';
import type { AxleTyres } from '../vehicle/car-tyre.ts';
import { driveTyreAt, longitudinalPeakN, staticWheelLoadN, type Tyre } from '../vehicle/tyre.ts';
import { dctClutches } from './dct-layout.ts';
import { axleOutside, DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from './design.ts';
import { engineSource } from './engine-source.ts';

/**
 * One wheel with its tyre, hub and disc when the base car's record gives none, kg·m² [estimate: the 16-inch wheel of
 * the gearbox plan, as the E30's DriveCar takes it].
 * @source gearboxes/unknown-driveline
 */
export const WHEEL_INERTIA_ESTIMATE = 0.9;
/**
 * A propshaft for a layshaft box in a car whose record has none [estimate, the E30's]: a 70 × 1.6 mm steel tube over
 * half the wheelbase, with its fittings.
 * @source gearboxes/unknown-driveline
 */
const PROPSHAFT_ESTIMATE = { outerMm: 70, wallMm: 1.6, wheelbaseShare: 0.5 };
/** Ceramic (cerametallic) dry facing [estimate: above the organic's 0.25–0.37, research §6 gives no figure]. @source gearboxes/dry-friction */
const DRY_CERAMIC = { muStatic: FrictionCoefficient(0.4), muKinetic: FrictionCoefficient(0.36) } as const;
/** Friction faces of a wet multi-plate clutch [estimate: four plates]. @source gearboxes/wet-clutch */
const WET_FACES = 8;
/**
 * One lined plate of a wet pack, 1.6 mm of steel over the 228/152 mm ring, kg·m² [estimate]; four turn with the input.
 * @source gearboxes/wet-clutch
 */
const WET_PLATE_INERTIA = 0.0027;

export interface DesignVehicle {
  base: CarRecord;
  map: EngineTorqueMap;
  roadLoad: RoadLoadCoeffs;
  /** The driven tyre (designTyre). */
  tyre: Tyre;
  /** Rolling radius of the driven and of the other axle's tyres, m. */
  radius: number;
  otherRadius: number;
  /** One wheel, kg·m². */
  wheelInertia: number;
  massKg: number;
  frontShare: number;
  cgHeightM: number;
  wheelbaseM: number;
  /** The axle the box drives; of a car that drives both, the one always driven. */
  drive: GearboxDesign['drive'];
  /** Both axles pull (line.ts, stage V3a2); `freeShare`: the front share free centre gears hold, so the weaker axle limits both, or null where a lock or a coupling lets each pull what it can. Absent: one driven axle. */
  both?: { freeShare: number | null; link?: LinkGrip; /** Front and rear, where one axle stands on another size than it was made with. */ tyres?: AxleTyres };
  clutch: FrictionDef;
  damper: DamperDef;
  /** The clutch's part that turns with the input shaft while the clutch is open, kg·m² (clutchInputInertia). */
  discInertia: number;
  /** What the damper leaves on the crank's side of the clutch, kg·m²: a dual-mass flywheel's secondary, else nothing. */
  flywheelInertia: number;
  spinLoss: SpinLossDef;
  /** The final drive outside the box (a layshaft box's axle): ratio and loaded efficiency; 1 and 1 for a transaxle. */
  axleRatio: number;
  axleEfficiency: number;
  /** Inertia that turns with the wheels beyond the box, per unit wheel speed, kg·m²: axle parts and the propshaft. */
  axleInertia: number;
  /** The engine's firing events per crank revolution (two for a four-stroke four). */
  firingPerRev: number;
}

/**
 * The design's clutch as the core's friction element: the inner diameter two thirds of the outer, as on the E30's
 * 228/152. A dual-clutch box launches on K1, the odd clutch (dct-layout.ts); designClutches gives both.
 */
export function designClutch(d: GearboxDesign): FrictionDef {
  return designClutches(d)[0]!;
}

/** Every clutch the drive passes through in some gear: one, or a dual-clutch box's K1 and K2. */
export function designClutches(d: GearboxDesign): FrictionDef[] {
  if (d.type === 'dct') {
    const { odd, even } = dctClutches(d);
    return [odd, even].map((c) => ({ faces: c.faces, rIn: c.rIn, rOut: c.rOut, ...WET_PACK, stribeck: DRY_STRIBECK, clampN: c.clampN, actuator: 'hydraulic' }));
  }
  const wet = d.clutch === 'wet';
  const mu = wet ? WET_PACK : d.facing === 'ceramic' ? DRY_CERAMIC : DRY_ORGANIC;
  const faces = wet ? WET_FACES : d.clutch === 'twin-dry' ? 4 : 2;
  return [{ faces, rIn: Millimetres(d.clutchMm / 3), rOut: Millimetres(d.clutchMm / 2), ...mu, stribeck: DRY_STRIBECK, clampN: Newtons(d.clampN), actuator: wet ? 'hydraulic' : 'diaphragm' }];
}

/** The most two driven axles pull through what joins them, N, from what the tyres of each hold: `t` seconds after its clutch was asked to close, at `v` m/s. */
export type LinkGrip = (frontN: number, rearN: number, at: { t: number; v: number }) => number;
/** Long after the start: a clutch has closed. */
const SETTLED = { t: 60, v: 0 };

/**
 * The most the driven tyres pull at these axle loads, N: one axle's pair, or both pairs, where free centre gears hold
 * them to the weaker axle at their split, as the driver of awd-runs.ts is. A car that says what its link passes (`link`)
 * is bound by that.
 */
export function axleGripN(v: Pick<DesignVehicle, 'tyre' | 'drive' | 'both'>, frontN: number, rearN: number, at = SETTLED): number {
  const pair = (load: number, tyre = v.tyre): number => 2 * longitudinalPeakN(tyre.set, Newtons(load / 2));
  if (!v.both) return pair(v.drive === 'rwd' ? rearN : frontN);
  const front = pair(frontN, v.both.tyres?.[0]);
  const rear = pair(rearN, v.both.tyres?.[1]);
  if (v.both.link) return v.both.link(front, rear, at);
  const s = v.both.freeShare;
  return s === null ? front + rear : Math.min(front + rear, front / s, rear / (1 - s));
}

/**
 * What of the clutch turns with the gearbox input while it is open, kg·m²: a dry clutch's whole discs (elements.ts
 * discInertia), a wet pack's hub and lined plates. A dual-clutch box carries its packs' inner parts on its own shafts
 * (synchro.ts); only the basket's hub is left here, as in the core.
 */
export function clutchInputInertia(d: Pick<GearboxDesign, 'type' | 'clutch' | 'clutchMm'>): number {
  if (d.type === 'dct') return DISC_HUB;
  if (d.clutch === 'wet') return (DISC_HUB + (WET_FACES / 2) * WET_PLATE_INERTIA) * (d.clutchMm / DISC_REFERENCE_MM) ** 4;
  return discInertia(Millimetres(d.clutchMm), d.clutch === 'twin-dry' ? 2 : 1);
}

/**
 * The damper and the clutch the design's drive starts through, for the whole model on its own axle (drive-run.ts) and on a
 * driveline (line.ts). The core keeps the disc's facings on the damper's ring; the synchronisers feel them through the
 * hub, which gets the whole disc here, and the ring's share comes off the engine, so the car's inertia stays what it is
 * (elements.ts). A dual-clutch box has its clutches in its case.
 */
export const designLaunch = (d: Pick<GearboxDesign, 'type'>, v: Pick<DesignVehicle, 'map' | 'damper' | 'clutch' | 'discInertia' | 'flywheelInertia'>) =>
  d.type === 'dct' ? { damper: v.damper } : { damper: v.damper, clutch: v.clutch, engineInertia: KilogramSquareMetres(v.map.inertia + v.flywheelInertia - v.damper.inertia), discHub: KilogramSquareMetres(v.discInertia) };

/** Kinetic capacity of the clutch, N·m: what it passes while it slips at the launch. */
export const clutchKineticNm = (f: FrictionDef): number => f.muKinetic * f.clampN * meanRadius(f) * f.faces;

/** Static capacity of the design's clutch, N·m; of a dual-clutch box, the weaker of the two. */
export const clutchHoldNm = (d: GearboxDesign): number => Math.min(...designClutches(d).map(staticCapacity));

/** The clamp at which the design's clutch holds this torque, N. */
export const clampToHold = (d: GearboxDesign, nm: number): number => (d.clampN * nm) / clutchHoldNm(d);

/** The design's differential as the core takes it: the full run of the page drives with it (stage K10). */
export function designDifferential(d: GearboxDesign): DifferentialDef {
  switch (d.diff) {
    case 'plate':
      return { kind: 'plate', lockDrive: d.lockDrive, lockCoast: d.lockCoast, preloadNm: NewtonMetres(d.preloadNm) };
    case 'helical':
      return { kind: 'helical', tbr: d.tbr, preloadNm: NewtonMetres(d.preloadNm) };
    case 'open':
    case 'locked':
      return { kind: d.diff };
  }
}

/** A car's differential in the design's fields, as a copy of a catalogue box takes it: designDifferential the other way. */
export function designDiff(diff: DifferentialDef): Pick<GearboxDesign, 'diff' | 'lockDrive' | 'lockCoast' | 'preloadNm' | 'tbr'> {
  const D = DEFAULT_GEARBOX_DESIGN;
  const geared = diff.kind === 'torsen' || diff.kind === 'helical';
  return {
    diff: diff.kind === 'plate' || diff.kind === 'open' || diff.kind === 'locked' ? diff.kind : geared ? 'helical' : 'open',
    lockDrive: diff.kind === 'plate' ? (diff.lockDrive ?? D.lockDrive) : D.lockDrive,
    lockCoast: diff.kind === 'plate' ? (diff.lockCoast ?? D.lockCoast) : D.lockCoast,
    preloadNm: diff.kind === 'plate' || geared ? (diff.preloadNm ?? 0) : 0,
    tbr: geared ? (diff.tbr ?? D.tbr) : D.tbr,
  };
}

export function designDamper(d: GearboxDesign, map: EngineTorqueMap): DamperDef {
  return d.damper === 'dmf' ? DMF_DAMPER : d.damper === 'stiff' ? stiffDisc(map.inertia) : DISC_DAMPER;
}

/**
 * An engine that is not the catalogue's `d.engine`: the car builder's engine from the engine designer (stage C4). `key`
 * names it for the cache; the map and the firing events replace what d.engine would give.
 */
export interface DesignEngine {
  key: string;
  map: EngineTorqueMap;
  firingPerRev: number;
}

/**
 * The base car's tyre in the design's type, as tyreFor() fits it, in the size the car was made with. The weight of the
 * design is not in the fit, so a heavier car presses the same tyre harder and gets less of it per newton.
 */
export const factoryTyre = (d: Pick<GearboxDesign, 'car' | 'tyre'>): Tyre => driveTyreAt(d.tyre, staticWheelLoadN(CARS[d.car]));

/** The driven tyre of a design: the base car's in the size the design puts on (src/tyres/refit.ts). A copy of the base
 *  car rides on tyreFor()'s own tyre. */
export function designTyre(d: GearboxDesign): Tyre {
  const base = CARS[d.car];
  const made = d.drive === 'fwd' ? base.tyre.size : (base.tyre.sizeRear ?? base.tyre.size);
  return refit(factoryTyre(d), { size: parseTyreSize(d.tyreSize), made: parseTyreSize(made) });
}

const vehicles = new Map<string, DesignVehicle>();

/** @source gearboxes/numerics */
export function designVehicle(d: GearboxDesign, engineOf?: DesignEngine): DesignVehicle {
  const key = JSON.stringify([d.type, d.car, engineOf ? `own:${engineOf.key}` : d.engine, d.massKg, d.drive, d.frontShare, d.tyreSize, d.tyre, d.cdA, d.crr, d.clutch, d.clutchMm, d.clampN, d.facing, d.damper, d.finalDrive]);
  let v = vehicles.get(key);
  if (v) return v;
  const base = CARS[d.car];
  const source = engineOf ? null : engineSource(d.engine);
  if (!engineOf && !source) throw new Error(`designer: no engine ${d.engine}`);
  const spec = source ? source.spec : null;
  const map = engineOf ? engineOf.map : source!.map;
  const own = roadLoadCoeffs(base);
  const m = d.massKg;
  const c = 0.5 * AIR_DENSITY * d.cdA;
  // The rolling part from C_rr; the speed-linear part per kg as the base car has it; drag from C_dA.
  const roadLoad: RoadLoadCoeffs = { a: Newtons(d.crr * m * G), b: NewtonSecondsPerMetre((own.b / own.massKg) * m), c: NewtonS2PerM2(c), aeroC: NewtonS2PerM2((c * own.aeroC) / own.c), massKg: Kilograms(m) };
  const drive = driveCarById(d.car);
  const other = d.drive === 'rwd' ? base.tyre.size : (base.tyre.sizeRear ?? base.tyre.size);
  let propshaft = 0;
  if (axleOutside(d.type)) {
    const prop = drive?.dynamics?.propshaft;
    const points = drive?.driveline.propshaft?.points;
    if (prop && points && points.length > 1) {
      const length = points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1], p[2] - points[i]![2]), 0);
      propshaft = tubeInertia(prop.tubeOuterMm, prop.tubeWallMm, Metres(length)) + 2 * PROPSHAFT_FITTINGS;
    } else {
      const e = PROPSHAFT_ESTIMATE;
      propshaft = tubeInertia(Millimetres(e.outerMm), Millimetres(e.wallMm), Metres(e.wheelbaseShare * base.body.wheelbaseM)) + 2 * PROPSHAFT_FITTINGS;
    }
  }
  // A layshaft or dog box drives a separate rear axle; a transaxle's or a dual-clutch box's final drive is in the case.
  const layshaft = axleOutside(d.type);
  const engine = engineOf ? null : buildEngine(spec!);
  const axleRatio = layshaft ? d.finalDrive : 1;
  const damper = designDamper(d, map);
  v = {
    base,
    map,
    roadLoad,
    tyre: designTyre(d),
    radius: rollingRadiusM(parseTyreSize(d.tyreSize)),
    otherRadius: rollingRadiusM(parseTyreSize(other)),
    wheelInertia: drive?.dynamics?.wheelInertia ?? WHEEL_INERTIA_ESTIMATE,
    massKg: m,
    frontShare: d.frontShare,
    cgHeightM: cgHeightM(base),
    wheelbaseM: base.body.wheelbaseM,
    drive: d.drive,
    clutch: designClutch(d),
    damper,
    discInertia: clutchInputInertia(d),
    // A disc damper's ring is the disc's facings, already in discInertia; a dual-clutch box keeps the core's layout.
    flywheelInertia: damper.kind === 'dmf' || d.type === 'dct' ? damper.inertia : 0,
    spinLoss: MANUAL_SPIN_LOSS,
    axleRatio,
    // A layshaft box drives a rear axle with a hypoid pair (car-model.ts takes the DriveCar's kind; the E30's is hypoid).
    axleEfficiency: layshaft ? FINAL_DRIVE_EFFICIENCY.hypoid : 1,
    // The pinion with its half of the propshaft and the propshaft's front half turn with the box's output; the case and
    // the side gears with the wheels (final-drive.ts). A transaxle's case is a member of the box.
    axleInertia: layshaft ? (PINION_INERTIA + propshaft) * axleRatio ** 2 + CASE_INERTIA + 2 * SIDE_INERTIA : 2 * SIDE_INERTIA,
    firingPerRev: engine ? (engine.cylinders.length * 360) / engine.cycle : engineOf!.firingPerRev,
  };
  if (vehicles.size > 32) vehicles.clear();
  vehicles.set(key, v);
  return v;
}
