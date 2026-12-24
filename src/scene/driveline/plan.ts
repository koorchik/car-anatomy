// Where every part of a driveline stands in its car (stage V6a): the plan DrivelineModel draws from. Everything a record
// says is taken from it: the inner joints and the propshaft's points (DrivelineGeometry), the wheelbase, the tracks and
// the tyres, and where the record has the engine placed (CarPackaging), the gearbox's own shafts and final drive through
// gearbox-place.ts. What no record says is estimated here, in one place, and the plan lists it (`estimated`): where the
// engine of a car without packaging stands, the front propshaft of a car with a transfer case, and the way forward from a
// coupling behind the gearbox when its record gives none.
//
// Front-axle frame of the car (x forward, y left, z up, metres, the origin on the road under the front axle). No three.js
// of its own, but gearbox-place.ts brings it along, so only the main thread, scripts and tests import this.

import { centreBodyOf, hungAxle, type CentreBody } from '../../drive-layout/driveline-frame.ts';
import type { AxleDevice, AxleName, Driveline, DrivenAxle } from '../../drivetrain/driveline-record.ts';
import type { DiffDevice } from '../../drivetrain/diff-rig.ts';
import type { DrivelineGeometry } from '../../drivetrain/drive-car.ts';
import { dctFrame } from '../../drivetrain/layouts/dct.ts';
import { transaxleFrame, type GearboxPoint } from '../../drivetrain/layouts/transaxle.ts';
import { shaftChain, type ShaftChain } from '../../drivetrain/propshaft-chain.ts';
import type { GearboxSpec } from '../../drivetrain/spec.ts';
import { CRANKCASE_BORES } from '../../engine/envelope.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { Metres, Millimetres } from '../../shared/units.ts';
import { carPoint, type CarPackaging, type CarPoint, type CarRecord, type Vec3 } from '../../vehicle/car.ts';
import { boxFrame, gearboxToCar } from '../../vehicle/gearbox-place.ts';
import { engineBoxInCar, wheelCentre } from '../../vehicle/packaging.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import type { ShellCar } from '../car/body-shell.ts';
import { OVERDRIVEN_PINIONS, overdrivenRatio, vectoringPlan, type VectoringPlan } from './vectoring-plan.ts';

/** The records a driveline is drawn from. */
export interface DrivelineInputs {
  car: CarRecord;
  driveline: Driveline;
  engine: Engine;
  /** The gearbox as its record has it, with a transaxle's own final drive in it (not the core's box without one). */
  gearbox: GearboxSpec;
  /** Driven axles that are one beam from wheel to wheel, their shafts inside it; no record of a car says so. */
  solidAxles?: readonly AxleName[];
  /**
   * The inner joints of a car with one driven axle, left and right, in place of the record's pair: a scene that tries
   * halfshafts of other lengths (torque-steer.ts).
   */
  innerJoints?: readonly [Vec3, Vec3];
  /**
   * A halfshaft a dog cuts where the drawn link does not say it: a drivetrain design whose coupling stands behind the
   * gearbox in the place of centre gears (design-inputs.ts). The link's own decoupler comes first.
   */
  cut?: { axle: AxleName; side: 'left' | 'right' };
}

/** Teeth of the final drive as drawn: the gears are cut from these, so they mesh whatever the published ratio rounds to. */
export type FinalPlan =
  | { kind: 'bevel'; teeth: [number, number] }
  /** Parallel shafts: the gearbox's own two gears, and the way from the case's middle to the pinion's axis, m (forward, up). */
  | {
      kind: 'helical';
      teeth: [number, number];
      module: number;
      helix: number;
      pressureAngle: number;
      shift: [number, number];
      faceMm: number;
      /** The ring gear's middle to the car's left of the case's, m, and whether it stands with its front to the right. */
      ringY: number;
      facesRight: boolean;
      pinion: [number, number];
      /** The pinion's shaft from its middle, mm along the gears' own Z; absent: on into the gearbox, away from the engine. */
      shaftMm?: readonly [number, number];
    };

/** A reduction in a wheel's hub: a spur pair whose pinion, on the halfshaft, stands straight above the wheel's axis. */
export interface HubPlan {
  /** Pinion and gear, the nearest to the record's ratio. */
  teeth: [number, number];
  module: number;
  /** The halfshaft runs this far above the wheel's axis: the gears' centre distance, m. */
  riseM: number;
}

export interface DrivePlan {
  /** Middle of the differential's case. */
  centre: Vec3;
  /** Inner and outer joints of the halfshafts, left and right. */
  inner: [Vec3, Vec3];
  outer: [Vec3, Vec3];
  final: FinalPlan;
  /** The pinion comes from behind the axle (a front axle's), not from ahead of it. */
  pinionBehind: boolean;
  /** Where the pinion's flange stands, m from the axle's middle; null: the pinion is cut on a shaft of the gearbox. */
  flangeM: number | null;
  /** Of the differential; null for the two clutches that stand in its place. */
  device: DiffDevice | null;
  /** The device is a viscous coupling, drawn as the plate pack it is. */
  viscous: boolean;
  /** The clutches for each wheel: in place of the differential, or beside an open one. */
  vectoring: VectoringPlan | null;
  /** The final drive and the differential sit in the gearbox's case. */
  inBox: boolean;
  /** The drive comes through a coupling bolted to the housing in place of its nose. */
  coupled: boolean;
  /** A beam axle: the housing, both tubes and the wheels move as one. */
  solid: boolean;
  /** Reductions in the hubs, null without them. Their one mesh turns the halfshafts against the wheels. */
  hub: HubPlan | null;
  /** The hubs let go of the halfshafts together with the part-time dog. */
  freewheel: boolean;
  /** The halfshaft a dog cuts between the differential and its inner joint (decoupler-unit.ts); absent: neither. */
  cut?: 'left' | 'right';
}

export interface AxlePlan {
  which: AxleName;
  wheels: [Vec3, Vec3];
  tyre: { radiusMm: number; widthMm: number; rimMm: number };
  /** Null on an axle that is not driven. */
  drive: DrivePlan | null;
}

export interface CentrePlan {
  /** The centre unit's point: a transaxle's output, the transfer case, or the bevel box of a coupling car. */
  at: Vec3;
  /** 'through': one shaft on to the rear axle with nothing on it, as a twin-clutch axle needs. */
  kind: 'gears' | 'coupling' | 'through';
  /** The drive leaves a transverse box by a bevel box at the front axle. */
  bevelBox: boolean;
  transfer: boolean;
  lock: boolean;
  /** Middle of the coupling's plate pack, null without one. */
  coupling: Vec3 | null;
  /** The axle the coupling hangs on, null without one. */
  hung: AxleName | null;
  /** The body the car's own link has beyond the centre gears and the wet coupling (driveline-frame.ts). */
  body: CentreBody | null;
  /** Where the shaft to a separate front axle leaves beside the centre line; null when it runs in line. */
  frontOutput: Vec3 | null;
  /** The coupling stands at the rear end of a longitudinal gearbox, round `at` (`place: 'gearbox'` of the record); absent: at its axle. */
  atGearbox?: true;
  /** The way forward the record gives (DrivelineGeometry.frontShaft); absent: a plain shaft in line, as the plan estimates it. */
  forward?: ForwardPlan;
}

/** How the drive comes from the unit behind a gearbox to the front final drive in the gearbox's own case. */
export type ForwardPlan =
  /** A thin shaft inside the box's output shaft, which is then hollow. */
  | { kind: 'inside' }
  /** A tube beside the box, with a pair of spur gears at each end: from the unit to it and from it to the pinion's shaft. */
  | { kind: 'side'; pairs: [SpurPlan, SpurPlan] };

/** Two spur gears, one on the tube beside the box and the other on the middle line, alike unless the record gives their teeth. */
export interface SpurPlan {
  /** Middle of the gear on the tube and of the one it meshes with, on the unit or on the pinion's shaft. */
  tube: Vec3;
  mate: Vec3;
  /** The gear on the tube, then its mate. */
  teeth: [number, number];
  module: number;
}

export interface ShaftPlan {
  /** The axle it drives. */
  axle: AxleName;
  chain: ShaftChain;
  radiusMm: number;
  /** The way forward this shaft is, when the record gives it; absent: a shaft of any other car. */
  forward?: ForwardPlan['kind'];
}

/** What stands in the car whatever turns its wheels: an engine with its gearbox (DrivelinePlan) or motors (electric-plan.ts). */
export interface CarPlan {
  /** x of the middle of the wheelbase: the model's origin. */
  midX: number;
  front: AxlePlan;
  rear: AxlePlan;
  centre: CentrePlan | null;
  shafts: ShaftPlan[];
  /** The car its body is drawn from. */
  shell: ShellCar;
  estimated: readonly string[];
}

export interface DrivelinePlan extends CarPlan {
  /** The car with a place for its engine, the record's or the estimated one. */
  placed: CarRecord;
  /** Height the engine's pan keeps above, m: the top of a separate front axle's housing under it; 0 without one. */
  panOverM: number;
  /** What is estimated: the engine's place, the front propshaft's or the way forward no record gives, the size of the hub gears and which side of the wheel's axis the halfshaft is. */
  estimated: Array<'engine' | 'front-shaft' | 'hubs'>;
}

/** Whether an engine with its gearbox stands in the planned car, not motors on its axles. */
export const hasEngine = (plan: CarPlan): plan is DrivelinePlan => 'placed' in plan;

/** The outer joint stands this far inboard of the wheel's centre, m, as on the AWD and the differential pages. */
export const OUTER_JOINT_IN_M = 0.08;
/** Behind a hub reduction the joint stands further in: its case is between the joint and the brake, m. */
const HUB_JOINT_IN_M = 0.14;
/** Hub gears [illustration: no record publishes them]: the pinions tried, the module, mm, and the case's wall and gap. */
const HUB_PINIONS: readonly [number, number] = [13, 18];
const HUB_MODULE = 4;
const HUB_WALL = 16;
/** Where a front pinion's flange stands behind its axle when no record says, m [estimate, as the rear ones are given]. */
const FRONT_FLANGE_M = 0.22;
/** Past the centre unit's point its housing reaches this far back; the first joint of the shaft stands behind it, m. */
const BEHIND_CENTRE_M = 0.21;
/** The middle of a coupling behind the propshaft's end, where the pinion's nose would be, m. */
const COUPLING_BEHIND_M = 0.09;
/** The output to a separate front axle beside and below the middle of the transfer case, m [estimate]. */
const FRONT_OUTPUT: Vec3 = [0.1, 0.17, -0.1];
/** A longitudinal engine without a place in its record: its middle behind the front axle, and its pan over the road, m. */
const ENGINE_BEHIND_AXLE_M = 0.08;
const PAN_OVER_ROAD_M = 0.3;

/**
 * A unit behind a longitudinal gearbox, as the drawing sizes it (train.ts, gearbox-coupling.ts), m: its middle stands at
 * least UNIT_BEHIND_CASE_M behind the case's back wall, and the gear for a shaft beside the box from SIDE_GEAR_AHEAD_M[0]
 * to [1] ahead of that middle, between the wall and the unit's drum.
 */
const UNIT_BEHIND_CASE_M = 0.13;
const SIDE_GEAR_AHEAD_M: readonly [number, number] = [0.086, 0.112];
/** Behind the crown wheel and the pinion's own teeth there is room for a gear on its shaft from here on, m from the axle. */
export const PINION_GEAR_BEHIND_M = 0.118;
/** A pinion's shaft reaches this far past the middle of that gear, its half width; a thin shaft from inside the box meets it this far behind the axle, m. */
const PAST_GEAR_M = 0.007;
const INSIDE_FLANGE_M = 0.125;
/** Module of the spur pairs at the ends of a side shaft, mm, near enough: their teeth fill the way between the shafts [illustration]. */
const SIDE_MODULE = 2.75;
/** Where a shaft inside the box starts ahead of the unit's middle, m: in the wall of a coupling's drum, on its hub, or at the front output of centre gears. */
const INSIDE_FROM_M: Readonly<Record<AxleName | 'none', number>> = { rear: 0.044, front: 0.03, none: 0.1 };
/** Radii of a shaft inside the box and of a tube beside it, mm [illustration: no record publishes them]. */
const FORWARD_R = { inside: 9, side: 18 } as const;

/** Room over a separate front axle's middle for its housing, with the crown wheel in it (axle-unit.ts), m, as drawn. */
const AXLE_HOUSING_R_M = 0.125;

const BACKWARD: Vec3 = [-1, 0, 0];
const FORWARD: Vec3 = [1, 0, 0];

const notDrawn = (d: Driveline, what: string): Error => new Error(`${d.car}: ${what} not drawn yet (stage V6c)`);

/** Teeth whose ratio is nearest to a published one, for a pair whose teeth are not. */
export function drawnTeeth(ratio: number, pinions: readonly [number, number] = [9, 13]): [number, number] {
  let best: [number, number] = [pinions[0], Math.round(pinions[0] * ratio)];
  const off = ([p, c]: [number, number]): number => Math.abs(c / p - ratio);
  for (let p = pinions[0] + 1; p <= pinions[1]; p++) {
    const pair: [number, number] = [p, Math.round(p * ratio)];
    if (off(pair) < off(best) - 1e-9) best = pair;
  }
  return best;
}

/** The spur pair of a hub reduction, as big as stands inside the rim (`rimMm`, its radius) with its case. */
function hubPlan(ratio: number, rimMm: number): HubPlan {
  const [p, g] = drawnTeeth(ratio, HUB_PINIONS);
  // From the wheel's axis up to the pinion's tips: the centre distance, the pinion's radius and its addendum, in modules.
  const module = Math.min(HUB_MODULE, (rimMm - HUB_WALL - 24) / ((p + g) / 2 + p / 2 + 1));
  return { teeth: [p, g], module, riseM: (module * (p + g)) / 2 / 1000 };
}

export function deviceOf(d: Driveline, device: AxleDevice): { device: DiffDevice | null; viscous: boolean } {
  switch (device.kind) {
    case 'open':
    case 'plate':
    case 'helical':
    case 'locked':
      return { device: device.kind, viscous: false };
    case 'torsen':
      return { device: 'helical', viscous: false };
    case 'viscous':
      return { device: 'plate', viscous: true };
    case 'coupling':
      throw new Error(`${d.car}: a coupling is no device of an axle`);
    case 'twin-clutch':
      if (d.driven !== 'both') throw new Error(`${d.car}: a twin-clutch axle takes its drive from another driven axle`);
      return { device: null, viscous: false };
    case 'superposition':
      return { device: 'open', viscous: false };
  }
}

/** The gearbox has its final drive in its own case. */
export const finalDriveInBox = (spec: GearboxSpec): boolean => spec.kind === 'dct' || !!spec.finalDrive;

/** The differential's middle in the gearbox's frame, mm. */
const diffCentre = (spec: GearboxSpec): GearboxPoint => (spec.kind === 'dct' ? dctFrame(spec) : transaxleFrame(spec)).diff.centre;

/** Packaging that says only where the engine stands; the bay is the engine's own box, for a body shell that asks for one. */
function packagingAt(car: CarRecord, engine: Engine, crankFront: CarPoint): CarPackaging {
  const rough: CarPackaging = {
    crankFront, bay: { min: crankFront, max: crankFront }, exhaustExit: { at: carPoint((-car.body.wheelbaseM - 0.8) as Metres, 0 as Metres, 0.3 as Metres), side: 'centre' }, fuelTank: null, radiator: null, intercooler: null,
  };
  return { ...rough, bay: engineBoxInCar({ ...car, packaging: rough }, engine) };
}

/**
 * Where the engine of a car without packaging stands [estimate]. A transaxle settles it: its differential must come to the
 * record's inner joints. A longitudinal engine with a gearbox behind it stands over the front axle, its pan clear of the
 * road, no lower than the shaft it drives.
 */
function estimatedCrankFront({ car, driveline, engine, gearbox }: DrivelineInputs): CarPoint {
  const atOrigin: CarRecord = { ...car, packaging: packagingAt(car, engine, carPoint(0 as Metres, 0 as Metres, 0 as Metres)) };
  const joint = driveline.driveline.diffOutputs[car.mount.position === 'front' ? 'front' : 'rear'];
  if (finalDriveInBox(gearbox) && joint) {
    const frame = boxFrame(gearbox);
    const toCar = gearboxToCar(atOrigin, engine, frame.bellhousing);
    const c = toCar(diffCentre(gearbox));
    const left = Math.max(...frame.stubs.map((s) => toCar(s)[1]));
    return carPoint((joint[0] - c[0]) as Metres, (car.mount.axis === 'transverse' ? joint[1] - left : 0) as Metres, (joint[2] - c[2]) as Metres);
  }
  const box = engineBoxInCar(atOrigin, engine);
  // Over a front axle of its own, whose housing stands under the crankcase.
  const crankcase = (engine.r + CRANKCASE_BORES * engine.spec.bore) / 1000;
  const overAxle = joint ? joint[2] + AXLE_HOUSING_R_M + crankcase : 0;
  const z = Math.max(PAN_OVER_ROAD_M - box.min[2], driveline.driveline.propshaft?.points[0]?.[2] ?? 0, overAxle);
  return carPoint((-ENGINE_BEHIND_AXLE_M - (box.min[0] + box.max[0]) / 2) as Metres, 0 as Metres, z as Metres);
}

/** A helical final drive as the gearbox has it, seen from the car's side; null when its record has no such pair. */
function helicalOf(spec: GearboxSpec, toCar: (p: GearboxPoint) => Vec3, facesRight: boolean): FinalPlan | null {
  const fd = spec.finalDrive;
  const ring = spec.gears.find((g) => g.id === fd?.ring);
  const pinion = spec.gears.find((g) => g.id === fd?.pinion);
  if (!ring || !pinion || ring.cone !== undefined) return null;
  const at = (g: typeof ring): Vec3 => {
    const axis = spec.axes.find((a) => a.id === spec.members.find((m) => m.id === g.member)!.axis)!;
    return toCar([axis.x, axis.y, g.z]);
  };
  const [r, p] = [at(ring), at(pinion)];
  return {
    kind: 'helical', teeth: [pinion.teeth, ring.teeth], module: ring.module, helix: ring.helix, pressureAngle: ring.pressureAngle, shift: [pinion.shift, ring.shift], faceMm: ring.faceWidth,
    ringY: r[1] - toCar(diffCentre(spec))[1], facesRight, pinion: [p[0] - r[0], p[2] - r[2]],
  };
}

/** Published teeth, or the gearbox's own crown wheel and pinion, or the nearest to the ratio. */
function bevelTeeth(axle: DrivenAxle, spec: GearboxSpec, inBox: boolean): [number, number] {
  // Geared to run ahead of the wheels, whatever teeth the other axle's pace would take.
  if (axle.device.kind === 'twin-clutch') return drawnTeeth(overdrivenRatio(axle, axle.device.overspeed), OVERDRIVEN_PINIONS);
  if (axle.finalDrive.teeth) return axle.finalDrive.teeth;
  const fd = spec.finalDrive;
  const crown = inBox && fd ? spec.gears.find((g) => g.id === fd.ring) : undefined;
  const pinion = crown && spec.gears.find((g) => g.id === fd!.pinion);
  return crown?.cone !== undefined && pinion ? [pinion.teeth, crown.teeth] : drawnTeeth(axle.finalDrive.ratio);
}

/**
 * A pair of gears between a tube's end and the middle line `axis` (y, z), square to the car at `x`: alike ones, or the
 * record's `own` teeth, the middle line's first.
 */
function spurPair(x: number, tube: Vec3, axis: readonly [number, number], car: string, own?: [number, number]): SpurPlan {
  const apart = Math.hypot(tube[1] - axis[0], tube[2] - axis[1]) * 1000;
  const teeth = Math.round(apart / SIDE_MODULE);
  if (teeth < 18) throw new Error(`${car}: the shaft beside the gearbox (driveline.frontShaft) ends ${apart.toFixed(0)} mm from the middle line, too near for a pair of gears`);
  const [mate, side] = own ?? [teeth, teeth];
  return { tube: [x, tube[1], tube[2]], mate: [x, axis[0], axis[1]], teeth: [side, mate], module: (2 * apart) / (side + mate) };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The two wheels of an axle where the record puts them, left and right, and the size of their tyres. */
export function wheelsOf(car: Pick<CarRecord, 'body' | 'tyre'>, which: AxleName): Pick<AxlePlan, 'wheels' | 'tyre'> {
  const wheels: [Vec3, Vec3] = [wheelCentre(car, which, 'left'), wheelCentre(car, which, 'right')];
  const size = parseTyreSize(which === 'rear' ? (car.tyre.sizeRear ?? car.tyre.size) : car.tyre.size);
  return { wheels, tyre: { radiusMm: wheels[0][2] * 1000, widthMm: size.widthMm, rimMm: size.rimIn * 12.7 } };
}

/**
 * The plan of a driveline: one driven axle, centre gears, a coupling or a viscous unit to the other axle, a dog, or one
 * shaft to both. Motors on the axles have a plan of their own (electric-plan.ts).
 */
export function planDriveline(inputs: DrivelineInputs): DrivelinePlan {
  const { car, driveline: d, engine, gearbox } = inputs;
  if ('motors' in d.power) throw new Error(`${d.car}: motors on the axles have a plan of their own (electric-plan.ts)`);
  if (d.link?.kind === 'none') throw notDrawn(d, 'a drive without anything between the axles is');
  if (inputs.innerJoints && d.driven === 'both') throw new Error(`${d.car}: other inner joints are for a car with one driven axle`);
  const hung = hungAxle(d.link);
  const estimated: DrivelinePlan['estimated'] = [];
  if (!car.packaging) estimated.push('engine');
  const placed: CarRecord = car.packaging ? car : { ...car, packaging: packagingAt(car, engine, estimatedCrankFront(inputs)) };
  const inCase = finalDriveInBox(gearbox);
  const boxAxle: AxleName = car.mount.position === 'front' ? 'front' : 'rear';
  const toCar = gearboxToCar(placed, engine, inCase ? boxFrame(gearbox).bellhousing : 0 as Millimetres);
  // From the unit between the axles to the pinion, whichever way the record lists them.
  const recorded = d.driveline.propshaft?.points ?? null;
  const atGearbox = d.link?.kind === 'coupling' && d.link.place === 'gearbox';
  // A coupling whose record is silent about the way forward gets the shaft inside the box, in line.
  const wayForward = d.driveline.frontShaft ?? (atGearbox ? 'inside' : undefined);
  let points = recorded && hung === 'front' && !atGearbox && recorded[0]![0] > recorded.at(-1)![0] ? [...recorded].reverse() : recorded;
  if (wayForward) {
    // With the coupling at its axle there is no unit behind the box for a way forward to start from.
    if (hung && !atGearbox) throw notDrawn(d, `a way forward (driveline.frontShaft) with a coupling that does not stand behind the gearbox (place: 'gearbox') is`);
    // The unit stands behind a longitudinal box that has the front final drive in its case, and its propshaft runs back.
    if (!(inCase && boxAxle === 'front' && car.mount.axis === 'longitudinal' && d.front && d.rear)) throw notDrawn(d, `a ${atGearbox ? 'coupling' : 'shaft forward'} behind a gearbox other than a front-engined car's longitudinal one with the final drive in its case is`);
    if (!points) throw new Error(`${d.car}: a drive to both axles needs the propshaft's points`);
    if (!d.driveline.frontShaft) estimated.push('front-shaft');
    const caseBack = toCar([0, 0, (gearbox.kind === 'dct' ? dctFrame(gearbox) : transaxleFrame(gearbox)).back])[0];
    const [first, ...rest] = points as [CarPoint, ...CarPoint[]];
    const front = d.driveline.diffOutputs.front;
    const x = Math.min(first[0], caseBack - UNIT_BEHIND_CASE_M);
    // A shaft inside the box is on one axis with the pinion, and so is the unit it comes from.
    points = [wayForward === 'inside' && front ? [x as Metres, 0 as Metres, front[2]] : [x as Metres, first[1], first[2]], ...rest];
  }

  const drivePlan = (which: AxleName, axle: DrivenAxle, wheels: [Vec3, Vec3], rimMm: number): DrivePlan => {
    const given = d.driveline.diffOutputs[which];
    if (!given) throw new Error(`${d.car}: the driven ${which} axle has no inner joints (driveline.diffOutputs)`);
    const solid = inputs.solidAxles?.includes(which) ?? false;
    const hub = axle.hubRatio === null ? null : hubPlan(axle.hubRatio, rimMm);
    if (hub && !estimated.includes('hubs')) estimated.push('hubs');
    const joinZ = wheels[0][2] + (hub?.riseM ?? 0);
    const joinIn = hub ? HUB_JOINT_IN_M : OUTER_JOINT_IN_M;
    // A beam's shafts are straight, so hub reductions lift the whole beam over its wheels' axis.
    const joint: Vec3 = hub && solid ? [given[0], given[1], joinZ] : given;
    const inBox = inCase && which === boxAxle;
    const helical = axle.finalDrive.kind === 'helical' && inBox ? helicalOf(gearbox, toCar, car.mount.front === 'right') : null;
    const vectoring = vectoringPlan(axle.device);
    if (helical && vectoring?.kind === 'twin-clutch') throw new Error(`${d.car}: the gearbox's own final drive has no overspeed for a twin clutch`);
    // A transverse box has its differential to one side; a crown wheel's pinion stands on the car's middle.
    const centre: Vec3 = [joint[0], helical ? toCar(diffCentre(gearbox))[1] : 0, joint[2]];
    const front = which === 'front';
    // The middle of a transaxle's case tells which side of the crown wheel its pinion is on.
    const pinionBehind = inBox ? toCar([0, 0, transaxleMiddle(gearbox)])[0] < joint[0] : front;
    const coupled = hung === which && !atGearbox;
    const cut = d.link?.kind === 'coupling' && hung === which ? d.link.decoupler : inputs.cut?.axle === which ? inputs.cut.side : undefined;
    if (cut && (solid || hub || vectoring)) throw notDrawn(d, 'a cut halfshaft of a beam axle, with hub reductions or beside a clutch for each wheel is');
    const forward = !front || !wayForward ? null : wayForward === 'inside' ? INSIDE_FLANGE_M : Math.max(PINION_GEAR_BEHIND_M, joint[0] - wayForward.points.at(-1)![0]) + PAST_GEAR_M;
    const flange = forward ?? (inBox ? null : front ? (coupled && points ? joint[0] - points.at(-1)![0] - COUPLING_BEHIND_M : FRONT_FLANGE_M) : points ? points.at(-1)![0] - joint[0] - (coupled ? COUPLING_BEHIND_M : 0) : null);
    return {
      centre,
      inner: inputs.innerJoints ? [...inputs.innerJoints] : [joint, [joint[0], -joint[1], joint[2]]],
      outer: [[wheels[0][0], wheels[0][1] - joinIn, joinZ], [wheels[1][0], wheels[1][1] + joinIn, joinZ]],
      final: helical ?? { kind: 'bevel', teeth: bevelTeeth(axle, gearbox, inBox) },
      pinionBehind,
      flangeM: flange,
      ...deviceOf(d, axle.device),
      vectoring,
      inBox,
      coupled,
      solid,
      hub,
      freewheel: d.link?.kind === 'dog' && d.link.freewheelHubs && d.link.primary !== which,
      ...(cut ? { cut } : {}),
    };
  };
  const axlePlan = (which: AxleName): AxlePlan => {
    const { wheels, tyre } = wheelsOf(car, which);
    const axle = d[which];
    return { which, wheels, tyre, drive: axle ? drivePlan(which, axle, wheels, tyre.rimMm) : null };
  };
  const front = axlePlan('front');
  const rear = axlePlan('rear');

  // A locked centre is how the core writes one shaft to both axles (THROUGH_SHAFT): there are no gears to draw.
  const through = d.link?.kind === 'centre' && d.link.centre.device.kind === 'locked';
  // From a transverse box a bevel pair at its final drive turns the drive back, and the shaft to the front axle is the box's own.
  const bevelBox = (hung === 'rear' && !atGearbox) || (through && front.drive?.final.kind === 'helical');
  const shafts: ShaftPlan[] = [];
  let centre: CentrePlan | null = null;
  // A front axle driven alone from a gearbox away from it has the car's one shaft (a drivetrain design, design-inputs.ts).
  const frontAlone = d.link === null && front.drive !== null && !front.drive.inBox;
  const far: AxleName = atGearbox ? 'rear' : (hung ?? (frontAlone ? 'front' : 'rear'));
  const farDrive = (far === 'front' ? front : rear).drive;
  // A beam lifted by its hubs takes the shaft's end up with its pinion.
  const lift = farDrive?.solid && farDrive.hub ? farDrive.centre[2] - d.driveline.diffOutputs[far]![2] : 0;
  const path = points?.map((p, k): Vec3 => (k === points.length - 1 ? [p[0], p[1], p[2] + lift] : p));
  const farShaft = d[far]?.shaft;
  // The axle in the gearbox's own case needs no shaft to it, unless something hangs it there.
  if (path && farDrive && farShaft && (hung !== null || !farDrive.inBox)) {
    const [c, end] = [farDrive.centre, path.at(-1)!];
    const out = unit([c[0] - end[0], c[1] - end[1], c[2] - end[2]]);
    const behindUnit = d.link !== null && (hung === null || atGearbox) && !bevelBox;
    shafts.push({ axle: far, chain: shaftChain(path, farShaft, far === 'front' ? FORWARD : BACKWARD, out, (behindUnit ? BEHIND_CENTRE_M : undefined) as Metres | undefined), radiusMm: farShaft.tubeOuterMm / 2 });
  }
  if (d.link) {
    if (!path) throw new Error(`${d.car}: a drive to both axles needs the propshaft's points`);
    const at = path[0]!;
    const end = path.at(-1)!;
    // A front axle of its own takes its shaft from beside the gearbox; one in the gearbox's case from in line with it.
    const beside = hung === null && front.drive !== null && !front.drive.inBox;
    centre = {
      at,
      kind: hung ? 'coupling' : through ? 'through' : 'gears',
      bevelBox,
      transfer: d.transfer !== null,
      lock: d.link.kind === 'centre' && d.link.centre.lock,
      // Between the propshaft and the pinion, on the nose of the axle that hangs there.
      coupling: atGearbox ? at : hung ? [end[0] + (hung === 'front' ? 1 : -1) * COUPLING_BEHIND_M, end[1], end[2]] : null,
      hung,
      body: centreBodyOf(d.link),
      frontOutput: beside ? [at[0] + FRONT_OUTPUT[0], at[1] + FRONT_OUTPUT[1], at[2] + FRONT_OUTPUT[2]] : null,
      ...(atGearbox ? { atGearbox } : {}),
    };
    if (wayForward && front.drive) shafts.push(shaftForward(d.car, wayForward, centre, front.drive));
    else if (!hung && !bevelBox && d.front?.shaft && front.drive) {
      const f = front.drive;
      const flange: Vec3 = [f.centre[0] - (f.flangeM ?? 0.14), 0, f.centre[2]];
      const start: Vec3 = centre.frontOutput ?? [at[0] + 0.1, at[1], at[2]];
      if (centre.frontOutput) estimated.push('front-shaft');
      const shaft = d.front.shaft;
      shafts.push({ axle: 'front', chain: shaftChain([start, flange], shaft, [1, 0, 0], [1, 0, 0]), radiusMm: shaft.tubeOuterMm / 2 });
    }
  }
  const under = front.drive && !front.drive.inBox ? front.drive.centre[2] + AXLE_HOUSING_R_M : 0;
  return { midX: -car.body.wheelbaseM / 2, front, rear, centre, shafts, placed, shell: placed, panOverM: under, estimated };
}

/** The way from the unit behind a gearbox to the front pinion. Writes what it is into the centre's plan. */
function shaftForward(car: string, way: NonNullable<DrivelineGeometry['frontShaft']>, centre: CentrePlan, front: DrivePlan): ShaftPlan {
  const { at } = centre;
  const [x, , z] = front.centre;
  const plain = { ujoints: 0, couplingNmPerRad: null } as const;
  if (way === 'inside') {
    centre.forward = { kind: 'inside' };
    const start: Vec3 = [at[0] + INSIDE_FROM_M[centre.hung ?? 'none'], at[1], at[2]];
    return { axle: 'front', chain: shaftChain([start, [x - INSIDE_FLANGE_M, 0, z]], plain, FORWARD, FORWARD), radiusMm: FORWARD_R.inside, forward: 'inside' };
  }
  if (way.points.length !== 2) throw new Error(`${car}: a shaft beside the gearbox (driveline.frontShaft) is drawn as one tube between two points`);
  const [from, to] = way.points as [CarPoint, CarPoint];
  if (from[0] >= to[0]) throw new Error(`${car}: a shaft beside the gearbox (driveline.frontShaft) runs from the unit behind it forward to the pinion`);
  // The record says how far out and how high the tube runs; along the car its gears stand where both ends have room for them.
  const rear = spurPair(clamp(from[0], at[0] + SIDE_GEAR_AHEAD_M[0], at[0] + SIDE_GEAR_AHEAD_M[1]), from, [at[1], at[2]], car, way.teeth);
  const fore = spurPair(Math.min(to[0], x - PINION_GEAR_BEHIND_M), to, [0, z], car);
  centre.forward = { kind: 'side', pairs: [rear, fore] };
  return { axle: 'front', chain: shaftChain([rear.tube, fore.tube], plain, FORWARD, FORWARD), radiusMm: FORWARD_R.side, forward: 'side' };
}

/** The middle of a transaxle's gears, z in its frame, mm. */
const transaxleMiddle = (spec: GearboxSpec): number => {
  const z = spec.gears.filter((g) => g.cone === undefined).map((g) => g.z);
  return (Math.min(...z) + Math.max(...z)) / 2;
};

const unit = (v: Vec3): Vec3 => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};
