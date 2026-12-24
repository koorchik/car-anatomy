// Where a page gets the site's own figures of a car as made: a worker works each out once and the answer is kept for
// every section. Where a worker cannot start, the same job runs on the page's thread in a chunk of its own, after the
// dictionaries its modules name.

import type { SiteFigureRequest } from '../../data/site-figures.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { WorkerJobs } from '../../shared/worker-jobs.ts';

const keyOf = (r: SiteFigureRequest): string => `${r.car} ${r.figure}${r.figure === 'stop' ? ` ${r.fromKmh} ${r.tyre ?? ''}` : ''}`;

class SiteFigures {
  private readonly jobs = new WorkerJobs<{ request: SiteFigureRequest }, number | null>(() => new Worker(new URL('./site-figures-worker.ts', import.meta.url), { type: 'module' }));
  private readonly kept = new Map<string, Promise<number | null>>();

  get(request: SiteFigureRequest): Promise<number | null> {
    const key = keyOf(request);
    const hit = this.kept.get(key);
    if (hit) return hit;
    const job = this.jobs.ask({ request }).catch(() => this.here(request));
    // A failed job is not kept: the next request tries again.
    job.catch(() => this.kept.delete(key));
    this.kept.set(key, job);
    return job;
  }

  private here(request: SiteFigureRequest): Promise<number | null> {
    return withDictionaries(['engines', 'presets', 'systems', 'lubrication', 'drivetrains', 'engine-records', 'gearbox-records'], () => import('./site-figures-job.ts')).then((m) => m.siteFigure(request));
  }
}

/** One for the page: a figure worked out for one section is the next one's too. */
export const SITE_FIGURES = new SiteFigures();
