// Where the car lap gets its replay: a worker works it out (lap-worker.ts) and the answers are kept, so coming back to a
// car costs nothing. Where a worker cannot start, the same job runs on the page's thread.

import type { CarId } from '../../data/ids.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { KeptJobs } from '../../shared/worker-jobs.ts';
import type { CarLapData, CarLapRequest } from './lap-job.ts';

export class CarLapRunner {
  private readonly jobs = new KeptJobs<CarLapRequest, CarLapData>({
    worker: () => new Worker(new URL('./lap-worker.ts', import.meta.url), { type: 'module' }),
    here: ({ car }) => withDictionaries(['engine-common', 'lubrication-common', 'engine-records', 'gearbox-records'], () => import('./lap-job.ts')).then((m) => m.carLapData(car)),
    key: ({ car }) => car,
  });

  /** The replay of record `car`. */
  get(car: CarId): Promise<CarLapData> {
    return this.jobs.get({ car });
  }
}
