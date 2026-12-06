// The demonstrations' menu and card (src/shell/demos.ts, the plan of one layout, DemoMenu and DemoCard): Back and Next
// walk the steps and stop at the ends, Again plays the same step, ← → do the same while the card is open and Esc
// closes it, and the address carries the demonstration open so that a link opens it and the page's other keys stay.

import { describe, expect, it } from 'vitest';
import { demoCardHtml, demoCountLabel, demoFromRoute, demoKeyMove, demoMenuHtml, demoMenuLabel, demoQuery, demoStepAfter, type DemoMove } from '../src/shell/demos.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { actionsHtml } from '../src/shell/title-block.ts';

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

