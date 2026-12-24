// The worker of the route's runs: builds the car once and works out the runs asked for (road-job.ts), away from the
// page's frames. One request at a time; the answer carries the request's id, and a record's samples are handed over, not
// copied.

import { RoadRecorder, type RoadRecord } from '../../vehicle/road-record.ts';
import { routeCarSteps, type RouteCar } from './road-job.ts';
import { runOf } from './road-readings.ts';
import type { RunKey } from './road-steps.ts';

/** `run`: the run to work out; null asks for the car itself. */
export interface RoadRequest {
  run: RunKey | null;
}
export type RoadAnswer = RouteCar | RoadRecord;

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<RoadRequest & { id: number }>) => void) | null;
  postMessage(message: { id: number; data: RoadAnswer } | { id: number; error: string }, transfer?: Transferable[]): void;
};

let car: RouteCar | null = null;

function built(): RouteCar {
  for (const steps = routeCarSteps(); !car; ) {
    const step = steps.next();
    if (step.done) car = step.value;
  }
  return car;
}

scope.onmessage = ({ data: { id, run } }) => {
  try {
    if (run === null) return scope.postMessage({ id, data: built() });
    const record = new RoadRecorder(built(), runOf(run)).finish();
    scope.postMessage({ id, data: record }, [record.data.buffer as ArrayBuffer]);
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
