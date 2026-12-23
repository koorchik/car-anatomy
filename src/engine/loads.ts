// Builds a load from its description, the same way on the audio thread and the main thread.

import { AutomaticLoad } from '../vehicle/automatic-load.ts';
import { CvtLoad } from '../vehicle/cvt-load.ts';
import { HybridLoad } from '../vehicle/hybrid-load.ts';
import { LapTraceLoad } from '../vehicle/lap-trace-load.ts';
import { VehicleLoad } from '../vehicle/vehicle-load.ts';
import { DynoLoad } from './dyno-load.ts';
import type { CrankLoad, LoadSpec } from './load.ts';

/** A load both threads can have hands its state over between them: the types ask for it of every kind. */
export type SharedLoad = CrankLoad & Required<Pick<CrankLoad, 'snapshot' | 'restore'>>;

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
