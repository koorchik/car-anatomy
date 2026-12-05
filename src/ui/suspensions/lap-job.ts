// The lap scene's numbers for one car on one tyre (stage P10): the oil page's point lap, the lap with weight transfer,
// their wheels and their moments. The point lap is lapFor() itself, with the engine and the published power the oil page
// gives it, so the two pages show the same time. The work takes some 20–80 ms, so the scene runs it in a worker
// (lap-worker.ts) and the frame never waits; without a worker it runs here, in a chunk of its own (lap-runner.ts).
// No DOM: the worker imports it.

import { CARS } from '../../data/cars.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { SUMP_CARS } from '../../data/sump-cars.ts';
import { designFromSpec } from '../../designer/presets.ts';
import { lapFor, lapPowertrain, testTrack } from '../../lubrication/scenario.ts';
import { gripChassisFor, transferLap, type GripChassis } from '../../suspension/lap.ts';
import { traceWheelUsage, transferMoments, type LapMoment } from '../../suspension/lap-wheels.ts';
import type { LapTrace } from '../../vehicle/lap.ts';
import { TYRES, type TyreId } from '../../vehicle/vehicle.ts';

/** One lap of the scene and what the scene reads from it. */
export interface SceneLap {
  trace: LapTrace;
  /** The worst wheel's usage at every sample (lap-wheels.ts, by the lap level's own split) and which wheel. */
  worst: Float32Array;
  wheel: Uint8Array;
  moments: LapMoment[];
}

export interface LapSceneData {
  /** The car's record id and the tyres. */
  car: string;
  tyre: TyreId;
  /** The oil page's lap (L1, the site's canonical lap until stage C3a) and the lap with weight transfer (L2). */
  point: SceneLap;
  transfer: SceneLap;
  gc: GripChassis;
}

/** Everything the scene shows of car `car` (a record id of the oil page's cars) on tyres `tyre`. */
export function lapSceneData(car: string, tyre: TyreId): LapSceneData {
  const c = SUMP_CARS.find((x) => x.car === car);
  const record = CARS[car];
  if (!c || !record) throw new Error(`${car} is not a car of the oil page`);
  const design = designFromSpec(engineById(c.engineId)!);
  const hp = engineFacts(c.engineId)?.powerHp ?? null;
  const point = lapFor(design, hp, c.vehicle, tyre);
  const gc = gripChassisFor(record, TYRES[tyre]);
  const transfer = transferLap(testTrack(), c.vehicle, TYRES[tyre], lapPowertrain(design, hp, c.vehicle), gc);
  const lap = (trace: LapTrace, split: 'grip' | 'load'): SceneLap => ({ trace, ...traceWheelUsage(gc, trace, split), moments: transferMoments(gc, trace) });
  return { car, tyre, point: lap(point, 'load'), transfer: lap(transfer, 'grip'), gc };
}
