// A real car's chassis as the suspension draws it (stage P7-geom): its two independent axles from the templates, set
// on the car's record. The wheels stand on the record's wheelbase and tracks at its tyres' rolling radius, the driven
// axle's halfshafts start at the gearbox's inner joints (DriveCar.driveline.diffOutputs), and the steered axle turns
// to the lock its published turning circle gives. No DOM, no three.js, no text (src/suspension/ rules).
//
// Frames. Records are in the front-axle frame, the chassis in the CG frame (carFrameToCg, car.ts); each axle's corner
// is given in the axle's own frame, origin on the road under the middle of the axle, as every corner of the section.
// An axle's own frame is the CG frame moved along x by `xCg`.
//
// What is the car's and what is typical: the layouts, the turning circle and the anti-roll bars are the maker's
// (ChassisCar.sources). The hardpoints are not published: the strut corner is JTEKT's measured one moved out to the
// car's track, the five-link, the double wishbone and the semi-trailing arm are their templates' typical geometry; masses per corner are the template's 40 kg unsprung
// and the record's weight over the axle (docs/suspension-model.md, the chassis section).

import type { CarPoint } from '../drivetrain/drive-car.ts';
import { Degrees, Kilograms, Metres, Millimetres, type Radians } from '../shared/units.ts';
import { bodyOf, carFrameToCg, carPoint, tyreRadiiM, type CarPoint as RecordPoint, type CarRecord, type CgPoint, type VehicleBody } from '../vehicle/car.ts';
import { drawnRimWidthM, outerDiameterM, parseTyreSize } from '../vehicle/tyre-size.ts';
import { Axle } from './kinematics.ts';
import { CornerSolver } from './solve.ts';
import type { AxlePoint, AxleSpec, CornerLinkage, CornerSpec, KnuckleKind, LayoutId, StrutDamper, Vec3 } from './spec.ts';
import { doubleWishbone, wishboneDefaults } from './templates/double-wishbone.ts';
import { macphersonJtekt } from './templates/macpherson.ts';
import { multilink, multilinkDefaults } from './templates/multilink.ts';
import { aligned, hubTrackM, typicalCamberDeg } from './templates/static-camber.ts';
import { typicalHeightsOn } from './templates/tyre-height.ts';
import { asLinksCorner } from './pivot-links.ts';
import { CornerSteering, type SteeringAssist } from './steering.ts';
import { lockForCircle, middleDiameterM, type PublishedTurning } from './turning-circle.ts';
import { PIVOT_TYPICAL, pivotAxle } from './templates/pivot.ts';
import { typicalCorner } from './templates/typical-corner.ts';
import type { Stated } from '../shared/stated.ts';
import type { CarId } from '../data/ids.ts';

/** An anti-roll bar's section, mm: the outer diameter and, for a tube, its wall. */
export interface BarSize {
  mm: Millimetres;
  wallMm?: Millimetres;
}

/** How one axle of a real car is built: the layouts this stage has. */
export type AxleChoice = { layout: 'macpherson'; knuckle: KnuckleKind; damper?: StrutDamper } | { layout: 'multilink' } | { layout: 'semi-trailing' } | { layout: 'double-wishbone' };

/** What the suspension knows of a real car beyond its shared record (src/data/chassis/<id>.ts). What it says of its
 *  sources comes from the register (src/data/stated/chassis.ts). */
export interface ChassisCar extends Stated {
  /** Shared car id. */
  car: CarId;
  front: AxleChoice;
  rear: AxleChoice;
  /**
   * The published turning circle: 'radius' is the Japanese 最小回転半径, the radius the outer front tyre's contact
   * centre traces; 'kerb-diameter' the diameter the outer front tyre's outer edge traces. It sets the lock of the
   * typical linkage (steerLock).
   */
  turning: PublishedTurning;
  /**
   * What the maker (or a road test) gives of the steering: the overall ratio, steering wheel to road wheels, on centre
   * and where it varies at the lock; or, where only that is given, the turns from lock to lock.
   */
  steering?: { ratioCentre: number; ratioLock?: number } | { turns: number };
  /** What helps the driver turn the wheel, where a document says it; the designer's typical assist when left out. */
  assist?: SteeringAssist;
  /** Anti-roll bars as the maker lists them. */
  antiRollBars: { front: boolean; rear: boolean };
  /** Their sizes, where a document gives them; the typical ones (BAR_TYPICAL_MM) when left out. */
  barSizes?: { front: BarSize; rear: BarSize };
}

/** Bar diameters of a car that has bars but publishes no size, mm: the typical chassis' (an estimate).
 *  @source suspension/typical-bars */
export const BAR_TYPICAL_MM = { front: 22, rear: 16 } as const;

/** The car's bar on one axle: the size its maker gives, else the typical one; 0 mm where the car has none. */
export function barOf(chassis: ChassisCar, which: 'front' | 'rear'): { mm: Millimetres; wallMm: Millimetres } {
  if (!chassis.antiRollBars[which]) return { mm: Millimetres(0), wallMm: Millimetres(0) };
  const size = chassis.barSizes?.[which];
  return { mm: size?.mm ?? Millimetres(BAR_TYPICAL_MM[which]), wallMm: size?.wallMm ?? Millimetres(0) };
}

/** Unsprung mass of a corner, kg: the reference quarter car of the research (typical-corner.ts), not the car's.
 *  @source suspension/typical-corner */
export const UNSPRUNG_KG = 40;

/** The car's wheel as the 3D draws it: from the tyre size, the rim a little narrower than the tyre's section. */
export interface WheelSize {
  /** Free (outer) radius of the tyre, m. */
  outerRadiusM: Metres;
  rimRadiusM: Metres;
  rimWidthM: Metres;
  tyreWidthM: Metres;
}

/** @source suspension/chassis-of-a-car */
export function wheelSize(size: string): WheelSize {
  const s = parseTyreSize(size);
  const tyreWidthM = s.widthMm / 1000;
  return { outerRadiusM: Metres(outerDiameterM(s) / 2), rimRadiusM: Metres((s.rimIn * 0.0254) / 2), rimWidthM: drawnRimWidthM(Metres(tyreWidthM)), tyreWidthM: Metres(tyreWidthM) };
}

/** Where the wheel sweeps relative to its design centre (axle frame, left wheel), for the body's wheel arches. */
export interface WheelSweep {
  /** Farthest any tyre point gets from the axle line in the side view, above the wheel centre or level with it, m. */
  reachM: Metres;
  /** Farthest fore or aft any tyre point gets, m. */
  halfLengthM: Metres;
  /** Nearest any tyre point gets to the car's centre line, m. */
  innerY: Metres;
  /** Highest tyre point above the road, m. */
  topZ: Metres;
}

export interface ChassisAxle {
  which: 'front' | 'rear';
  layout: LayoutId;
  /** The axle line in the CG frame, m: the x of its wheel centres at design. */
  xCg: Metres;
  /** The left corner in the axle's own frame. */
  corner: CornerSpec;
  wheel: WheelSize;
  /** The anti-roll bar's outside diameter, mm; 0 where the axle has none. */
  barMm: Millimetres;
  /** Full lock; null unsteered. */
  lock: SteerLock | null;
  /** The left wheel's sweep over the travel the arches allow for and, steered, over the whole lock. */
  sweep: WheelSweep;
}

export interface CarChassis {
  car: CarRecord;
  /** The suspension's VehicleBody: bodyOf(car), the same mass and split as every other section. */
  body: VehicleBody & { massKg: Kilograms };
  /** Front-axle frame to CG frame (carFrameToCg). */
  toCg: (p: RecordPoint) => CgPoint;
  front: ChassisAxle;
  rear: ChassisAxle;
}

/** Bump travel the wheel arches leave room for above the static wheel, m: typical. @source suspension/travel-range */
export const ARCH_BUMP_M = 0.04;

/** Every lateral position of a corner on links moved by `dy` (out for dy > 0): the same linkage on a wider track. */
export function widenCorner(spec: AxleSpec, dy: Metres): AxleSpec {
  const sh = (p: Vec3): Vec3 => [p[0], p[1] + dy, p[2]];
  const shWheel = (p: Vec3 | 'strut'): Vec3 | 'strut' => (p === 'strut' ? p : sh(p));
  const link = spec.linkage;
  const linkage: CornerLinkage = {
    ...link,
    wishbones: link.wishbones.map((w) => ({ ...w, front: sh(w.front), rear: sh(w.rear), ball: sh(w.ball) })),
    rods: link.rods.map((r) => ({ ...r, body: sh(r.body), knuckle: sh(r.knuckle) })),
    ...(link.strut ? { strut: { ...link.strut, top: sh(link.strut.top), lower: sh(link.strut.lower) } } : {}),
    ...(link.knuckle ? { knuckle: { ...link.knuckle, axisLower: sh(link.knuckle.axisLower), axisUpper: sh(link.knuckle.axisUpper) } } : {}),
  };
  return {
    ...spec,
    track: Metres(spec.track + 2 * dy),
    linkage,
    wheelCentre: sh(spec.wheelCentre),
    spring: { ...spec.spring, body: sh(spec.spring.body), wheel: shWheel(spec.spring.wheel) },
    damper: { ...spec.damper, body: sh(spec.damper.body), wheel: shWheel(spec.damper.wheel) },
    halfshaft: spec.halfshaft ? { ...spec.halfshaft, diffOutput: sh(spec.halfshaft.diffOutput), outerJoint: sh(spec.halfshaft.outerJoint) } : null,
  };
}

/** Rack travel at full lock (m, either way) and both wheels' angles there (rad). */
export interface SteerLock {
  rackM: Metres;
  outerRad: Radians;
  innerRad: Radians;
}

/**
 * The lock of a steered corner that turns the car in its published circle: the rack travel at which the car's common
 * turn centre (turning-circle.ts), with the typical steering arms of its template, puts the middle of the outer front
 * tyre on that circle.
 */
export function steerLock(spec: AxleSpec, turning: PublishedTurning, wheelbaseM: Metres, tyreWidthM: Metres): SteerLock {
  const steering = new CornerSteering(spec);
  const lock = lockForCircle(steering, middleDiameterM(turning, tyreWidthM), wheelbaseM, steering.design.contactY);
  return { rackM: Metres(steering.sign * lock.travel), outerRad: lock.right, innerRad: lock.left };
}

const STEERINGS = new WeakMap<ChassisCar, { steering: CornerSteering; lock: SteerLock }>();

/** The steering of a real car's front corner (the template's arms on the car's track and tyres) and its lock, from the
 *  published turning circle; remembered per car. */
export function carSteering(car: CarRecord, chassis: ChassisCar): { steering: CornerSteering; lock: SteerLock } {
  let hit = STEERINGS.get(chassis);
  if (!hit) {
    const spec = axleSpec(chassis.front, 'front', car, null);
    hit = { steering: new CornerSteering(spec), lock: steerLock(spec, chassis.turning, car.body.wheelbaseM, wheelSize(car.tyre.size).tyreWidthM) };
    STEERINGS.set(chassis, hit);
  }
  return hit;
}

/**
 * Points of the tyre as a cylinder of its free radius and section width, at a solved pose, axle frame: rings at five
 * places across the tread, every 10°.
 * @source suspension/chassis-of-a-car
 */
function tyrePoints(axle: Axle, pose: Float64Array, wheel: WheelSize, out: Vec3[]): void {
  const spec = axle.spec;
  const c = [0, 0, 0];
  axle.knucklePoint(pose, spec.wheelCentre, c);
  const s = [0, 0, 0];
  axle.solver.direction(pose, spec.spinAxis, s);
  // Two directions square to the spin axis: one level (forward when straight), one up.
  const fx = s[1]!;
  const fy = -s[0]!;
  const fl = Math.hypot(fx, fy);
  const f = [fx / fl, fy / fl, 0];
  const u = [s[1]! * f[2]! - s[2]! * f[1]!, s[2]! * f[0]! - s[0]! * f[2]!, s[0]! * f[1]! - s[1]! * f[0]!];
  if (u[2]! < 0) for (let k = 0; k < 3; k++) u[k] = -u[k]!;
  const r = wheel.outerRadiusM;
  for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) {
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * 2 * Math.PI;
      const cf = Math.cos(t) * r;
      const cu = Math.sin(t) * r;
      out.push([
        c[0]! + s[0]! * a * wheel.tyreWidthM + f[0]! * cf + u[0]! * cu,
        c[1]! + s[1]! * a * wheel.tyreWidthM + f[1]! * cf + u[1]! * cu,
        c[2]! + s[2]! * a * wheel.tyreWidthM + f[2]! * cf + u[2]! * cu,
      ]);
    }
  }
}

/** Tyre points of the left wheel over the arches' travel (design and ARCH_BUMP_M of bump) and, steered, the lock.
 *  @source suspension/chassis-of-a-car */
export function sweepPoints(corner: CornerSpec, wheel: WheelSize, lockRackM: Metres | null): Vec3[] {
  const axle = new Axle(corner.axle, { table: false });
  const racks = lockRackM === null ? [0] : [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => k * lockRackM);
  const points: Vec3[] = [];
  for (const travel of [0, ARCH_BUMP_M]) {
    const pose = CornerSolver.identity();
    for (const rack of racks) {
      const res = axle.solver.solve(pose, travel, rack, 40);
      if (!res.ok) throw new Error(`The corner does not solve at ${travel} m of travel and ${rack} m of rack: ${res.worst}`);
      tyrePoints(axle, pose, wheel, points);
    }
  }
  return points;
}

/**
 * A sweep that keeps its numbers in an array of its own and reads them through getters, on purpose. As an object literal
 * of four numbers it came out wrong in about one process in ten on Node 26 (V8 14.6): the literal was right when it was
 * returned, but the optimised code let the next literal share its boxed numbers, so making the rear axle's sweep rewrote
 * the front's, and the body got the rear's arch at the front. How the numbers are accumulated does not matter.
 */
class MeasuredSweep implements WheelSweep {
  /** Reach, half length, inner y, top z. */
  private readonly m = new Float64Array([0, 0, Infinity, -Infinity]);

  constructor(points: Vec3[], centre: Vec3) {
    const m = this.m;
    for (const p of points) {
      const dx = p[0] - centre[0];
      const dz = Math.max(0, p[2] - centre[2]);
      m[0] = Math.max(m[0]!, Math.hypot(dx, dz));
      m[1] = Math.max(m[1]!, Math.abs(dx));
      m[2] = Math.min(m[2]!, p[1]);
      m[3] = Math.max(m[3]!, p[2]);
    }
  }

  get reachM(): Metres {
    return Metres(this.m[0]!);
  }

  get halfLengthM(): Metres {
    return Metres(this.m[1]!);
  }

  get innerY(): Metres {
    return Metres(this.m[2]!);
  }

  get topZ(): Metres {
    return Metres(this.m[3]!);
  }
}

/**
 * The left corner of one axle from the car's choice, in the axle's own frame, before masses. `diffOutput` is the
 * driven axle's inner joint, 'typical' for a driven axle whose joint the template places, null for an undriven one.
 */
function axleSpec(choice: AxleChoice, which: 'front' | 'rear', car: CarRecord, diffOutput: AxlePoint | 'typical' | null): AxleSpec {
  const camberDeg = typicalCamberDeg(choice.layout, which === 'front' ? 'F' : 'R');
  const drawn = uprightAxle(choice, which, car, diffOutput, camberDeg);
  // An arm written as links takes its points from the wheel's plane, so it was aligned before that.
  const spinAxis = choice.layout === 'semi-trailing' ? drawn.spinAxis : aligned(drawn.spinAxis, camberDeg, Degrees(0));
  return { ...drawn, track: which === 'front' ? car.body.trackFrontM : car.body.trackRearM, spinAxis };
}

/** The axle with its wheels upright, their centres where the static camber wants them.
 *  @source suspension/chassis-of-a-car */
function uprightAxle(choice: AxleChoice, which: 'front' | 'rear', car: CarRecord, diffOutput: AxlePoint | 'typical' | null, camberDeg: number): AxleSpec {
  const h = tyreRadiiM(car)[which];
  const track = hubTrackM(which === 'front' ? car.body.trackFrontM : car.body.trackRearM, h, Degrees(camberDeg));
  const { rimIn } = parseTyreSize(which === 'rear' ? (car.tyre.sizeRear ?? car.tyre.size) : car.tyre.size);
  const driven = diffOutput !== null;
  const joint = diffOutput === 'typical' ? null : diffOutput;
  let spec: AxleSpec;
  if (choice.layout === 'macpherson') {
    // JTEKT's measured strut, moved out to the car's track (its own is 1460 mm). The front keeps JTEKT's rack; at the
    // rear its tie rod is a toe link fixed to the body (the template's unsteered strut).
    const jtekt = macphersonJtekt({ wheelCentreZM: h, knuckle: choice.knuckle, steered: which === 'front', damper: choice.damper });
    spec = widenCorner(jtekt, Metres(track / 2 - jtekt.wheelCentre[1]));
  } else if (choice.layout === 'semi-trailing') {
    // The template's typical semi-trailing arm (stage P5) on the car's track, its inner joint out to the gearbox's,
    // written as links as the suspension pages draw it (pivot-links.ts). The pivots keep their height over the wheel
    // centre, as the designer's typical axle does (defaults.ts), so its catalogue and this chassis share the points.
    const typical = PIVOT_TYPICAL['semi-trailing'];
    const pivotZM = h + (typical.pivotZM - typical.wheelCentreZM);
    const arm = pivotAxle({ ...typical, trackM: track, wheelCentreZM: h, pivotZM: Metres(pivotZM), driven, diffOutputYM: joint ? Metres(joint[1]) : typical.diffOutputYM });
    spec = asLinksCorner({ ...arm, spinAxis: aligned(arm.spinAxis, Degrees(camberDeg), Degrees(0)) });
  } else if (choice.layout === 'double-wishbone') {
    // The template's typical double wishbone (the WRX STI's rear, stage C8b), as the designer's typical axle has it.
    const defaults = wishboneDefaults(which);
    spec = doubleWishbone({
      ...defaults,
      ...typicalHeightsOn(defaults, { wheelCentreZM: h, rimIn }),
      trackM: track,
      wheelCentreZM: h,
      driven,
      steered: which === 'front',
      diffOutputYM: joint ? Metres(joint[1]) : defaults.diffOutputYM,
    });
  } else {
    const defaults = multilinkDefaults(which);
    spec = multilink({
      ...defaults,
      ...typicalHeightsOn(defaults, { wheelCentreZM: h, rimIn }),
      trackM: track,
      wheelCentreZM: h,
      driven,
      steered: which === 'front',
      diffOutputYM: joint ? Metres(joint[1]) : defaults.diffOutputYM,
    });
  }
  if (!driven) return { ...spec, driven: false, diff: 'none', halfshaft: null };
  if (!joint) {
    // The typical inner joint, as the designer's typical axle has it (defaults.ts): level with the wheel centre, 0.25 m
    // from the centre line for a strut (JTEKT's template before it is widened) and the multilink's own.
    const d = spec.halfshaft!.diffOutput;
    const y =
      choice.layout === 'macpherson'
        ? 0.25
        : choice.layout === 'semi-trailing'
          ? PIVOT_TYPICAL['semi-trailing'].diffOutputYM
          : choice.layout === 'double-wishbone'
            ? wishboneDefaults(which).diffOutputYM
            : multilinkDefaults(which).diffOutputYM;
    return { ...spec, driven: true, diff: 'body', halfshaft: { ...spec.halfshaft!, diffOutput: [d[0], y, h] } };
  }
  // The inner joint exactly where the gearbox's stub ends.
  return { ...spec, driven: true, diff: 'body', halfshaft: { ...spec.halfshaft!, diffOutput: joint } };
}

/** A point of the car in the frame of the axle that stands at `axleX` of it, m. */
export const carPointToAxle = (p: CarPoint, axleX: Metres): AxlePoint => [p[0] - axleX, p[1], p[2]];

/**
 * The chassis of a car: `drive` is its DriveCar's diffOutputs (front-axle frame), required for the driven axle. The
 * driven axle is the record's (car.drive); four-wheel drive needs both. With `typicalJoints` a driven axle the
 * drivetrain gives no joint for takes the template's typical one (the designer's catalogue does the same): a car whose
 * gearbox the gearbox section does not have yet still has a chassis on the suspension pages and the model stand, while
 * the car overview, which bolts the gearbox on, never asks for it.
 */
export function carChassis(
  car: CarRecord,
  chassis: ChassisCar,
  diffOutputs: { front?: CarPoint; rear?: CarPoint },
  options: { typicalJoints?: boolean } = {},
): CarChassis {
  if (chassis.car !== car.id) throw new Error(`The chassis of ${chassis.car} is not ${car.id}'s`);
  const body = bodyOf(car);
  const toCg = carFrameToCg(car);
  const L = car.body.wheelbaseM;
  const build = (which: 'front' | 'rear'): ChassisAxle => {
    const x = which === 'front' ? 0 : -L;
    const drivenHere = car.drive === 'awd' || (car.drive === 'fwd') === (which === 'front');
    const joint = drivenHere ? diffOutputs[which] : undefined;
    if (drivenHere && !joint && !options.typicalJoints) throw new Error(`${car.id}: the driven ${which} axle has no inner joints (DriveCar.driveline.diffOutputs)`);
    const diffOutput: AxlePoint | 'typical' | null = joint ? carPointToAxle(joint, Metres(x)) : drivenHere ? 'typical' : null;
    const choice = which === 'front' ? chassis.front : chassis.rear;
    const spec = axleSpec(choice, which, car, diffOutput);
    const share = which === 'front' ? body.frontShare : 1 - body.frontShare;
    const wheel = wheelSize(which === 'rear' ? (car.tyre.sizeRear ?? car.tyre.size) : car.tyre.size);
    const typical = typicalCorner(spec);
    const corner: CornerSpec = {
      ...typical,
      sprungKg: Kilograms((body.massKg * share) / 2 - UNSPRUNG_KG),
      unsprungKg: Kilograms(UNSPRUNG_KG),
      tyre: car.tyre.id,
      tyreRadiusM: wheel.outerRadiusM,
      tyreSize: parseTyreSize(which === 'rear' ? (car.tyre.sizeRear ?? car.tyre.size) : car.tyre.size),
    };
    const steered = spec.linkage.rods.some((r) => r.steer);
    const lock = steered ? steerLock(spec, chassis.turning, L, wheel.tyreWidthM) : null;
    const sweep = new MeasuredSweep(sweepPoints(corner, wheel, lock ? lock.rackM : null), spec.wheelCentre);
    return {
      which,
      layout: spec.layout,
      xCg: toCg(carPoint(Metres(x), Metres(0), Metres(0)))[0],
      corner,
      wheel,
      barMm: barOf(chassis, which).mm,
      lock,
      sweep,
    };
  };
  return { car, body, toCg, front: build('front'), rear: build('rear') };
}
