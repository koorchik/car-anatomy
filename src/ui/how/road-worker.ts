// The worker of the route's runs: builds the car once and works out the runs asked for (road-job.ts), away from the
// page's frames. A record's samples are handed over, not copied.

import { serveJobs } from '../../shared/worker-serve.ts';
import { RoadRecorder, type RoadRecord } from '../../vehicle/road-record.ts';
import { routeCarSteps, type RouteCar } from './road-job.ts';
import { runOf } from './road-readings.ts';
import type { RunKey } from './road-steps.ts';

/** `run`: the run to work out; null asks for the car itself. */
export interface RoadRequest {
  run: RunKey | null;
}
export type RoadAnswer = RouteCar | RoadRecord;

let car: RouteCar | null = null;

function built(): RouteCar {
  for (const steps = routeCarSteps(); !car; ) {
    const step = steps.next();
    if (step.done) car = step.value;
  }
  return car;
}

serveJobs<RoadRequest, RoadAnswer>(
  ({ run }) => (run === null ? built() : new RoadRecorder(built(), runOf(run)).finish()),
  (answer) => ('data' in answer ? [answer.data.buffer as ArrayBuffer] : []),
);
