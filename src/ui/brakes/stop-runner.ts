// Where the brakes' scenes get their stops (slot-runner.ts): the worker is src/data/brake-stops-worker.ts.

import type { StopRecord } from '../../brakes/runs/stop-record.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { SlotRunner } from './slot-runner.ts';

export type StopListener = (record: StopRecord) => void;

export class StopRunner extends SlotRunner<StopRequest, StopRecord> {
  constructor() {
    super({
      worker: () => new Worker(new URL('../../data/brake-stops-worker.ts', import.meta.url), { type: 'module' }),
      here: async () => (await withDictionaries(['engine-common', 'engine-records', 'gearbox-records'], () => import('../../data/brake-stops.ts'))).stopRunOf,
    });
  }
}
