// The worker of the stops on hot brakes: a StopRequest whose brakes ten stops have heated, off the page's thread.

import { serveRuns } from '../brakes/runs/serve.ts';
import { hotStopRunOf } from './brake-hot-stops.ts';

serveRuns(hotStopRunOf);
