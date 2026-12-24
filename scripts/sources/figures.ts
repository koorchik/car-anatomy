// The figures of a record and the one state each of them has (docs/sources.md): from a document, derived, an estimate,
// not verified, or open, which is none of these yet. The state is worked out from the facts of the register alone, so
// nobody writes it down: a figure somebody changes loses the document that no longer says the same.

import { agreement, foundFor } from './compare.ts';
import { domainOfRecord, kindOf } from './domains.ts';
import { factRecords, factsOf, isBasis, isFinding, type Basis, type Doc, type Fact, type Finding } from './register.ts';
import { writtenOf } from './records.ts';

export type State = 'source' | 'weak source' | keyof typeof STATES_OF_BASIS | 'open';
const STATES_OF_BASIS = { derived: 0, estimate: 0, unverified: 0 };
export const STATES: readonly State[] = ['source', 'weak source', 'derived', 'estimate', 'unverified', 'open'];

export interface Figure {
  path: string;
  value: unknown;
}

/** Names of fields that identify, describe or cite and state no figure of the thing itself. */
const WORDS = /^(?:id|name|title|car|page|link|url|note|verifyNote|sumpNote|article|sources|unverified|secondary|example|cars|numbering|coverColor)$/;

/** Whether the pattern of a domain («spec.rearLimiter», «measured[].url») covers a path. */
export const covers = (above: string, path: string): boolean => path === above || path.startsWith(`${above}.`) || path.startsWith(`${above}[`);
const bare = (path: string): string => path.replace(/\[\d+\]/g, '[]');

/** The figures under a value: numbers, words and switches; a list of numbers is one figure, a list of parts is not. */
export function figuresIn(value: unknown, notFigures: readonly string[] = [], noneCounts: readonly string[] = [], at = ''): Figure[] {
  if (value === undefined || typeof value === 'function' || notFigures.some((p) => covers(p, bare(at)))) return [];
  if (value === null) return noneCounts.includes(bare(at)) ? [{ path: at, value }] : [];
  if (typeof value !== 'object') return [{ path: at, value }];
  if (Array.isArray(value)) {
    if (value.length === 0) return [];
    if (!value.some((x) => typeof x === 'object' && x !== null && !Array.isArray(x))) return [{ path: at, value }];
    return value.flatMap((x, i) => figuresIn(x, notFigures, noneCounts, `${at}[${i}]`));
  }
  return Object.entries(value).flatMap(([key, v]) => (WORDS.test(key) ? [] : figuresIn(v, notFigures, noneCounts, at ? `${at}.${key}` : key)));
}

/** The figures of a record of src/data. A text has none that a program could find. */
export function figuresOf(record: string): Figure[] {
  const domain = domainOfRecord(record);
  const kind = domain?.records[kindOf(record)];
  if (!kind) return [];
  const written = writtenOf(record);
  const figures = figuresIn(written, kind.notFigures, kind.noneCounts);
  return kind.applies ? figures.filter((f) => kind.applies!(written, f.path)) : figures;
}

const facts = new Map<string, Fact[]>();
/** The facts of a record; none is no error, as for a record that is new. */
export function factsFor(record: string): Fact[] {
  if (facts.size === 0) for (const r of factRecords()) facts.set(r, factsOf(r));
  return facts.get(record) ?? [];
}

/** Our own word on every record of its kind. */
export const commonOf = (record: string): readonly Basis[] => domainOfRecord(record)?.records[kindOf(record)]?.common ?? [];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether what a document says is what the site has today. Where the two cannot be compared (a word of a language, a
 * drawing), the row vouches for the value it names in `was`, and for no other.
 */
export function supports(fact: Finding, i: number, field: string, today: unknown): boolean {
  const verdict = agreement(field, today, foundFor(fact, i), fact.unit);
  if (verdict !== 'unknown') return verdict === 'agrees';
  return fact.verdict !== 'corrects' && fact.was !== undefined && same(foundFor({ field: fact.field, found: fact.was }, i), today);
}

export interface Origin {
  state: State;
  /** Every row that says the same as the site, if the state is a document's. */
  findings: Finding[];
  basis?: Basis;
}

const longest = <T extends { path: string }>(rows: readonly T[]): T | undefined => [...rows].sort((a, b) => b.path.length - a.path.length)[0];

/** The state of one figure and the row it comes from: a document first, then our own word, then a weak source. */
export function originOf(record: string, { path, value }: Figure, trust: ReadonlyMap<string, Doc>): Origin {
  const found: Finding[] = [];
  const said: Array<{ path: string; basis: Basis }> = [];
  for (const fact of factsFor(record)) {
    if (isFinding(fact)) {
      const i = [fact.field].flat().indexOf(path);
      if (fact.checked && [fact.field].flat().some((field) => covers(field, path))) found.push(fact);
      else if (i >= 0 && !fact.absent && supports(fact, i, path, value)) found.push(fact);
    } else if (isBasis(fact)) {
      for (const field of [fact.field].flat()) if (covers(field, path)) said.push({ path: field, basis: fact });
    }
  }
  const strong = found.filter((f) => f.verdict !== 'weak' && trust.get(f.doc)?.trust !== 'weak');
  if (strong.length) return { state: strong.every((f) => f.verdict === 'derived') ? 'derived' : 'source', findings: strong };
  // What is said of the record itself goes before what is said of all of its kind.
  const general = longest(commonOf(record).flatMap((basis) => [basis.field].flat().filter((field) => covers(field, path)).map((field) => ({ path: field, basis }))));
  // That a figure of the kind usually rests on nothing is no word against the weak document this one was found in.
  const own = longest(said) ?? (general?.basis.basis === 'unverified' && found.length ? undefined : general);
  if (own) return { state: own.basis.basis, findings: [], basis: own.basis };
  return { state: found.length ? 'weak source' : 'open', findings: found };
}

/** The figures of a record, each with where it comes from. */
export const originsOf = (record: string, docs: ReadonlyMap<string, Doc>): Map<Figure, Origin> => new Map(figuresOf(record).map((f) => [f, originOf(record, f, docs)]));
