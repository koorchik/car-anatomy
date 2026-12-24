// The first page of a visit (src/shell/boot.ts) as a visitor on a slow or broken network meets it: they press a link
// and then another before the first page is here, go back to the home page, or a download fails. What opens in the end
// must be the page of the address bar, or a notice that offers to try again, never another section and never nothing.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { begin, reloadsForNewBuild, type BootHome } from '../src/shell/boot.ts';
import { sectionEntry } from '../src/shell/registry.ts';
import { parseRoute, type Route } from '../src/shell/routes.ts';

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** A visit whose address, network and retry button the test holds. */
function visit(hash: string) {
  let at = hash;
  let listeners: Array<() => void> = [];
  const asked: Array<{ what: string; comes: () => void; fails: () => void }> = [];
  const notices: Array<() => void> = [];
  const home = { shown: 0, leaving: false, show: () => (home.shown++, (home.leaving = false)) };
  const page: BootHome = { show: home.show as () => void, leaving: () => (home.leaving = true) };
  const ask = <T>(what: string, value: T): Promise<T> =>
    new Promise((done, failed) => asked.push({ what, comes: () => done(value), fails: () => failed(new Error(`no ${what}`)) }));
  const opened = begin<string>({
    route: () => parseRoute(at),
    changed: () => new Promise<void>((done) => listeners.push(done)),
    home: () => ask('home', page),
    sectionOf: (route: Route) => sectionEntry(route).id,
    load: (route) => ask(sectionEntry(route).id, sectionEntry(route).id),
    retry: (gone) => Promise.race([gone, new Promise((pressed) => notices.push(() => pressed(null)))]).then(() => void notices.splice(0)),
  });
  let result: string | null = null;
  void opened.then(({ made }) => (result = made));
  return {
    home,
    asked,
    notices,
    get opened() {
      return result;
    },
    async go(to: string) {
      at = to;
      for (const heard of listeners.splice(0)) heard();
      await settle();
    },
    /** The download asked for last comes, or fails. */
    async comes() {
      asked.at(-1)!.comes();
      await settle();
    },
    async fails() {
      asked.at(-1)!.fails();
      await settle();
    },
  };
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));

describe('the page a visit begins with', () => {
  it('is the section of the address', async () => {
    const v = visit('#/engines/i4');
    await v.comes();
    expect([v.opened, v.asked.map((a) => a.what)]).toEqual(['engines', ['engines']]);
  });

  it('is the last link pressed on the home page, not the first that began to load', async () => {
    const v = visit('');
    await v.comes();
    expect(v.home.shown).toBe(1);
    await v.go('#/gearboxes/manual-rwd');
    expect(v.home.leaving).toBe(true);
    await v.go('#/suspensions');
    // Asked for at once, not after the page nobody waits for any more; that one coming late changes nothing.
    expect(v.asked.map((a) => a.what)).toEqual(['home', 'gearboxes', 'suspensions']);
    v.asked[1]!.comes();
    await settle();
    expect(v.opened).toBeNull();
    await v.comes();
    expect(v.opened).toBe('suspensions');
    // Two pages of one section take one download.
    const w = visit('#/engines/i4');
    await w.go('#/engines/v8');
    await w.comes();
    expect([w.opened, w.asked.length]).toEqual(['engines', 1]);
  });

  it('is left to the shell when the visitor is back at the home page by then', async () => {
    const v = visit('');
    await v.comes();
    await v.go('#/gearboxes/manual-rwd');
    await v.go('');
    await v.comes();
    // The shell starts behind the home page and shows it again itself, as goHome() does.
    expect(v.opened).toBe('gearboxes');
  });
});

describe('a visit whose download fails', () => {
  it('says so, and opens the page once the visitor tries again', async () => {
    const v = visit('#/engines/i4');
    await v.fails();
    expect([v.opened, v.notices.length]).toEqual([null, 1]);
    v.notices[0]!();
    await settle();
    await v.comes();
    expect(v.opened).toBe('engines');
  });

  it('goes to another address without waiting for the button, and home to the home page', async () => {
    const v = visit('#/engines/i4');
    await v.fails();
    await v.go('#/suspensions');
    expect([v.notices.length, v.asked.at(-1)!.what]).toEqual([0, 'suspensions']);
    await v.fails();
    await v.go('');
    await v.comes();
    expect([v.home.shown, v.opened]).toEqual([1, null]);
  });

  it('says nothing about a page the visitor has already left for another', async () => {
    const v = visit('#/engines/i4');
    await v.go('#/suspensions');
    v.asked[0]!.fails();
    await settle();
    expect([v.notices.length, v.asked.at(-1)!.what]).toEqual([0, 'suspensions']);
    await v.comes();
    expect(v.opened).toBe('suspensions');
  });

  it('leaves the home page looking still while it waits, and loading again once asked', async () => {
    const v = visit('');
    await v.comes();
    await v.go('#/engines/i4');
    await v.fails();
    expect(v.home.leaving).toBe(false);
    v.notices[0]!();
    await settle();
    expect(v.home.leaving).toBe(true);
  });

  it('offers to try again for the home page too', async () => {
    const v = visit('');
    await v.fails();
    expect(v.notices).toHaveLength(1);
    v.notices[0]!();
    await settle();
    await v.comes();
    expect(v.home.shown).toBe(1);
  });
});

describe('a chunk that a new deploy took away', () => {
  /** A tab's sessionStorage. */
  const tab = () => {
    const kept = new Map<string, string>();
    return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  };

  it('reloads the page once for each build, so that a file that cannot come never loops', () => {
    const store = tab();
    expect(reloadsForNewBuild(store, 'index-old.js', true)).toBe(true);
    // The same build again after the reload: the notice stands instead, however many times it fails.
    for (let i = 0; i < 5; i++) expect(reloadsForNewBuild(store, 'index-old.js', true)).toBe(false);
    // The next deploy, in a tab left open.
    expect(reloadsForNewBuild(store, 'index-new.js', true)).toBe(true);
    expect(reloadsForNewBuild(store, 'index-new.js', true)).toBe(false);
  });

  it('does not reload without a connection, nor where nothing can be remembered', () => {
    const store = tab();
    expect(reloadsForNewBuild(store, 'index.js', false)).toBe(false);
    // The connection is back: the one reload is still there.
    expect(reloadsForNewBuild(store, 'index.js', true)).toBe(true);
    expect(reloadsForNewBuild(null, 'index.js', true)).toBe(false);
    const blocked = (): never => {
      throw new Error('blocked');
    };
    expect(reloadsForNewBuild({ getItem: blocked, setItem: blocked }, 'index.js', true)).toBe(false);
    expect(reloadsForNewBuild({ getItem: () => null, setItem: blocked }, 'index.js', true)).toBe(false);
  });
});
