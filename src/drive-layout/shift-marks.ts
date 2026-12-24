// Where a recorded run (k2-record.ts) left each gear: the mark its rev counter shows beside the scene of two cars (stage
// W10). Read off the record itself, so the needle meets it. No DOM, no text.

import type { CrankRpm } from '../shared/units.ts';
import { carChannel, K2_STRIDE, type K2Record } from './k2-record.ts';

/** A swap takes less than this, s. The record names the old gear until the new one holds, with the engine already down. @source drivetrains/numerics */
const SWAP_S = 0.8;

/** The engine speed at which the run went up out of each gear, rpm, by gear from the first; NaN for one it stayed in. */
export function upshiftRpm(r: K2Record): CrankRpm[] {
  const marks = r.gears.map(() => Number.NaN);
  const at = (i: number, channel: 'gear' | 'rpm'): number => r.data[i * K2_STRIDE + carChannel(channel)]!;
  let held = -1;
  for (let i = 0; i < r.samples; i++) {
    const gear = at(i, 'gear');
    if (gear < 0) continue;
    if (gear > held && held >= 0) {
      let top = 0;
      for (let k = i - 1; k >= 0 && (i - k) * r.sampleS <= SWAP_S; k--) top = Math.max(top, at(k, 'rpm'));
      marks[held] = top;
    }
    held = gear;
  }
  return marks as CrankRpm[];
}
