// The only code that writes the address. A page records its state with replace() (the same history entry, no
// hashchange) and goes elsewhere with push() (a new entry and the hashchange that opens it). Both keep the visitor's
// context, car= and ret=, unless the call drops it on purpose: a page rewriting its own address must not lose the way
// back to the car the visitor came from.

import { stepOfReturn } from './how-steps.ts';
import { CONTEXT_KEYS, formatRoute, parseRoute, type Route } from './routes.ts';

/** Where to go. A query value of null drops that key, the context keys included. */
export interface RouteTarget {
  section: Route['section'];
  page: string;
  path: string[];
  query?: Record<string, string | null>;
}

/** Changes to the current route: what is left out stays as it is, the whole query included. */
export type RoutePatch = Partial<RouteTarget>;

/** What the router needs of the browser, so that tests can hand it a stand-in. */
export interface RouterWindow {
  location: { hash: string; readonly origin: string; readonly pathname: string; readonly search: string; replace(url: string): void };
  history: { replaceState(data: unknown, unused: string, url?: string | null): void };
}

/** The query of a target over the current one: its own keys, then the context the target does not mention. */
function withContext(current: Record<string, string>, query: Record<string, string | null>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (value !== null) out[key] = value;
  for (const key of CONTEXT_KEYS) {
    const value = current[key];
    if (!Object.hasOwn(query, key) && value !== undefined) out[key] = value;
  }
  return out;
}

export class Router {
  /**
   * The section shown, which the shell sets as it enters it; null before. While the visitor has gone to another section
   * and its code is still loading, the page they left goes on working under an address no longer its own: replace()
   * leaves that address alone, whichever timer, demonstration or button of the old page asks.
   */
  owner: Route['section'] | null = null;
  private readonly win: () => RouterWindow;

  constructor(win: () => RouterWindow) {
    this.win = win;
  }

  /** The route the address bar holds now. */
  get current(): Route {
    return parseRoute(this.win().location.hash);
  }

  /**
   * Rewrites the address in place: no history entry and no hashchange. Not while the address already belongs to another
   * section than the one shown (owner).
   */
  replace(patch: RoutePatch): void {
    const now = this.current;
    if (this.owner !== null && now.section !== this.owner) return;
    const hash = formatRoute({
      section: patch.section ?? now.section,
      page: patch.page ?? now.page,
      path: patch.path ?? now.path,
      query: patch.query ? withContext(now.query, patch.query) : now.query,
    });
    const win = this.win();
    if (win.location.hash !== hash) win.history.replaceState(null, '', hash);
  }

  /**
   * replace() for a write that comes later than what caused it (a designer's code after the changes pause, a page's
   * settings): only while the address is still that page's. False when the visitor has gone elsewhere meanwhile, within
   * the section too.
   */
  replaceOwn(target: RouteTarget): boolean {
    const now = this.current;
    if (now.section !== target.section || now.page !== target.page) return false;
    this.replace(target);
    return true;
  }

  /** Goes to a route: a new history entry, and the hashchange that opens it. */
  push(target: RouteTarget): void {
    this.win().location.hash = this.href(target);
  }

  /**
   * Goes to a route in place of the current history entry: the hashchange opens it as push() would, but Back skips it.
   * For a page's mode that changes the page in place (a designer's 'Overview / On the dyno'), where an entry of its own
   * would hold the design as it was and Back would undo the visitor's changes.
   */
  swap(target: RouteTarget): void {
    this.win().location.replace(this.href(target));
  }

  /** The hash of a target with the visitor's context kept, for links within the site. */
  href(target: RouteTarget): string {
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
    const query = { ...this.current.query };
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
  shareUrl(target: RouteTarget): string {
    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(target.query ?? {})) if (value !== null && !(CONTEXT_KEYS as readonly string[]).includes(key)) query[key] = value;
    const { origin, pathname, search } = this.win().location;
    return `${origin}${pathname}${search}${formatRoute({ section: target.section, page: target.page, path: target.path, query })}`;
  }
}

/** The router of the page. */
export const router = new Router(() => window);
