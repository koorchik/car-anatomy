// The keys of the addresses' queries: one table, and the types read off it. A key outside the table, a key another
// section has and a value that is not on its list do not compile where a page writes its address; what comes in from an
// old or a foreign link is text, and sectionQuery() lets through what the table knows.
//
// Apart from routes.ts, which gives it all on, because only the sections read the table at run time, never the loader.

import { oneOf } from '../shared/parse.ts';
import { HOW_STEP_IDS, howReturn } from './how-steps.ts';
import type { SectionId } from './routes.ts';

export interface QueryKeyRow {
  key: string;
  /** Sections whose addresses carry it. */
  sections: readonly SectionId[];
  meaning: string;
  /** The values it takes, where they are a fixed set. */
  values?: Partial<Record<SectionId, readonly string[]>>;
}

/** The values of ret= that lead back to a step of «How a car works». */
const HOW_RETURNS = /* @__PURE__ */ HOW_STEP_IDS.map(howReturn);
const RETURNS = ['car', ...HOW_RETURNS] as const;

const ROWS = [
  { key: 'm', sections: ['engines', 'gearboxes', 'car'], meaning: 'mode of the page', values: { engines: ['dyno', 'overview'], gearboxes: ['table', 'drive'], car: ['lift', 'lap', 'drive'] } },
  {
    key: 's',
    sections: ['suspensions', 'drivetrains', 'tyres', 'brakes'],
    meaning: 'scene of the page',
    values: {
      suspensions: ['bump', 'road', 'shaker', 'travel', 'roll', 'pitch', 'lap', 'handling', 'steering', 'springs', 'active', 'axle'],
      drivetrains: ['flow', 'launch', 'corner', 'ice', 'steer', 'air', 'split', 'tight-turn', 'low', 'timeline', 'vector'],
      tyres: ['patch', 'rubber', 'water'],
      brakes: ['balance', 'press', 'servo', 'heat', 'abs', 'mu-split', 'regen', 'esp', 'stop'],
    },
  },
  { key: 'axle', sections: ['suspensions'], meaning: "axle a page shows of a car whose both axles are of the page's layout", values: { suspensions: ['front', 'rear'] } },
  { key: 'demo', sections: ['engines', 'gearboxes', 'drivetrains', 'tyres', 'brakes'], meaning: 'demonstration of the page' },
  { key: 'ls', sections: ['engines', 'suspensions', 'tyres', 'car', 'brakes'], meaning: 'metres from the start of the canonical circuit: the moment shared by links between pages' },
  { key: 'lt', sections: ['engines'], meaning: "seconds into the oil page's own lap, only within that page" },
  { key: 'k', sections: ['engines'], meaning: 'sump of the oil page' },
  { key: 't', sections: ['engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'car', 'brakes'], meaning: 'tyres: one type, or a comma-separated list where cars on several stand side by side' },
  { key: 'o', sections: ['engines'], meaning: 'oil level of the oil page, litres from full' },
  { key: 'a', sections: ['engines'], meaning: 'oil accumulator of the oil page', values: { engines: ['0', '1'] } },
  { key: 'w', sections: ['engines'], meaning: "where the oil page's sump has its well", values: { engines: ['front', 'middle', 'rear'] } },
  { key: 'focus', sections: ['car'], meaning: 'system in focus on the overview' },
  { key: 'l', sections: ['engines'], meaning: 'systems layers and the arrows of the inertia forces (forces) shown, comma-separated' },
  { key: 'b', sections: ['brakes'], meaning: 'the brakes of the page as a design code; what the four lanes of the stopping distance share' },
  { key: 'c', sections: ['drivetrains', 'tyres', 'brakes'], meaning: 'car of the comparison of drives or of tyres, or the cars in the lanes of the stopping distance' },
  { key: 'g', sections: ['drivetrains', 'tyres', 'brakes'], meaning: 'road under the comparison of drives, under the tyres, or under the brakes', values: { drivetrains: ['dry', 'wet', 'snow', 'ice'], tyres: ['dry', 'wet', 'snow', 'ice'], brakes: ['dry', 'wet', 'snow', 'ice', 'gravel'] } },
  { key: 'road', sections: ['car'], meaning: 'road of the drive: the lap, where it is not the straight', values: { car: ['lap'] } },
  { key: 'v', sections: ['gearboxes'], meaning: "the differential page's stand of the propshaft", values: { gearboxes: ['cardan'] } },
  { key: 'x', sections: ['tyres'], meaning: 'what differs between the five cars of the comparison of tyres', values: { tyres: ['type', 'width', 'pressure', 'tread'] } },
  { key: 'y', sections: ['tyres', 'car'], meaning: "a tyre page's settings (temperatures, speed, water, widths, profile, pressures, tread, what presses the one wheel of a type's page, laps, pace and the lap shown) as one code; on a car's drive whether its tyres warm, the weather and their cold pressures" },
  { key: 'car', sections: ['engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'], meaning: 'the car the visitor came from: context and the way back' },
  {
    key: 'ret',
    sections: ['engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes', 'car'],
    meaning: "came from the car designer (car), or from a step of «How a car works» (how-<step>), which the car's own pages carry too",
    values: { engines: RETURNS, gearboxes: RETURNS, drivetrains: RETURNS, suspensions: RETURNS, tyres: RETURNS, brakes: RETURNS, car: HOW_RETURNS },
  },
] as const satisfies readonly QueryKeyRow[];

/** One table for the keys of every section, so that one key never means two things. */
export const QUERY_KEYS: readonly QueryKeyRow[] = ROWS;

type Row = (typeof ROWS)[number];
/** A key some section's addresses carry. */
export type QueryKey = Row['key'];

/** What the query of an address says: text, not yet checked against the lists. */
export type QueryText = { readonly [K in QueryKey]?: string };
/** A query put together from the one of the address: known keys, whose values may still be a link's text. Null drops a key. */
export type QueryPatch = { readonly [K in QueryKey]?: string | null };

type RowOf<S extends SectionId> = Row extends infer R ? (R extends Row ? (S extends R['sections'][number] ? R : never) : never) : never;
type ValueOf<R extends Row, S extends SectionId> = R extends { values: { readonly [K in S]: readonly (infer V)[] } } ? V : string;
/** The query of a section's addresses: its own keys, with the values of the table. */
export type QueryOf<S extends SectionId> = { readonly [R in RowOf<S> as R['key']]?: ValueOf<R, S> };
/** The keys of the visitor's context (CONTEXT_KEYS in routes.ts), which any address may be told to leave behind. */
type ContextKey = 'car' | 'ret';
/** The query of an address a page leads to: a value of null drops its key, those of the visitor's context included. */
export type QueryTo<S extends SectionId> = { readonly [K in keyof QueryOf<S> | ContextKey]?: (K extends keyof QueryOf<S> ? QueryOf<S>[K] : never) | null };

/** What a section can take of a query: a key of another section or of none, and a value off its key's list, are left out. */
export function sectionQuery<S extends SectionId>(section: S, query: QueryText): QueryOf<S> {
  const known = ROWS.flatMap((row: QueryKeyRow) => {
    const list = row.values?.[section];
    const raw = row.sections.includes(section) ? query[row.key as QueryKey] : undefined;
    return raw === undefined || (list && oneOf(list, raw) === null) ? [] : [[row.key, raw]];
  });
  return Object.fromEntries(known) as QueryOf<S>;
}
