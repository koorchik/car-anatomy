// Where the scene 'ESP and traction' gets its runs (slot-runner.ts): the worker is src/data/brake-esp-worker.ts.

import type { EspAnswer, EspSceneRequest } from '../../data/brake-esp-request.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { SlotRunner } from './slot-runner.ts';

export class EspRunner extends SlotRunner<EspSceneRequest, EspAnswer> {
  constructor() {
    super({
      worker: () => new Worker(new URL('../../data/brake-esp-worker.ts', import.meta.url), { type: 'module' }),
      here: async () => (await withDictionaries(['engine-common', 'engine-records', 'gearbox-records', 'driveline-parts'], () => import('../../data/brake-esp-scene.ts'))).espSceneRunOf,
    });
  }
}
