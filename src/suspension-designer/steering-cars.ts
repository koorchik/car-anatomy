// Which car the steering scene (stage P13) shows on a suspension page, as a design, and the comparison of strut knuckles
// it adds on the MacPherson page. The scene takes the page's car (pageDesign) and steers its front axle; the designer's
// chain (chassisToSpec) gives the ChassisSpec the steering rig reads, so the scene and the designer agree.
//
// - An independent front axle is steered by its rack. A box with a pitman arm, a centre link and an idler arm was
//   decision 20's front axle (the Mercedes-Benz 190, build order A1), but no primary source confirmed the W201's gear
//   (src/data/steering-examples.ts), so the scene does not show a car whose gear is unconfirmed and not a rack: the
//   W201 has no steering scene, rather than a rack it never had.
// - A steered solid axle needs a track bar for the drag link to match (the Jeep Wrangler YJ has one beside its leaf
//   springs, per Wikipedia). The solid axle model locates an axle by its leaves or by rods and a track bar, not both, so a
//   leaf-sprung front axle is shown on rods with a Panhard rod (`leafSwapped`); the steering is the same, the springs
//   are not. Its gear is a box (the designer's BOX_GEARS), and the Wrangler's assist hydraulic: electric assist did not
//   exist in its years (the first came in 1988 on the Suzuki Cervo), and whether every YJ had power steering is not
//   checked.

import { STEERING_EXAMPLES } from '../data/steering-examples.ts';
import { evaluateSteering, kinematicsOf } from '../suspension/evaluate-steering.ts';
import type { ChassisSpec } from '../suspension/spec.ts';
import { axleOf, KNUCKLES, type ChassisDesign } from './design.ts';
import { editChassis } from './edit.ts';
import { pageDesign } from './from-setup.ts';
import type { PageCar, SuspensionPage } from './page-cars.ts';
import { chassisToSpec } from './to-spec.ts';
import type { KnuckleKind } from '../suspension/spec.ts';
import { STEER_LEVEL_G } from '../suspension/evaluate-steering.ts';

/** The cars whose assist the scene sets, where the designer's default would be one they cannot have had. */
const SCENE_ASSIST: Record<string, ChassisDesign['assistF']> = { 'jeep-wrangler-yj': 'hydraulic' };

export interface SteeringCar {
  design: ChassisDesign;
  /** A leaf-sprung front axle shown on rods with a Panhard rod (see the header). */
  leafSwapped: boolean;
  /** The car's steering example, when it has one (gear and linkage, what is unverified). */
  example: (typeof STEERING_EXAMPLES)[number] | null;
}

/** Whether a page's car has a gear the scene would have to invent (see the header). */
export function steeringUnconfirmed(car: PageCar | null): boolean {
  const ex = car ? STEERING_EXAMPLES.find((e) => e.id === car.link.car) : undefined;
  return !!ex && ex.linkage !== 'drag-link' && ex.gear !== 'rack' && ex.unverified.includes('gear');
}

/** The design the steering scene starts from for a page's car; null where it has no steering scene. */
export function steeringCar(page: SuspensionPage, car: PageCar | null): SteeringCar | null {
  if (steeringUnconfirmed(car)) return null;
  let design = pageDesign(page, car);
  const front = axleOf(design, 'F');
  let leafSwapped = false;
  const patch: Partial<ChassisDesign> = {};
  if (front.layout === 'live-axle') {
    if (front.solidLateral === 'leaf') {
      patch.solidLateralF = 'panhard';
      leafSwapped = true;
    }
  } else if (front.steeringGear !== 'rack') {
    // An independent axle's box is decision 20's centre link, unconfirmed on every car (see the header).
    patch.steeringGearF = 'rack';
  }
  const assist = car ? SCENE_ASSIST[car.link.car] : undefined;
  if (assist) patch.assistF = assist;
  if (Object.keys(patch).length) design = editChassis(design, patch);
  try {
    if (!evaluateSteering(chassisToSpec(design))) return null;
  } catch {
    return null;
  }
  const example = car ? (STEERING_EXAMPLES.find((e) => e.id === car.link.car) ?? null) : null;
  return { design, leafSwapped, example };
}

/** One knuckle of the comparison: its kingpin offset at the hub and what the drive puts on it. */
export interface KnuckleRow {
  kind: KnuckleKind | 'double-wishbone';
  /** Kingpin offset at the hub, m. */
  kingpinOffsetM: number;
  /** Moment about one steering axis from the drive force at STEER_LEVEL_G, N·m (evaluate-steering.ts). */
  spindleNm: number;
}

/**
 * The strut knuckles of a front-driven MacPherson car side by side (the plan's step 4: plain, RevoKnuckle, dual-axis)
 * and the same car on the designer's double wishbones: the kingpin offset at the hub each gives and the tug of the
 * drive on it. Null where the front is not a driven strut.
 */
export function knuckleRows(design: ChassisDesign): KnuckleRow[] | null {
  const front = axleOf(design, 'F');
  if (front.layout !== 'macpherson') return null;
  const rows: KnuckleRow[] = [];
  const one = (kind: KnuckleRow['kind'], d: ChassisDesign): void => {
    const spec: ChassisSpec = chassisToSpec(d);
    const perf = evaluateSteering(spec);
    if (!perf || !Number.isFinite(perf.spindleNm)) return;
    rows.push({ kind, kingpinOffsetM: kinematicsOf(spec).kingpinOffset, spindleNm: perf.spindleNm });
  };
  try {
    for (const k of KNUCKLES) one(k, k === front.knuckle ? design : editChassis(design, { knuckleF: k }));
    one('double-wishbone', editChassis(design, { layoutF: 'double-wishbone' }));
  } catch {
    return null;
  }
  return rows.length === KNUCKLES.length + 1 ? rows : null;
}

export { STEER_LEVEL_G };
