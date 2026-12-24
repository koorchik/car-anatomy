// The only code that writes the address. A page records its state with replace() (the same history entry, no
// hashchange) and goes elsewhere with push() (a new entry and the hashchange that opens it). Both keep the visitor's
// context, car= and ret=, unless the call drops it on purpose: a page rewriting its own address must not lose the way
// back to the car the visitor came from.

import { stepOfReturn } from './how-steps.ts';
import { CONTEXT_KEYS, formatRoute, movedHash, parseRoute, type Destination, type ParsedRoute, type QueryPatch, type QueryText, type QueryTo, type Route, type SectionId } from './routes.ts';
import { oneOf } from '../shared/parse.ts';

export type { RouteTarget } from './routes.ts';

/**
 * Changes to the current route: what is left out stays as it is, the whole query included. A query given stands in place
 * of the current one, and amend() is for changing a key or two of it. Without a section it may have any section's keys,
 * which suits the shell; a page names its section, here or to amend(), and the compiler checks its keys and values.
 */
export type RoutePatch = Destination | { section?: undefined; page?: string; path?: string[]; query?: QueryPatch };

/** What the router needs of the browser, so that tests can hand it a stand-in. */
export interface RouterWindow {
  location: { hash: string; readonly origin: string; readonly pathname: string; readonly search: string; replace(url: string): void };
  history: {
    replaceState(data: unknown, unused: string, url?: string | null): void;
    /** What an address needs of the history; the table over a page needs these too, and a stand-in may do without. */
    readonly state?: unknown;
    pushState?(data: unknown, unused: string, url?: string | null): void;
    back?(): void;
  };
}

/**
 * What a history entry says of the table 'All …' over its page. 'own': the entry was added for the table, over the
 * page's ('under'), so Back closes it. 'page': a link opened the page with its table, and one entry holds both, so Back
 * returns to where the link was.
 */
type Cover = 'own' | 'page' | 'under';

/** Where the visitor was in the table as they followed a card: Back brings the table back there. */
export interface TableView {
  query: string;
  top: number;
}

interface EntryState {
  table?: Cover;
  /** The same on the table's own entry and on the page's under it: which two belong together. */
  pair?: string;
  view?: TableView;
}

/** The query of a target over the current one: its own keys, then the context the target does not mention. */
function withContext(current: QueryText, query: QueryPatch): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (typeof value === 'string') out[key] = value;
  for (const key of CONTEXT_KEYS) {
    const value = current[key];
    if (!Object.hasOwn(query, key) && value !== undefined) out[key] = value;
  }
  return out;
}

/** A target without the visitor's context. */
function shared({ section, page, path, query = {} }: Destination): Route {
  return { section, page, path, query: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => entry[1] != null && oneOf(CONTEXT_KEYS, entry[0]) === null)) };
}

export class Router {
  /**
   * The section shown, which the shell sets as it enters it; null before. While the visitor has gone to another section
   * and its code is still loading, the page they left goes on working under an address no longer its own: replace()
   * leaves that address alone, whichever timer, demonstration or button of the old page asks.
   */
  owner: Route['section'] | null = null;
  private readonly win: () => RouterWindow;
  /** The address as last written or arrived at. */
  private last: string | null = null;
  /** The pair of the current entry when it is the table's own: what a page writes meanwhile belongs to the entry under it too. */
  private over: string | null = null;
  /** The way back to the page under the table has been asked of the browser and is not over yet. */
  private closing = false;

  constructor(win: () => RouterWindow) {
    this.win = win;
  }

  /** The route the address bar holds now. */
  get current(): ParsedRoute {
    return parseRoute(this.win().location.hash);
  }

  /**
   * Rewrites the address in place: no history entry and no hashchange. Not while the address already belongs to another
   * section than the one shown (owner).
   */
  replace(patch: RoutePatch): void {
    const now = this.current;
    if (this.owner !== null && now.section !== this.owner) return;
    this.write({
      section: patch.section ?? now.section,
      page: patch.page ?? now.page,
      path: patch.path ?? now.path,
      query: patch.query ? withContext(now.query, patch.query) : now.query,
    });
  }

  private write(route: Route): void {
    const hash = formatRoute(route);
    const win = this.win();
    // The entry keeps what it says of the table over it.
    if (win.location.hash !== hash) win.history.replaceState(win.history.state ?? null, '', hash);
    // As the browser holds it, which may write a letter its own way.
    this.last = win.location.hash;
  }

  /** replace() of these keys of the current query alone: the rest of it stays. A value of null drops its key. */
  amend<S extends SectionId>(section: S, change: QueryTo<S>): void {
    const now = this.current;
    if (now.section === section) this.replace({ query: { ...now.query, ...change } });
  }

  private get state(): EntryState {
    return (this.win().history.state as EntryState | null | undefined) ?? {};
  }

  /** Whether the current entry shows the table 'All …' over its page. */
  get covered(): boolean {
    const { table } = this.state;
    return table === 'own' || table === 'page';
  }

  /** Where the visitor left the table of the current entry. */
  get tableView(): TableView | undefined {
    return this.state.view;
  }

  /**
   * The table opens over the page: on an entry of its own, or on the page's where a link led to both at once ('page').
   * The address stays the page's. False while the last table is still closing, or when the visitor is already on the
   * way to another address.
   */
  cover(how: 'own' | 'page'): boolean {
    if (this.closing) return false;
    if (this.covered) return true;
    const { history, location } = this.win();
    const hash = location.hash;
    if (this.last !== null && hash !== this.last) return false;
    this.last = hash;
    if (how === 'own' && history.pushState) {
      const pair = Math.random().toString(36).slice(2);
      history.replaceState({ table: 'under', pair } satisfies EntryState, '', hash);
      history.pushState({ table: 'own', pair } satisfies EntryState, '', hash);
      this.over = pair;
    } else history.replaceState({ table: 'page' } satisfies EntryState, '', hash);
    return true;
  }

  /** The table closes by hand (Esc, 'Close'): the same way Back closes it, or in place where it shares the page's entry. */
  uncover(): void {
    const { history, location } = this.win();
    const { table } = this.state;
    if (table === 'own' && history.back) {
      this.closing = true;
      history.back();
    } else if (table === 'page') history.replaceState(null, '', location.hash);
  }

  /** Records where the visitor is in the table, as they follow a card of it. */
  leaveTable(view: TableView): void {
    if (this.covered) this.win().history.replaceState({ ...this.state, view }, '', this.win().location.hash);
  }

  /**
   * The browser has arrived at an entry (popstate, hashchange): whether at another address. Back from the table to its
   * page brings along what the page has written into its address under the table (a designer's code comes a moment late).
   * Only to its own page: a jump over several entries may end on the page under another table.
   */
  arrived(): boolean {
    const win = this.win();
    let moved = win.location.hash !== this.last;
    // The address of a page that has moved (routes.ts, movedAwd and movedTyre) gives way to the page's own: the bar, a
    // copied link and a bookmark then name what is on the screen.
    const own = movedHash(win.location.hash);
    if (own !== null) win.history.replaceState(win.history.state ?? null, '', own);
    const { table, pair } = this.state;
    const under = table === 'under' && this.over !== null && pair === this.over && this.last !== null;
    if (under && win.location.hash !== this.last) {
      win.history.replaceState(win.history.state, '', this.last);
      moved = win.location.hash !== this.last;
    }
    this.over = table === 'own' ? (pair ?? null) : null;
    this.closing = false;
    this.last = win.location.hash;
    return moved;
  }

  /**
   * replace() for a write that comes later than what caused it (a designer's code after the changes pause, a page's
   * settings): only while the address is still that page's. False when the visitor has gone elsewhere meanwhile, within
   * the section too.
   */
  replaceOwn(target: Destination): boolean {
    const now = this.current;
    if (now.section !== target.section || now.page !== target.page) return false;
    this.replace(target);
    return true;
  }

  /** Goes to a route: a new history entry, and the hashchange that opens it. */
  push(target: Destination): void {
    this.win().location.hash = this.href(target);
  }

  /**
   * Goes to a route in place of the current history entry: the hashchange opens it as push() would, but Back skips it.
   * For a page's mode that changes the page in place (a designer's 'Overview / On the dyno'), where an entry of its own
   * would hold the design as it was and Back would undo the visitor's changes.
   */
  swap(target: Destination): void {
    this.win().location.replace(this.href(target));
  }

  /** The hash of a target with the visitor's context kept, for links within the site. */
  href(target: Destination): string {
    return formatRoute({ section: target.section, page: target.page, path: target.path, query: withContext(this.current.query, target.query ?? {}) });
  }

  /**
   * A link of a page (`#/…` in its markup) as the router would write it: the visitor's context added where the link
   * does not say. The same text when there is no context to add, so that a link without it opens as it is written,
   * for a link to the car's own pages (the context is the way back there, and those pages do not carry it) and for
   * the home page, where a visit starts afresh. The way back to a step of «How a car works» (ret=how-<step>) goes on to
   * the car's pages as well, which are places to look closer like any other, and ends on the route itself. It ends in the
   * menu too (`from`): a visitor who picks a section there has chosen a way of their own. car= and ret=car go on.
   */
  link(hash: string, from: 'page' | 'menu' = 'page'): string {
    const query: { -readonly [K in keyof QueryText]: QueryText[K] } = { ...this.current.query };
    if (from === 'menu' && stepOfReturn(query.ret) !== null) delete query.ret;
    if (!CONTEXT_KEYS.some((key) => query[key] !== undefined)) return hash;
    const target = parseRoute(hash);
    if (target.section === 'home') return hash;
    if (target.section === 'car') {
      const ret = query.ret;
      if (target.page === 'how' || !ret || stepOfReturn(ret) === null || target.query.ret !== undefined) return hash;
      return formatRoute({ ...target, query: { ...target.query, ret } });
    }
    const href = formatRoute({ ...target, query: withContext(query, target.query) });
    return formatRoute(target) === href ? hash : href;
  }

  /** Follows a link of a page with the context link() gives it: a new history entry, as push() makes. */
  follow(hash: string, from: 'page' | 'menu' = 'page'): void {
    this.win().location.hash = this.link(hash, from);
  }

  /** A whole address to share. The visitor's context belongs to their visit, not to the page, and stays out. */
  shareUrl(target: Destination): string {
    const { origin, pathname, search } = this.win().location;
    return `${origin}${pathname}${search}${formatRoute(shared(target))}`;
  }

  /** shareUrl()'s address in the bar itself, to copy from there. */
  replaceShared(target: Destination): void {
    if (this.owner === null || this.current.section === this.owner) this.write(shared(target));
  }
}

/** The router of the page. */
export const router = new Router(() => window);
