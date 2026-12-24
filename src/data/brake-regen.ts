// The cars whose motors brake: the battery that takes the current, and how the car shares the braking. Light, for the page; the
// runs are brake-blend.ts. What the battery takes is an estimate for all alike (src/brakes/blend.ts).
// Where the figures come from: sources/facts/brake-blend/.

import type { BlendScheme, TractionBattery } from '../brakes/blend.ts';
import { statedOf, type Stated } from '../shared/stated.ts';
import { AmpereHours, Volts } from '../shared/units.ts';
import { STATED } from './stated/brake-blend.ts';
import type { BodyCarId } from './ids.ts';

export interface RegenRecord extends Stated {
  battery: TractionBattery;
  /** How this car shares the braking. */
  scheme: BlendScheme;
}

/** The cars with motors and a brake record, by the shared id. */
export const REGEN: Readonly<Partial<Record<BodyCarId, RegenRecord>>> = {
  'tesla-model-3-lr-awd': {
    battery: { nominalV: Volts(350), capacityAh: AmpereHours(230) },
    scheme: 'accelerator',
    ...statedOf(STATED, 'tesla-model-3-lr-awd'),
  },
};
