// The axle behind the gearbox as one more draft of the core (gearbox plan, the final drive, differential and
// halfshafts): the propshaft as a spring with its rubber coupling in series, the final drive as a mesh with its
// loaded loss, the differential as a Willis row with equal side gears (ω_l + ω_r = 2·ω_case) and, for a plate or a
// helical (Torsen) limited-slip differential, a friction element between the side gears whose capacity follows the
// case torque; a viscous one is a damper between them, a locked one a link (stage K6a). A clutch for each wheel, on the
// open differential or in its place, comes from vectoring-axle.ts. In a transaxle the case is the
// gearbox's own output and the axle starts at the side gears. The
// drivetrain ends on the halfshaft springs: they are anchored to the wheels, which belong to the chassis
// (src/vehicle/wheel.ts).
//
// Data in, numbers out; the estimates are named where they are defined (docs/gearbox-model.md, the axle section).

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

/**
 * Torque bias ratio of a helical (Torsen-type) differential whose maker publishes none, as for the Civic Type R
 * [estimate: research §13 gives Torsen T-2 2–2.5:1 and community estimates of 2–4:1 for helical ones like the
 * Quaife ATB; 2.5 sits at the low end of both].
 */
export const HELICAL_TBR_ESTIMATE = 2.5;

/** Locking value S = (TBR − 1)/(TBR + 1) of a torque bias ratio: T_high − T_low = S·(T_high + T_low). */
export const lockOfTbr = (tbr: number): number => (tbr - 1) / (tbr + 1);

/** Shear modulus and density of steel, Pa and kg/m³. */
export const STEEL_G = 80e9;
const STEEL_DENSITY = 7850;

/**
 * Final drive efficiency under load [estimate, research §13: a hypoid's pinion offset adds sliding]. The idle part
 * (bearings, churning) is in the coast-down road load already (gearbox plan, decision 13), so this is the loaded
 * mesh only.
 */
export const FINAL_DRIVE_EFFICIENCY: Readonly<Record<FinalDriveDesc['kind'], number>> = { hypoid: 0.96, 'spiral-bevel': 0.97, helical: 0.98 };

/** Pinion with its flange; crown wheel with the case and a plate pack; side gear with the inner joint and half the shaft, kg·m² [estimates]. */
export const PINION_INERTIA = 0.002;
export const CASE_INERTIA = 0.03;
export const SIDE_INERTIA = 0.004;
/** Yokes, flanges and joints at each end of a propshaft, kg·m² [estimate]. */
export const PROPSHAFT_FITTINGS = 0.002;
/** Material damping of the shafts as a damping ratio of the two masses each joins [gearbox plan: ζ ≈ 0.05]. */
export const SHAFT_ZETA = 0.05;

/**
 * Backlash of a passenger car's driveline in first gear, the whole gap 2α referred to the wheels, rad (Lagerberg and
 * Egardt, ECC 2003: 2α ≈ 0.06 rad; research §15.2). The model keeps it in every gear [estimate: the gearbox's own
 * share shrinks in the higher gears] and splits it (lashOf).
 */
export const DRIVELINE_LASH_RAD = 0.06;
/**
 * Share of that backlash in the propshaft, the rest in the halfshafts [estimate: the crown wheel's and the gearbox's
 * teeth sit ahead of the propshaft's far end, the side gears and the splines behind it].
 */
export const PROPSHAFT_LASH_SHARE = 0.5;

/**
 * The backlash of an axle with or without a propshaft, rad of each spring's own twist, `scale` times the usual one: the
 * halfshafts take theirs at the wheels, the propshaft its share times the final drive's ratio.
 */
export function lashOf(ratio: number, propshaft: boolean, scale = 1): { halfshaftRad: number; propshaftRad: number } {
  const share = propshaft ? PROPSHAFT_LASH_SHARE : 0;
  return { halfshaftRad: scale * DRIVELINE_LASH_RAD * (1 - share), propshaftRad: scale * DRIVELINE_LASH_RAD * share * ratio };
}

/** Torsional stiffness of a solid round shaft, N·m/rad: G·π·d⁴/(32·L). */
export const shaftTorsion = (diameterMm: number, lengthM: number): number => (STEEL_G * Math.PI * (diameterMm / 1000) ** 4) / (32 * lengthM);

/** Torsional stiffness of a tube, N·m/rad: G·π·(D⁴ − d⁴)/(32·L). */
export const tubeTorsion = (outerMm: number, wallMm: number, lengthM: number): number =>
  (STEEL_G * Math.PI * ((outerMm / 1000) ** 4 - ((outerMm - 2 * wallMm) / 1000) ** 4)) / (32 * lengthM);

/** Polar inertia of a steel tube, kg·m²: ρ·π·(D⁴ − d⁴)·L/32. */
export const tubeInertia = (outerMm: number, wallMm: number, lengthM: number): number =>
  (STEEL_DENSITY * Math.PI * ((outerMm / 1000) ** 4 - ((outerMm - 2 * wallMm) / 1000) ** 4) * lengthM) / 32;

/** Springs in series: 1/k = Σ 1/k_i. */
export const seriesStiffness = (...k: number[]): number => 1 / k.reduce((s, v) => s + 1 / v, 0);

export interface AxleParts {
  /** Pinion to case, as published; 1 when the final drive is the gearbox's (`inBox`). */
  ratio: number;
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
  propshaft: { stiffness: number; inertia: number } | null;
  /** One halfshaft, N·m/rad. */
  halfshaftStiffness: number;
  /** One driven wheel with its tyre, kg·m²: the mass the halfshaft's damping is rated on. */
  wheelInertia: number;
  /** Wheel slots (WheelBus indices) of the left and right halfshafts. */
  slots: [number, number];
  /** Backlash in series with each halfshaft and the propshaft, the whole gap, rad of their own twist (lashOf); absent: none. */
  lash?: { halfshaftRad: number; propshaftRad: number };
}

/**
 * A plate differential's friction element in torque units: μ_k = 1 on one face of 1 m at 1 N, so its command is its
 * kinetic capacity in N·m, which the solver sets from the case torque every step (DraftDiff). Static 10 % above, the
 * hysteresis the solver needs against chatter (gearbox plan); wet plates decay over the dry facing's slip speed.
 */
export const PLATE_UNIT: FrictionDef = { faces: 1, rIn: 1000, rOut: 1000, muStatic: 1.1, muKinetic: 1, stribeck: DRY_STRIBECK, clampN: 1, actuator: 'electric' };

/** Every id an axle draft makes, in the order axleDraft prefixes them. */
const AXLE_IDS = [PINION, DIFF_CASE, SIDE_LEFT, SIDE_RIGHT, PROP_FRONT, PROPSHAFT, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, LSD, VISCOUS] as const;

/**
 * The axle on the gearbox output `output`: members, links, springs, the differential and the final drive's loss. A
 * four-wheel-drive car has two (awd.ts): `prefix` goes in front of every id of this axle, so the front and the rear
 * axle do not share a member; the one axle of a two-wheel-drive car has none.
 */
export function axleDraft(output: string, parts: AxleParts, prefix = ''): CoreDraft {
  const [PINION, DIFF_CASE, SIDE_LEFT, SIDE_RIGHT, PROP_FRONT, PROPSHAFT, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, LSD, VISCOUS] = AXLE_IDS.map((id) => prefix + id);
  const d: CoreDraft = { members: [], links: [], springs: [], elements: [], prefer: [], drag: null, meshes: [], diffs: [], losses: [] };
  const sideShare = (parts.propshaft?.inertia ?? 0) / 2;
  const unit = parts.vectoring;
  if (unit && parts.differential.kind !== 'open') throw new Error(`axle: a ${unit.kind} unit takes no ${parts.differential.kind} differential beside it`);
  const twin = unit?.kind === 'twin-clutch';
  // Two clutches have no differential, and their housing (the case here) is geared to run ahead by the overspeed.
  const ratio = twin ? parts.ratio / (1 + unit.overspeed) : parts.ratio;
  if (twin && parts.inBox) throw new Error('axle: two clutches need a final drive of their own to run ahead');
  if (parts.inBox && (parts.propshaft || parts.ratio !== 1 || parts.efficiency !== 1)) throw new Error('axle: a final drive in the gearbox takes no propshaft, ratio or efficiency of its own');
  // In a transaxle the case is the gearbox's output member, its ring gear on it; the side gears turn about it.
  const caseId = parts.inBox ? output : DIFF_CASE;
  if (!parts.inBox) d.members.push({ id: PINION, inertia: PINION_INERTIA + sideShare }, { id: DIFF_CASE, inertia: CASE_INERTIA });
  d.members.push({ id: SIDE_LEFT, inertia: SIDE_INERTIA }, { id: SIDE_RIGHT, inertia: SIDE_INERTIA });
  if (parts.inBox) {
    // Nothing between the box and the case.
  } else if (parts.propshaft) {
    // The front half of the shaft turns with the gearbox output; the spring joins it to the pinion.
    d.members.push({ id: PROP_FRONT, inertia: sideShare });
    d.links.push([[PROP_FRONT, 1], [output, -1]]);
    const k = parts.propshaft.stiffness;
    const pinionSide = PINION_INERTIA + sideShare + CASE_INERTIA / ratio ** 2;
    d.springs.push({ id: PROPSHAFT, a: PROP_FRONT, b: PINION, stiffness: k, damping: dampingFor(SHAFT_ZETA, k, sideShare, pinionSide), ...(parts.lash ? { lash: parts.lash.propshaftRad } : {}) });
  } else {
    d.links.push([[PINION, 1], [output, -1]]);
  }
  // Final drive ω_pinion = i·ω_case, with the sign that keeps forward forward; Willis with equal side gears.
  if (!parts.inBox) d.links.push([[PINION, 1], [DIFF_CASE, -ratio]]);
  if (!twin) d.links.push([[SIDE_LEFT, 1], [SIDE_RIGHT, 1], [caseId, -2]]);
  if (unit) addVectoring(d, unit, { prefix, case: caseId, left: SIDE_LEFT, right: SIDE_RIGHT });
  // The halfshaft's damping is rated on the wheel swinging on it: the one mode the tyre does not damp when it slides
  // (a wheel spinning on ice), so the shaft's own ζ is all it has.
  const k = parts.halfshaftStiffness;
  const c = 2 * SHAFT_ZETA * Math.sqrt(k * parts.wheelInertia);
  const lash = parts.lash ? { lash: parts.lash.halfshaftRad } : {};
  d.springs.push(
    { id: HALFSHAFT_LEFT, a: SIDE_LEFT, b: null, anchor: parts.slots[0], stiffness: k, damping: c, ...lash },
    { id: HALFSHAFT_RIGHT, a: SIDE_RIGHT, b: null, anchor: parts.slots[1], stiffness: k, damping: c, ...lash },
  );
  const diff = parts.differential;
  switch (diff.kind) {
    case 'open':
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
      d.diffs!.push({ element: LSD, left: HALFSHAFT_LEFT, right: HALFSHAFT_RIGHT, lockDrive: diff.lockDrive, lockCoast: diff.lockCoast, preloadNm: diff.preloadNm ?? 0 });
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
      d.diffs!.push({ element: LSD, left: HALFSHAFT_LEFT, right: HALFSHAFT_RIGHT, lockDrive: lock, lockCoast: lock, preloadNm: diff.preloadNm ?? 0 });
      break;
    }
    case 'viscous':
      // The silicone between the plates shears: T = c·Δω between the side gears, a damper with no spring, so the
      // solver takes it implicitly with the other dampings.
      if (!(diff.nmPerRadS > 0)) throw new Error('axle: a viscous differential needs a positive coefficient');
      d.springs.push({ id: VISCOUS, a: SIDE_LEFT, b: SIDE_RIGHT, stiffness: 0, damping: diff.nmPerRadS });
      break;
    case 'coupling':
      throw new Error('axle: a Haldex-type coupling is a centre device (stage K16a), not an axle differential');
  }
  if (parts.inBox) return d;
  // The loaded loss (1 − η)·P on the torque the case passes on: share (1 − η)/η of the halfshafts' torque over the
  // ratio, so that in steady drive T_case = η·i·T_pinion exactly.
  d.losses!.push({ member: PINION, source: [[HALFSHAFT_LEFT, 1 / ratio], [HALFSHAFT_RIGHT, 1 / ratio]], share: (1 - parts.efficiency) / parts.efficiency });
  return d;
}
