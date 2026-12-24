// What a page sends the lap-trace load (lap-trace-load.ts) at a moment of a lap: the engine speed and the throttle of
// the trace, and how fast the speed changes there. Shared by the oil page, the tests and scripts/render-audio.ts, so
// all of them drive the engine the same way. Allocates nothing.

import type { CrankRpm, RpmPerS, Seconds } from '../shared/units.ts';
import { newLapSample, sampleLap, type LapTrace } from './lap.ts';

export interface LapFollow {
  rpm: CrankRpm;
  /** rpm/s, over the next AHEAD_S; zero across a shift, whose jump the load takes as a jump. */
  rate: RpmPerS;
  throttle: number;
}

/** How far ahead the rate is read, s: about two of the page's updates. @source vehicle/lap-trace */
const AHEAD_S = 0.1;

const now = newLapSample();
const ahead = newLapSample();

export const newLapFollow = (): LapFollow => ({ rpm: 0 as CrankRpm, rate: 0 as RpmPerS, throttle: 0 });

/** The trace at `time` (wrapped into the lap) as the load's command. */
export function lapFollowAt(trace: LapTrace, time: Seconds, out: LapFollow): LapFollow {
  sampleLap(trace, time, now);
  sampleLap(trace, (time + AHEAD_S) as Seconds, ahead);
  out.rpm = now.rpm;
  out.throttle = now.throttle;
  out.rate = (ahead.gear === now.gear ? (ahead.rpm - now.rpm) / AHEAD_S : 0) as RpmPerS;
  return out;
}
