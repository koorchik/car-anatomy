// The brakes of the cars the site knows them of, by the shared car id: one file per page of the brakes section, one
// import and one line here. Plain data.

import type { BrakeRecord } from '../brakes/record.ts';
import { BRAKES as BLENDED } from './brakes/blended.ts';
import { BRAKES as DRUM } from './brakes/drum.ts';
import { BRAKES as FIXED } from './brakes/fixed.ts';
import { BRAKES as FLOATING } from './brakes/floating.ts';
import type { BodyCarId } from './ids.ts';

export const BRAKE_RECORDS: readonly BrakeRecord[] = [FIXED, FLOATING, DRUM, BLENDED];

/** A car's brakes; undefined for a car whose brakes nobody has written down here. */
export const brakesOf = (car: BodyCarId): BrakeRecord | undefined => BRAKE_RECORDS.find((r) => r.car === car);
