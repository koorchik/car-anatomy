// The primaries of an exhaust, a length for each cylinder: from the tables a design carries, or from its one length and
// the spread of it. The spec and the panel that sets each pipe by hand both read them here, so the panel starts from the
// pipes the engine has.

import { type Metres, Millimetres } from '../shared/units.ts';
import { exhaustGroups, type Design } from './design.ts';

/** How unequal primaries lie along the engine: shares of the spread, repeated. @source engines/primary-lengths */
const PATTERN = [0.5, -0.5, 0.15, -0.2, 0.35, -0.35, 0.05, -0.05];

/** What the spread does to the mean length: the pattern does not balance out over every number of cylinders. @source engines/primary-lengths */
const spreadMean = (d: Design): number =>
  1 + (Math.max(0, d.headerSpread) * 1.4 * Array.from({ length: d.cylinders }, (_, i) => PATTERN[i % PATTERN.length]!).reduce((a, b) => a + b, 0)) / d.cylinders;

/** Length of each cylinder's primary, m. @source engines/primary-lengths */
export function primaryLengths(d: Design): Metres[] {
  if (d.headerLengths) return d.headerLengths.map((mm) => mm / 1000) as Metres[];
  const nominal = d.headerLength / 1000;
  return Array.from({ length: d.cylinders }, (_, i) => nominal * (1 + Math.max(0, d.headerSpread) * PATTERN[i % PATTERN.length]! * 1.4)) as Metres[];
}

/** The collector each cylinder's primary runs to, from 0. */
export function collectorsOf(d: Design): number[] {
  if (d.collectorOf) return d.collectorOf;
  const groups = exhaustGroups(d);
  return Array.from({ length: d.cylinders }, (_, i) => groups.findIndex((g) => g.includes(i + 1)));
}

/** The tables of a design whose pipes are about to be set one by one: the pipes it has, to the millimetre. */
export const pipeTables = (d: Design): { headerLengths: Millimetres[]; collectorOf: number[] } => ({
  headerLengths: primaryLengths(d).map((m) => Math.round(m * 1000)) as Millimetres[],
  collectorOf: collectorsOf(d),
});

/** Back from a length for each pipe to one length and its spread. While the pipes are set one by one the design's length is
 *  their mean (constraints.ts), so the one length is what gives that mean: there and back leaves the pipes it found. */
export const onePipeLength = (d: Design): Pick<Design, 'headerLengths' | 'collectorOf' | 'pans' | 'headerLength'> => ({
  headerLengths: null,
  collectorOf: null,
  pans: null,
  headerLength: Millimetres(d.headerLengths ? Math.round(d.headerLength / spreadMean(d)) : d.headerLength),
});
