// The lap scene's numbers for one car on one tyre (stage P10): the lap with weight transfer, the point lap, their wheels
// and their moments. The lap with transfer is the site's canonical lap (L2 since stage C3a), lapFor() itself, with the
// engine and the published power the oil page gives it, so the two pages show the same time; the point lap (L1) is the
// lesson of what a model without weight transfer does not know. The work takes some 20–80 ms, so the scene runs it in a worker
// (lap-worker.ts) and the frame never waits; without a worker it runs here, in a chunk of its own (lap-runner.ts).
// No DOM: the worker imports it.

import { CARS } from '../../data/cars.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { lapFor, pointLapFor } from '../../lubrication/scenario.ts';
import { gripChassisFor, type GripChassis } from '../../suspension/lap.ts';
import { traceWheelUsage, transferMoments, type LapMoment } from '../../suspension/lap-wheels.ts';
import type { LapTrace } from '../../vehicle/lap.ts';
import { TYRES, type TyreId } from '../../vehicle/vehicle.ts';
import type { CarId } from '../../data/ids.ts';

/** One lap of the scene and what the scene reads from it. */
export interface SceneLap {
  trace: LapTrace;
  /** The worst wheel's usage at every sample (lap-wheels.ts, by the lap level's own split) and which wheel. */
  worst: Float32Array;
  wheel: Uint8Array;
  moments: LapMoment[];
}

/** What the scene asks the worker for. */
export interface LapSceneRequest {
  car: CarId;
  tyre: TyreId;
}

export interface LapSceneData {
  /** The car's record id and the tyres. */
  car: CarId;
  tyre: TyreId;
  /** The point lap (L1) and the lap with weight transfer (L2, the site's canonical lap and the oil page's). */
  point: SceneLap;
  transfer: SceneLap;
  gc: GripChassis;
}

/** Everything the scene shows of car `car` (a record id of the oil page's cars) on tyres `tyre`. */
export function lapSceneData(car: CarId, tyre: TyreId): LapSceneData {
  const c = SUMP_CARS.find((x) => x.car === car);
  const record = CARS[car];
  if (!c || !record) throw new Error(`${car} is not a car of the oil page`);
  const design = designFromSpec(engineById(c.engineId)!);
  const published = engineFacts(c.engineId) ?? null;
  const point = pointLapFor(design, published, c.vehicle, tyre);
  // The chassis lapFor() builds the canonical lap with, for the wheels.
  const gc = gripChassisFor(record, TYRES[tyre]);
  const transfer = lapFor(design, published, c.vehicle, tyre);
  const lap = (trace: LapTrace, split: 'grip' | 'load'): SceneLap => ({ trace, ...traceWheelUsage(gc, trace, split), moments: transferMoments(gc, trace) });
  return { car, tyre, point: lap(point, 'load'), transfer: lap(transfer, 'grip'), gc };
}
