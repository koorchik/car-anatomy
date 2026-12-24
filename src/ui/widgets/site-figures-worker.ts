// The worker of site-figures.ts: one figure of a car at a time, off the page's thread.

import { serveJobs } from '../../shared/worker-serve.ts';
import { siteFigure } from './site-figures-job.ts';

serveJobs(siteFigure);
