// The cars whose motors brake: the battery that takes the current, and how the car shares the braking. Light, for the page; the
// runs are brake-blend.ts. What the battery takes is an estimate for all alike (src/brakes/blend.ts).
// Where the figures come from: sources/facts/brake-blend/.

import type { BlendScheme, TractionBattery } from '../brakes/blend.ts';
import { statedOf, type Stated } from '../shared/stated.ts';
import { STATED } from './stated/brake-blend.ts';

export interface RegenRecord extends Stated {
  battery: TractionBattery;
  /** How this car shares the braking. */
  scheme: BlendScheme;
}

/** The cars with motors and a brake record, by the shared id. */
export const REGEN: Readonly<Record<string, RegenRecord>> = {
  'tesla-model-3-lr-awd': {
    battery: { nominalV: 350, capacityAh: 230 },
    scheme: 'accelerator',
    ...statedOf(STATED, 'tesla-model-3-lr-awd'),
  },
};
