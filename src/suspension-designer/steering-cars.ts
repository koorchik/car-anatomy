// Which car the steering scene (stage P13) shows on a suspension page, as a design, and the comparison of strut knuckles
// it adds on the MacPherson page. The scene takes the page's car (pageDesign) and steers its front axle; the designer's
// chain (chassisToSpec) gives the ChassisSpec the steering rig reads, so the scene and the designer agree.
//
// - An independent front axle is steered by its design's gear: a rack, or a box with a pitman arm, a relay rod and an
//   idler arm (relay-linkage.ts draws it). The Chevrolet Corvair is the page car with such a box: its shop manual names
//   the gear, the linkage, its place ahead of the wheels, 23.5:1 over all and the outer wheel's angle at 20° of the
//   inner one; the lengths of the arms are the site's, chosen to give those figures (templates/double-wishbone.ts).
// - A box whose linkage is another one is not drawn as that: the Volkswagen Beetle's two tie rods start at the arm of
//   its worm-and-roller box, with no idler arm and no relay rod, on an axle of trailing arms the designer cannot build.
//   Its front is a stand-in (PageCar.frontStandIn), so the scene steers it by a rack set to the printed overall ratio and
//   turns, and says so (`gearSwapped`).
// - Decision 20's car for the box was the Mercedes-Benz 190 (build order A1), but no primary source confirmed the W201's
//   gear (src/data/steering-examples.ts), and the scene does not show a car whose gear is unconfirmed and not a rack: the
//   W201 has no steering scene, rather than a rack it never had.
// - A steered solid axle needs a track bar for the drag link to match (the Jeep Wrangler YJ has one beside its leaf
//   springs, per Wikipedia). The solid axle model locates an axle by its leaves or by rods and a track bar, not both, so a
//   leaf-sprung front axle is shown on rods with a Panhard rod (`leafSwapped`); the steering is the same, the springs
//   are not. Its gear is a box (the designer's BOX_GEARS).
// - The assist the designer gives every car (a motor on the column) is not checked for most of them, and for a car older
//   than the first of a kind it is impossible: by Wikipedia («Power steering»), the first production car with power
//   steering was the 1951 Chrysler Imperial and the first with electric assist the 1988 Suzuki Cervo. So a car first
//   built before 1951 starts with none, and one first built before 1988 with hydraulic assist (whether it had any is
//   not checked); `assistBasis` says which, and the panel says it. An assist with a document of its own (or a document
//   that says there is none) stands in the car's design and is taken as it is ('document').

import { STEERING_EXAMPLES } from '../data/steering-examples.ts';
import type { Metres, NewtonMetres } from '../shared/units.ts';
import { evaluateSteering, kinematicsOf } from '../suspension/evaluate-steering.ts';
import type { ChassisSpec } from '../suspension/spec.ts';
import { axleOf, KNUCKLES, type ChassisDesign } from './design.ts';
import { editChassis } from './edit.ts';
import { pageDesign } from './from-setup.ts';
import type { PageCar, SuspensionPage } from './page-cars.ts';
import { chassisToSpec } from './to-spec.ts';
import type { KnuckleKind } from '../suspension/spec.ts';
import { VARIABLE_RAMP_RAD, type SteeringGearKind } from '../suspension/steering.ts';
import { STEER_LEVEL_G } from '../suspension/evaluate-steering.ts';

/** First years of production power steering and of electric assist (Wikipedia, «Power steering»; see the header).
 *  @source suspension/steering-years */
export const FIRST_POWER_STEERING_YEAR = 1951;
/** @source suspension/steering-years */
export const FIRST_ELECTRIC_ASSIST_YEAR = 1988;

/** Where the scene's starting assist comes from: a document about the car, none existed yet, electric did not exist yet, or the designer's
 *  typical one (not checked for the car). */
export type AssistBasis = 'document' | 'before-power' | 'before-electric' | 'typical';

/** The first year in a car's `years` ('1987–1995', '2015–'), or null. */
export const firstYear = (years: string): number | null => {
  const m = /\d{4}/.exec(years);
  return m ? Number(m[0]) : null;
};

export interface SteeringCar {
  design: ChassisDesign;
  /** A leaf-sprung front axle shown on rods with a Panhard rod (see the header). */
  leafSwapped: boolean;
  /** The design's front axle is the designer's stand-in for the car's own (PageCar.frontStandIn). */
  frontStandIn: boolean;
  assistBasis: AssistBasis;
  /** The car's own gear where the scene steers its stand-in front by a rack instead (see the header). */
  gearSwapped: SteeringGearKind | null;
  /** Whether a document names the car's gear. */
  gearStated: boolean;
  /** The car's steering example, when it has one (gear and linkage, what is unverified). */
  example: (typeof STEERING_EXAMPLES)[number] | null;
}

/** Whether a page's car has a gear the scene would have to invent (see the header). */
export function steeringUnconfirmed(car: PageCar | null): boolean {
  const ex = car ? STEERING_EXAMPLES.find((e) => e.id === car.link.car) : undefined;
  return !!ex && ex.linkage !== 'drag-link' && ex.gear !== 'rack' && ex.unverified.includes('gear');
}

/** Turns of the ramp of a variable gear that a gear without one would need for as much: ∫₀^θ of the gain is
 *  θ + (v − 1)·(θ − 2R/3) past the ramp R (steering.ts). */
const RAMP_LOST_RAD = (2 * VARIABLE_RAMP_RAD) / 3;

/** The rack that steers a stand-in front with the printed overall ratio on centre and the printed turns from lock to lock:
 *  its travel per turn, and the gain toward the lock that the stand-in's own arms leave to it. */
function standInRack(design: ChassisDesign, printed: PageCar['steering'] | null): Partial<ChassisDesign> {
  const rack: Partial<ChassisDesign> = { steeringGearF: 'rack', variableRatioF: 1 };
  if (!printed) return rack;
  const now = editChassis(design, rack);
  const perf = evaluateSteering(chassisToSpec(now));
  if (!perf) return rack;
  const rackMmPerRevF = (axleOf(now, 'F').rackMmPerRev * perf.ratioCentre) / printed.ratio;
  const theta = printed.turns * Math.PI;
  const even = (2 * Math.PI * perf.lock.travel * 1000) / rackMmPerRevF;
  return { ...rack, rackMmPerRevF, variableRatioF: 1 + (even - theta) / (theta - RAMP_LOST_RAD) };
}

/** The design the steering scene starts from for a page's car; null where it has no steering scene. */
export function steeringCar(page: SuspensionPage, car: PageCar | null): SteeringCar | null {
  if (steeringUnconfirmed(car)) return null;
  let design = pageDesign(page, car);
  const front = axleOf(design, 'F');
  let leafSwapped = false;
  let gearSwapped: SteeringGearKind | null = null;
  const stated = (field: string): boolean => !!car && !car.unverified.includes(`design.${field}`);
  const patch: Partial<ChassisDesign> = {};
  if (front.layout === 'live-axle') {
    if (front.solidLateral === 'leaf') {
      patch.solidLateralF = 'panhard';
      leafSwapped = true;
    }
  } else if (front.steeringGear !== 'rack' && car?.frontStandIn) {
    gearSwapped = front.steeringGear;
    Object.assign(patch, standInRack(design, car.steering ?? null));
  }
  const year = car ? firstYear(car.link.years) : null;
  let assistBasis: AssistBasis = 'typical';
  if (stated('assistF')) assistBasis = 'document';
  else if (year !== null && year < FIRST_POWER_STEERING_YEAR) {
    patch.assistF = 'none';
    assistBasis = 'before-power';
  } else if (year !== null && year < FIRST_ELECTRIC_ASSIST_YEAR) {
    patch.assistF = 'hydraulic';
    assistBasis = 'before-electric';
  }
  if (Object.keys(patch).length) design = editChassis(design, patch);
  try {
    if (!evaluateSteering(chassisToSpec(design))) return null;
  } catch {
    return null;
  }
  const example = car ? (STEERING_EXAMPLES.find((e) => e.id === car.link.car) ?? null) : null;
  return { design, leafSwapped, frontStandIn: !!car?.frontStandIn, assistBasis, gearSwapped, gearStated: stated('steeringGearF'), example };
}

/** One knuckle of the comparison: its kingpin offset at the hub and what the drive puts on it. */
export interface KnuckleRow {
  kind: KnuckleKind | 'double-wishbone';
  /** Kingpin offset at the hub, m. */
  kingpinOffsetM: Metres;
  /** Moment about one steering axis from the drive force at STEER_LEVEL_G, N·m (evaluate-steering.ts). */
  spindleNm: NewtonMetres;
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
