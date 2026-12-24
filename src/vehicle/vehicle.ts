// The car as a point mass for the lap: tyres, mass, drag, which wheels drive, and how the engine sits in it.
// The whole-car section extends these types (weight transfer, load-sensitive tyres, a real gearbox); the oil sump only
// reads the lap's accelerations, so new optional fields cost it nothing. A real car's VehicleSpec is derived from its
// record by vehicleSpec() in car.ts.

import type { FrictionCoefficient, Kilograms, Metres, MetresPerS, Newtons, Radians, SquareMetres } from '../shared/units.ts';
import { AIR_DENSITY } from './constants.ts';
import { roadLoadN, type RoadLoadCoeffs } from './road-load.ts';
import { TYRE_MU } from './tyre-data.ts';
import type { BodyCarId } from '../data/ids.ts';

export { AIR_DENSITY };

/** A type of tyre, never a brand. What each type does on every surface and at any temperature: src/tyres/types.ts. */
export type TyreId =
  | 'classic' | 'street' | 'semi' | 'slick'
  | 'touring' | 'track200' | 'allseason' | 'winter' | 'nordic' | 'studded' | 'offroad' | 'rain';

export interface TyreSpec {
  /** Pages show it through TYRE_NAMES (src/data/vehicle-names.ts). */
  id: TyreId;
  /** Peak friction, the same along and across, independent of load. */
  mu: FrictionCoefficient;
}

/**
 * Peak friction. Semi-slicks: Cup 2-type tyres 1.15-1.3, a 991 GT3 RS on Michelin Cup tyres 1.24 g. Street, summer
 * UHP tyres, and slicks without downforce: solved from the laps of one car on both kinds (an i30 N 3.3 % slower on
 * street tyres than on semi-slicks and 2.6-3.2 % faster on slicks), beside skidpads of 1.02-1.08 g and stops of
 * 1.11 g for street tyres. Classic: the tyres of a 1980s car, which the oil page does not offer; 0.8 is an estimate.
 * Sources and status in docs/vehicle-model.md.
 * The other types are shares of the street tyre (STREET_SHARE in tyre-data.ts), each with its status in docs/tyre-model.md.
 */
export const TYRES: Record<TyreId, TyreSpec> = {
  classic: { id: 'classic', mu: TYRE_MU.classic },
  street: { id: 'street', mu: TYRE_MU.street },
  semi: { id: 'semi', mu: TYRE_MU.semi },
  slick: { id: 'slick', mu: TYRE_MU.slick },
  touring: { id: 'touring', mu: TYRE_MU.touring },
  track200: { id: 'track200', mu: TYRE_MU.track200 },
  allseason: { id: 'allseason', mu: TYRE_MU.allseason },
  winter: { id: 'winter', mu: TYRE_MU.winter },
  nordic: { id: 'nordic', mu: TYRE_MU.nordic },
  studded: { id: 'studded', mu: TYRE_MU.studded },
  offroad: { id: 'offroad', mu: TYRE_MU.offroad },
  rain: { id: 'rain', mu: TYRE_MU.rain },
};

/** Every type a page may offer, from the plainest to the widest use; not the race rain tyre, which nobody has measured. */
export const TYRE_IDS: readonly TyreId[] = [
  'touring', 'street', 'track200', 'semi', 'slick', 'allseason', 'winter', 'nordic', 'studded', 'offroad', 'classic',
];

/** The tyres of a lap: what the oil page, the lap of the suspensions and their tables offer. */
export const TRACK_TYRE_IDS: readonly TyreId[] = ['street', 'semi', 'slick'];

/** The same types by what they are made for, as the designers list them. */
export const TYRE_GROUPS = {
  road: ['touring', 'street', 'allseason', 'offroad', 'classic'],
  winter: ['winter', 'nordic', 'studded'],
  track: ['track200', 'semi', 'slick'],
} as const satisfies Readonly<Record<string, readonly TyreId[]>>;
export type TyreGroup = keyof typeof TYRE_GROUPS;

export interface EngineMount {
  axis: 'longitudinal' | 'transverse';
  /** Where the engine's front (the timing end, +Z of the engine frame) points in the car. */
  front: 'forward' | 'rearward' | 'left' | 'right';
  /** Where the engine sits along the car. */
  position: 'front' | 'mid' | 'rear';
}

export interface VehicleSpec {
  name: string;
  /** Id of the car's record in CARS; absent for a generic car. The canonical lap drives its real gearbox, if it has one. */
  carId?: BodyCarId;
  /** With the driver: roadLoad.massKg is the same number. */
  massKg: Kilograms;
  /** Rolling resistance and drag: the one road load of the site (road-load.ts), derived from the car's record. */
  roadLoad: RoadLoadCoeffs;
  /** Downforce area Cl·A, m², positive pushes down. */
  clA: SquareMetres;
  drive: 'fwd' | 'rwd' | 'awd';
  /** Share of weight on the driven wheels at rest: the traction limit when no chassis data is given. */
  drivenShare: number;
  tyreRadiusM: Metres;
  mount: EngineMount;
  /** Optional chassis data for a model with weight transfer (the whole-car section). The point-mass lap ignores it. */
  cgHeightM?: Metres;
  wheelbaseM?: Metres;
  trackM?: Metres;
  /** Share of weight on the front axle at rest. */
  frontShare?: number;
}

/** Rolling and aerodynamic drag at a speed on the level, newtons: roadLoadN with the car's coefficients. */
export const dragForce = (car: Pick<VehicleSpec, 'roadLoad'>, v: MetresPerS): Newtons => roadLoadN(car.roadLoad, v, 0 as Radians);
