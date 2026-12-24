// Where a page gets the site's own figures of a car as made: a worker works each out once (site-figures-worker.ts) and
// the answer is kept for every section. Where a worker cannot start, the same job runs on the page's thread.

import type { SiteFigureRequest } from '../../data/site-figures.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { KeptJobs } from '../../shared/worker-jobs.ts';

/** One for the page: a figure worked out for one section is the next one's too. */
export const SITE_FIGURES = new KeptJobs<SiteFigureRequest, number | null>({
  worker: () => new Worker(new URL('./site-figures-worker.ts', import.meta.url), { type: 'module' }),
  here: (request) => withDictionaries(['engine-common', 'drivetrains', 'engine-records', 'gearbox-records'], () => import('./site-figures-job.ts')).then((m) => m.siteFigure(request)),
  key: (r) => `${r.car} ${r.figure}${r.figure === 'stop' ? ` ${r.fromKmh} ${r.tyre ?? ''}` : ''}`,
});
