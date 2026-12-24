// Builds a load from its description on the audio thread, which knows every kind from the start. The main thread builds
// its copy the same way from the kinds its chunks have registered (load-registry.ts): imported there, this file would
// bring every load and its drivetrain to every page. tests/load-registry.test.ts holds the two together.

import { AutomaticLoad } from '../vehicle/automatic-load.ts';
import { CvtLoad } from '../vehicle/cvt-load.ts';
import { HybridLoad } from '../vehicle/hybrid-load.ts';
import { LapTraceLoad } from '../vehicle/lap-trace-load.ts';
import { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { DynoLoad } from './dyno-load.ts';
import type { LoadSpec } from './load.ts';
import type { SharedLoad } from './load-registry.ts';

export function createLoad(spec: LoadSpec): SharedLoad {
  switch (spec.kind) {
    case 'dyno':
      return new DynoLoad(spec);
    case 'vehicle':
      return new VehicleLoad(spec);
    case 'hybrid':
      return new HybridLoad(spec);
    case 'automatic':
      return new AutomaticLoad(spec);
    case 'cvt':
      return new CvtLoad(spec);
    case 'lap-trace':
      return new LapTraceLoad(spec);
  }
}
