// A stop by the car's id (src/brakes/runs/stop.ts): finds the car's brakes and chassis, puts the asked tyres, surface
// and electronics on it. A request is plain data that crosses to the worker (brake-stops-worker.ts). Like k2-car.ts,
// the lookup lives with the data. Worker, main thread, scripts and tests.
//
// The chassis is the suspension section's own where it has the car (GT4, E30). The Tesla's is the stand-in of
// k2-electric.ts, the LuAZ's one of typical trailing arms on its record's mass, wheelbase, tracks and tyres: a page may
// show how such a car stops on it, but no figure of its suspension.

import { Hydraulics } from '../brakes/hydraulics.ts';
import { CounterSteer, type HandsParams } from '../brakes/runs/mu-split.ts';
import { StopRun, type StopSetup } from '../brakes/runs/stop.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { NO_SPLIT_CONTROL, splitElectronicsOf, type SplitChoice } from '../brakes/split.ts';
import { Ms, Pa, type Kmh, type N, type RadS, type S } from '../brakes/units.ts';
import { ColdBrakes, SplitBrakes } from '../brakes/wheel-brakes.ts';
import { catalogueChassis, catalogueEntry } from '../suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import { figuresDesign, recordFigures } from '../suspension-designer/page-cars.ts';
import { buildChassis, type Chassis } from '../suspension/chassis.ts';
import { G } from '../vehicle/constants.ts';
import { SURFACE_MU, SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { brakesOf } from './brake-records.ts';
import { CAR_LIST, carById } from './cars.ts';
import { cgHeightOf } from './drive-layouts.ts';
import { ELECTRIC_CARS, electricCarById } from './electric-cars.ts';
import { electricChassis } from './electric-chassis.ts';

export interface StopRequest {
  /** Shared car id, of a car with a brake record. */
  car: string;
  /** Another of the record's brakes (BrakeOption.id). */
  option?: string;
  fromKmh: Kmh;
  /** The car's own tyres by default. */
  tyre?: TyreId;
  /** What lies under all four wheels, or under each, FL, FR, RL, RR, wherever the car goes. Dry by default. */
  surface?: SurfaceId | readonly [SurfaceId, SurfaceId, SurfaceId, SurfaceId];
  /** Whether the electronics of the record work; false leaves the foot alone with the brakes. */
  electronics?: boolean;
  /** What the electronics do besides about a road that differs from side to side; nothing by default. */
  sides?: Partial<SplitChoice>;
  /** A driver who countersteers to keep the car on its straight (CounterSteer); the steering is held straight without. */
  hands?: HandsParams;
  reactionS?: S;
  pedal?: N;
  yawRate?: RadS;
  /**
   * In place of the car's own brakes, ones with this front share whose four wheels together ask this deceleration, g,
   * of the car with the foot down.
   */
  split?: { front: number; decelG: number };
}

const chassisMade = new Map<string, Chassis>();

/** The LuAZ's own axles, trailing arms all round, on typical hardpoints. */
function standIn(id: string): ChassisDesign | null {
  const car = id === 'luaz-969m' ? carById(id) : undefined;
  if (!car) return null;
  return figuresDesign(recordFigures({ ...car, body: { ...car.body, cgHeightM: cgHeightOf(car).m } }, ['trailing-arm', 'trailing-arm']));
}

/** Every car brakeChassis has one for: the catalogue whose stops the gravel is fitted to (SURFACE_PLOUGH). */
export const chassisCars = (): string[] =>
  [...CAR_LIST, ...ELECTRIC_CARS].map(({ id }) => id).filter((id) => electricCarById(id) || catalogueEntry(id) || standIn(id));

/** The chassis a car brakes on, with a choice of tyres; the same object for the same request. */
export function brakeChassis(id: string, tyre?: TyreId): Chassis {
  const key = `${id}|${tyre ?? ''}`;
  let made = chassisMade.get(key);
  if (made) return made;
  if (electricCarById(id)) {
    made = electricChassis(id, {}, tyre);
  } else {
    const design = catalogueEntry(id)?.design ?? standIn(id);
    const own = carById(id)?.tyre.id;
    if (!design || !own) throw new Error(`${id}: no chassis to brake on`);
    made = buildChassis(catalogueChassis({ ...design, tyre: tyre ?? own }));
  }
  chassisMade.set(key, made);
  return made;
}

/** The pressure at which the brakes of a request with a split of its own ask what it says, Pa: any will do. */
const SPLIT_PA = Pa(1e7);
/** Lines that give that pressure at every wheel for the foot of the request: no booster, no limiter. */
const plainLines = (spec: BrakeSpec): Hydraulics => new Hydraulics({ ...spec, booster: { kind: 'none' }, rearLimiter: null });

/** A request's stop, to be advanced. Throws for a car without brakes or a chassis. */
export function stopRunOf(r: StopRequest): StopRun {
  const record = brakesOf(r.car);
  if (!record) throw new Error(`${r.car}: no record of its brakes`);
  const option = r.option === undefined ? record : record.options.find((o) => o.id === r.option);
  if (!option) throw new Error(`${r.car}: no brakes '${r.option}'`);
  const { spec } = option;
  const chassis = brakeChassis(r.car, r.tyre);
  const on = r.surface ?? 'dry';
  const under = typeof on === 'string' ? [on, on, on, on] : on;
  const { hands } = r;
  const common: Omit<StopSetup, 'hydraulics' | 'brakes'> = {
    chassis, surfaceMu: under.map((s) => SURFACE_MU[s]), plough: under.map((s) => SURFACE_PLOUGH[s]), fromMs: Ms(r.fromKmh / 3.6), reactionS: r.reactionS, yawRate: r.yawRate,
    electronics: r.electronics === false ? undefined : (car) => splitElectronicsOf(spec, car, { ...NO_SPLIT_CONTROL, ...r.sides }),
    hands: hands && ((car) => new CounterSteer(car, hands)),
  };
  if (r.split) {
    const hydraulics = plainLines(spec);
    const radius = chassis.corners.reduce((sum, c) => sum + c.restWheelZM / 4, 0);
    const brakes = new SplitBrakes(r.split.front, (r.split.decelG * G * chassis.massKg * radius) / SPLIT_PA);
    return new StopRun({ ...common, hydraulics, brakes, pedal: hydraulics.pedalFor(SPLIT_PA) });
  }
  return new StopRun({ ...common, hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec), pedal: r.pedal });
}
