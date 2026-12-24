// The axle behind the gearbox as one more draft of the core (gearbox plan, the final drive, differential and
// halfshafts): the propshaft as a spring with its rubber coupling in series, the final drive as a mesh with its
// loaded loss, the differential as a Willis row with equal side gears (ω_l + ω_r = 2·ω_case) and, for a plate or a
// helical (Torsen) limited-slip differential, a friction element between the side gears whose capacity follows the
// case torque; a viscous one is a damper between them, a locked one a link (stage K6a), an open one with a driver's lock a dog (stage V4b). A clutch for each wheel, on the
// open differential or in its place, comes from vectoring-axle.ts. In a transaxle the case is the
// gearbox's own output and the axle starts at the side gears. The
// drivetrain ends on the halfshaft springs: they are anchored to the wheels, which belong to the chassis
// (src/vehicle/wheel.ts). A hub reduction (a portal axle) is a mesh behind each side gear and a freewheeling hub a dog
// there (stage V1b); the halfshaft's spring then stands behind both and is counted at the wheel (hubDraft).
//
// Data in, numbers out; the estimates are named where they are defined (docs/gearbox-model.md, the axle section).

import { FrictionCoefficient, KilogramSquareMetres, Metres, Millimetres, NewtonMetres, NewtonMetreSecondsPerRad, NewtonMetresPerRad, Newtons, Pascals, Radians } from '../shared/units.ts';
import { type CoreDraft, type DraftElement } from './core.ts';
import { dampingFor, DRY_STRIBECK } from './elements.ts';
import type { DifferentialDef, FrictionDef } from './spec.ts';
import type { FinalDriveDesc } from './drive-car.ts';
import { addVectoring, type VectoringUnit } from './vectoring-axle.ts';

export const PROP_FRONT = 'prop-front';
export const PINION = 'pinion';
export const DIFF_CASE = 'diff-case';
export const SIDE_LEFT = 'side-left';
export const SIDE_RIGHT = 'side-right';
export const PROPSHAFT = 'propshaft';
export const HALFSHAFT_LEFT = 'halfshaft-left';
export const HALFSHAFT_RIGHT = 'halfshaft-right';
export const LSD = 'lsd';
/** A viscous differential's coupling: a damper between the side gears. */
export const VISCOUS = 'viscous';
/** The driver's lock of an open differential: a dog between the side gears, open until commanded (setDiffLock in awd.ts). */
export const DIFF_LOCK = 'diff-lock';
/** The wheel side of a hub reduction or a freewheeling hub, and the gear between the two when a hub has both. */
export const HUB_LEFT = 'hub-left';
export const HUB_RIGHT = 'hub-right';
export const HUB_GEAR_LEFT = 'hub-gear-left';
export const HUB_GEAR_RIGHT = 'hub-gear-right';
/** The dogs of the freewheeling hubs. */
export const HUB_LOCK_LEFT = 'hub-lock-left';
export const HUB_LOCK_RIGHT = 'hub-lock-right';
/**
 * What turns a cut-off axle's shaft and crown wheel down to a standstill (AxleParts.decoupler): a friction element to the case.
 * @source gearboxes/decoupled-drag
 */
export const DECOUPLED_DRAG = 'decoupled-drag';

/**
 * Torque bias ratio of a helical (Torsen-type) differential whose maker publishes none, as for the Civic Type R
 * [estimate: research §13 gives Torsen T-2 2–2.5:1 and community estimates of 2–4:1 for helical ones like the
 * Quaife ATB; 2.5 sits at the low end of both].
 * @source gearboxes/helical-bias
 */
export const HELICAL_TBR_ESTIMATE = 2.5;

/** Locking value S = (TBR − 1)/(TBR + 1) of a torque bias ratio: T_high − T_low = S·(T_high + T_low). @source gearboxes/limited-slip */
export const lockOfTbr = (tbr: number): number => (tbr - 1) / (tbr + 1);

/** Shear modulus and density of steel, Pa and kg/m³. @source gearboxes/steel */
export const STEEL_G = Pascals(80e9);
/** @source gearboxes/steel */
const STEEL_DENSITY = 7850;

export { FINAL_DRIVE_EFFICIENCY } from './mesh-efficiency.ts';

/**
 * Pinion with its flange; crown wheel with the case and a plate pack; side gear with the inner joint and half the shaft, kg·m² [estimates].
 * @source gearboxes/axle-inertias
 */
export const PINION_INERTIA = KilogramSquareMetres(0.002);
/** @source gearboxes/axle-inertias */
export const CASE_INERTIA = KilogramSquareMetres(0.03);
/** @source gearboxes/axle-inertias */
export const SIDE_INERTIA = KilogramSquareMetres(0.004);
/**
 * What turns with the wheel in a hub ahead of its bearing: the reduction's big gear or the freewheel's body, kg·m² [estimate, of the side gear's order].
 * @source gearboxes/axle-inertias
 */
export const HUB_INERTIA = KilogramSquareMetres(0.004);
/** Yokes, flanges and joints at each end of a propshaft, kg·m² [estimate]. @source gearboxes/axle-inertias */
export const PROPSHAFT_FITTINGS = KilogramSquareMetres(0.002);
/**
 * Drag of a cut-off axle's bearings, seals and oil at its pinion, N·m [estimate: a warm rear axle turned without load takes
 * a few N·m there]. While the axle is joined it is part of the coast-down road load (FINAL_DRIVE_EFFICIENCY), so the
 * coupling's control applies it only with the dog out; what a cut-off axle saves on the road is not taken off that load.
 * @source gearboxes/decoupled-drag
 */
export const DECOUPLED_DRAG_NM = NewtonMetres(2);
/** Material damping of the shafts as a damping ratio of the two masses each joins [gearbox plan: ζ ≈ 0.05]. @source gearboxes/shaft-damping */
export const SHAFT_ZETA = 0.05;

/**
 * Backlash of a passenger car's driveline in first gear, the whole gap 2α referred to the wheels, rad (Lagerberg and
 * Egardt, ECC 2003: 2α ≈ 0.06 rad; research §15.2). The model keeps it in every gear [estimate: the gearbox's own
 * share shrinks in the higher gears] and splits it (lashOf).
 * @source gearboxes/driveline-lash
 */
export const DRIVELINE_LASH_RAD = Radians(0.06);
/**
 * Share of that backlash in the propshaft, the rest in the halfshafts [estimate: the crown wheel's and the gearbox's
 * teeth sit ahead of the propshaft's far end, the side gears and the splines behind it].
 * @source gearboxes/driveline-lash
 */
export const PROPSHAFT_LASH_SHARE = 0.5;

/**
 * The backlash of an axle with or without a propshaft, rad of each spring's own twist, `scale` times the usual one: the
 * halfshafts take theirs at the wheels, the propshaft its share times the final drive's ratio.
 * @source gearboxes/driveline-lash
 */
export function lashOf(ratio: number, propshaft: boolean, scale = 1): { halfshaftRad: Radians; propshaftRad: Radians } {
  const share = propshaft ? PROPSHAFT_LASH_SHARE : 0;
  return { halfshaftRad: Radians(scale * DRIVELINE_LASH_RAD * (1 - share)), propshaftRad: Radians(scale * DRIVELINE_LASH_RAD * share * ratio) };
}

/** Torsional stiffness of a solid round shaft, N·m/rad: G·π·d⁴/(32·L). @source gearboxes/shaft-torsion */
export const shaftTorsion = (diameterMm: Millimetres, lengthM: Metres): NewtonMetresPerRad => NewtonMetresPerRad((STEEL_G * Math.PI * (diameterMm / 1000) ** 4) / (32 * lengthM));

/** Torsional stiffness of a tube, N·m/rad: G·π·(D⁴ − d⁴)/(32·L). @source gearboxes/shaft-torsion */
export const tubeTorsion = (outerMm: Millimetres, wallMm: Millimetres, lengthM: Metres): NewtonMetresPerRad =>
  NewtonMetresPerRad((STEEL_G * Math.PI * ((outerMm / 1000) ** 4 - ((outerMm - 2 * wallMm) / 1000) ** 4)) / (32 * lengthM));

/** Polar inertia of a steel tube, kg·m²: ρ·π·(D⁴ − d⁴)·L/32. @source gearboxes/shaft-torsion */
export const tubeInertia = (outerMm: Millimetres, wallMm: Millimetres, lengthM: Metres): KilogramSquareMetres =>
  KilogramSquareMetres((STEEL_DENSITY * Math.PI * ((outerMm / 1000) ** 4 - ((outerMm - 2 * wallMm) / 1000) ** 4) * lengthM) / 32);

/** Springs in series: 1/k = Σ 1/k_i. */
export const seriesStiffness = (...k: NewtonMetresPerRad[]): NewtonMetresPerRad => NewtonMetresPerRad(1 / k.reduce((s, v) => s + 1 / v, 0));

export interface AxleParts {
  /**
   * Pinion to wheel: the final drive as published times the hub reduction, if there is one (`hubRatio`), and less the
   * overspeed of an axle behind a coupling. The final drive's part is 1 when it is the gearbox's (`inBox`).
   */
  ratio: number;
  /** The part of `ratio` that is in the hubs, halfshaft over wheel (> 1 slows the wheel); absent: none. */
  hubRatio?: number;
  /** The wheels can be let go of the halfshafts: a dog in each hub (HUB_LOCK_LEFT, HUB_LOCK_RIGHT), open until commanded. */
  freewheelHubs?: boolean;
  /**
   * One halfshaft can be cut (AwdAxle.decoupler): the same dog as a freewheeling hub's on that side alone, open until
   * commanded, and the drag that stops the shaft once it is out (DECOUPLED_DRAG).
   */
  decoupler?: 'left' | 'right';
  efficiency: number;
  /**
   * The gearbox's output is the differential case (a transaxle, GearboxSpec.finalDrive): the final drive's mesh and
   * its loss are the gearbox's, so the axle adds no pinion, ratio 1 and efficiency 1.
   */
  inBox?: boolean;
  differential: DifferentialDef;
  /**
   * A clutch for each wheel (vectoring-axle.ts): superposition stages on the open differential, or two clutches in its
   * place, and then `differential` is 'open' and builds nothing.
   */
  vectoring?: VectoringUnit;
  /**
   * Tube and coupling in series, N·m/rad, and the whole shaft's inertia with its fittings, split between its ends,
   * kg·m²; null bolts the pinion to the gearbox output.
   */
  propshaft: { stiffness: NewtonMetresPerRad; inertia: KilogramSquareMetres } | null;
  /** One halfshaft, N·m/rad. */
  halfshaftStiffness: NewtonMetresPerRad;
  /** One driven wheel with its tyre, kg·m²: the mass the halfshaft's damping is rated on. */
  wheelInertia: KilogramSquareMetres;
  /** Wheel slots (WheelBus indices) of the left and right halfshafts. */
  slots: [number, number];
  /** Backlash in series with each halfshaft (at the wheel) and the propshaft (its own twist), the whole gap, rad (lashOf); absent: none. */
  lash?: { halfshaftRad: Radians; propshaftRad: Radians };
}

/** The arm of PLATE_UNIT's pack: the clamp that gives a capacity is the capacity over it. */
export const PLATE_ARM_M = Metres(1);
/**
 * A plate differential's friction element in torque units: μ_k = 1 on one face of 1 m at 1 N, so its command is its
 * kinetic capacity in N·m, which the solver sets from the case torque every step (DraftDiff). Static 10 % above, the
 * hysteresis the solver needs against chatter (gearbox plan); wet plates decay over the dry facing's slip speed.
 * @source gearboxes/limited-slip
 */
export const PLATE_UNIT: FrictionDef = { faces: 1, rIn: Millimetres(1000), rOut: Millimetres(1000), muStatic: FrictionCoefficient(1.1), muKinetic: FrictionCoefficient(1), stribeck: DRY_STRIBECK, clampN: Newtons(1), actuator: 'electric' };

/** Every id an axle draft makes, in the order axleDraft prefixes them. */
const AXLE_IDS = [PINION, DIFF_CASE, SIDE_LEFT, SIDE_RIGHT, PROP_FRONT, PROPSHAFT, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, LSD, VISCOUS] as const;
/** As many strings as the tuple has: map() alone forgets the count. */
type Prefixed<T extends readonly string[]> = { -readonly [K in keyof T]: string };

/** What an axle's record says of its reductions: DriveCar's and AwdCar's fields alike. */
interface AxleRatios {
  finalDrive: Pick<FinalDriveDesc, 'ratio'>;
  hubRatio?: number;
}

/** An axle's reduction from its pinion to the wheels: the final drive as recorded and the hubs' reduction, if any. */
export const axleRatio = (axle: AxleRatios): number => (axle.hubRatio === undefined ? axle.finalDrive.ratio : axle.finalDrive.ratio * axle.hubRatio);

/** The hubs of an axle's record as its parts take them; nothing for an axle without a reduction or freewheels. */
export const hubParts = (axle: Pick<AxleParts, 'hubRatio' | 'freewheelHubs' | 'decoupler'>): Pick<AxleParts, 'hubRatio' | 'freewheelHubs' | 'decoupler'> => ({
  ...(axle.hubRatio === undefined ? {} : { hubRatio: axle.hubRatio }),
  ...(axle.freewheelHubs ? { freewheelHubs: true } : {}),
  ...(axle.decoupler ? { decoupler: axle.decoupler } : {}),
});

/**
 * The hubs of an axle, added to its draft: behind each side gear a mesh with the hub reduction, a dog with freewheeling
 * hubs, both or neither. Returns the members the halfshaft springs start from, the side gears themselves without
 * either. A real hub sits at the outer end of its halfshaft, but the wheel belongs to the chassis and only a spring may
 * end on it, so the halfshaft's compliance stands behind the hub, counted at the wheel (k·i²): the statics is the same,
 * and the side gear's member turns and stops as the halfshaft does. The hub's own mesh loss is left out.
 */
function hubDraft(d: CoreDraft, parts: AxleParts, prefix: string): [string, string] {
  const side = (which: 'left' | 'right', inner: string, gear: string, outer: string, lock: string): string => {
    const cut = parts.freewheelHubs || parts.decoupler === which;
    const [a, g, w, dog] = [prefix + inner, prefix + gear, prefix + outer, prefix + lock];
    if (parts.hubRatio === undefined && !cut) return a;
    d.members.push({ id: w, inertia: HUB_INERTIA });
    let from = a;
    if (parts.hubRatio !== undefined) {
      // With a freewheel behind it the gear is a member of its own: it turns with the halfshaft, not with the wheel.
      const to = parts.freewheelHubs ? g : w;
      if (parts.freewheelHubs) d.members.push({ id: g, inertia: HUB_INERTIA });
      d.links.push([[a, 1], [to, -parts.hubRatio]]);
      from = to;
    }
    if (cut) d.elements.push({ id: dog, kind: 'dog', a: from, b: w });
    return w;
  };
  return [side('left', SIDE_LEFT, HUB_GEAR_LEFT, HUB_LEFT, HUB_LOCK_LEFT), side('right', SIDE_RIGHT, HUB_GEAR_RIGHT, HUB_RIGHT, HUB_LOCK_RIGHT)];
}

/**
 * The axle on the gearbox output `output`: members, links, springs, the differential and the final drive's loss. A
 * four-wheel-drive car has two (awd.ts): `prefix` goes in front of every id of this axle, so the front and the rear
 * axle do not share a member; the one axle of a two-wheel-drive car has none.
 * @source gearboxes/differential
 */
export function axleDraft(output: string, parts: AxleParts, prefix = ''): CoreDraft {
  const [PINION, DIFF_CASE, SIDE_LEFT, SIDE_RIGHT, PROP_FRONT, PROPSHAFT, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, LSD, VISCOUS] = AXLE_IDS.map((id) => prefix + id) as Prefixed<typeof AXLE_IDS>;
  const d: CoreDraft = { members: [], links: [], springs: [], elements: [], prefer: [], drag: null, meshes: [], diffs: [], losses: [] };
  const sideShare = (parts.propshaft?.inertia ?? 0) / 2;
  const hub = parts.hubRatio ?? 1;
  if (!(hub > 0)) throw new Error(`axle: a hub reduction of ${hub}`);
  const unit = parts.vectoring;
  if (unit && parts.differential.kind !== 'open') throw new Error(`axle: a ${unit.kind} unit takes no ${parts.differential.kind} differential beside it`);
  // The unit's control (control/vectoring.ts) reads the clutches' speeds and torques as the wheel's own.
  if (unit && (hub !== 1 || parts.freewheelHubs)) throw new Error(`axle: a ${unit.kind} unit is not modelled ahead of hub reductions or freewheeling hubs`);
  if (unit && parts.differential.kind === 'open' && parts.differential.lock) throw new Error(`axle: a ${unit.kind} unit takes no lock beside it`);
  const twin = unit?.kind === 'twin-clutch';
  if (parts.decoupler) {
    // The coupling's control reads the wheels' speed through the open differential (control/coupling.ts), and anything that
    // ties the side gears would carry the crown wheel round with the whole halfshaft.
    if (unit || parts.differential.kind !== 'open') throw new Error(`axle: a halfshaft that can be cut goes with an open differential, not a ${unit?.kind ?? parts.differential.kind} one`);
    if (parts.differential.lock) throw new Error("axle: a halfshaft that can be cut takes no driver's lock between the side gears");
    if (hub !== 1 || parts.freewheelHubs || parts.inBox) throw new Error('axle: a halfshaft that can be cut is not modelled with hub reductions, freewheeling hubs or a final drive in the gearbox');
  }
  // Two clutches have no differential, and their housing (the case here) is geared to run ahead by the overspeed.
  const ratio = twin ? parts.ratio / (1 + unit.overspeed) : parts.ratio;
  // Halfshaft springs carry the wheel's torque; the halfshaft itself, and so the case, carries it over the hub's ratio.
  const caseRatio = hub === 1 ? ratio : ratio / hub;
  if (twin && parts.inBox) throw new Error('axle: two clutches need a final drive of their own to run ahead');
  if (parts.inBox && (parts.propshaft || parts.ratio !== hub || parts.efficiency !== 1)) throw new Error('axle: a final drive in the gearbox takes no propshaft, ratio or efficiency of its own');
  // In a transaxle the case is the gearbox's output member, its ring gear on it; the side gears turn about it.
  const caseId = parts.inBox ? output : DIFF_CASE;
  if (!parts.inBox) d.members.push({ id: PINION, inertia: KilogramSquareMetres(PINION_INERTIA + sideShare) }, { id: DIFF_CASE, inertia: CASE_INERTIA });
  d.members.push({ id: SIDE_LEFT, inertia: SIDE_INERTIA }, { id: SIDE_RIGHT, inertia: SIDE_INERTIA });
  if (parts.inBox) {
    // Nothing between the box and the case.
  } else if (parts.propshaft) {
    // The front half of the shaft turns with the gearbox output; the spring joins it to the pinion.
    d.members.push({ id: PROP_FRONT, inertia: KilogramSquareMetres(sideShare) });
    d.links.push([[PROP_FRONT, 1], [output, -1]]);
    const k = parts.propshaft.stiffness;
    const pinionSide = PINION_INERTIA + sideShare + CASE_INERTIA / caseRatio ** 2;
    d.springs.push({ id: PROPSHAFT, a: PROP_FRONT, b: PINION, stiffness: k, damping: dampingFor(SHAFT_ZETA, k, KilogramSquareMetres(sideShare), KilogramSquareMetres(pinionSide)), ...(parts.lash ? { lash: parts.lash.propshaftRad } : {}) });
  } else {
    d.links.push([[PINION, 1], [output, -1]]);
  }
  // Final drive ω_pinion = i·ω_case, with the sign that keeps forward forward; Willis with equal side gears.
  if (!parts.inBox) d.links.push([[PINION, 1], [DIFF_CASE, -caseRatio]]);
  if (!twin) d.links.push([[SIDE_LEFT, 1], [SIDE_RIGHT, 1], [caseId, -2]]);
  if (unit) addVectoring(d, unit, { prefix, case: caseId, left: SIDE_LEFT, right: SIDE_RIGHT });
  // The halfshaft's damping is rated on the wheel swinging on it: the one mode the tyre does not damp when it slides
  // (a wheel spinning on ice), so the shaft's own ζ is all it has.
  // Counted at the wheel behind a hub reduction: the same twist energy, k·i².
  const k = parts.halfshaftStiffness * hub * hub;
  const c = 2 * SHAFT_ZETA * Math.sqrt(k * parts.wheelInertia);
  const lash = parts.lash ? { lash: parts.lash.halfshaftRad } : {};
  const [outLeft, outRight] = hubDraft(d, parts, prefix);
  if (parts.decoupler) d.elements.push({ id: prefix + DECOUPLED_DRAG, kind: 'friction', a: PINION, b: null, friction: PLATE_UNIT });
  d.springs.push(
    { id: HALFSHAFT_LEFT, a: outLeft, b: null, anchor: parts.slots[0], stiffness: NewtonMetresPerRad(k), damping: NewtonMetreSecondsPerRad(c), ...lash },
    { id: HALFSHAFT_RIGHT, a: outRight, b: null, anchor: parts.slots[1], stiffness: NewtonMetresPerRad(k), damping: NewtonMetreSecondsPerRad(c), ...lash },
  );
  const diff = parts.differential;
  switch (diff.kind) {
    case 'open':
      if (diff.lock) d.elements.push({ id: prefix + DIFF_LOCK, kind: 'dog', a: SIDE_LEFT, b: SIDE_RIGHT });
      break;
    case 'locked':
      d.links.push([[SIDE_LEFT, 1], [SIDE_RIGHT, -1]]);
      break;
    case 'plate': {
      // Without published locking values there is nothing to lock with, and 0 would pass for an open differential.
      if (diff.lockDrive === undefined || diff.lockCoast === undefined) throw new Error('axle: a plate differential needs its locking values to drive');
      const element: DraftElement = { id: LSD, kind: 'friction', a: SIDE_LEFT, b: SIDE_RIGHT, friction: PLATE_UNIT };
      d.elements.push(element);
      // An unknown preload is taken as none: the locking value alone (docs/gearbox-model.md).
      d.diffs!.push({ element: LSD, left: HALFSHAFT_LEFT, right: HALFSHAFT_RIGHT, lockDrive: diff.lockDrive / hub, lockCoast: diff.lockCoast / hub, preloadNm: diff.preloadNm ?? NewtonMetres(0) });
      break;
    }
    case 'torsen':
    case 'helical': {
      // The worm or helical gears' friction grows with the case torque, the same law as the plates' with
      // S = (TBR − 1)/(TBR + 1) both ways: T_f = T_pre + k·|T_case| (research §13). No preload published: none.
      const tbr = diff.tbr ?? HELICAL_TBR_ESTIMATE;
      if (!(tbr >= 1)) throw new Error(`axle: a torque bias ratio of ${tbr} is below 1`);
      const lock = lockOfTbr(tbr);
      d.elements.push({ id: LSD, kind: 'friction', a: SIDE_LEFT, b: SIDE_RIGHT, friction: PLATE_UNIT });
      d.diffs!.push({ element: LSD, left: HALFSHAFT_LEFT, right: HALFSHAFT_RIGHT, lockDrive: lock / hub, lockCoast: lock / hub, preloadNm: diff.preloadNm ?? NewtonMetres(0) });
      break;
    }
    case 'viscous':
      // The silicone between the plates shears: T = c·Δω between the side gears, a damper with no spring, so the
      // solver takes it implicitly with the other dampings.
      if (diff.hump) throw new Error('axle: the hump of a viscous coupling is modelled only between the axles');
      if (!(diff.nmPerRadS > 0)) throw new Error('axle: a viscous differential needs a positive coefficient');
      d.springs.push({ id: VISCOUS, a: SIDE_LEFT, b: SIDE_RIGHT, stiffness: NewtonMetresPerRad(0), damping: diff.nmPerRadS });
      break;
    case 'coupling':
      throw new Error('axle: a Haldex-type coupling is a centre device (stage K16a), not an axle differential');
  }
  if (parts.inBox) return d;
  // The loaded loss (1 − η)·P on the torque the case passes on: share (1 − η)/η of the halfshafts' torque over the
  // ratio, so that in steady drive T_case = η·i·T_pinion exactly (with hub reductions the wheels' torque over both ratios).
  d.losses!.push({ member: PINION, source: [[HALFSHAFT_LEFT, 1 / ratio], [HALFSHAFT_RIGHT, 1 / ratio]], share: (1 - parts.efficiency) / parts.efficiency });
  return d;
}
