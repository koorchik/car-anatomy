// The heat runs' worker: a row of stops, a descent or laps by a HeatRequest, off the page's thread.

import { heatRunOf } from '../../data/brake-heat.ts';
import { serveRuns } from './serve.ts';

serveRuns(heatRunOf);
