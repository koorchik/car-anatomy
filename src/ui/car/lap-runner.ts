// Where the car lap gets its replay: a worker works it out (lap-worker.ts) and the answers are kept, so coming back to a
// car costs nothing. Where a worker cannot start, the same job runs on the page's thread in a chunk of its own, after
// the dictionaries its modules name.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';
import type { CarLapData } from './lap-job.ts';
import type { CarId } from '../../data/ids.ts';

export class CarLapRunner {
  private readonly jobs = new WorkerJobs<{ car: CarId }, CarLapData>(() => new Worker(new URL('./lap-worker.ts', import.meta.url), { type: 'module' }));
  private readonly kept = new Map<string, Promise<CarLapData>>();

  /** The replay of record `car`. */
  get(car: CarId): Promise<CarLapData> {
    const hit = this.kept.get(car);
    if (hit) return hit;
    const job = this.jobs.ask({ car }).catch(() => this.here(car));
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(car));
    this.kept.set(car, job);
    return job;
  }

  /** The job on this thread. */
  private here(car: CarId): Promise<CarLapData> {
    return withDictionaries(['engine-common', 'lubrication-common', 'engine-records', 'gearbox-records'], () => import('./lap-job.ts')).then((m) => m.carLapData(car));
  }
}
