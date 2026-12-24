// The devices a driven axle is compared with, apart from the rig that steps them (diff-rig.ts). No DOM, no text.

import { HELICAL_TBR_ESTIMATE } from './final-drive.ts';
import type { NewtonMetres } from '../shared/units.ts';
import type { DifferentialDef } from './spec.ts';

/** The devices the page's switch offers on the same axle. */
export type DiffDevice = 'open' | 'plate' | 'helical' | 'locked';
export const DIFF_DEVICES: readonly DiffDevice[] = ['open', 'plate', 'helical', 'locked'];

/**
 * The device as the core builds it. The plate pack is the car's own (its published locking value; a preload only
 * where a demonstration asks for one, as an example); the helical one is a generic one at the estimated bias ratio.
 */
export function deviceDef(device: DiffDevice, factory: DifferentialDef, preloadNm?: NewtonMetres): DifferentialDef {
  switch (device) {
    case 'open':
      return { kind: 'open' };
    case 'locked':
      return { kind: 'locked' };
    case 'helical':
      return { kind: 'helical', tbr: HELICAL_TBR_ESTIMATE, ...(preloadNm ? { preloadNm } : {}) };
    case 'plate':
      if (factory.kind !== 'plate') throw new Error(`diff rig: the car's own differential is ${factory.kind}, not a plate pack`);
      return preloadNm === undefined ? factory : { ...factory, preloadNm };
  }
}
