// The primaries of an exhaust, a length for each cylinder: from the tables a design carries, or from its one length and
// the spread of it. The spec and the panel that sets each pipe by hand both read them here, so the panel starts from the
// pipes the engine has.

import { exhaustGroups, type Design } from './design.ts';

/** How unequal primaries lie along the engine: shares of the spread, repeated. */
const PATTERN = [0.5, -0.5, 0.15, -0.2, 0.35, -0.35, 0.05, -0.05];

/** Length of each cylinder's primary, m. */
export function primaryLengths(d: Design): number[] {
  if (d.headerLengths) return d.headerLengths.map((mm) => mm / 1000);
  const nominal = d.headerLength / 1000;
  return Array.from({ length: d.cylinders }, (_, i) => nominal * (1 + Math.max(0, d.headerSpread) * PATTERN[i % PATTERN.length]! * 1.4));
}

/** The collector each cylinder's primary runs to, from 0. */
export function collectorsOf(d: Design): number[] {
  if (d.collectorOf) return d.collectorOf;
  const groups = exhaustGroups(d);
  return Array.from({ length: d.cylinders }, (_, i) => groups.findIndex((g) => g.includes(i + 1)));
}

/** The tables of a design whose pipes are about to be set one by one: the pipes it has, to the millimetre. */
export const pipeTables = (d: Design): { headerLengths: number[]; collectorOf: number[] } => ({
  headerLengths: primaryLengths(d).map((m) => Math.round(m * 1000)),
  collectorOf: collectorsOf(d),
});
