// The K2 runs' worker (stage V2c1): works out one run after another off the page's thread, so that four lanes of a race
// never stall a frame. A record's samples are handed over, not copied. src/ui/drivetrains/k2-runner.ts asks and keeps
// the answers.

import type { K2Request } from '../data/k2-car.ts';
import { anyK2RunOf } from '../data/k2-electric.ts';
import { serveJobs } from '../shared/worker-serve.ts';

serveJobs(
  ({ request }: { request: K2Request }) => anyK2RunOf(request).finish(),
  (record) => [record.data.buffer as ArrayBuffer],
);
