// Axles that set each wheel's torque by a clutch of its own (stage V1c; the drivetrains plan's new devices; research
// §4.2, §6.7), as parts axleDraft (final-drive.ts) puts into the axle's draft. Two kinds:
//
// Twin clutch (GKN's Twinster in the Ford Focus RS, Honda's SH-AWD): no differential. The crown wheel's housing is geared
// to turn `overspeed` faster than the wheels would turn it on the straight, and one friction element ties each side to it:
//   crown wheel (1 + o)·ω ─┬─ clutch-left ── side-left ── halfshaft
//                          └─ clutch-right ─ side-right ─ halfshaft
// A slipping clutch passes its capacity to its wheel while the housing is the faster of the two, and brakes the wheel
// with it while it is the slower one (src/drive-layout/vectoring-limits.ts says at which radii that happens).
//
// Superposition (Audi's sport differential): an open differential, and on each side a stage geared to turn `ratio` faster
// than its case, with a clutch from the stage to that side's halfshaft. A slipping clutch of T_c takes (1 + q)·T_c off
// the case through the stage's gears and gives T_c to its side, and the open gears halve what is left on the case, so
//   T_side − T_other = T_c,   T_side + T_other = T_case − q·T_c:
// the difference between the wheels is the clutch's torque, whatever the engine sends, and the capacity is its limit.
//
// Both kinds name their clutches alike, so one control (control/vectoring.ts) writes either. A command is the capacity
// in N·m; setSideClutches caps it at the unit's own. Nobody steps them by themselves: with both commands at 0 a twin
// clutch leaves its axle undriven and a superposition unit is an open differential.
//
// No DOM, no gearbox derivation: records, the worklet and the control import it.

import { FrictionCoefficient, KilogramSquareMetres, Millimetres, type NewtonMetres, Newtons, type Seconds } from '../shared/units.ts';
import { elementIndex, type CoreDraft } from './core.ts';
import { DRY_STRIBECK } from './elements.ts';
import type { DrivetrainSolver } from './solver.ts';
import type { DifferentialDef, FrictionDef } from './spec.ts';

/**
 * Two clutches in place of a differential (GKN's Twinster, Honda's SH-AWD): the input turns faster than the
 * wheels by `overspeed` (0.018 is 1.8 %), so the closed clutch drives its wheel ahead of the other. The axle's
 * finalDrive.ratio is the one that gears it alike with the other axle; the overspeed is on top of it.
 */
export interface TwinClutchDef {
  kind: 'twin-clutch';
  overspeed: number;
  /** Capacity of each clutch at the halfshaft, N·m, and the lag of its control, s. */
  maxNm: NewtonMetres;
  lagS: Seconds;
  /** The most of the drive torque the control sends to this axle; absent: TWIN_CLUTCH_MAX_SHARE (control/vectoring.ts). */
  maxShare?: number;
}

/**
 * An open differential with a superposition stage on each side (Audi's sport differential): a stage turns
 * `ratio` faster than the case (0.1 is 10 %) and its clutch brings the halfshaft of that side up to it.
 */
export interface SuperpositionDef {
  kind: 'superposition';
  ratio: number;
  /** The largest difference between the two halfshafts' torques, N·m. */
  maxDeltaNm: NewtonMetres;
  /** Lag of its control, s; absent: SUPERPOSITION_LAG_S (control/vectoring.ts). */
  lagS?: Seconds;
}

export type VectoringUnit = TwinClutchDef | SuperpositionDef;

/** The clutch of each side (elements) and the superposition's stages (members); an axle's prefix goes in front. */
export const SIDE_CLUTCH_LEFT = 'side-clutch-left';
export const SIDE_CLUTCH_RIGHT = 'side-clutch-right';
export const STAGE_LEFT = 'stage-left';
export const STAGE_RIGHT = 'stage-right';

/** One superposition stage with the clutch half that turns with it, kg·m² [estimate, of the order of a side gear's]. @source drivetrains/awd-inertias */
export const STAGE_INERTIA = KilogramSquareMetres(0.004);

/**
 * The clutches in torque units: a command is a capacity in N·m. Static and kinetic friction are alike, unlike the
 * plate differential's: these are controlled wet clutches, and what the control or ΔT limit names is what they hold,
 * slipping or not.
 */
export const VECTOR_CLUTCH: FrictionDef = { faces: 1, rIn: Millimetres(1000), rOut: Millimetres(1000), muStatic: FrictionCoefficient(1), muKinetic: FrictionCoefficient(1), stribeck: DRY_STRIBECK, clampN: Newtons(1), actuator: 'hydraulic' };

/** The largest capacity each clutch of a unit takes, N·m. */
export const sideClutchMaxNm = (unit: VectoringUnit): NewtonMetres => (unit.kind === 'twin-clutch' ? unit.maxNm : unit.maxDeltaNm);

/** How much faster than the wheels' own mean speed a unit's clutches are driven, as a share. */
export const vectoringOverspeed = (unit: VectoringUnit): number => (unit.kind === 'twin-clutch' ? unit.overspeed : unit.ratio);

/** Throws on a unit that could not work: a unit without capacity or gears turns no wheel. */
export function checkVectoring(unit: VectoringUnit): void {
  if (!(sideClutchMaxNm(unit) > 0)) throw new Error(`axle: a ${unit.kind} unit needs clutches with a positive capacity`);
  if (unit.kind === 'twin-clutch' ? !(unit.overspeed >= 0) : !(unit.ratio > 0)) throw new Error(`axle: a ${unit.kind} unit's input must not be slower than the wheels`);
  if (unit.kind === 'twin-clutch' && unit.maxShare !== undefined && !(unit.maxShare >= 0 && unit.maxShare <= 1)) throw new Error(`axle: a share of the drive lies between 0 and 1, not ${unit.maxShare}`);
  if (unit.lagS !== undefined && !(unit.lagS > 0)) throw new Error(`axle: a ${unit.kind} unit's control needs a positive lag`);
}

/**
 * Two clutches take their drive from the other axle's shaft: behind gears or a coupling that slip, their overspeed would
 * slip away there, and with clutches on both axles no wheel would hold the input's speed. Both builders of a car with two
 * driven axles ask this of the devices they are about to build (awd.ts, driveline.ts).
 */
export function checkTwinClutches(car: string, centre: DifferentialDef, front: VectoringUnit | undefined, rear: VectoringUnit | undefined): void {
  const [f, r] = [front?.kind === 'twin-clutch', rear?.kind === 'twin-clutch'];
  if (!f && !r) return;
  if (f && r) throw new Error(`${car}: two clutches on both axles leave no wheel that drives the shaft between them`);
  if (centre.kind !== 'locked') throw new Error(`${car}: a twin-clutch axle needs a through shaft from the other axle (THROUGH_SHAFT)`);
}

/** Adds the unit's stages and clutches to an axle's draft, between its case (or crown wheel) and its two sides. @source drivetrains/twin-clutch, drivetrains/superposition */
export function addVectoring(d: CoreDraft, unit: VectoringUnit, ids: { prefix: string; case: string; left: string; right: string }): void {
  checkVectoring(unit);
  const side = (clutch: string, stage: string, member: string): void => {
    let from = ids.case;
    if (unit.kind === 'superposition') {
      from = ids.prefix + stage;
      d.members.push({ id: from, inertia: STAGE_INERTIA });
      d.links.push([[from, 1], [ids.case, -(1 + unit.ratio)]]);
    }
    // a is the side: the element's torque is what it gives the wheel.
    d.elements.push({ id: ids.prefix + clutch, kind: 'friction', a: member, b: from, friction: VECTOR_CLUTCH });
  };
  side(SIDE_CLUTCH_LEFT, STAGE_LEFT, ids.left);
  side(SIDE_CLUTCH_RIGHT, STAGE_RIGHT, ids.right);
}

/** Sets the two clutches' capacities, N·m, each kept between 0 and the unit's own; `prefix` names the axle (awd.ts). */
export function setSideClutches(solver: DrivetrainSolver, unit: VectoringUnit, leftNm: NewtonMetres, rightNm: NewtonMetres, prefix = ''): void {
  const max = sideClutchMaxNm(unit);
  solver.command[elementIndex(solver.core, prefix + SIDE_CLUTCH_LEFT)] = Math.min(max, Math.max(0, leftNm));
  solver.command[elementIndex(solver.core, prefix + SIDE_CLUTCH_RIGHT)] = Math.min(max, Math.max(0, rightNm));
}
