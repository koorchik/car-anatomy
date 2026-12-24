// One car on one set of tyres in one bend: what its patches, its friction and the car itself come to. The comparison's
// lanes (src/ui/tyres/compare.ts) and the chain of effects (chain.ts) both ask here, so a lane and its chain are one run
// of one model.
//
//   - the size changes the factory tyre by size.ts, on the chassis the lap fitted to this car on this type;
//   - the road takes the type's friction at its temperature (grip.ts), and standing water what its dry share leaves of it
//     (water.ts), each axle by its own width: the wider tyre lifts first;
//   - the most the car holds is the lap's own steady limit. In standing water that limit falls with the speed, so the
//     highest speed in the bend is where the two meet; an axle that floats holds nothing, and the car goes straight on.
//
// Simplified: the rear wheels get the same water as the front ones, though they roll in the track those have cleared.
// Pressure moves no peak and tread works in water alone, as nothing else here knows them yet.

import { G, Metres, Millimetres, NewtonsPerMetre, type BarGauge, type Celsius, type FrictionCoefficient, type MetresPerS, type MetresPerS2, type Newtons } from '../shared/units.ts';
import { onSurface, steadyLimits, type GripChassis } from '../suspension/lap.ts';
import type { RoadSurfaceId } from '../vehicle/surface.ts';
import { lateralPeakN, type Tyre } from '../vehicle/tyre.ts';
import { patchLengthM, tyreVertical, verticalStiffness } from '../vehicle/tyre-data.ts';
import { sizedVertical, type TyreDims } from '../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { surfaceGrip, surfaceShare, treadTemperature } from './grip.ts';
import { fitTyre, sizeFactors, type SizeFactors } from './size.ts';
import { TYRE_TYPES } from './types.ts';
import { dryShare, shareOfFilm, spinUpSpeed, type WetTyre } from './water.ts';

export type Axle = 0 | 1;
export type PerAxle<T> = readonly [T, T];

/** Four tyres of one type: a size to each axle, a cold pressure, one depth of tread. */
export interface TyreSet {
  readonly type: TyreId;
  readonly sizes: PerAxle<TyreDims>;
  readonly pressure: BarGauge;
  /** The rear axle's, where it has one of its own. */
  readonly rearPressure?: BarGauge;
  readonly tread: Millimetres;
}

export interface TyreRoad {
  readonly surface: RoadSurfaceId;
  /** Of the road itself; the tread's follows from it (treadTemperature). */
  readonly temperature: Celsius;
  /** Standing on a wet road; 0 is the thin film of the tests. No other road has any. */
  readonly water: Millimetres;
}

/** A car on a set of tyres. */
export interface ShodCar {
  /** The car on its own sizes, fitted to the set's type as the lap fits it (gripChassisFor). */
  readonly chassis: GripChassis;
  /** The sizes it was made with. */
  readonly factory: PerAxle<TyreDims>;
  readonly set: TyreSet;
}

/** The pressure the site has for a type, for no record of a car tells its own [estimate]. */
export const nominalPressure = (type: TyreId): BarGauge => tyreVertical(type).nominalBar as BarGauge;

export const pressureOf = ({ pressure, rearPressure }: TyreSet, axle: Axle): BarGauge => (axle === 1 ? (rearPressure ?? pressure) : pressure);

export const newTread = (type: TyreId): Millimetres => TYRE_TYPES[type].tread.value;

export const factorsOf = ({ set, factory }: ShodCar, axle: Axle): SizeFactors => {
  const nominal = nominalPressure(set.type);
  return sizeFactors(set.sizes[axle], factory[axle], pressureOf(set, axle), nominal);
};

/** The chassis on its set, before any road: on the factory sizes and pressure its very tyres. */
export function shoe(car: ShodCar): GripChassis {
  const at = (axle: Axle): Tyre => fitTyre(car.chassis.tyres[axle], factorsOf(car, axle));
  return { ...car.chassis, tyres: [at(0), at(1)] };
}

const standing = ({ surface, water }: TyreRoad): Millimetres => (surface === 'wet' ? water : Millimetres(0));

const wetTyre = ({ set }: ShodCar, axle: Axle): WetTyre => ({
  width: Millimetres(set.sizes[axle].widthMm), pressure: pressureOf(set, axle), tread: set.tread, grooves: TYRE_TYPES[set.type].grooves.value,
});

/** The speed each axle floats up at on this much water; infinite where none stands. */
export const floatsAt = (car: ShodCar, water: Millimetres): PerAxle<MetresPerS> => [spinUpSpeed(wetTyre(car, 0), water), spinUpSpeed(wetTyre(car, 1), water)];

/** The speed the first axle floats up at on this road. */
export const floatSpeed = (car: ShodCar, road: TyreRoad): MetresPerS => Math.min(...floatsAt(car, standing(road))) as MetresPerS;

/** The axle that floats up first; both together count as the front one. */
export const floatsFirst = (car: ShodCar, water: Millimetres): Axle => {
  const [front, rear] = floatsAt(car, water);
  return rear < front ? 1 : 0;
};

/** What the water leaves each axle of its wet friction at a speed: exactly 1 where no water stands. */
const waterShares = (car: ShodCar, road: TyreRoad, v: MetresPerS): PerAxle<number> => {
  const water = standing(road);
  return [shareOfFilm(v, wetTyre(car, 0), water), shareOfFilm(v, wetTyre(car, 1), water)];
};

/** The shod chassis on the road at a speed; null once an axle floats, for then there is nothing to solve. */
export function onRoad(car: ShodCar, road: TyreRoad, v: MetresPerS, shod: GripChassis = shoe(car)): GripChassis | null {
  const [front, rear] = waterShares(car, road, v);
  if (front <= 0 || rear <= 0) return null;
  const share = surfaceShare(car.set.type, road.surface, treadTemperature(road.surface, road.temperature));
  return onSurface(shod, share * front, share * rear);
}

/** The most the whole car holds in a steady turn at this speed; 0 once an axle floats. */
export function turnLimit(car: ShodCar, road: TyreRoad, v: MetresPerS, shod?: GripChassis): MetresPerS2 {
  const gc = onRoad(car, road, v, shod);
  return (gc ? steadyLimits(gc).skidpad : 0) as MetresPerS2;
}

/** The bend's limit is found to this, m/s: a hundredth of a km/h. */
const CLOSE = 0.003;

/** The highest speed the car holds a bend of this radius at. */
export function bendSpeed(car: ShodCar, road: TyreRoad, radius: Metres): MetresPerS {
  const shod = shoe(car);
  const at = (v: number): number => Math.sqrt(turnLimit(car, road, v as MetresPerS, shod) * radius);
  const crawling = at(0);
  if (!(standing(road) > 0)) return crawling as MetresPerS;
  // What it holds only falls with the speed, so the two lines cross once, between nothing and the limit at a crawl.
  let low = 0;
  let high = crawling;
  let v = crawling;
  for (;;) {
    const held = at(v);
    if (Math.abs(held - v) < CLOSE || high - low < CLOSE) return Math.min(v, held) as MetresPerS;
    if (held > v) low = v;
    else high = v;
    // The mean of the speed and of what it holds there lies near the crossing; the middle where that leaves the span.
    v = (v + held) / 2;
    if (!(v > low && v < high)) v = (low + high) / 2;
  }
}

/** The weight on one standing wheel of an axle. */
export const wheelLoad = ({ chassis: { massKg, frontShare } }: ShodCar, axle: Axle): Newtons => ((massKg * G * (axle === 0 ? frontShare : 1 - frontShare)) / 2) as Newtons;

/** Friction of an axle's tyre under the weight it carries standing: the type's on this road, changed by the size and the water. */
export function axleFriction(car: ShodCar, road: TyreRoad, axle: Axle, v: MetresPerS): FrictionCoefficient {
  const { set, chassis } = car;
  const load = wheelLoad(car, axle);
  const own = chassis.tyres[axle];
  const fitted = fitTyre(own, factorsOf(car, axle));
  const bySize = fitted === own ? 1 : lateralPeakN(fitted.set, load) / lateralPeakN(own.set, load);
  const tread = treadTemperature(road.surface, road.temperature);
  return (surfaceGrip(set.type, road.surface, tread) * bySize * waterShares(car, road, v)[axle]) as FrictionCoefficient;
}

/** The friction of the whole car's tyres, each axle by the weight on it. */
export function friction(car: ShodCar, road: TyreRoad, v: MetresPerS): FrictionCoefficient {
  const [front, rear] = [axleFriction(car, road, 0, v), axleFriction(car, road, 1, v)];
  return (front === rear ? front : car.chassis.frontShare * front + (1 - car.chassis.frontShare) * rear) as FrictionCoefficient;
}

export interface Patch {
  readonly length: Millimetres;
  readonly width: Millimetres;
  /** How far the wheel sinks: the tyre flattened under the load. */
  readonly sag: Millimetres;
  /** The share of it on the road at this speed, the rest on water. */
  readonly dry: number;
}

/** The patch is some eight tenths of the section wide (research §3) [estimate]. */
const PATCH_OF_SECTION = 0.8;

/**
 * An axle's contact patch under the standing car. The factory tyre's length comes from its deflection, as in the
 * suspensions' «Tyre» scene, and another size or pressure changes it by the load the patch has to carry, so the area
 * stays what the weight and the pressure make it.
 */
export function patchOf(car: ShodCar, road: TyreRoad, axle: Axle, v: MetresPerS): Patch {
  const { set, factory } = car;
  const nominal = nominalPressure(set.type);
  const factors = factorsOf(car, axle);
  const load = wheelLoad(car, axle);
  const stiffness = (size: TyreDims, bar: BarGauge): NewtonsPerMetre => NewtonsPerMetre(verticalStiffness(sizedVertical(set.type, size), bar));
  const radius = outerDiameterM({ ...factory[axle], speed: '' }) / 2;
  const own = 1000 * patchLengthM(radius, load / stiffness(factory[axle], nominal));
  return {
    length: Millimetres(own * factors.patchLength),
    width: Millimetres(PATCH_OF_SECTION * factory[axle].widthMm * factors.patchWidth),
    sag: Millimetres((1000 * load) / stiffness(set.sizes[axle], pressureOf(set, axle))),
    dry: dryShare(v, spinUpSpeed(wetTyre(car, axle), standing(road))),
  };
}

/** Cornering stiffness over the factory tyre's: how sharply an axle answers. */
export const response = (car: ShodCar, axle: Axle): number => factorsOf(car, axle).corneringStiffness;

/** How far a wheel of this size rolls in a turn, over the factory one: the car's speed at the same revs of the engine. */
export const rollsBy = ({ set, factory }: ShodCar, axle: Axle): number =>
  set.sizes[axle] === factory[axle] ? 1 : outerDiameterM({ ...set.sizes[axle], speed: '' }) / outerDiameterM({ ...factory[axle], speed: '' });
