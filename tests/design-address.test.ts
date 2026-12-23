// The address of a design (src/ui/widgets/design-address.ts) and the router's care for an address that is no longer the
// page's (src/shell/router.ts), from what the visitor does: change a design, then go somewhere else, by the menu, by
// Back or by the language switch, before or while the next page's code loads. The page went on writing its address
// after the visitor had left it, so #/brakes turned into #/designer/<code> under the brakes; and a change made just
// before leaving was lost. The window here is a stand-in with an address, a history of entries and events.

import { describe, expect, it } from 'vitest';
import { DesignAddress, URL_DELAY_MS, type GestureWindow } from '../src/ui/widgets/design-address.ts';
import { Router, type RouterWindow, type RouteTarget } from '../src/shell/router.ts';

/** A tab: its address and history, its clock, and its listeners. */
function tab(hash: string) {
  const entries = [hash];
  const listeners: Array<{ type: string; fn: (event: unknown) => void }> = [];
  const timers = new Map<number, { at: number; fn: () => void }>();
  let clock = 0;
  let next = 1;
  let writes = 0;
  const win = {
    location: {
      get hash() {
        return entries.at(-1)!;
      },
      set hash(value: string) {
        entries.push(value);
      },
      origin: 'https://example.org',
      pathname: '/',
      search: '',
      replace: (url: string) => void (entries[entries.length - 1] = url),
    },
    history: {
      replaceState: (_data: unknown, _unused: string, url?: string | null) => {
        writes++;
        entries[entries.length - 1] = url!;
      },
    },
    addEventListener: (type: string, fn: (event: unknown) => void) => void listeners.push({ type, fn }),
    setTimeout: (fn: () => void, ms: number) => {
      timers.set(next, { at: clock + ms, fn });
      return next++;
    },
    clearTimeout: (id: number) => void timers.delete(id),
  };
  return {
    win: win as unknown as RouterWindow & GestureWindow,
    entries,
    get writes() {
      return writes;
    },
    fire(type: string, target: unknown = null): void {
      for (const l of listeners) if (l.type === type) l.fn({ target });
    },
    pass(ms: number): void {
      clock += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at > clock) continue;
        timers.delete(id);
        timer.fn();
      }
    },
  };
}

/** A designer whose design is a number: `drag` is a step of a slider still held, `set` the slider let go at a value. */
function designer(hash = '#/designer/1') {
  const page = tab(hash);
  const router = new Router(() => page.win);
  router.owner = 'engines';
  let design = 1;
  const stored: string[] = [];
  const target = (): RouteTarget => ({ section: 'engines', page: 'designer', path: [String(design)], query: {} });
  const address = new DesignAddress(router, { target, keep: (t) => void stored.push(t.path[0]!) }, page.win);
  const drag = (value: number): void => {
    design = value;
    address.schedule();
  };
  return {
    page,
    router,
    address,
    stored,
    drag,
    set: (value: number): void => {
      drag(value);
      page.fire('change');
    },
  };
}

describe('the address of a design', () => {
  it('holds the change as soon as the slider is let go, so Back and the language switch bring it', () => {
    const d = designer();
    d.set(7);
    // The language switch reloads the address of this moment; a link followed leaves this entry behind for Back.
    expect(d.page.entries).toEqual(['#/designer/7']);
    d.router.push({ section: 'engines', page: 'catalogue', path: ['i4'] });
    d.address.leave();
    expect(d.page.entries).toEqual(['#/designer/7', '#/engines/i4']);
    expect(d.stored.at(-1)).toBe('7');
  });

  it('writes nothing for the steps of a drag, then its pause', () => {
    const d = designer();
    for (let i = 2; i < 40; i++) {
      d.drag(i);
      d.page.pass(16);
    }
    expect(d.page.writes).toBe(0);
    d.page.pass(URL_DELAY_MS);
    expect([d.page.writes, d.page.entries]).toEqual([1, ['#/designer/39']]);
  });

  it('writes once for an arrow key held on a slider, when it is released', () => {
    const d = designer();
    const slider = { tagName: 'INPUT', type: 'range' };
    // A held key repeats some thirty times a second, each a change of its own: a browser refuses that many writes.
    for (let i = 2; i < 60; i++) {
      d.page.fire('keydown', slider);
      d.set(i);
      d.page.pass(33);
    }
    expect(d.page.writes).toBe(0);
    d.page.fire('keyup', slider);
    expect([d.page.writes, d.page.entries]).toEqual([1, ['#/designer/59']]);
  });

  it('lets a name be typed without a write for each letter', () => {
    const d = designer();
    const field = { tagName: 'INPUT', type: 'text' };
    for (let i = 2; i < 12; i++) {
      d.page.fire('keydown', field);
      d.drag(i);
      d.page.fire('keyup', field);
      d.page.pass(120);
    }
    expect(d.page.writes).toBe(0);
    // Leaving the field ends it.
    d.page.fire('change', field);
    expect(d.page.entries).toEqual(['#/designer/11']);
  });

  it('writes nothing when nothing has changed', () => {
    const d = designer();
    d.page.fire('click');
    d.page.fire('pagehide');
    d.address.commit();
    d.address.leave();
    expect([d.page.writes, d.stored]).toEqual([0, []]);
  });

  it('leaves the next address alone while its section loads, and keeps the change for coming back', () => {
    const d = designer();
    d.drag(5);
    // To the brakes, whose code is still on its way: the designer is shown and still works.
    d.router.push({ section: 'brakes', page: 'catalogue', path: [] });
    const gone = d.page.entries.at(-1);
    d.page.pass(URL_DELAY_MS);
    d.set(6);
    expect(d.page.entries.at(-1)).toBe(gone);
    expect(d.stored.at(-1)).toBe('6');
  });

  it('leaves another page of its own section alone too', () => {
    const d = designer();
    d.drag(5);
    d.router.push({ section: 'engines', page: 'sump', path: [] });
    d.page.pass(URL_DELAY_MS);
    expect(d.page.entries.at(-1)).toBe('#/sump');
  });

  it('is not written while something else of the page has the address', () => {
    const page = tab('#/car/designer/1?m=drive');
    const router = new Router(() => page.win);
    const kept: string[] = [];
    const target = (): RouteTarget => ({ section: 'car', page: 'designer', path: ['2'], query: {} });
    const address = new DesignAddress(router, { target, keep: () => void kept.push('2'), allowed: () => router.current.query.m !== 'drive' }, page.win);
    address.schedule();
    page.pass(URL_DELAY_MS);
    expect([page.entries, kept]).toEqual([['#/car/designer/1?m=drive'], ['2']]);
  });
});

describe('an address gone to while its section loads', () => {
  it('is written by nobody until the section shown is its own', () => {
    const page = tab('#/suspensions/macpherson');
    const router = new Router(() => page.win);
    router.owner = 'suspensions';
    router.replace({ query: { s: 'roll' } });
    expect(page.entries).toEqual(['#/suspensions/macpherson?s=roll']);
    router.push({ section: 'brakes', page: 'catalogue', path: [] });
    // The scene's own settings, a demonstration's step, the panel of the page left: each writes the whole route or a patch.
    router.replace({ query: { s: 'pitch' } });
    router.replace({ section: 'suspensions', page: 'catalogue', path: ['macpherson'], query: { s: 'pitch' } });
    expect(page.entries.at(-1)).toBe('#/brakes');
    // The shell enters the brakes: the address is theirs.
    router.owner = 'brakes';
    router.replace({ query: { s: 'heat' } });
    expect(page.entries.at(-1)).toBe('#/brakes?s=heat');
  });
});
