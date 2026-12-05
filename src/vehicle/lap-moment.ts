// The moment of the lap as addresses carry it (whole-car plan, cross links). Between pages it is the distance from the
// start, ls= in whole metres: every page has its own settings (tyres, sump, level of the model), and the same time falls
// on another place of the track, while the same distance is the same corner as long as the circuit is the same. Within
// the oil page lt= is the time into its own lap, and an old link with it opens there. No DOM, no text.

import { timeAtDistance, type LapTrace } from './lap.ts';

/** The distance from the start as ls= carries it, m: whole metres, so a link lands within half a metre. */
export const lapDistanceParam = (s: number): string => String(Math.round(s));

const finite = (text: string | undefined): number | null => {
  if (text === undefined || text.trim() === '') return null;
  const x = Number(text);
  return Number.isFinite(x) ? x : null;
};

/** The distance from the start an address carries (ls=), m, or null without a number there. */
export const lapDistanceOf = (query: Readonly<Record<string, string | undefined>>): number | null => finite(query.ls);

/**
 * The time on this trace a page opens at from its address: ls= (metres from the start, from another page) first, lt=
 * (seconds into this page's own lap) after, wrapped into the lap; null without either.
 */
export function lapMomentTime(trace: LapTrace, query: Readonly<Record<string, string | undefined>>): number | null {
  const s = lapDistanceOf(query);
  if (s !== null) return timeAtDistance(trace, s);
  const t = finite(query.lt);
  if (t === null) return null;
  const T = trace.lapTime;
  return ((t % T) + T) % T;
}
