// What the 3D of an axle with a clutch for each wheel is drawn from (stage V6c; the core's side is
// src/drivetrain/vectoring-axle.ts): the teeth that give the unit its overspeed, where its parts stand along the axle, and
// the clutches as the overlays light them with their heat.
//
//   twin clutch     the crown wheel's drum, geared to run ahead of the wheels, with a plate pack each side and no differential
//   superposition   an open differential, and outboard of its case on each side a stage and a plate pack:
//                   sun on the case ── eccentric ring with two rows of teeth ── sun on the clutch's drum ── plates ── halfshaft
//
// Audi describes a stage as two sun gears and an internal gear, and gives its speed: ten percent more than the case's
// [primary, the drivetrains research §6.7]. Both suns turn on the axle's line, so the ring stands off it by half the
// difference of the pitch diameters. The tooth counts, the module and every size here are drawn, not data.
//
// No three.js: the overlays' feeder and the tests share it with the model.

import type { AxleDevice, Driveline, DrivenAxle } from '../../drivetrain/driveline-record.ts';
import { SIDE_CLUTCH_LEFT, SIDE_CLUTCH_RIGHT, sideClutchMaxNm, vectoringOverspeed, type VectoringUnit } from '../../drivetrain/vectoring-axle.ts';
import type { OverlayClutch } from '../../drive-layout/overlay-frame.ts';
import type { AxlePlan } from './plan.ts';
import type { Metres, Watts } from '../../shared/units.ts';

/** One stage as drawn: both pairs have the same difference of teeth and module, so both suns stand on one line. */
export interface StagePlan {
  /** Sun on the differential's case and the ring's row round it. */
  caseSun: number;
  caseRing: number;
  /** The ring's other row and the sun on the clutch's drum. */
  drumRing: number;
  drumSun: number;
  module: number;
}

/** What the drawing needs of a unit. Not the clutches' capacity: it changes nothing that is drawn. */
export type VectoringPlan = { kind: 'twin-clutch' } | { kind: 'superposition'; stage: StagePlan };

/** Fewest teeth a ring has over its sun: with less the tips would foul (gear-geometry.ts). */
const RING_OVER_SUN = 12;
/** Pitch radius of the ring's larger row, mm. */
const RING_PITCH_R = 60;

/** How much faster than the case the stage's drum turns by its teeth, as a share. */
export const stageLead = (s: StagePlan): number => (s.caseSun * s.drumRing) / (s.caseRing * s.drumSun) - 1;
/** Turns of the ring per turn of the case. */
export const ringRate = (s: StagePlan): number => s.caseSun / s.caseRing;
/** How far the ring's axis stands from the axle's, mm. */
export const eccentricMm = (s: StagePlan): number => (s.module * (s.caseRing - s.caseSun)) / 2;

/** How far a drawn stage's lead may be from the record's, as a share: the part's card says the lead is the true one. */
const STAGE_MISS = 0.005;

/** The stage whose teeth come nearest to a lead of `ratio` over the case (0.1 is 10 %); throws where none comes near, past some 21 %. */
export function stagePlan(ratio: number): StagePlan {
  let best: StagePlan | null = null;
  let miss = Infinity;
  for (let over = RING_OVER_SUN; over <= 20; over++) {
    for (let drumSun = 26; drumSun <= 40; drumSun++) {
      for (let caseSun = drumSun + 1; caseSun + over <= 64; caseSun++) {
        const s = { caseSun, caseRing: caseSun + over, drumRing: drumSun + over, drumSun, module: (2 * RING_PITCH_R) / (caseSun + over) };
        const off = Math.abs(stageLead(s) - ratio);
        if (off < miss - 1e-9) [best, miss] = [s, off];
      }
    }
  }
  if (!best || miss > STAGE_MISS) throw new Error(`no superposition stage of these sizes runs ${ratio} ahead of its case`);
  return best;
}

/** The drawing's plan of an axle's device; null for a differential. */
export function vectoringPlan(device: AxleDevice): VectoringPlan | null {
  if (device.kind === 'twin-clutch') return { kind: 'twin-clutch' };
  return device.kind === 'superposition' ? { kind: 'superposition', stage: stagePlan(device.ratio) } : null;
}

/** Pinions the overdriven pair may have: enough of them that the pair shows an overspeed of a percent or two at all. */
export const OVERDRIVEN_PINIONS: readonly [number, number] = [9, 17];

/** Crown over pinion of a twin clutch's input pair: the recorded final drive less the overspeed, as the core gears it. */
export const overdrivenRatio = ({ finalDrive }: Pick<DrivenAxle, 'finalDrive'>, overspeed: number): number =>
  (finalDrive.teeth ? finalDrive.teeth[1] / finalDrive.teeth[0] : finalDrive.ratio) / (1 + overspeed);

// ---- Where things stand, mm from the middle of the axle, the same on both sides ----

/** A plate pack: from and to along the axle, the radii its outer and inner plates reach, and the plates that rub. */
export interface PackPlan {
  from: number;
  to: number;
  outerR: number;
  innerR: number;
  /** Radius of the hub on the halfshaft that carries the inner plates. */
  hubR: number;
  /** Friction plates, on the hub; the steel ones between and outside them are one more. */
  plates: number;
}

/** Ford gives seven plates a side to the Focus RS's unit [primary]; Audi gives no number, so four are drawn. */
export const PACKS: Record<VectoringPlan['kind'], PackPlan> = {
  'twin-clutch': { from: 9, to: 56, outerR: 60, innerR: 53, hubR: 25, plates: 7 },
  superposition: { from: 78, to: 101, outerR: 51, innerR: 46, hubR: 22, plates: 4 },
};
/** The hydraulic piston that clamps each pack stands still outboard of it. */
export const PISTONS: Record<VectoringPlan['kind'], { from: number; to: number; rIn: number; rOut: number }> = {
  'twin-clutch': { from: 66, to: 80, rIn: 34, rOut: 58 },
  superposition: { from: 106, to: 113, rIn: 30, rOut: 50 },
};
/** The open differential's case between two stages is shorter than one with room for plates of its own. */
export const STAGED_CASE_HALF = 42;
/** Middle and width of a stage's two rows of teeth. */
export const STAGE_ROWS = { case: 51, drum: 63, face: 10 };
/** Outer radius of the ring's rim about its own axis. */
export const STAGE_RIM_R = RING_PITCH_R + 9;

// ---- Heat ----

/** Wheel speed at which a clutch slipping by its unit's own overspeed under full capacity lights fully: about 100 km/h, rad/s [illustrative]. */
const FULL_HEAT_RAD_S = 85;

/** The clutches of an axle as the core names them, left and right. */
export const sideClutchIds = (d: Pick<Driveline, 'driven'>, which: AxlePlan['which']): [string, string] => {
  const prefix = d.driven === 'both' ? `${which}-` : '';
  return [prefix + SIDE_CLUTCH_LEFT, prefix + SIDE_CLUTCH_RIGHT];
};

/**
 * Every wheel's own clutch for the overlays (OverlayCar.clutches), front before rear and left before right, by the core's
 * element ids: a feeder writes |T·Δω| of the element with that id into the frame's clutchW, and the pack lights up.
 */
export function vectoringClutches(plan: { front: AxlePlan; rear: AxlePlan }, d: Driveline): OverlayClutch[] {
  return [plan.front, plan.rear].flatMap(({ which, drive }): OverlayClutch[] => {
    const device = d[which]?.device;
    if (!drive?.vectoring || !device || device.kind !== drive.vectoring.kind) return [];
    const unit = device as VectoringUnit;
    const pack = PACKS[unit.kind];
    const [x, y, z] = drive.centre;
    return sideClutchIds(d, which).map((id, s) => ({
      id,
      at: [x as Metres, (y + ((s === 0 ? 1 : -1) * (pack.from + pack.to)) / 2000) as Metres, z as Metres],
      axis: [0, 1, 0],
      radiusM: (pack.outerR / 1000) as Metres,
      lengthM: ((pack.to - pack.from) / 1000) as Metres,
      fullW: (sideClutchMaxNm(unit) * Math.max(0.01, vectoringOverspeed(unit)) * FULL_HEAT_RAD_S) as Watts,
    }));
  });
}
