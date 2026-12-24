// Which car stands in each of the five lanes: one car of the site on five types, or on five widths, five pressures or
// five depths of tread of one type, with everything else of the panel alike. Pure; compare.ts drives them.

import { carBodyById } from '../../data/car-bodies.ts';
import { Celsius, Millimetres, type BarGauge } from '../../shared/units.ts';
import { gripChassisFor, type GripChassis } from '../../suspension/lap.ts';
import { newTread, nominalPressure, type PerAxle, type ShodCar, type TyreRoad } from '../../tyres/shod.ts';
import { profileSteps, sizeAt, WIDTH_CHANGE, widthRange, type WidthReason } from '../../tyres/widths.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { TYRES, type TyreId } from '../../vehicle/vehicle.ts';
import { COMPARE_CARS, factorySizes, LANES, type CompareState } from './state.ts';
import { TEMPERATURE, TREAD } from './state-code.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** What stops a road's temperature from going where the visitor asked: melting snow and ice, and water that freezes. */
export const ROAD_LIMITS: Readonly<Record<RoadSurfaceId, { min: number; max: number }>> = {
  dry: TEMPERATURE,
  // Below this a wet road is an icy one, salted or not [estimate].
  wet: { min: -5, max: TEMPERATURE.max },
  snow: { min: TEMPERATURE.min, max: 0 },
  ice: { min: TEMPERATURE.min, max: 0 },
};

export const roadTemperature = (surface: RoadSurfaceId, asked: Celsius): Celsius => {
  const { min, max } = ROAD_LIMITS[surface];
  return Celsius(Math.min(max, Math.max(min, asked)));
};

export const roadOf = ({ surface, temperature, water }: Pick<CompareState, 'surface' | 'temperature' | 'water'>): TyreRoad => ({
  surface, temperature: roadTemperature(surface, temperature), water,
});

/** Fitting a car's tyres takes milliseconds and depends on neither the road nor the speed: each pair is fitted once. */
const fitted = new Map<string, GripChassis>();

function chassisOn(carId: BodyCarId, type: TyreId): GripChassis {
  const key = `${carId} ${type}`;
  let gc = fitted.get(key);
  if (!gc) fitted.set(key, (gc = gripChassisFor(carBodyById(carId)!, TYRES[type])));
  return gc;
}

/** Fits every car on these types ahead, one pair a call, so that choosing another car costs no more than a slider; true once all are. */
export function fitAhead(types: readonly TyreId[]): () => boolean {
  const pairs = COMPARE_CARS.flatMap((car) => types.map((type) => [car.id, type] as const));
  let next = 0;
  return () => {
    const pair = pairs[next++];
    if (pair) chassisOn(...pair);
    return next >= pairs.length;
  };
}

/** The size of an axle at a change of its width, with the panel's step of the profile as far as this width allows it. */
export function sizeWith(factory: TyreDims, change: Millimetres, profile: number): TyreDims {
  const steps = profileSteps(factory, change);
  return sizeAt(factory, change, Math.min(steps.at(-1) ?? 0, Math.max(steps[0] ?? 0, profile)));
}

/** The car of the panel's settings on tyres of this type. */
export function carOn(state: CompareState, type: TyreId): ShodCar {
  const factory = factorySizes(state.car);
  const deep = newTread(type);
  return {
    chassis: chassisOn(state.car, type),
    factory,
    set: {
      type,
      sizes: [sizeWith(factory[0], state.front, state.profile), sizeWith(factory[1], state.rear, state.profile)],
      pressure: (nominalPressure(type) + state.pressure) as BarGauge,
      tread: state.tread === null ? deep : (Math.min(state.tread, deep) as Millimetres),
    },
  };
}

/** The widths both axles may go to together, and which reason ends them. */
export function widthsAlike([front, rear]: PerAxle<TyreDims>): { min: Millimetres; max: Millimetres; why: { min: WidthReason; max: WidthReason } } {
  const [a, b] = [widthRange(front), widthRange(rear)];
  return {
    min: Math.max(a.min, b.min) as Millimetres,
    max: Math.min(a.max, b.max) as Millimetres,
    why: { min: b.min > a.min ? b.why.min : a.why.min, max: b.max < a.max ? b.why.max : a.why.max },
  };
}

/** The changes of width the lanes show, over the factory's; where the car's tyres do not go so far, the nearest left. */
const WIDTHS: readonly number[] = [-20, -10, 0, 20, 40];
export function laneWidths(factory: PerAxle<TyreDims>): readonly Millimetres[] {
  const { min, max } = widthsAlike(factory);
  const all: number[] = [];
  for (let change: number = WIDTH_CHANGE.min; change <= WIDTH_CHANGE.max; change += WIDTH_CHANGE.step) if (change >= min && change <= max) all.push(change);
  const chosen = WIDTHS.filter((change) => all.includes(change));
  const spare = all.filter((change) => !chosen.includes(change)).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  return [...chosen, ...spare.slice(0, LANES - chosen.length)].sort((a, b) => a - b) as Millimetres[];
}

/** Over the pressure of the type, bar. */
export const LANE_PRESSURES: readonly number[] = [-0.6, -0.3, 0, 0.3, 0.6];
/** From the new tread of the type down to the legal limit. */
export const laneTreads = (type: TyreId): readonly Millimetres[] =>
  Array.from({ length: LANES }, (_, i) => Millimetres(Number((newTread(type) - ((newTread(type) - TREAD.min) * i) / (LANES - 1)).toFixed(1))));

/** The settings of each lane: the panel's, but for what differs. */
export function laneStates(state: CompareState): readonly CompareState[] {
  const [type] = state.types;
  switch (state.differ) {
    case 'type': return state.types.map((id) => ({ ...state, types: [id] }));
    case 'width': return laneWidths(factorySizes(state.car)).map((change) => ({ ...state, front: change, rear: change }));
    case 'pressure': return LANE_PRESSURES.map((pressure) => ({ ...state, pressure: pressure as CompareState['pressure'] }));
    case 'tread': return laneTreads(type!).map((tread) => ({ ...state, tread }));
  }
}

export const lanesOf = (state: CompareState): readonly ShodCar[] => laneStates(state).map((lane) => carOn(lane, lane.types[0]!));

/** The lane the others are compared with: the car as it was made, or the first type. */
export function usualLane(state: CompareState): number {
  if (state.differ === 'width') return laneWidths(factorySizes(state.car)).indexOf(Millimetres(0));
  return state.differ === 'pressure' ? LANE_PRESSURES.indexOf(0) : 0;
}
