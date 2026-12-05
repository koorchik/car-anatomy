// The car's lap replay, worked out (whole-car plan, the lap replay; stage C3b): the canonical lap of the car on its own
// tyres, lapFor() itself with the engine and the published power the oil page gives it, so the three pages show one
// time; that lap played through the car's chassis (lap-replay.ts); the factory oil system on the same lap (the oil
// page's run); and the worst moments of all of them (lap-moments.ts). The work takes about half a second, so the page
// runs it in a worker (lap-worker.ts) and the frame never waits; without a worker it runs here, in a chunk of its own
// (lap-runner.ts). No DOM: the worker imports it.

import { CARS } from '../../data/cars.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { designFromSpec } from '../../designer/presets.ts';
import { buildEngine } from '../../engine/kinematics.ts';
import { systemsOf } from '../../engine/systems-spec.ts';
import type { LubeRun } from '../../lubrication/run.ts';
import { lapFor, lapLevelOf, oilRun, systemsWith, type OilChoice } from '../../lubrication/scenario.ts';
import { catalogueEntry } from '../../suspension-designer/catalogue.ts';
import { rollChassis, rollSpec } from '../../suspension-designer/roll-cars.ts';
import { replayLap, type LapReplay } from '../../suspension/lap-replay.ts';
import type { LapLevel, LapTrace } from '../../vehicle/lap.ts';
import { TYRES, type TyreId } from '../../vehicle/vehicle.ts';
import { carLapMoments, type CarMoment } from './lap-moments.ts';

export interface CarLapData {
  /** The car's record id, its engine's catalogue id and the tyres the lap runs on (the car's own). */
  car: string;
  engineId: string;
  tyre: TyreId;
  level: LapLevel;
  trace: LapTrace;
  replay: LapReplay;
  /** The factory oil system on this lap, as the oil page runs it with the factory choices. */
  run: LubeRun;
  oil: OilChoice;
  moments: CarMoment[];
}

/** Whether the car lap can play this car: a car of the oil page whose chassis the suspension catalogue builds. */
export const hasCarLap = (car: string): boolean => SUMP_CARS.some((c) => c.car === car) && !!catalogueEntry(car) && !!CARS[car];

/** The chassis the replay plays the lap through: the suspension catalogue's design of the car, with its bars. */
export const carLapChassis = (car: string) => rollChassis(rollSpec(catalogueEntry(car)!.design, car));

/** Everything the car lap shows of car `car` (a record id, hasCarLap). */
export function carLapData(car: string): CarLapData {
  const c = SUMP_CARS.find((x) => x.car === car);
  const record = CARS[car];
  if (!c || !record || !catalogueEntry(car)) throw new Error(`${car} has no car lap`);
  const spec = engineById(c.engineId)!;
  const tyre = record.tyre.id;
  const trace = lapFor(designFromSpec(spec), engineFacts(c.engineId)?.powerHp ?? null, c.vehicle, tyre);
  const replay = replayLap(carLapChassis(car), trace, TYRES[tyre]);
  const base = systemsOf(spec);
  const oil: OilChoice = { kind: base.sump, oilDeltaL: 0, accumulator: false, place: c.well };
  const engine = buildEngine({ ...spec, systems: systemsWith(base, oil, c.vehicle) });
  const run = oilRun(engine, base, c.vehicle, trace, oil);
  return { car, engineId: c.engineId, tyre, level: lapLevelOf(c.vehicle), trace, replay, run, oil, moments: carLapMoments(trace, replay, run) };
}
