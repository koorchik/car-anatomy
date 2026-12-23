// The foot on the brake pedal, for the runs and the live drive alike.

import type { N } from './units.ts';

/** The most a test's driver presses (FMVSS 135: 65–500 N). @source brakes/test-pedal */
export const PEDAL_MAX = 500 as N;
