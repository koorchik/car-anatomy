// Where the lap scene gets its laps: a worker works them out (lap-worker.ts) and the answers are kept, so coming back to
// a car or a tyre costs nothing. Where a worker cannot start, the same job runs on the page's thread.

import type { CarId } from '../../data/ids.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { KeptJobs } from '../../shared/worker-jobs.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { LapSceneData, LapSceneRequest } from './lap-job.ts';

/** The laps the scene keeps: every oil-page car on three tyres would be a score of laps, a visitor looks at a few. */
const KEEP = 8;

export class LapRunner {
  private readonly jobs = new KeptJobs<LapSceneRequest, LapSceneData>({
    worker: () => new Worker(new URL('./lap-worker.ts', import.meta.url), { type: 'module' }),
    here: ({ car, tyre }) => withDictionaries(['engine-common', 'lubrication-common', 'engine-records', 'gearbox-records'], () => import('./lap-job.ts')).then((m) => m.lapSceneData(car, tyre)),
    key: ({ car, tyre }) => `${car}/${tyre}`,
    keep: KEEP,
  });

  /** The laps of record `car` on `tyre`. */
  get(car: CarId, tyre: TyreId): Promise<LapSceneData> {
    return this.jobs.get({ car, tyre });
  }
}
