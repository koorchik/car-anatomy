// How near a cycle came to knock: the integral of Livengood and Wu over the fresh charge the flame has not reached yet,
// with the ignition delay of Douaud and Eyzat for petrol. At 1 the end gas goes off by itself. The cycle does not change for
// it: it burns on as if nothing had happened. Sources and the check against a measured engine: docs/in-cylinder-model.md.

import type { CrankDegrees, KelvinAbsolute, Milliseconds, Pascals } from '../shared/units.ts';
import type { Cylinder, Operating } from './cylinder.ts';
import { runCycle, type CycleRecord } from './cycle.ts';
import { findMbt } from './mbt.ts';

const PA_PER_ATM = 101325;
/** With less than this of the charge left there is too little to knock with [estimate: it brings the measured engine within 3 to 6°]. */
export const LAST_BURNT = 0.95;

/** Time a mixture of this octane number stands a steady pressure and temperature (Douaud and Eyzat, 1978). */
export const petrolDelay = (octane: number, p: Pascals, t: KelvinAbsolute): Milliseconds =>
  (17.68 * (octane / 100) ** 3.402 * (p / PA_PER_ATM) ** -1.7 * Math.exp(3800 / t)) as Milliseconds;

/** Share of its delay the end gas has spent by the time all but a twentieth has burnt. Above 1 the cycle knocks. */
export function knockIntegral(r: CycleRecord, octane: number): number {
  const ms = (r.step / (6 * r.operating.speed)) * 1000;
  let spent = 0;
  const { intake, exhaust } = r.cylinder;
  // While the cylinder is shut: before that the record still holds the burnt share of the last cycle.
  for (let k = Math.ceil((intake.closes - 720) / r.step) + 1; k < exhaust.opens / r.step; k++) {
    const i = (k + r.samples) % r.samples;
    if (r.burnt[i]! >= LAST_BURNT) break;
    spent += ms / petrolDelay(octane, r.pressure[i]! as Pascals, r.freshTemperature[i]! as KelvinAbsolute);
  }
  return spent;
}

export interface KnockLimit {
  /** The best spark, and how much later the first one without knock comes: 0 where the best does not knock. */
  best: CycleRecord;
  retard: CrankDegrees;
  record: CycleRecord;
}

/** Where knock lets the spark stand, to a tenth of a degree; null when no spark up to 40° late is free of it. */
export function knockLimit(cylinder: Cylinder, operating: Operating, octane: number): KnockLimit | null {
  const { spark, record: best } = findMbt(cylinder, operating);
  const at = (late: number): { record: CycleRecord; spent: number } => {
    const record = runCycle(cylinder, { ...operating, spark: (spark + late) as CrankDegrees });
    return { record, spent: knockIntegral(record, octane) };
  };
  let [free, knocks] = [0, 0];
  let found = at(0);
  if (found.spent <= 1) return { best, retard: 0 as CrankDegrees, record: found.record };
  while (found.spent > 1) {
    if (free >= 40) return null;
    knocks = free;
    free += 4;
    found = at(free);
  }
  while (free - knocks > 0.1) {
    const middle = (free + knocks) / 2;
    const tried = at(middle);
    if (tried.spent > 1) knocks = middle;
    else [free, found] = [middle, tried];
  }
  return { best, retard: free as CrankDegrees, record: found.record };
}
