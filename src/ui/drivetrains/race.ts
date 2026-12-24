// One race of the comparison page: the same car on four drives, from a car and what the visitor set. Pure, so the tests
// check that every control of the panel moves a figure of the page (tests/drivetrains-page.test.ts).

import { carBodyById } from '../../data/car-bodies.ts';
import { drivelineById } from '../../data/drivelines.ts';
import { DRIVE_LAYOUTS, factorySetup, LAYOUT_CARS, roadAxleOf, type LayoutCarId } from '../../data/drive-layouts.ts';
import { electricLanes } from '../../drive-layout/electric-lanes.ts';
import { idealFrontShare, LAUNCH_LANES, launch, laneDrive, limitG, powerCrossover, type LaunchCar, type LaunchLane, type LaunchTrace, type LimitedBy } from '../../drive-layout/launch-bound.ts';
import { clampSetup, launchCarOf, ownLane, type LaunchSetup } from '../../drive-layout/launch-car.ts';
import type { CarBody } from '../../vehicle/car.ts';
import type { BodyCarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';
import { type MetresPerS, MetricHp, Newtons, Seconds } from '../../shared/units.ts';
import type { QueryText } from '../../shell/routes.ts';

/** The car the page opens on: its rear drive and the ideal split differ the most of the cars with a run of their own. */
export const DEFAULT_COMPARE_CAR: LayoutCarId = 'porsche-718-cayman-gt4';

/** The car an address asks for: its own key, then the car the visitor came from, else the page's own. */
export function compareCarOf(query: QueryText): LayoutCarId {
  return oneOf(COMPARE_CARS, query.c) ?? oneOf(COMPARE_CARS, query.car) ?? DEFAULT_COMPARE_CAR;
}

export interface LaneResult {
  lane: LaunchLane;
  trace: LaunchTrace;
  /** The most the tyres let it pull, as thrust over weight, g. */
  limitG: number;
  by: LimitedBy;
  /** 0–100 km/h against the car's own drive as made on the same road, s; null when either never gets there. */
  deltaS: Seconds | null;
}

export interface Race {
  record: CarBody;
  setup: LaunchSetup;
  factory: LaunchSetup;
  car: LaunchCar;
  /** The lane with the car's own driven axles. */
  own: LaunchLane;
  /** In LAUNCH_LANES order. */
  lanes: LaneResult[];
  /** s_f*: the front share at which both axles reach their limit together. */
  idealShare: number;
  /** Speeds at which power takes over from the tyres, km/h: the ideal all-wheel drive's and the own drive's. */
  vAwdKmh: number;
  vOwnKmh: number;
  /** The first lane over the strip and the last one, s; a lane that never gets there counts as the trace's end. */
  firstS: number;
  lastS: number;
}

export const COMPARE_CARS: readonly LayoutCarId[] = DRIVE_LAYOUTS.map((r) => r.car);

const endOf = (trace: LaunchTrace): number => trace.toDistanceS ?? (trace.x.length - 1) * trace.dt;

export function raceOf(carId: BodyCarId, change: Partial<LaunchSetup> = {}): Race {
  const record = carBodyById(carId)!;
  const factory = factorySetup(record);
  const setup = clampSetup({ ...factory, ...change }, factory);
  const { powerHp } = LAYOUT_CARS[carId]!;
  const motors = electricLanes(record, drivelineById(carId));
  const car = { ...launchCarOf(record, MetricHp(powerHp), setup), ...(motors ? { lanes: motors } : {}) };
  // Motors on both axles share the thrust as the load falls: no fixed split.
  const own = motors ? 'ideal' : ownLane(record, roadAxleOf(carId));
  const traces = LAUNCH_LANES.map((lane) => launch(car, lane, setup.splitFront));
  const ownTrace = traces[LAUNCH_LANES.indexOf(own)]!;
  // An all-wheel drive's lane follows the split the visitor sets: its reference keeps the split the car was made with.
  const reference = own === 'split' && setup.splitFront !== factory.splitFront ? launch(car, own, factory.splitFront) : ownTrace;
  const crossover = (lane: LaunchLane, thrustN: number): number => {
    const drive = laneDrive(car, lane);
    return 3.6 * powerCrossover({ wheelPowerW: drive.powerW }, Newtons(Math.min(thrustN, drive.thrustN)));
  };
  const lanes = traces.map((trace): LaneResult => ({
    lane: trace.lane,
    trace,
    limitG: limitG(car, trace.limit),
    by: trace.limit.by,
    deltaS: trace.toSpeedS === null || reference.toSpeedS === null ? null : Seconds(trace.toSpeedS - reference.toSpeedS),
  }));
  return {
    record,
    setup,
    factory,
    car,
    own,
    lanes,
    idealShare: idealFrontShare(car),
    vAwdKmh: crossover('ideal', traces[LAUNCH_LANES.indexOf('ideal')]!.limit.thrustN),
    vOwnKmh: crossover(own, ownTrace.limit.thrustN),
    firstS: Math.min(...traces.map(endOf)),
    lastS: Math.max(...traces.map(endOf)),
  };
}

/** Whether the car's top speed is under 100 km/h: its race is read by the time over the strip. */
export const shortOf100 = (race: Pick<Race, 'record'>): boolean => race.record.published.vmaxKmh < 100;

/** Acceleration of a lane at a speed, m/s²: what the chart draws. */
export function accelAt(race: Race, lane: LaneResult, v: number): number {
  const { thrustN, powerW } = laneDrive(race.car, lane.lane);
  const most = Math.min(lane.trace.limit.thrustN, thrustN);
  const thrust = v * most > powerW ? powerW / v : most;
  return Math.max(0, thrust - race.car.resistanceN(v as MetresPerS)) / race.car.massKg;
}
