// The car lap's worker: works out a car's lap replay off the page's thread (lap-job.ts), so opening the lap never stalls
// a frame.

import { serveJobs } from '../../shared/worker-serve.ts';
import { carLapData, type CarLapRequest } from './lap-job.ts';

serveJobs(({ car }: CarLapRequest) => carLapData(car));
