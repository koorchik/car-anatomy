// A real car as one record that every section reads: the oil page's lap, the gearboxes, the suspensions and the
// whole-car overview. Facts are stored once (src/data/cars/<id>.ts); what a model needs is derived from them here.
// No DOM and no text, so the audio worklet may import it.
//
// Car frame (ISO 8855): x forward, y left, z up, metres. Every point stored in a CarRecord (packaging, profile, seat)
// is in the FRONT-AXLE frame: origin on the road under the middle of the front axle. It does not move when the car
// builder swaps an engine. The suspension's ChassisModel and ChassisSim work in the CG frame (origin on the road
// under the centre of mass); carFrameToCg() is the only way between the two.

import { drivingMassKg } from './mass.ts';
import { roadLoadCoeffs, type RoadLoad } from './road-load.ts';
import { parseTyreSize, rollingRadiusM } from './tyre-size.ts';
import type { EngineMount, TyreId, VehicleSpec } from './vehicle.ts';

export { DRIVER_KG, drivingMassKg } from './mass.ts';

export type Vec3 = readonly [number, number, number];

/** How a height of the centre of mass is known. */
export type CgMethod = 'measured' | 'ssf' | 'class';

export interface CgHeight {
  readonly m: number;
  readonly method: CgMethod;
  /** For 'ssf': NHTSA's static stability factor, t/(2·h), and the car it rated, when that is another of the same body. */
  readonly ssf?: { readonly factor: number; readonly ratedCar: string };
}

export interface VehicleBody {
  /** Share of weight on the front axle at rest. */
  frontShare: number;
  /** Published or measured. Null: `cgEstimate`, or CG_HEIGHT_ESTIMATE_M without one; listed in unverified. */
  cgHeightM: number | null;
  /**
   * The site's one estimate for a car nobody published a height for, with how it is known (docs/vehicle-model.md): every
   * section reads the height through cgHeightOf, so no page has one of its own.
   */
  cgEstimate?: CgHeight;
  wheelbaseM: number;
  trackFrontM: number;
  trackRearM: number;
  /** Whole-vehicle inertias about the whole-vehicle CG, kg·m² (NHTSA where measured); null: from body-estimate.ts. */
  inertia: { ixx: number; iyy: number; izz: number; source: 'nhtsa' | 'maker' | 'estimate' } | null;
  /** Seat point for the comfort measure, front-axle frame. Null: from the wheelbase. */
  seat: Vec3 | null;
  /**
   * The car NHTSA weighed for the split, the centre of mass and the inertias, as its maker names it, when that is not
   * this car but another of its body (the M3 E30's figures are a 325i's); the article and the body's card say so.
   */
  measuredOn?: string;
}

/** For the body shell, the overview and the engine-bay check (stage A1c). Profile points are in the front-axle frame. */
export interface CarDimensions {
  /** Overall length, width without mirrors and height; frontOverhangM + wheelbaseM + rearOverhangM = lengthM. */
  lengthM: number;
  widthM: number;
  heightM: number;
  frontOverhangM: number;
  rearOverhangM: number;
  groundClearanceM: number;
  shape: 'sedan' | 'hatch' | 'coupe' | 'wagon' | 'roadster';
  /** Side profile (x, z): bonnet front edge, base of the windscreen; roof at heightM from roofX[0] back to roofX[1]. */
  profile: { bonnetFront: readonly [number, number]; cowl: readonly [number, number]; roofX: readonly [number, number] };
}

/** Which side of the car a part sits on; 'both' is a mirrored pair, the second at (x, −y, z). */
export type CarSide = 'left' | 'right' | 'centre' | 'both';

/** A part's centre, front-axle frame: y > 0 on the left, y < 0 on the right, 0 in the centre, and either for a pair. */
export interface PlacedPart {
  at: Vec3;
  side: CarSide;
}

/** Where things sit, front-axle frame (stage A1c). Estimates go to unverified. */
export interface CarPackaging {
  /** Front end of the crankshaft (the timing end): the crank pulley's outer face (packaging.ts, crankFrontZMm). */
  crankFront: Vec3;
  /** Engine bay as a box. The shell's bonnet region is built from it, so the fit check and the picture agree. */
  bay: { min: Vec3; max: Vec3 };
  /** Tailpipe point; side is for the label and the second pipe of a 'both' layout. */
  exhaustExit: PlacedPart;
  fuelTank: Vec3 | null;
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
  id: string;
  /** Make and model as the maker writes them, the same in both languages. */
  name: string;
  years: string;
  massKg: number;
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
  aero: { cd: number; areaM2: number } | null;
  /** Filled for the cars of the overview (stage A1c) and of the drivetrains section (stage V4a), which draws a body without a packaging. */
  dimensions?: CarDimensions;
  /** `quicker`: the maker's second time, in the driving mode it names; the site's runs are held to `zeroTo100S`. */
  published: { vmaxKmh: number; vmaxLimited: boolean; vmaxGear: number | null; zeroTo100S: number | null; quicker?: { mode: string; zeroTo100S: number } };
  sources: string[];
  /** Fields not confirmed by a source, as paths into the record: 'massKg', 'body.trackFrontM', 'tyre.size'. */
  unverified: string[];
}

export interface CarRecord extends CarBody {
  /** Catalogue engine: page or page/variant. */
  engine: string;
  /** Gearbox page or page/variant; null until the gearbox section has this car's gearbox. */
  gearbox: string | null;
  /** Suspension layouts of the two axles; null until the suspension section has this car. */
  suspension: { front: string; rear: string } | null;
  mount: EngineMount;
  /** Filled for the cars of the overview, always with the dimensions; checks in packaging.ts. */
  packaging?: CarPackaging;
}

/**
 * A car with motors on its axles in place of an engine, a gearbox and a mount (stage V4e). What drives it is its
 * Driveline (src/data/drivelines/). It is no CarRecord, so the overview, the lap and the designers never see it.
 */
export interface ElectricCar extends CarBody {
  dimensions: CarDimensions;
  /** The maker's own names of the motors, null on an axle without one. */
  motorCodes: { front: string | null; rear: string | null };
}

/** CG height of a record without one, m: NHTSA measured 0.50-0.57 m on passenger cars (docs/vehicle-model.md). */
export const CG_HEIGHT_ESTIMATE_M = 0.52;

/** Share of the weight on the driven wheels at rest; all of it on four-wheel drive. */
export const drivenShare = (car: CarBody): number => (car.drive === 'awd' ? 1 : car.drive === 'fwd' ? car.body.frontShare : 1 - car.body.frontShare);

/** Distance from the front axle back to the centre of mass, m: a = L·(1 − frontShare). */
export const cgBehindFrontAxleM = (car: CarBody): number => car.body.wheelbaseM * (1 - car.body.frontShare);

/** The height of a body's centre of mass and how it is known: measured, else the car's estimate, else a typical car's. */
export const bodyCgHeight = (body: Pick<VehicleBody, 'cgHeightM' | 'cgEstimate'>): CgHeight =>
  body.cgHeightM !== null ? { m: body.cgHeightM, method: 'measured' } : (body.cgEstimate ?? { m: CG_HEIGHT_ESTIMATE_M, method: 'class' });

/** The one height of a car's centre of mass, for every section, with its method. */
export const cgHeightOf = (car: Pick<CarBody, 'body'>): CgHeight => bodyCgHeight(car.body);

export const cgHeightM = (car: Pick<CarBody, 'body'>): number => cgHeightOf(car).m;

/** Front-axle frame to CG frame: x + a, with a = L·(1 − frontShare); y and z unchanged. */
export function carFrameToCg(car: CarBody): (p: Vec3) => Vec3 {
  const a = cgBehindFrontAxleM(car);
  return (p) => [p[0] + a, p[1], p[2]];
}

/** CG frame back to the front-axle frame. */
export function cgToCarFrame(car: CarBody): (p: Vec3) => Vec3 {
  const a = cgBehindFrontAxleM(car);
  return (p) => [p[0] - a, p[1], p[2]];
}

/** The centre of mass in the front-axle frame: (−a, 0, cgHeight). */
export const cgPoint = (car: CarBody): Vec3 => [-cgBehindFrontAxleM(car), 0, cgHeightM(car)];

/** Rolling radius of each axle's tyres, m, from the sizes; the rear is the front's unless the car is staggered. */
export const tyreRadiiM = (car: Pick<CarBody, 'tyre'>): { front: number; rear: number } => ({
  front: rollingRadiusM(parseTyreSize(car.tyre.size)),
  rear: rollingRadiusM(parseTyreSize(car.tyre.sizeRear ?? car.tyre.size)),
});

/** The radius the point-mass lap turns into speed: the driven axle's, the rear on four-wheel drive. */
export const drivenTyreRadiusM = (car: CarBody): number => (car.drive === 'fwd' ? tyreRadiiM(car).front : tyreRadiiM(car).rear);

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
    clA: 0,
    tyreRadiusM: drivenTyreRadiusM(car),
    drive: car.drive,
    drivenShare: drivenShare(car),
    ...(car.mount ? { mount: car.mount } : {}),
  };
}

/** The suspension plan's VehicleBody with the mass, for ChassisSpec: the same mass as vehicleSpec. */
export const bodyOf = (car: CarBody): VehicleBody & { massKg: number } => ({ ...car.body, massKg: drivingMassKg(car) });
