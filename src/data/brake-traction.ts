// Traction control's runs by the car's id (src/brakes/traction.ts): a start with the gas floored in first gear, and the gas
// floored on the way round a bend with the steering held. They are the drivetrains' own runs (k2-car.ts: the whole free car
// with its engine on the crank and its driveline) of a car on its own brakes, with traction control and without it, so a
// scene plays them as that section does. Worker, main thread, scripts and tests.
//
// Any car with an anti-lock on record may have it here, whether its maker gave it one or not, as with stability control
// (brake-stability.ts).

import { shareOnto } from '../brakes/grip.ts';
import type { LiveBrakesSpec } from '../brakes/live.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { tractionSpecOf } from '../brakes/traction-spec.ts';
import { M } from '../brakes/units.ts';
import { K2Run, type CircleRun, type K2Car, type PedalRun } from '../drive-layout/k2-runs.ts';
import { LoadedCrank } from '../engine/loaded-crank.ts';
import { createLoad } from '../engine/loads.ts';
import { EngineSim } from '../engine/sim.ts';
import { KmPerH, Metres, Radians, Seconds } from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { shodFor } from './brake-esp-request.ts';
import { brakesOf } from './brake-records.ts';
import { carBodyById } from './car-bodies.ts';
import { carById } from './cars.ts';
import { k2Build, ownDriveline } from './k2-car.ts';
import type { BodyCarId } from './ids.ts';

export interface TractionRequest {
  /** Shared car id, of a car with a brake record and a driveline. */
  car: BodyCarId;
  /** What lies under all four wheels, or under each, FL, FR, RL, RR, wherever the car goes. */
  surface: SurfaceId | readonly [SurfaceId, SurfaceId, SurfaceId, SurfaceId];
  /** Whether traction control is on the car. */
  traction: boolean;
  /** Shod for the road by default (shodFor). */
  tyre?: TyreId;
}

/** The gas floored at once, in first gear, for as long as a slippery road takes to show it [our choice]. @source brakes/traction-runs */
export const TRACTION_START: PedalRun = Object.freeze({ kind: 'pedal', pedal: 1, inFirst: true, maxS: Seconds(6) });
/** On a circle of 40 m at the speed a wet road holds with something in hand, then the gas floored with the steering held [our choice]. @source brakes/traction-runs */
export const TRACTION_BEND: CircleRun = Object.freeze({ kind: 'circle', radiusM: Metres(40), speedKmh: KmPerH(40), step: Object.freeze({ atS: Seconds(0.5), pedal: 1, hands: 'held' as const }), maxS: Seconds(4) });

/** A car of the drivetrains' on these brakes, ready to run: each axle on tyres of its own size, as the brakes section has the car. */
export function carOnBrakes(id: BodyCarId, spec: BrakeSpec, traction: boolean): K2Car {
  const record = carById(id);
  const driveline = ownDriveline(id);
  if (!record || !driveline) throw new Error(`${id}: no driveline to spin a wheel with`);
  const { car, drive } = k2Build({ car: id, lane: 'own', sized: true });
  const devices = { front: driveline.front?.device ?? null, rear: driveline.rear?.device ?? null };
  const brakes: LiveBrakesSpec = { spec, radius: Array.from(drive.radius, M), ...(traction ? { traction: tractionSpecOf(record, devices) } : {}) };
  return { ...car, load: { ...car.load, brakes } };
}

/** The same on the car's own brakes. Throws for a car without an anti-lock: there is no pump to press with. */
export function tractionCarOf(id: BodyCarId, traction: boolean): K2Car {
  const spec = brakesOf(id)?.spec;
  if (!spec?.abs) throw new Error(`${id}: no anti-lock to build traction control on`);
  return carOnBrakes(id, spec, traction);
}

const ownTyre = (car: BodyCarId): TyreId => carBodyById(car)!.tyre.id;

/**
 * What lies under a car's wheels, as its run takes it: shares of the dry friction of the car's own tyre, which the car is
 * modelled on. The road leaves each type its own share, and another type brings its own friction with it, as in
 * the drivetrains' scenes.
 */
export function underWheels(car: BodyCarId, surface: TractionRequest['surface'], tyre?: TyreId): [number, number, number, number] {
  const under: readonly SurfaceId[] = typeof surface === 'string' ? [surface, surface, surface, surface] : surface;
  const own = ownTyre(car);
  // One side slippery is enough to be shod for.
  const on = tyre ?? under.reduce<TyreId>((shod, id) => (shod === own ? shodFor(id, own) : shod), own);
  return under.map((id) => shareOnto(own, on, id)) as [number, number, number, number];
}

/** One run, to be advanced. */
export const tractionRunOf = ({ car, surface, traction, tyre }: TractionRequest, run: PedalRun | CircleRun = TRACTION_START): K2Run =>
  new K2Run(tractionCarOf(car, traction), { ...run, surfaceMu: underWheels(car, surface, tyre) });

export interface Dropped {
  /** Way, m, and speed, m/s, at the end. */
  x: number;
  v: number;
  /** The slowest the engine turned once in gear, rpm. */
  rpm: number;
}

/**
 * A driver who has the gas down before first gear is in, so that the clutch bites an engine at its limit and most of the
 * wheels' spin is the flywheel's: TRACTION_START has it only with the clutch closed. The road may change on the way, the tyres
 * stay the ones for the road at the start. `id` is the car's.
 * @source brakes/traction-runs
 */
export function droppedStart(id: BodyCarId, car: K2Car, road: (t: number) => SurfaceId, pedal = 1, s = 6): Dropped {
  const sim = new EngineSim(car.engine);
  const load = createLoad(structuredClone(car.load)) as VehicleLoad;
  sim.attach(new LoadedCrank(car.map, load));
  let under = road(0);
  const tyre = shodFor(under, ownTyre(id));
  const lay = (surface: SurfaceId): void => load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: underWheels(id, surface, tyre) });
  lay(under);
  sim.startImmediately();
  load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
  const step = Math.min(1e-3, load.maxStepS());
  for (let t = 0; t < 0.5; t += step) sim.step(Seconds(step));
  load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
  sim.pedal = pedal;
  let rpm = Infinity;
  for (let t = 0; t < s; t += step) {
    if (road(t) !== under) lay((under = road(t)));
    sim.step(Seconds(step));
    if (t > 0.5) rpm = Math.min(rpm, sim.rpm);
  }
  return { x: load.chassis.x, v: load.chassis.v, rpm };
}
