// The table 'All …' in the browser's history (Router.cover): Back closes it, Esc and 'Close' go back the same way, and
// Back from a card brings it back. The browser here keeps its entries as a real one does, but answers at once.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SECTIONS } from '../src/shell/registry.ts';
import { ShellNav, type NavElements } from '../src/shell/nav.ts';
import { Router, type RouterWindow } from '../src/shell/router.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { HomePage } from '../src/home/home.ts';

/** A window with a history of entries, and a shell's navigation that follows it as app.ts wires them. */
async function browser(...hashes: string[]) {
  const entries: { hash: string; state: unknown }[] = hashes.map((hash) => ({ hash, state: null }));
  let at = entries.length - 1;
  const go = (to: number): void => {
    if (to < 0 || to >= entries.length) return;
    const from = entries[at]!.hash;
    at = to;
    arrive(from !== entries[at]!.hash);
  };
  const add = (hash: string, state: unknown): void => {
    entries.splice(at + 1, Infinity, { hash, state });
    at = entries.length - 1;
  };
  const win: RouterWindow = {
    location: {
      get hash() {
        return entries[at]!.hash;
      },
      set hash(next: string) {
        if (next === entries[at]!.hash) return;
        add(next, null);
        arrive(true);
      },
      origin: 'https://example.org',
      pathname: '/',
      search: '',
      replace: (url) => void (entries[at] = { hash: url, state: null }),
    },
    history: {
      get state() {
        return entries[at]!.state;
      },
      replaceState: (state, _unused, url) => void (entries[at] = { hash: url!, state }),
      pushState: (state, _unused, url) => add(url!, state),
      back: () => go(at - 1),
    },
  };
  const router = new Router(() => win);
  const el = (): unknown => ({ hidden: false, innerHTML: '', textContent: '', addEventListener: () => undefined, querySelector: el, ownerDocument: { addEventListener: () => undefined } });
  let open = false;
  const table = {
    get isOpen() {
      return open;
    },
    open: (on: boolean) => void (open = on),
    show: () => void (open = true),
  };
  const search = { view: { query: 'bmw', top: 640 }, fill: vi.fn() };
  const nav = new ShellNav({ topButton: el(), title: el(), tableHead: el(), table, search } as unknown as NavElements, router);
  const show = (): void => {
    const route = router.current;
    const entry = SECTIONS.find((s) => s.id === route.section);
    table.open(false);
    if (entry) nav.update(entry, route);
  };
  /** popstate, then hashchange where the address is another. */
  function arrive(elsewhere: boolean): void {
    nav.arrived();
    if (!elsewhere) return;
    router.arrived();
    show();
  }
  router.arrived();
  show();
  const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 20));
  await settle();
  return { router, nav, win, search, settle, table, go, back: () => go(at - 1), forward: () => go(at + 1), entries, at: () => at };
}

describe('the table in the history', () => {
  beforeEach(async () => {
    vi.stubGlobal('document', { activeElement: null });
    await (await SECTIONS.find((s) => s.id === 'engines')!.catalogue()).table();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens on one entry of its own at the same address, and Back closes it on the page', async () => {
    const b = await browser('#/', '#/engines/i4');
    await b.nav.openTable();
    await b.nav.openTable();
    expect(b.entries.map((e) => e.hash)).toEqual(['#/', '#/engines/i4', '#/engines/i4']);
    expect(b.table.isOpen).toBe(true);
    b.back();
    expect(b.table.isOpen).toBe(false);
    expect(b.win.location.hash).toBe('#/engines/i4');
    // Forward is the table again.
    b.forward();
    await b.settle();
    expect(b.table.isOpen).toBe(true);
  });

  it('leaves the history by hand where Back would', async () => {
    const b = await browser('#/', '#/engines/i4');
    for (let i = 0; i < 3; i++) {
      await b.nav.openTable();
      b.nav.closeTable();
      expect(b.table.isOpen).toBe(false);
      expect(b.at()).toBe(1);
      expect(b.entries).toHaveLength(3);
    }
    b.back();
    expect(b.win.location.hash).toBe('#/');
  });

  it('comes back from a card with its search and its place, and then closes', async () => {
    const b = await browser('#/engines/i4');
    await b.nav.openTable();
    expect(b.nav.followFromTable('#/engines/i6')).toBe(true);
    expect(b.table.isOpen).toBe(false);
    b.win.location.hash = '#/engines/i6';
    b.back();
    await b.settle();
    expect(b.table.isOpen).toBe(true);
    expect(b.win.location.hash).toBe('#/engines/i4');
    expect(b.search.fill.mock.lastCall!.at(-1)).toEqual({ query: 'bmw', top: 640 });
    b.back();
    await b.settle();
    expect(b.table.isOpen).toBe(false);
    expect(b.win.location.hash).toBe('#/engines/i4');
    // Opened anew it starts from the top.
    await b.nav.openTable();
    expect(b.search.fill.mock.lastCall!.at(-1)).toBeUndefined();
  });

  it('just closes on the card of the page under it', async () => {
    const b = await browser('#/engines/i4');
    await b.nav.openTable();
    expect(b.nav.followFromTable('#/engines/i4')).toBe(false);
    expect(b.table.isOpen).toBe(false);
    expect(b.at()).toBe(0);
  });

  it('shares the entry of the page a link opened with it: Back leads to where the link was', async () => {
    const b = await browser('#/how/gears');
    b.nav.tableOn('#/engines/v8-cross');
    b.win.location.hash = '#/engines/v8-cross';
    await b.settle();
    expect(b.table.isOpen).toBe(true);
    expect(b.entries).toHaveLength(2);
    b.back();
    expect(b.win.location.hash).toBe('#/how/gears');
    expect(b.table.isOpen).toBe(false);
    b.forward();
    await b.settle();
    expect(b.table.isOpen).toBe(true);
    // Closed by hand, it leaves its page, and the entry is the page's alone.
    b.nav.closeTable();
    expect(b.win.location.hash).toBe('#/engines/v8-cross');
    expect(b.router.covered).toBe(false);
    b.back();
    expect(b.win.location.hash).toBe('#/how/gears');
  });

  it('keeps what a page writes into its address under the table', async () => {
    const b = await browser('#/designer/old');
    await b.nav.openTable();
    b.router.replace({ path: ['new'] });
    expect(b.router.covered).toBe(true);
    b.nav.closeTable();
    expect(b.entries[0]!.hash).toBe('#/designer/new');
    // A page's own rewriting later is only its own.
    b.router.replace({ path: ['newer'] });
    expect(b.win.location.hash).toBe('#/designer/newer');
    expect(b.entries[1]!.hash).toBe('#/designer/new');
  });

  it('keeps each page its own address when a jump over several entries ends under another table', async () => {
    const b = await browser('#/engines/i4');
    await b.nav.openTable();
    b.nav.followFromTable('#/engines/i6');
    b.win.location.hash = '#/engines/i6';
    await b.nav.openTable();
    expect(b.entries).toHaveLength(4);
    b.go(0);
    await b.settle();
    expect(b.entries.map((e) => e.hash)).toEqual(['#/engines/i4', '#/engines/i4', '#/engines/i6', '#/engines/i6']);
    expect(b.table.isOpen).toBe(false);
  });

  it('does not open over the page the visitor went to while its cards were being made', async () => {
    const b = await browser('#/engines/i4');
    const catalogue = await SECTIONS.find((s) => s.id === 'engines')!.catalogue();
    const table = catalogue.table;
    let made = (): void => undefined;
    const slow = vi.spyOn(catalogue, 'table').mockImplementation(async () => {
      await new Promise<void>((done) => (made = done));
      return table.call(catalogue);
    });
    const opening = b.nav.openTable();
    // The home page has no table and draws no navigation.
    b.win.location.hash = '#/';
    made();
    await opening;
    slow.mockRestore();
    expect(b.table.isOpen).toBe(false);
    expect(b.entries).toEqual([
      { hash: '#/engines/i4', state: null },
      { hash: '#/', state: null },
    ]);
  });

  it('is opened by the first link of the home page, before the shell is here', () => {
    // The loader marks the entry (main.ts), and the shell opens the table of a marked one as it starts.
    const followed = (href: string | null, hash: string): boolean => HomePage.prototype.opensTable.call({ table: href }, hash);
    expect(followed('#/engines', '#/engines')).toBe(true);
    expect(followed(null, '#/engines')).toBe(false);
    expect(parseRoute(SECTIONS.find((s) => s.id === 'engines')!.pages![0]!.href).section).toBe('engines');
  });
});
