// The demonstrations' menu and card (src/shell/demos.ts, the plan of one layout, DemoMenu and DemoCard): Back and Next
// walk the steps and stop at the ends, Again plays the same step, ← → do the same while the card is open and Esc
// closes it, and the address carries the demonstration open so that a link opens it and the page's other keys stay.
// Every gearbox page's demonstration and lab is listed, and each opens from its address (stage U5c).

import { describe, expect, it } from 'vitest';
import { demoCardHtml, demoCountLabel, demoFromRoute, demoKeyMove, demoMenuHtml, demoMenuLabel, demoQuery, demoStepAfter, type DemoMove } from '../src/shell/demos.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { actionsHtml } from '../src/shell/title-block.ts';
import { CAR_DEMO_IDS } from '../src/ui/gearboxes/car-demos.ts';
import { BRAKE_DEMOS, brakeDemoAddress, demosOfPage } from '../src/ui/brakes/demos.ts';
import { demoAddress, GEARBOX_DEMOS, type GearboxDemoPage } from '../src/ui/gearboxes/demo-card.ts';
import { demosOfPage as tyreDemosOfPage, TYRE_DEMO_IDS, TYRE_DEMOS, tyreDemoAddress } from '../src/ui/tyres/demo-list.ts';

const DEMO = {
  id: 'synchro',
  title: 'Синхронізатор',
  steps: [
    { title: 'Крок перший', text: 'Муфта стоїть.' },
    { title: 'Крок другий', text: 'Кільце гальмує.' },
    { title: 'Крок третій', text: 'Шліци входять.' },
  ],
};

/** Plays a list of moves from the first step: the steps visited, null once the card closed. */
function walk(moves: readonly DemoMove[], count = DEMO.steps.length): Array<number | null> {
  const out: Array<number | null> = [];
  let at: number | null = 0;
  for (const move of moves) {
    at = at === null ? null : demoStepAfter(at, count, move);
    out.push(at);
  }
  return out;
}

describe('the demonstration card', () => {
  it('walks the steps in order and stops at both ends', () => {
    expect(walk(['next', 'next', 'next', 'prev', 'prev', 'prev'])).toEqual([1, 2, 2, 1, 0, 0]);
  });

  it('plays the same step again', () => {
    expect(walk(['next', 'again', 'again'])).toEqual([1, 1, 1]);
  });

  it('closes on Close and on Esc, and the arrows step while it is open', () => {
    expect(walk(['next', 'close'])).toEqual([1, null]);
    expect(['ArrowLeft', 'ArrowRight', 'Escape', 'KeyD', 'Space'].map(demoKeyMove)).toEqual(['prev', 'next', 'close', null, null]);
    const keys = ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'Escape'].map((code) => demoKeyMove(code)!);
    expect(walk(keys)).toEqual([1, 2, 1, null]);
  });

  it('counts the steps and greys out the ends', () => {
    expect(demoCountLabel(1, 6)).toBe('2 з 6');
    const first = demoCardHtml(DEMO, 0);
    expect(first).toContain('1 з 3');
    expect(first).toMatch(/data-demo-move="prev" disabled/);
    expect(first).not.toMatch(/data-demo-move="next" disabled/);
    const last = demoCardHtml(DEMO, 2);
    expect(last).toMatch(/data-demo-move="next" disabled/);
    expect(last).toContain('Шліци входять.');
  });

  it('puts its buttons in the one order: Close in the head, then Back, Again, Next', () => {
    expect([...demoCardHtml(DEMO, 1).matchAll(/data-demo-move="([a-z]+)"/g)].map((m) => m[1])).toEqual(['close', 'prev', 'again', 'next']);
  });
});

describe('the demonstrations menu', () => {
  it('names the count on its button and lists each demonstration with its steps', () => {
    expect(demoMenuLabel(4)).toBe('Демонстрації: 4 ▾');
    const html = demoMenuHtml([DEMO, { ...DEMO, id: 'teeth', title: 'Зубець', steps: DEMO.steps.slice(0, 1) }]);
    expect([...html.matchAll(/data-demo="([a-z]+)"/g)].map((m) => m[1])).toEqual(['synchro', 'teeth']);
    expect(html).toContain('3 кроки');
    // One step is a lab with controls of its own, or one whose steps come with its chunk: no count.
    expect(html).not.toContain('1 крок');
    expect(html).toContain('Зубець</button>');
  });

  it('tells a screen reader that its button opens a menu', () => {
    const html = actionsHtml([{ key: 'demos', label: demoMenuLabel(2), run: () => undefined, menu: 'demo-menu' }]);
    expect(html).toContain('aria-haspopup="menu" aria-expanded="false" aria-controls="demo-menu"');
    expect(actionsHtml([{ key: 'window', label: 'Графік', run: () => undefined }])).not.toContain('aria-haspopup');
  });
});

describe('the address of a demonstration', () => {
  it('goes there and back: the address names the demonstration, which opens again from it', () => {
    const route = parseRoute('#/gearboxes/manual-rwd?m=drive&car=bmw-m3-e30');
    const open = { ...route, query: Object.fromEntries(Object.entries(demoQuery(route.query, 'synchro')).filter((e): e is [string, string] => e[1] !== null)) };
    const back = parseRoute(formatRoute(open));
    expect(demoFromRoute(back, [DEMO])).toBe('synchro');
    // The page's mode and the way back to the car stay.
    expect(back.query).toMatchObject({ m: 'drive', car: 'bmw-m3-e30', demo: 'synchro' });
  });

  it('closes into an address without it, and ignores a demonstration the page does not offer', () => {
    expect(demoQuery({ m: 'drive', demo: 'synchro' }, null)).toEqual({ m: 'drive', demo: null });
    expect(demoFromRoute(parseRoute('#/gearboxes/manual-rwd?demo=pull-away'), [DEMO])).toBeNull();
    expect(demoFromRoute(parseRoute('#/gearboxes/manual-rwd'), [DEMO])).toBeNull();
  });
});

describe("the gearbox pages' demonstrations and labs", () => {
  // Every one the gearbox pages offer through the shell's DemoMenu (src/ui/gearboxes/demo-card.ts), by page.
  const EXPECTED: Record<GearboxDemoPage, string[]> = {
    manual: ['always-turning', 'synchro', 'teeth', 'pull-away', 'shifting', 'dmf', 'shunt', 'gear-sound', 'smg'],
    automatic: ['matrix', 'converter', 'shift'],
    cvt: ['belt'],
    dct: ['next', 'lab'],
    'power-split': ['split'],
    sequential: ['dogs'],
    differential: ['diff', 'cardan'],
  };

  it('lists every one, each with a name, the car demonstrations of the manual pages among them', () => {
    const listed = Object.fromEntries(Object.entries(GEARBOX_DEMOS).map(([page, list]) => [page, list.map((d) => d.id)]));
    expect(listed).toEqual(EXPECTED);
    for (const list of Object.values(GEARBOX_DEMOS)) for (const d of list) expect(d.title(), d.id).toMatch(/\S/);
    expect(GEARBOX_DEMOS.manual.filter((d) => d.mode === 'drive').map((d) => d.id)).toEqual([...CAR_DEMO_IDS]);
  });

  it('opens each from its address and closes into the page without it', () => {
    for (const [page, list] of Object.entries(GEARBOX_DEMOS) as Array<[GearboxDemoPage, readonly { id: string }[]]>) {
      for (const { id } of list) {
        const address = demoAddress(page, id);
        const route = parseRoute(address);
        expect(route.section, address).toBe('gearboxes');
        expect(route.path[0], address).toBe(page === 'manual' ? 'manual-rwd' : page);
        expect(demoFromRoute(route, list), address).toBe(id);
        expect(formatRoute(route), address).toBe(address);
        const closed = { ...route, query: Object.fromEntries(Object.entries(demoQuery(route.query, null)).filter((e): e is [string, string] => e[1] !== null)) };
        expect(formatRoute(closed), address).toBe(address.replace(`?demo=${id}`, ''));
      }
    }
  });
});

describe("the brakes' pages' demonstrations", () => {
  it('lists the five of the plan by page, each with a name, and opens each from its address', () => {
    expect(BRAKE_DEMOS.map(({ page, id }) => `${page} ${id}`)).toEqual(['fixed gt3-brakes', 'drum lost-circuit', 'floating abs-cycle', 'fixed boiling', 'floating warped-disc', 'fixed same-iron']);
    for (const demo of BRAKE_DEMOS) {
      expect(demo.title(), demo.id).toMatch(/\S/);
      const address = brakeDemoAddress(demo);
      const route = parseRoute(address);
      expect([route.section, route.path[0]], address).toEqual(['brakes', demo.page]);
      expect(demoFromRoute(route, demosOfPage(demo.page)), address).toBe(demo.id);
      const closed = { ...route, query: Object.fromEntries(Object.entries(demoQuery(route.query, null)).filter((e): e is [string, string] => e[1] !== null)) };
      expect(formatRoute(closed), address).toBe(`#/brakes/${demo.page}`);
    }
  });
});

describe("the tyres' pages' demonstrations", () => {
  it('lists the six of the plan by page, each with a name, and opens each from its address', () => {
    expect(TYRE_DEMOS.map(({ page, id }) => `${page} ${id}`)).toEqual([
      'compare seven-degrees', 'compare summer-on-snow', 'catalogue wider-not-bigger', 'catalogue aquaplaning', 'attack cold-slick', 'attack overheat',
    ]);
    expect(TYRE_DEMOS.map(({ id }) => id)).toEqual([...TYRE_DEMO_IDS]);
    for (const demo of TYRE_DEMOS) {
      expect(demo.title(), demo.id).toMatch(/\S/);
      const address = tyreDemoAddress(demo);
      const route = parseRoute(address);
      expect([route.section, route.page], address).toEqual(['tyres', demo.page]);
      expect(demoFromRoute(route, tyreDemosOfPage(demo.page, 'touring')), address).toBe(demo.id);
      const closed = { ...route, query: Object.fromEntries(Object.entries(demoQuery(route.query, null)).filter((e): e is [string, string] => e[1] !== null)) };
      expect(formatRoute(closed), address).toBe(address.split('?')[0]);
    }
  });

  it('leaves the water out where a new tyre is afloat at the speed of the demonstration already', () => {
    expect(tyreDemosOfPage('catalogue', 'slick').map(({ id }) => id)).toEqual(['wider-not-bigger']);
    expect(tyreDemosOfPage('catalogue', 'winter').map(({ id }) => id)).toEqual(['wider-not-bigger', 'aquaplaning']);
  });
});
