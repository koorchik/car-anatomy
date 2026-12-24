// What the keyboard and a screen reader meet on every page: the pedals' keys, focus that stays where it was as the title
// is written again, Tab inside an overlay, the panel's tabs, the names of the sliders, and motion nobody asked for.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tabStep } from '../src/shell/modal.ts';
import { choosePanelTab } from '../src/shell/panels.ts';
import { ShellTime } from '../src/shell/time.ts';
import { focusAgain, focusKey } from '../src/shell/title-block.ts';
import { ActionColumn, actionColumnHtml } from '../src/ui/widgets/action-column.ts';
import { footPedalKeys, pedalStep } from '../src/ui/widgets/foot-pedal.ts';
import { Pedal } from '../src/ui/widgets/pedal.ts';

type Handler = (event: Record<string, unknown>) => void;

/** An element that keeps its listeners and attributes. */
function node(dataset: Record<string, string> = {}, attrs: Record<string, string> = {}) {
  const handlers: Record<string, Handler> = {};
  const attributes = new Map(Object.entries(attrs));
  const el = {
    dataset,
    style: {} as Record<string, string>,
    tabIndex: 0,
    innerHTML: '',
    classList: { toggle: () => false },
    addEventListener: (type: string, handler: Handler) => void (handlers[type] = handler),
    setAttribute: (name: string, value: string) => void attributes.set(name, value),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  };
  const fire = (type: string, key = '', repeat = false) => {
    const seen = { prevented: false, stopped: false };
    handlers[type]!({ key, repeat, preventDefault: () => (seen.prevented = true), stopPropagation: () => (seen.stopped = true) });
    return seen;
  };
  return { el: el as unknown as HTMLElement, fire, attributes };
}

describe('a pedal in focus', () => {
  it('moves a tenth with an arrow, to its ends with Home and End, and no other key moves it', () => {
    let at = 0;
    for (let i = 0; i < 12; i++) at = pedalStep('ArrowUp', at)!;
    expect(at).toBe(1);
    expect(pedalStep('ArrowDown', 0.3)).toBe(0.2);
    expect([pedalStep('ArrowRight', 0.25), pedalStep('ArrowLeft', 0), pedalStep('Home', 0.7), pedalStep('End', 0.7), pedalStep('b', 0.7)]).toEqual([0.4, 0, 0, 1, null]);
  });

  it('is pressed for as long as Space or Enter is held on it, and comes up when focus goes', () => {
    const { el, fire } = node();
    let value = 0;
    const holds: boolean[] = [];
    footPedalKeys(el, { value: () => value, set: (v) => (value = v), hold: (on) => holds.push(on) });
    // The page does not hear a key the pedal took: ↑ on the brake is not the gas.
    expect(fire('keydown', 'ArrowUp')).toEqual({ prevented: true, stopped: true });
    expect(value).toBe(0.1);
    fire('keydown', ' ');
    fire('keydown', ' ', true);
    fire('keyup', ' ');
    fire('keydown', 'Enter');
    fire('blur');
    fire('keyup', 'Enter');
    expect(holds).toEqual([true, false, true, false]);
    expect(fire('keydown', 'b')).toEqual({ prevented: false, stopped: false });
  });

  it('holds the gas where the arrows put it, says so on the latch, and starts a silent engine', () => {
    vi.stubGlobal('window', { addEventListener: () => undefined });
    const parts = { '#pedal': node(), '#pedal-fill': node(), '#latch': node() };
    const throttle: number[] = [];
    let presses = 0;
    new Pedal({ querySelector: (s: keyof typeof parts) => parts[s].el } as unknown as ParentNode, { setThrottle: (v) => throttle.push(v), press: () => presses++ });
    const pressed = () => parts['#latch'].attributes.get('aria-pressed');
    parts['#pedal'].fire('keydown', 'ArrowUp');
    expect([throttle.at(-1), pressed(), presses]).toEqual([0.1, 'true', 1]);
    // A finger on the pedal and off it again: the arrows' place holds, as the latch says.
    parts['#pedal'].fire('pointerup');
    expect([throttle.at(-1), pressed()]).toEqual([0.1, 'true']);
    parts['#pedal'].fire('keydown', 'ArrowDown');
    expect([throttle.at(-1), pressed()]).toEqual([0, 'false']);
  });
});

describe('focus as the title is written again', () => {
  const item = (dataset: Record<string, string>, attrs: Record<string, string> = {}) => node(dataset, attrs).el;
  const nav = (prev: boolean, next: boolean) => [...(prev ? [item({}, { rel: 'prev' })] : []), item({ action: 'table' }), ...(next ? [item({}, { rel: 'next' })] : [])];

  it('stays on Next as the pages go by, and turns to Previous at the end of the list', () => {
    const was = nav(true, true);
    const key = focusKey(was, was[2])!;
    expect(focusAgain(nav(true, true), key)?.getAttribute('rel')).toBe('next');
    expect(focusAgain(nav(true, false), key)?.getAttribute('rel')).toBe('prev');
  });

  it('finds an action by its key and a chip by its place, and nothing where nothing had focus', () => {
    const rows = [item({ action: 'a' }), item({ action: 'b' })];
    expect(focusAgain([item({ action: 'b' }), item({ action: 'a' })], focusKey(rows, rows[1])!)?.dataset.action).toBe('b');
    const chips = [item({}), item({}), item({})];
    const next = [item({ n: '0' }), item({ n: '1' })];
    expect(focusAgain(next, focusKey(chips, chips[1])!)?.dataset.n).toBe('1');
    expect(focusAgain(next, focusKey(chips, chips[2])!)?.dataset.n).toBe('1');
    expect(focusKey(chips, item({}))).toBeNull();
  });
});

describe('an overlay', () => {
  it('sends Tab round its own stops, both ways, and takes in a focus that stands outside', () => {
    expect([tabStep(2, 3, false), tabStep(0, 3, true)]).toEqual([0, 2]);
    expect([tabStep(1, 3, false), tabStep(1, 3, true)]).toEqual([null, null]);
    expect([tabStep(-1, 3, false), tabStep(-1, 3, true), tabStep(-1, 0, false)]).toEqual([0, 2, null]);
  });
});

describe("the panel's tabs", () => {
  it('are one stop of Tab: the chosen one', () => {
    const tabs = [node({ panelTabButton: 'about' }), node({ panelTabButton: 'settings' })];
    choosePanelTab(tabs.map((n) => n.el), 'settings');
    expect(tabs.map((n) => [n.attributes.get('aria-selected'), n.el.tabIndex])).toEqual([['false', -1], ['true', 0]]);
  });
});

describe('names', () => {
  const sources = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => join(dir, f));

  it('go to the slider of a label, not to the figure written before it', () => {
    // A label without `for` names its first labelable descendant, and <output> is one: the slider after it has no name.
    const unnamed: string[] = [];
    for (const file of sources('src')) {
      for (const [, tag, inside] of readFileSync(file, 'utf8').matchAll(/(<label\b[^>`]*>)((?:(?!<\/label>)[^])*)<\/label>/g)) {
        const output = inside!.indexOf('<output');
        const control = inside!.search(/<(input|select)\b/);
        if (output >= 0 && control > output && !tag!.includes(' for="')) unnamed.push(`${file}: ${inside!.trim().slice(0, 80)}`);
      }
    }
    expect(unnamed).toEqual([]);
  });

  it('keep the mute button one name, and pressed says that the sound is off', () => {
    const mute = node({}, { 'aria-label': 'Вимкнути звук' });
    expect(actionColumnHtml({ id: 'x', label: 'x', sound: true })).toContain('aria-label="Вимкнути звук" aria-pressed="false"');
    const column = Object.assign(Object.create(ActionColumn.prototype), { root: { querySelector: () => mute.el } }) as ActionColumn;
    column.setMuted(true);
    expect([mute.attributes.get('aria-label'), mute.attributes.get('aria-pressed')]).toEqual(['Вимкнути звук', 'true']);
  });
});

describe('less motion', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is asked of the system once for every page, and heard when it changes', () => {
    const media = { matches: false };
    vi.stubGlobal('matchMedia', (query: string) => (query === '(prefers-reduced-motion: reduce)' ? media : { matches: false }));
    const group = { addEventListener: () => undefined, querySelectorAll: () => [] } as unknown as HTMLElement;
    const time = new ShellTime(group, () => ({ modes: ['readable'] }));
    expect(time.calm).toBe(false);
    media.matches = true;
    expect(time.calm).toBe(true);
  });
});
