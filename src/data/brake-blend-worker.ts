// The blends' worker: a braking with motors and pads by a BlendRequest, off the page's thread.

import { blendRunOf } from './brake-blend.ts';
import { serveRuns } from '../brakes/runs/serve.ts';

serveRuns(blendRunOf);
