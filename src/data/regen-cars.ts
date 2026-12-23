// The cars that their motors brake as well: the battery and the pedal of each, by the shared id. Light, for the page; the
// runs are brake-blend.ts.
//
// The Tesla's battery: 350 V and 230 A·h, as the press quotes EPA's document of the 2017 Long Range with one motor. The
// document itself was not read, and that the car with two motors has the same battery is our assumption, so it is
// `unverified`. What it takes is an estimate for every battery alike (ACCEPT_PER_H and the rest in
// brakes/blend.ts). That the car recovers on the lifted accelerator, and less with a cold or a full battery, is its owner's
// manual's.

import type { BlendScheme, TractionBattery } from '../brakes/blend.ts';
import { Celsius } from '../brakes/units.ts';

export interface RegenRecord {
  battery: TractionBattery;
  /** How this car shares the braking. */
  scheme: BlendScheme;
  sources: readonly string[];
  unverified: readonly string[];
}

/** The cars with motors and a brake record, by the shared id. */
export const REGEN: Readonly<Record<string, RegenRecord>> = {
  'tesla-model-3-lr-awd': {
    battery: { nominalV: 350, capacityAh: 230 },
    scheme: 'accelerator',
    sources: [
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html',
      'https://insideevs.com/news/332718/tesla-model-3-gets-805-kwh-battery-258-hp-according-to-epa-document/',
    ],
    unverified: ['battery'],
  },
};

/** Where a run starts when nobody says. */
export const DEFAULT_SOC = 0.6;
export const DEFAULT_BATTERY_C = Celsius(25);
