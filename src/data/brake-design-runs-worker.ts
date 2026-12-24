// The worker of the brake designer's runs: a row of stops, a descent, laps or a stop by a DesignRunRequest, off the
// page's thread.

import { designRunOf, type DesignRunRequest } from './brake-design-runs.ts';
import { serveRuns } from '../brakes/runs/serve.ts';

serveRuns((request: DesignRunRequest) => designRunOf(request));
