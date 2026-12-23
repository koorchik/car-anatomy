// The blends' worker: a braking with motors and pads by a BlendRequest, off the page's thread.

import { blendRunOf } from '../../data/brake-blend.ts';
import { serveRuns } from './serve.ts';

serveRuns(blendRunOf);
