// What a section shows one at a time, as the shell walks it (the plan of one layout, 'How a section declares its
// items'): its items in the order '‹ Previous / Next ›' and ← → go, each item's real examples (the variant
// chips), the count on 'All …: N' and the cards of the table T opens. A section declares this once, in the registry;
// the shell draws the navigation from it and the section draws none. Pure, so the tests walk every catalogue in Node.

import { parseRoute, type Route, type QueryKey } from './routes.ts';

/** A real example of an item: an engine of the layout, a gearbox of the type, a car with the suspension. */
export interface CatalogueVariant {
  /** What locate() gives as `variant` on the variant's page. The item's own example has the item's id. */
  readonly id: string;
  /** `#/…`, through formatRoute. */
  readonly href: string;
  title(): string;
}

/** A thing a section shows one at a time: an engine layout, a gearbox type, a suspension type, a car. */
export interface CatalogueItem {
  readonly id: string;
  /** `#/…`, through formatRoute. */
  readonly href: string;
  title(): string;
  /**
   * The item in a word or two, on the neighbours' buttons: 'I5', 'Double wishbone' (at most SHORT_NAME letters, and no two
   * items of a section alike). Without one the button says 'Next'.
   */
  short?(): string;
  /** Group heading in the table: 'Inline', 'V'. */
  group?(): string;
  /** Real examples of the item, its own example first; empty when the item has none. */
  readonly variants: readonly CatalogueVariant[];
}

/**
 * The section's words, through t(). Ukrainian gives 'previous' and 'next' the item's gender (a gearbox's differ from
 * a car's), so the section gives each phrase whole rather than the shell putting it together.
 */
export interface CatalogueWords {
  /** 'All transmissions'. */
  all(): string;
  /** 'Previous', on the ItemNav's button. */
  prev(): string;
  /** 'Next'. */
  next(): string;
  /** 'Previous gearbox': the button's name for a screen reader, before the neighbour's name. */
  prevItem(): string;
  /** 'Next gearbox'. */
  nextItem(): string;
  /** 'Previous or next gearbox': what ← → do, in the help. */
  either(): string;
  /** 'another gearbox', lower case: what ← → do, in the short line of hints over the stage. */
  other(): string;
  /** 'About the gearbox': the right panel's tab and its button on a phone. */
  about(): string;
  /** What the variants' chips are, before them: 'Cars with this gearbox'. 'Real examples' by default. */
  variants?(): string;
}

/** The longest short name of an item, in letters: two of them stand on either side of 'All …: N' between two panels. */
export const SHORT_NAME = 16;

/** A link in a table card: a variant, or a page of another section the item leads to. */
export interface CatalogueCardLink {
  /** The variant's id, for marking the one shown; left out for a link that is no variant. */
  readonly id?: string;
  /** Null for a line that leads nowhere yet. */
  readonly href: string | null;
  readonly title: string;
  /** A short second line: the variant's car and years, its numbers. */
  readonly sub?: string;
}

/** One card of the table 'All …': one look for every section (CatalogueTable). */
export interface CatalogueCardData {
  /** The item's id, for marking the one shown. */
  readonly id: string;
  /** Where the card's head leads; null for a card whose item has no page of its own yet: drawn quieter, it sends to its links. */
  readonly href: string | null;
  readonly title: string;
  readonly sub?: string;
  /** Group heading the card stands under, in the order the cards come. */
  readonly group?: string;
  /** A small sketch of the item, markup (an `<svg>`), drawn from its own data. */
  readonly glyph?: string;
  /** Up to three short numbers. */
  readonly numbers?: readonly { label: string; value: string }[];
  readonly links?: readonly CatalogueCardLink[];
}

/** What the table 'All …' shows: a line under its head, the designer's banner, the cards and a note under them. */
export interface CatalogueTableData {
  readonly intro: string;
  /** Links under the intro: a page of the section beside its catalogue (the oil on track). */
  readonly more?: readonly { href: string; title: string }[];
  readonly banner?: { href: string; title: string; text: string };
  readonly cards: readonly CatalogueCardData[];
  readonly note?: string;
}

export interface SectionCatalogue {
  readonly words: CatalogueWords;
  /** In the order prev/next walks, wrapping around. */
  items(): readonly CatalogueItem[];
  /** Which item and variant a route shows; null on pages outside the catalogue walk (a designer, a tool). */
  locate(route: Route): { item: string; variant?: string } | null;
  /** What the 'All …: N' button counts: every real record, variants included. */
  count(): number;
  /**
   * The level of types, over ItemNav's buttons: 'Type 4 of 25 · 137 engines in all'. `n` is the item's place in the walk
   * and `of` the number of items; the section adds what 'All …: N' counts, where that is more than its types.
   */
  types(place: { n: number; of: number }): string;
  /** The table's cards, made when the table opens: a card may compute its sketch. */
  table(): Promise<CatalogueTableData>;
  /** Where '✎ Change in the designer' leads from this route; null hides it. */
  designerHref?: (route: Route) => string | null;
  /** Query keys a step to a neighbour or to a variant keeps: the car's mode stays when ← goes to the next car. */
  readonly keep?: readonly QueryKey[];
  /**
   * Whether a step from `route` stops at `item`; one that does not is passed over. The cars' walk passes over a car
   * without the mode kept (the four-wheel-drive WRX STI has no drive), so the step stays in the mode. All by default.
   */
  walks?(item: string, route: Route): boolean;
  /**
   * Whether the words of an address open something of the section though neither an item nor a variant stands there: a
   * layout that leads to the comparison, a suspension under the name of a car it does not list (lacksPage).
   */
  has?(route: Route): boolean;
  /** The tool pages whose addresses name an item as the catalogue's do: the oil page its engine. */
  readonly tools?: readonly string[];
}

/** A section's pages about one of its items, by its id: the cars' are their overviews. */
const ITEM_PAGES: readonly string[] = ['catalogue', 'overview'];

/**
 * Whether an address names an item its section has not (a mistyped id, an old link): the shell answers it with the card
 * 'no such page' (not-found.ts) rather than let the section show its first page under it. The section's own address, its
 * designer's and most tools' are not of the catalogue, and those pages say themselves what they opened.
 */
export function lacksPage(catalogue: SectionCatalogue, route: Route): boolean {
  if (!route.path.length || ![...ITEM_PAGES, ...(catalogue.tools ?? [])].includes(route.page)) return false;
  const words = route.path.join('/');
  const stands = ({ href }: { href: string }): boolean => parseRoute(href).path.join('/') === words;
  return !catalogue.items().some((item) => stands(item) || item.variants.some(stands)) && !catalogue.has?.(route);
}

/** The name of an item's own page by the address, as the page writes it; null for its real examples, whose text names them. */
export function pageName(catalogue: SectionCatalogue, route: Route): string | null {
  const at = catalogue.locate(route);
  if (!at || (at.variant ?? at.item) !== at.item) return null;
  return catalogue.items().find((item) => item.id === at.item)?.title() ?? null;
}

/**
 * What kind each page is: a catalogue page has the whole ItemNav, a designer and a tool page have 'All …' only (a tool
 * page walks its own list, the oil page its engines).
 */
export type PageKind = 'catalogue' | 'designer' | 'tool';

/** The item a route shows and its neighbours round the catalogue; null on a page outside the walk. */
export function neighbours(catalogue: SectionCatalogue, route: Route): { item: CatalogueItem; prev: CatalogueItem; next: CatalogueItem; variant?: string } | null {
  const at = catalogue.locate(route);
  if (!at) return null;
  const items = catalogue.items();
  const i = items.findIndex((item) => item.id === at.item);
  if (i < 0) return null;
  const n = items.length;
  // The nearest item each way that the walk stops at; with none, the plain neighbour.
  const step = (dir: 1 | -1): CatalogueItem => {
    for (let k = 1; k < n; k++) {
      const item = items[(i + dir * k + n * k) % n]!;
      if (!catalogue.walks || catalogue.walks(item.id, route)) return item;
    }
    return items[(i + dir + n) % n]!;
  };
  return { item: items[i]!, prev: step(-1), next: step(1), variant: at.variant };
}

/** Writes `query` onto a hash's own query: the keys a step keeps. */
function withQuery(href: string, query: Record<string, string>): string {
  if (!Object.keys(query).length) return href;
  const at = href.indexOf('?');
  const params = new URLSearchParams(at < 0 ? '' : href.slice(at + 1));
  for (const [key, value] of Object.entries(query)) if (!params.has(key)) params.set(key, value);
  return `${at < 0 ? href : href.slice(0, at)}?${params.toString().replace(/%2C/gi, ',')}`;
}

/** The address of a neighbour or of a variant, with the query keys the catalogue keeps from the route (the car's mode). */
export function neighbourHref(catalogue: SectionCatalogue, route: Route, item: Pick<CatalogueItem, 'href'>): string {
  const kept: Record<string, string> = {};
  for (const key of catalogue.keep ?? []) {
    const value = route.query[key];
    if (value !== undefined) kept[key] = value;
  }
  return withQuery(item.href, kept);
}
