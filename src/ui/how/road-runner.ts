// Who works out the route's runs (road-queue.ts): a worker of their own, or this thread where none can run, with the car
// builder's evaluation and its dictionaries fetched only then.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { IdleQueue } from '../../shell/section.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';
import type { RoadRecord } from '../../vehicle/road-record.ts';
import type { RouteCar } from './road-job.ts';
import { RoadRuns } from './road-queue.ts';
import type { RoadAnswer, RoadRequest } from './road-worker.ts';

const loadJob = () =>
  withDictionaries(
    ['car', 'engines', 'gearbox-parts', 'suspension', 'presets', 'designer', 'systems', 'lubrication', 'gearbox-designer', 'suspension-designer', 'car-designer', 'drivetrains', 'engine-records', 'gearbox-records'],
    () => import('./road-job.ts'),
  );

export function routeRuns(idle: IdleQueue): RoadRuns<RouteCar> {
  const jobs = new WorkerJobs<RoadRequest, RoadAnswer>(() => new Worker(new URL('./road-worker.ts', import.meta.url), { type: 'module' }));
  return new RoadRuns<RouteCar>(idle, () => loadJob().then((job) => job.routeCarSteps()), {
    car: () => jobs.ask({ run: null }) as Promise<RouteCar>,
    record: (run) => jobs.ask({ run }) as Promise<RoadRecord>,
  });
}
