// Where the lap scene gets its laps: a worker works them out (lap-worker.ts) and the answers are kept, so coming back to
// a car or a tyre costs nothing. Where a worker cannot start, the same job runs on the page's thread in a chunk of its
// own, after the dictionaries its modules name.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { LapSceneData } from './lap-job.ts';
import type { CarId } from '../../data/ids.ts';

/** The laps the scene keeps: every oil-page car on three tyres would be a score of laps, a visitor looks at a few. */
const KEEP = 8;

export class LapRunner {
  private readonly jobs = new WorkerJobs<{ car: CarId; tyre: TyreId }, LapSceneData>(() => new Worker(new URL('./lap-worker.ts', import.meta.url), { type: 'module' }));
  private readonly kept = new Map<string, Promise<LapSceneData>>();

  /** The laps of record `car` on `tyre`. */
  get(car: CarId, tyre: TyreId): Promise<LapSceneData> {
    const key = `${car}/${tyre}`;
    const hit = this.kept.get(key);
    if (hit) return hit;
    const job = this.jobs.ask({ car, tyre }).catch(() => this.here(car, tyre));
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(key));
    if (this.kept.size >= KEEP) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, job);
    return job;
  }

  /** The job on this thread. */
  private here(car: CarId, tyre: TyreId): Promise<LapSceneData> {
    return withDictionaries(['engine-common', 'lubrication-common', 'engine-records', 'gearbox-records'], () => import('./lap-job.ts')).then((m) => m.lapSceneData(car, tyre));
  }
}
