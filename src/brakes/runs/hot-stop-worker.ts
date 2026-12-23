// The worker of the stops on hot brakes: a StopRequest whose brakes ten stops have heated, off the page's thread.

import { hotStopRunOf } from '../../data/brake-hot-stops.ts';
import { serveRuns } from './serve.ts';

serveRuns(hotStopRunOf);
