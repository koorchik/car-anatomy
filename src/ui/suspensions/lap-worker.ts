// The lap scene's worker: works out a car's two laps off the page's thread (lap-job.ts), so a click on another car or
// tyre never stalls a frame.

import { serveJobs } from '../../shared/worker-serve.ts';
import { lapSceneData, type LapSceneRequest } from './lap-job.ts';

serveJobs(({ car, tyre }: LapSceneRequest) => lapSceneData(car, tyre));
