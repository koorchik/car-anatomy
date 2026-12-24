// The moment of the lap as addresses carry it (whole-car plan, cross links). Between pages it is the distance from the
// start, ls= in whole metres: every page has its own settings (tyres, sump, level of the model), and the same time falls
// on another place of the track, while the same distance is the same corner as long as the circuit is the same. Within
// the oil page lt= is the time into its own lap, and an old link with it opens there. No DOM, no text.

import { finiteNumber } from '../shared/parse.ts';
import { Metres, Seconds } from '../shared/units.ts';
import { timeAtDistance, type LapTrace } from './lap.ts';

/** The distance from the start as ls= carries it: whole metres, so a link lands within half a metre. */
export const lapDistanceParam = (s: Metres): string => String(Math.round(s));

/** The keys of an address that name a moment of the lap. */
interface LapMomentQuery {
  readonly ls?: string;
  readonly lt?: string;
}

/** The distance from the start an address carries (ls=), or null without a number there. */
export function lapDistanceOf(query: Pick<LapMomentQuery, 'ls'>): Metres | null {
  const s = finiteNumber(query.ls);
  return s === null ? null : Metres(s);
}

/**
 * The time on this trace a page opens at from its address: ls= (metres from the start, from another page) first, lt=
 * (seconds into this page's own lap) after, wrapped into the lap; null without either.
 */
export function lapMomentTime(trace: LapTrace, query: LapMomentQuery): Seconds | null {
  const s = lapDistanceOf(query);
  if (s !== null) return timeAtDistance(trace, s);
  const t = finiteNumber(query.lt);
  if (t === null) return null;
  const T = trace.lapTime;
  return Seconds(((t % T) + T) % T);
}
