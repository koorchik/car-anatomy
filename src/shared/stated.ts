// What a page says about where the figures of a record come from. The lists themselves are written by the program from
// the register of sources (src/data/stated/, docs/sources.md); here is their shape and how a record finds its own.

/** A document that stands nowhere open: a book, a manual, a page that is gone. */
export interface Citation {
  title: string;
  publisher?: string;
  year?: number;
  /** «8–9», «142». */
  pages?: string;
}
/** An address to lead the reader to, or what to ask a library for. */
export type Source = string | Citation;

export interface Stated {
  /** The makers', the authorities', the measured and the scientific ones, the strongest first. */
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias. */
  secondary: readonly Source[];
  /** Fields whose figures no document gives: estimates, and what could not be verified. */
  unverified: readonly string[];
  /** Where a page leads from the figure itself, by its path: «measured[0]». */
  beside?: Readonly<Record<string, Source>>;
}

const NOTHING: Stated = { sources: [], secondary: [], unverified: [] };

/** A record's own lists. A record the program has not seen yet has none; «write» gives them (docs/sources.md). */
export const statedOf = (all: Readonly<Partial<Record<string, Stated>>>, id: string): Stated => all[id] ?? NOTHING;

/** The sources in one row, for a page that does not tell the two kinds apart. */
export const allSources = ({ sources, secondary }: Pick<Stated, 'sources' | 'secondary'>): readonly Source[] => [...sources, ...secondary];

/** One row for a page that stands on several records: each source once, in the order of the records. */
export const sourcesOf = (...records: readonly Stated[]): readonly Source[] =>
  [...new Map(records.flatMap(allSources).map((source) => [JSON.stringify(source), source])).values()];
