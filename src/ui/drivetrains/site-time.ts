// Where the page gets the site's 0–100 of a car: a worker works it out once and the answer is kept. Where a worker
// cannot start, the same job runs on the page's thread in a chunk of its own, after the dictionaries its modules name.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';

class SiteTimes {
  private readonly jobs = new WorkerJobs<{ car: string }, number | null>(() => new Worker(new URL('./site-time-worker.ts', import.meta.url), { type: 'module' }));
  private readonly kept = new Map<string, Promise<number | null>>();

  get(car: string): Promise<number | null> {
    const hit = this.kept.get(car);
    if (hit) return hit;
    const job = this.jobs.ask({ car }).catch(() => this.here(car));
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(car));
    this.kept.set(car, job);
    return job;
  }

  private here(car: string): Promise<number | null> {
    return withDictionaries(['engines', 'presets', 'systems', 'lubrication', 'drivetrains'], () => import('./site-time-job.ts')).then((m) => m.siteZeroTo100(car));
  }
}

/** The site's times, one store for every page that shows them: the drivetrains' pages and the oil page. */
export const siteTimes = new SiteTimes();
