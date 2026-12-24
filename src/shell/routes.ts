// Every address of the site in one table: which section and page an address opens, and the address of a route.
// A pure module without the DOM, so it is tested in Node. The table follows the address scheme of the whole-car plan
// (docs/superpowers/plans/2026-11-12-whole-car.md).

import { tyrePage } from '../data/tyres.ts';
import { LAYOUT_PAGE_OF_CAR } from '../vehicle/car-systems.ts';
import type { QueryKey, QueryText, QueryTo } from './query.ts';

export { QUERY_KEYS, sectionQuery, type QueryKey, type QueryKeyRow, type QueryOf, type QueryPatch, type QueryText, type QueryTo } from './query.ts';

export const SECTION_IDS = ['car', 'engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface Route {
  /** 'home' is the site's own front page (src/home/), outside every section; 'not-found' an address nobody knows. */
  section: SectionId | 'home' | 'not-found';
  /** The page of the section: 'catalogue', 'designer', 'sump', 'cylinder', 'stop', 'compare', 'pair', 'overview' or 'how'; 'home' on the home page; empty for an address nobody knows. */
  page: string;
  /** What follows the page's own words, split at the slashes: an engine and its variant, a design's code. */
  path: string[];
  /** The keys after `?` inside the hash, a stranger's too. The language stays in the real query before `#` and is not here. */
  query: QueryText | Readonly<Record<string, string>>;
}

declare const PARSED: unique symbol;

/** A route read from an address. Only parseRoute() makes one, so its keys are whatever that address says, a link's included. */
export interface ParsedRoute extends Route {
  query: QueryText;
  readonly [PARSED]: true;
}

/**
 * An address as a page writes it: the keys of its section and the values of the table (query.ts). A value of null drops
 * that key, the context keys included.
 */
export type RouteTarget<S extends SectionId = SectionId> = S extends SectionId ? { section: S; page: string; path: string[]; query?: QueryTo<S> } : never;

/** Where the router can go: an address a page writes, or one it has read from a link. */
export type Destination = RouteTarget | ParsedRoute;

interface Pattern {
  section: SectionId;
  page: string;
  /** The words the address starts with. */
  prefix: readonly string[];
  /** Only the prefix itself: with more words after it the address is another page's. */
  bare?: true;
}

/** In the order of the plan's table, where the first match wins: a section's designer comes before its catalogue. */
export const PATTERNS: readonly Pattern[] = [
  { section: 'engines', page: 'catalogue', prefix: ['engines'] },
  { section: 'engines', page: 'designer', prefix: ['designer'] },
  { section: 'engines', page: 'sump', prefix: ['sump'] },
  { section: 'engines', page: 'cylinder', prefix: ['cylinder'] },
  { section: 'gearboxes', page: 'designer', prefix: ['gearboxes', 'designer'] },
  { section: 'gearboxes', page: 'catalogue', prefix: ['gearboxes'] },
  { section: 'drivetrains', page: 'designer', prefix: ['drivetrains', 'designer'] },
  { section: 'drivetrains', page: 'pair', prefix: ['drivetrains', 'pair'] },
  { section: 'drivetrains', page: 'compare', prefix: ['drivetrains'], bare: true },
  { section: 'drivetrains', page: 'catalogue', prefix: ['drivetrains'] },
  { section: 'suspensions', page: 'designer', prefix: ['suspensions', 'designer'] },
  { section: 'suspensions', page: 'catalogue', prefix: ['suspensions'] },
  { section: 'tyres', page: 'attack', prefix: ['tyres', 'attack'], bare: true },
  { section: 'tyres', page: 'compare', prefix: ['tyres'], bare: true },
  // A type, #/tyres/semi. A word that is no type with a page opens the comparison (type-page.ts).
  { section: 'tyres', page: 'catalogue', prefix: ['tyres'] },
  { section: 'brakes', page: 'stop', prefix: ['brakes', 'stop'] },
  { section: 'brakes', page: 'designer', prefix: ['brakes', 'designer'] },
  { section: 'brakes', page: 'catalogue', prefix: ['brakes'] },
  { section: 'car', page: 'designer', prefix: ['car', 'designer'] },
  // The beginner's route, a step a word: #/how/gears (src/ui/how/steps.ts).
  { section: 'car', page: 'how', prefix: ['how'] },
  { section: 'car', page: 'overview', prefix: ['car'] },
];

/** A page the empty address may open. */
export interface Home {
  readonly section: SectionId | 'home';
  readonly page: string;
}

/** The site's front page: what the empty address and `#/` open. */
export const HOME_PAGE: Home = { section: 'home', page: 'home' };
const ENGINES_HOME: Home = { section: 'engines', page: 'catalogue' };
const CAR_HOME: Home = { section: 'car', page: 'overview' };

/**
 * What the empty address opens on a page whose real query is `search`: the home page. Two older aliases stay for the
 * links that carry them: `?home=car` in the real query, before `#`, opens the overview of a car there (stage C7 of the
 * whole-car plan showed the overview at the root so), and `?home=engines` the engine catalogue, the root before it.
 * The query stays on every link of the site, as the language's does, so the whole visit keeps the root it asked for.
 */
export function homeFor(search: string): Home {
  const asked = new URLSearchParams(search).get('home');
  if (asked === 'car') return CAR_HOME;
  if (asked === 'engines') return ENGINES_HOME;
  return HOME_PAGE;
}

/** What the empty address opens on this page. Without a browser (tests, scripts) it is the home page. */
export const HOME: Home = homeFor(globalThis.location?.search ?? '');

/** Words a section's own addresses use, so no id in its paths may be one of them. */
export const RESERVED: Readonly<Record<SectionId, readonly string[]>> = {
  // #/sump/design/<code> and #/cylinder/design/<code> are a design, #/sump/<engine> an engine.
  engines: ['design'],
  gearboxes: ['designer'],
  // The words of the designer and of the pair of cars, which no layout may take.
  drivetrains: ['designer', 'pair'],
  suspensions: ['designer'],
  // The timed laps, #/tyres/attack; no type of tyre may take the word.
  tyres: ['attack'],
  // The words of the designer and of the stopping distance, which no type of brake may take.
  brakes: ['designer', 'stop'],
  car: ['designer'],
};

/** The visitor's context: it rides along every address the router writes, unless a call drops it. */
export const CONTEXT_KEYS = ['car', 'ret'] as const satisfies readonly QueryKey[];

const decodeWord = (word: string): string => {
  try {
    return decodeURIComponent(word);
  } catch {
    return word;
  }
};

/** The first value of each key wins, as URLSearchParams.get() gives it. */
function parseQuery(text: string): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(text)) {
    if (key !== '__proto__' && !Object.hasOwn(query, key)) query[key] = value;
  }
  return query;
}

/** The cars that page had, the one it opened on first. */
const AWD_PAGE_CARS = ['subaru-wrx-sti-va', 'toyota-gr-yaris', 'toyota-land-cruiser-100'] as const;

/**
 * The gearboxes' page of the four-wheel drives moved to the drivetrains (stage V7a): `#/gearboxes/awd[/<car>]` opens the
 * page of that car's layout, the WRX STI's, which it showed first, without a car or with one it never had. Its
 * demonstration on ice became the scene of that name; the mode it had, the table's, is gone. The visitor's way back stays.
 */
function movedAwd(path: readonly string[], { m: _mode, demo, ...query }: Record<string, string>): Route {
  const car = AWD_PAGE_CARS.find((id) => id === path[1]) ?? AWD_PAGE_CARS[0]!;
  const page = LAYOUT_PAGE_OF_CAR[car]!;
  return { section: 'drivetrains', page: 'catalogue', path: [page], query: demo === 'ice' ? { s: 'ice', ...query } : query };
}

/**
 * The suspensions' scene «Tyre» moved to the tyres (stage T3b): `#/suspensions/<page>?s=tyre[&t=<type>]` opens the page of
 * that type with its patch, the road tyre's without one or with one that has no page. The page's own keys are gone with
 * the scene, and the visitor's way back stays.
 */
function movedTyre({ t: types = '', car, ret }: Record<string, string>): Route {
  const type = types.split(',').find((id) => tyrePage(id)) ?? 'street';
  return { section: 'tyres', page: 'catalogue', path: [type], query: { s: 'patch', ...(car === undefined ? {} : { car }), ...(ret === undefined ? {} : { ret }) } };
}

/** Where an address of a page that has moved leads now; null for one that has not. */
function movedRoute(words: readonly string[], query: Record<string, string>): Route | null {
  if (words[0] === 'gearboxes' && words[1] === 'awd') return movedAwd(words.slice(1), query);
  if (words[0] === 'suspensions' && words[1] !== 'designer' && query.s === 'tyre') return movedTyre(query);
  return null;
}

/** The present address of a page that has moved, for the address bar; null when `hash` is not of one. */
export function movedHash(hash: string): string | null {
  const { words, query } = splitHash(hash);
  const route = movedRoute(words, query);
  return route && formatRoute(route);
}

/** The words of an address and its query. */
function splitHash(hash: string): { words: string[]; query: Record<string, string> } {
  const text = hash.startsWith('#') ? hash.slice(1) : hash;
  const at = text.indexOf('?');
  const words = (at < 0 ? text : text.slice(0, at))
    .split('/')
    .filter((word) => word !== '')
    .map(decodeWord);
  return { words, query: parseQuery(at < 0 ? '' : text.slice(at + 1)) };
}

/**
 * Reads `location.hash`, with or without its `#`. An address nobody knows gives section 'not-found'. `home` is what the
 * empty address opens; tests pass the other one.
 */
export function parseRoute(hash: string, home: Home = HOME): ParsedRoute {
  return readRoute(hash, home) as ParsedRoute;
}

function readRoute(hash: string, home: Home): Route {
  const { words, query } = splitHash(hash);
  if (!words.length) return { section: home.section, page: home.page, path: [], query };
  const moved = movedRoute(words, query);
  if (moved) return moved;
  for (const pattern of PATTERNS) {
    if (pattern.bare && words.length > pattern.prefix.length) continue;
    if (pattern.prefix.every((word, i) => words[i] === word)) return { section: pattern.section, page: pattern.page, path: words.slice(pattern.prefix.length), query };
  }
  return { section: 'not-found', page: '', path: words, query };
}

/** The hash of a route, `#/…`. Keys keep their order; parseRoute(formatRoute(r)) gives r back. */
export function formatRoute(route: Route): string {
  const pattern = PATTERNS.find((p) => p.section === route.section && p.page === route.page);
  const words = [...(pattern?.prefix ?? []), ...route.path].map(encodeURIComponent);
  // A list such as l=oil,coolant keeps its commas readable; parseRoute reads them either way.
  const query = new URLSearchParams(Object.entries(route.query)).toString().replace(/%2C/gi, ',');
  return `#/${words.join('/')}${query ? `?${query}` : ''}`;
}

/** The hash of an address a page leads to, without the visitor's context (router.href() adds it). */
export const addressOf = (target: Destination): string =>
  formatRoute({ section: target.section, page: target.page, path: target.path, query: Object.fromEntries(Object.entries(target.query ?? {}).filter((entry): entry is [string, string] => entry[1] != null)) });
