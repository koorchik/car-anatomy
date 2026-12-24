// A stop by the car's id (src/brakes/runs/stop.ts): finds the car's brakes and chassis, puts the asked tyres, surface
// and electronics on it. A request is plain data that crosses to the worker (brake-stops-worker.ts). Like k2-car.ts,
// the lookup lives with the data. Worker, main thread, scripts and tests.
//
// The chassis is the suspension section's own where it has the car (GT4, E30). The Tesla's is the stand-in of
// k2-electric.ts, the LuAZ's one of typical trailing arms on its record's mass, wheelbase, tracks and tyres: a page may
// show how such a car stops on it, but no figure of its suspension.

import { lockPoints, withRearLoad, type BrakeSplit } from '../brakes/balance.ts';
import { roadShare, tyreGrip } from '../brakes/grip.ts';
import { Hydraulics } from '../brakes/hydraulics.ts';
import { CounterSteer, type HandsParams } from '../brakes/runs/mu-split.ts';
import { FootToLock, PanelBrakes, SPLIT_PA } from '../brakes/runs/panic.ts';
import { PEDAL_MAX } from '../brakes/pedal.ts';
import { StopRun, type StopSetup } from '../brakes/runs/stop.ts';
import { TailFoot } from '../brakes/runs/tail-foot.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { NO_SPLIT_CONTROL, splitElectronicsOf, type SplitChoice } from '../brakes/split.ts';
import { Kg, Ms, RadS, type Kmh, type M, type Ms2, type N, type S } from '../brakes/units.ts';
import { ColdBrakes, SplitBrakes } from '../brakes/wheel-brakes.ts';
import { G, Metres } from '../shared/units.ts';
import { catalogueEntry, shodChassis } from '../suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import { figuresDesign, recordFigures } from '../suspension-designer/page-cars.ts';
import { buildChassis, type Chassis } from '../suspension/chassis.ts';
import { SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import type { CarBody } from '../vehicle/car.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { brakeCarOf, tailLimitG } from './brake-cars.ts';
import { brakesOf } from './brake-records.ts';
import { carBodyById } from './car-bodies.ts';
import { CAR_LIST, carById } from './cars.ts';
import { cgHeightOf } from './drive-layouts.ts';
import { ELECTRIC_CARS, electricCarById } from './electric-cars.ts';
import { electricChassis } from './electric-chassis.ts';
import type { BodyCarId } from './ids.ts';

export interface StopRequest {
  /** Shared car id, of a car with a brake record, or any with a chassis when `spec` brings the brakes. */
  car: BodyCarId;
  /** Another of the record's brakes (BrakeOption.id). */
  option?: string;
  /** Brakes of a panel in place of the car's: `option` is then not read. */
  spec?: BrakeSpec;
  fromKmh: Kmh;
  /** The car's own tyres by default. */
  tyre?: TyreId;
  /** What lies under all four wheels, or under each, FL, FR, RL, RR, wherever the car goes. Dry by default. */
  surface?: SurfaceId | readonly [SurfaceId, SurfaceId, SurfaceId, SurfaceId];
  /**
   * The line between the sides of `surface` lies on the road where the car started, and a wheel that crosses it changes
   * surface; without it the surfaces go along with the wheels. Of the four, FL and FR name the sides.
   */
  onRoad?: boolean;
  /** Whether the electronics of the record work; false leaves the foot alone with the brakes. */
  electronics?: boolean;
  /** What the electronics do besides about a road that differs from side to side; nothing by default. */
  sides?: Partial<SplitChoice>;
  /** A driver who countersteers to keep the car on its straight (CounterSteer); the steering is held straight without. */
  hands?: HandsParams;
  reactionS?: S;
  /** All that the test of brakes asks of a foot by default, or as much as the rear axle of a car without ABS stands (tailLimitG, brake-cars.ts). */
  pedal?: N;
  yawRate?: RadS;
  /**
   * In place of the car's own brakes, ones with this front share whose four wheels together ask this deceleration, g,
   * of the car with the foot down.
   */
  split?: { front: number; decelG: number };
  /**
   * The same from a panel (stage B5d): the split with its valve on the car as loaded, `loadKg` over the rear axle, and
   * no electronics. The pedal at the floor asks `decelG`; a foot that goes 'to-lock' stays where the first axle locks.
   */
  panel?: { split: BrakeSplit; decelG: number; loadKg?: number; foot: 'floor' | 'to-lock' };
}

const chassisMade = new Map<string, Chassis>();

/** The LuAZ's own axles, trailing arms all round, on typical hardpoints. */
function standIn(id: string): ChassisDesign | null {
  const car = id === 'luaz-969m' ? carById(id) : undefined;
  if (!car) return null;
  return figuresDesign(recordFigures({ ...car, body: { ...car.body, cgHeightM: Metres(cgHeightOf(car).m) } }, ['trailing-arm', 'trailing-arm']));
}

/** Mass and front share with a load over the rear axle at the height of the car's own centre of mass (withRearLoad). */
function loadedFigures(car: { massKg: number; frontShare: number } | CarBody, loadKg: number): { massKg: number; frontShare: number } {
  const own = 'body' in car ? brakeCarOf(car) : car;
  const massKg = own.massKg + loadKg;
  return { massKg, frontShare: (own.frontShare * own.massKg) / massKg };
}

/** Every car brakeChassis has one for: the catalogue whose stops the gravel is fitted to (SURFACE_PLOUGH). */
export const chassisCars = (): string[] =>
  [...CAR_LIST, ...ELECTRIC_CARS].map(({ id }) => id).filter((id) => electricCarById(id) || catalogueEntry(id) || standIn(id));

/** The chassis a car brakes on, with a choice of tyres; the same object for the same request. */
export function brakeChassis(id: string, tyre?: TyreId, loadKg = 0): Chassis {
  const key = `${id}|${tyre ?? ''}|${loadKg}`;
  let made = chassisMade.get(key);
  if (made) return made;
  if (electricCarById(id)) {
    made = electricChassis(id, loadKg > 0 ? loadedFigures(carBodyById(id)!, loadKg) : {}, tyre);
  } else {
    const design = catalogueEntry(id)?.design ?? standIn(id);
    const own = carById(id)?.tyre.id;
    if (!design || !own) throw new Error(`${id}: no chassis to brake on`);
    // The springs of a design go by the load they carry, so a loaded car here sits as an unloaded one does.
    const load = loadKg > 0 ? loadedFigures(design, loadKg) : {};
    made = buildChassis(shodChassis({ ...design, ...load }, tyre ?? own));
  }
  chassisMade.set(key, made);
  return made;
}

/** The foot that looks for the first lock comes down at once to this share of the pedal the algebra has for it. @source brakes/first-lock-foot */
const TO_LOCK_FROM = 0.98;

/** Lines that give that pressure at every wheel for the foot of the request: no booster, no limiter. */
const plainLines = (spec: BrakeSpec): Hydraulics => new Hydraulics({ ...spec, booster: { kind: 'none' }, rearLimiter: null });

/** The width of the front tyres, which cross a line on the road first. */
export const patchWidthM = (id: BodyCarId): M => (parseTyreSize(carBodyById(id)!.tyre.size).widthMm / 1000) as M;

/** The brakes of a car's record, or another of its options. */
function specOf(car: BodyCarId, id: string | undefined): BrakeSpec {
  const record = brakesOf(car);
  if (!record) throw new Error(`${car}: no record of its brakes`);
  const option = id === undefined ? record : record.options.find((o) => o.id === id);
  if (!option) throw new Error(`${car}: no brakes '${id}'`);
  return option.spec;
}

/** What a request says of the stop but for the brakes' own work, and the spec of those brakes. */
export function stopPartsOf(r: StopRequest): { spec: BrakeSpec; common: Omit<StopSetup, 'hydraulics' | 'brakes'> } {
  const spec = r.spec ?? specOf(r.car, r.option);
  const chassis = brakeChassis(r.car, r.tyre, r.panel?.loadKg);
  const on = r.surface ?? 'dry';
  const under = typeof on === 'string' ? [on, on, on, on] : on;
  const { hands } = r;
  const tailG = r.pedal === undefined && !r.panel && !r.split && (r.electronics === false || !spec.abs) ? tailLimitG(carBodyById(r.car)!, r.tyre, on) : null;
  const [left, right] = [under[0]!, under[1]!];
  const patchM = patchWidthM(r.car);
  const holds = (s: SurfaceId): number => roadShare(r.tyre ?? carBodyById(r.car)!.tyre.id, s);
  const road = r.onRoad ? { left: holds(left), right: holds(right), patchM, plough: { left: SURFACE_PLOUGH[left], right: SURFACE_PLOUGH[right], patchM } } : undefined;
  const common: Omit<StopSetup, 'hydraulics' | 'brakes'> = {
    chassis, surfaceMu: under.map(holds), plough: under.map((s) => SURFACE_PLOUGH[s]), road, fromMs: Ms(r.fromKmh / 3.6), reactionS: r.reactionS, yawRate: r.yawRate,
    electronics: r.electronics === false ? undefined : (car) => splitElectronicsOf(spec, car, { ...NO_SPLIT_CONTROL, ...r.sides }),
    hands: hands && ((car) => new CounterSteer(car, hands)),
    foot: tailG === null ? undefined : new TailFoot(PEDAL_MAX, (tailG * G) as Ms2),
  };
  return { spec, common };
}

/** A request's stop, to be advanced. Throws for a car without brakes or a chassis. */
export function stopRunOf(r: StopRequest): StopRun {
  const { spec, common } = stopPartsOf(r);
  if (r.panel) {
    const { chassis } = common;
    const on = r.surface ?? 'dry';
    const { split, decelG, loadKg = 0, foot } = r.panel;
    const hydraulics = plainLines(spec);
    const radius = (w: number): M => ((chassis.corners[w]!.restWheelZM + chassis.corners[w + 1]!.restWheelZM) / 2) as M;
    const body = carBodyById(r.car)!;
    const car = withRearLoad(brakeCarOf(body), Kg(loadKg));
    const brakes = new PanelBrakes(car, split, decelG / SPLIT_PA, { front: radius(0), rear: radius(2) });
    const pedal = hydraulics.pedalFor(SPLIT_PA);
    const { first, front, rear } = lockPoints(car, split, tyreGrip(body, r.tyre ?? body.tyre.id, typeof on === 'string' ? on : on[0]), decelG);
    const near = first === null ? 1 : (TO_LOCK_FROM * (first === 'front' ? front! : rear!)) / decelG;
    const toLock = foot === 'to-lock' ? new FootToLock(pedal, near, r.yawRate ?? RadS(0)) : undefined;
    return new StopRun({ ...common, electronics: undefined, hydraulics, brakes, pedal, foot: toLock, yawRate: toLock ? undefined : r.yawRate });
  }
  if (r.split) {
    const { chassis } = common;
    const hydraulics = plainLines(spec);
    const radius = chassis.corners.reduce((sum, c) => sum + c.restWheelZM / 4, 0);
    const brakes = new SplitBrakes(r.split.front, (r.split.decelG * G * chassis.massKg * radius) / SPLIT_PA);
    return new StopRun({ ...common, hydraulics, brakes, pedal: hydraulics.pedalFor(SPLIT_PA) });
  }
  return new StopRun({ ...common, hydraulics: new Hydraulics(spec), brakes: new ColdBrakes(spec), pedal: r.pedal });
}
