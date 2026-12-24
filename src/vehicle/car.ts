// A real car as one record that every section reads: the oil page's lap, the gearboxes, the suspensions and the
// whole-car overview. Facts are stored once (src/data/cars/<id>.ts); what a model needs is derived from them here.
// No DOM and no text, so the audio worklet may import it.
//
// Car frame (ISO 8855): x forward, y left, z up, metres. Every point stored in a CarRecord (packaging, profile, seat)
// is in the FRONT-AXLE frame (CarPoint): origin on the road under the middle of the front axle. It does not move when
// the car builder swaps an engine. The suspension's ChassisModel and ChassisSim work in the CG frame (CgPoint: origin on
// the road under the centre of mass); carFrameToCg() and its inverse are the only way between the two, and the compiler
// holds it.
//
// A record is written with plain numbers and becomes a CarRecord in defineCar (define-car.ts), which checks it.

import { Metres, SquareMetres, type Along, type Kilograms, type KilogramSquareMetres, type KmPerH, type Seconds } from '../shared/units.ts';
import type { CgKnown } from './cg-height.ts';
import { drivingMassKg } from './mass.ts';
import { roadLoadCoeffs, type RoadLoad } from './road-load.ts';
import { parseTyreSize, rollingRadiusM } from './tyre-size.ts';
import type { EngineMount, TyreId, VehicleSpec } from './vehicle.ts';
import type { BodyCarId, CarId, ElectricCarId, EngineId, GearboxId } from '../data/ids.ts';
import type { Source } from '../shared/stated.ts';
import type { LayoutId } from '../suspension/spec.ts';

export { DRIVER_KG, drivingMassKg } from './mass.ts';

/** Three numbers of a formula, along the car's axes: a direction, or a point on its way to being named one of the two below. */
export type Vec3 = readonly [number, number, number];

/** A point of a car, in the front-axle frame. */
export type CarPoint = readonly [Metres, Metres, Metres] & Along<'front-axle'>;
/** That point, m, from three numbers of a formula. */
export const carPoint = (x: number, y: number, z: number): CarPoint => [Metres(x), Metres(y), Metres(z)];
/** A point of a car, in the centre-of-mass frame. */
export type CgPoint = readonly [Metres, Metres, Metres] & Along<'cg'>;
/** A box along the car's axes, in the front-axle frame. */
export interface CarBox {
  min: CarPoint;
  max: CarPoint;
}

export interface VehicleBody {
  /** Share of weight on the front axle at rest. */
  frontShare: number;
  /** Centre of mass above the road at rest, m: one height per car, which every section of the site reads. */
  cgHeightM: Metres;
  /** How the height is known (cg-height.ts); every record says it, a design does not. Unless it is a measurement of this
   *  very car, the record lists 'body.cgHeightM' in unverified. */
  cgKnown?: CgKnown;
  wheelbaseM: Metres;
  trackFrontM: Metres;
  trackRearM: Metres;
  /** Whole-vehicle inertias about the whole-vehicle CG, kg·m² (NHTSA where measured); null: from body-estimate.ts. */
  inertia: { ixx: KilogramSquareMetres; iyy: KilogramSquareMetres; izz: KilogramSquareMetres; source: 'nhtsa' | 'maker' | 'estimate' } | null;
  /** Seat point for the comfort measure, front-axle frame. Null: from the wheelbase. */
  seat: CarPoint | null;
  /**
   * The car NHTSA weighed for the split and, where the record has them, the height of the centre of mass and the
   * inertias, as its maker names it, when that is not this car but another of its body (the M3 E30's figures are a
   * 325i's); the article and the body's card say so.
   */
  measuredOn?: string;
}

/** For the body shell, the overview and the engine-bay check (stage A1c). Profile points are in the front-axle frame. */
export interface CarDimensions {
  /** Overall length, width without mirrors and height; frontOverhangM + wheelbaseM + rearOverhangM = lengthM. */
  lengthM: Metres;
  widthM: Metres;
  heightM: Metres;
  frontOverhangM: Metres;
  rearOverhangM: Metres;
  groundClearanceM: Metres;
  shape: 'sedan' | 'hatch' | 'coupe' | 'wagon' | 'roadster';
  /** Side profile (x, z): bonnet front edge, base of the windscreen; roof at heightM from roofX[0] back to roofX[1]. */
  profile: { bonnetFront: readonly [Metres, Metres]; cowl: readonly [Metres, Metres]; roofX: readonly [Metres, Metres] };
}

/** Which side of the car a part sits on; 'both' is a mirrored pair, the second at (x, −y, z). */
export type CarSide = 'left' | 'right' | 'centre' | 'both';

/** A part's centre, front-axle frame: y > 0 on the left, y < 0 on the right, 0 in the centre, and either for a pair. */
export interface PlacedPart {
  at: CarPoint;
  side: CarSide;
}

/** Where things sit, front-axle frame (stage A1c). Estimates go to unverified. */
export interface CarPackaging {
  /** Front end of the crankshaft (the timing end): the crank pulley's outer face (packaging.ts, crankFrontZMm). */
  crankFront: CarPoint;
  /** Engine bay as a box. The shell's bonnet region is built from it, so the fit check and the picture agree. */
  bay: CarBox;
  /** Tailpipe point; side is for the label and the second pipe of a 'both' layout. */
  exhaustExit: PlacedPart;
  fuelTank: CarPoint | null;
  /** One radiator in the nose, or a pair behind the front corners as on the 911 ('both'). */
  radiator: PlacedPart | null;
  /** Turbo and supercharged cars: front-mounted on the Civic, a pair over the engine on the 992. */
  intercooler: PlacedPart | null;
}

/**
 * What every car of the site has, whatever turns its wheels: its mass, its body and tyres, what the road and the air hold
 * it back with, and its published figures. The models of the road, the body and the tyre read no more than this; a car
 * with an engine is a CarRecord, a car with motors an ElectricCar (src/data/electric-cars.ts).
 */
export interface CarBody {
  /** Shared by every section: 'civic-type-r-fk8', 'bmw-m3-e30'. Never 'designer'. */
  id: BodyCarId;
  /** Make and model as the maker writes them, the same in both languages. */
  name: string;
  years: string;
  massKg: Kilograms;
  /** 'kerb' excludes the driver, 'eu' includes 75 kg, 'measured' is the NHTSA test mass. drivingMassKg() adds the driver once. */
  massBasis: 'kerb' | 'eu' | 'measured';
  drive: 'fwd' | 'rwd' | 'awd';
  body: VehicleBody;
  /**
   * '245/30 R20'; sizeRear only on staggered cars. Radii come from the sizes (tyre-size.ts) and are never typed in.
   * `measuredOn`: the standard set the maker's figures are for, on a car that stands here on another of its factory sets.
   */
  tyre: { size: string; sizeRear?: string; id: TyreId; measuredOn?: { size: string; sizeRear?: string } };
  /** EPA coast-down in SI, if the car is in the EPA test car list for this model year. */
  roadLoad: RoadLoad | null;
  /** Maker's Cd and frontal area, for cars without an EPA row whose top speed says nothing about drag. */
  aero: { cd: number; areaM2: SquareMetres } | null;
  /** Filled for the cars of the overview (stage A1c) and of the drivetrains section (stage V4a), which draws a body without a packaging. */
  dimensions?: CarDimensions;
  /** `quicker`: the maker's second time, in the driving mode it names; the site's runs are held to `zeroTo100S`.
   *  @source vehicle/top-speed-rule */
  published: { vmaxKmh: KmPerH; vmaxLimited: boolean; vmaxGear: number | null; zeroTo100S: Seconds | null; quicker?: { mode: string; zeroTo100S: Seconds } };
  /** The strongest documents first, and the press, catalogues and encyclopaedias: written from the register (docs/sources.md). */
  sources: readonly Source[];
  secondary: readonly Source[];
  /** Fields not confirmed by a source, as paths into the record: 'massKg', 'body.trackFrontM', 'tyre.size'. */
  unverified: readonly string[];
}

export interface CarRecord extends CarBody {
  id: CarId;
  /** Catalogue engine: page or page/variant. */
  engine: EngineId;
  /** Gearbox page or page/variant; null until the gearbox section has this car's gearbox. */
  gearbox: GearboxId | null;
  /** Suspension layouts of the two axles; null until the suspension section has this car. */
  suspension: { front: LayoutId; rear: LayoutId } | null;
  mount: EngineMount;
  /** Filled for the cars of the overview, always with the dimensions; checks in packaging.ts. */
  packaging?: CarPackaging;
}

/**
 * A car with motors on its axles in place of an engine, a gearbox and a mount (stage V4e). What drives it is its
 * Driveline (src/data/drivelines/). It is no CarRecord, so the overview, the lap and the designers never see it.
 */
export interface ElectricCar extends CarBody {
  id: ElectricCarId;
  dimensions: CarDimensions;
  /** The maker's own names of the motors, null on an axle without one. */
  motorCodes: { front: string | null; rear: string | null };
}

/** Share of the weight on the driven wheels at rest; all of it on four-wheel drive. @source vehicle/statics */
export const drivenShare = (car: CarBody): number => (car.drive === 'awd' ? 1 : car.drive === 'fwd' ? car.body.frontShare : 1 - car.body.frontShare);

/** Distance from the front axle back to the centre of mass, m: a = L·(1 − frontShare). @source vehicle/statics */
export const cgBehindFrontAxleM = (car: CarBody): Metres => Metres(car.body.wheelbaseM * (1 - car.body.frontShare));

export const cgHeightM = (car: CarBody): Metres => car.body.cgHeightM;

/** Front-axle frame to CG frame: x + a, with a = L·(1 − frontShare); y and z unchanged. */
export function carFrameToCg(car: CarBody): (p: CarPoint) => CgPoint {
  const a = cgBehindFrontAxleM(car);
  return (p) => [Metres(p[0] + a), p[1], p[2]];
}

/** CG frame back to the front-axle frame. */
export function cgToCarFrame(car: CarBody): (p: CgPoint) => CarPoint {
  const a = cgBehindFrontAxleM(car);
  return (p) => [Metres(p[0] - a), p[1], p[2]];
}

/** The centre of mass in the front-axle frame: (−a, 0, cgHeight). */
export const cgPoint = (car: CarBody): CarPoint => [Metres(-cgBehindFrontAxleM(car)), Metres(0), cgHeightM(car)];

/** Rolling radius of each axle's tyres, m, from the sizes; the rear is the front's unless the car is staggered. */
export const tyreRadiiM = (car: Pick<CarBody, 'tyre'>): { front: Metres; rear: Metres } => ({
  front: rollingRadiusM(parseTyreSize(car.tyre.size)),
  rear: rollingRadiusM(parseTyreSize(car.tyre.sizeRear ?? car.tyre.size)),
});

/** The radius the point-mass lap turns into speed: the driven axle's, the rear on four-wheel drive. */
export const drivenTyreRadiusM = (car: CarBody): Metres => (car.drive === 'fwd' ? tyreRadiiM(car).front : tyreRadiiM(car).rear);

/**
 * The lap's VehicleSpec, derived and never stored a second time: the mass with the driver, the road load by the
 * C_dA rule (roadLoadCoeffs, the same coefficients every section gets) and the driven tyres' radius. No car has
 * downforce data yet, so clA is 0. A car without an engine gets everything but its mount.
 */
export function vehicleSpec(car: CarRecord): VehicleSpec;
export function vehicleSpec(car: CarBody): Omit<VehicleSpec, 'mount'>;
export function vehicleSpec(car: CarBody & Partial<Pick<CarRecord, 'mount'>>): Omit<VehicleSpec, 'mount'> & Partial<Pick<VehicleSpec, 'mount'>> {
  return {
    name: car.name,
    carId: car.id,
    massKg: drivingMassKg(car),
    roadLoad: roadLoadCoeffs(car),
    clA: SquareMetres(0),
    tyreRadiusM: drivenTyreRadiusM(car),
    drive: car.drive,
    drivenShare: drivenShare(car),
    ...(car.mount ? { mount: car.mount } : {}),
  };
}

/** The suspension plan's VehicleBody with the mass, for ChassisSpec: the same mass as vehicleSpec. */
export const bodyOf = (car: CarBody): VehicleBody & { massKg: Kilograms } => ({ ...car.body, massKg: drivingMassKg(car) });
