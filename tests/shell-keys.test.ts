// The keys of the shell (src/shell/keys.ts): which binding a key reaches, so that sections between this stage and the
// help of the keys can rely on it.

import { describe, expect, it } from 'vitest';
import { SHELL_KEYS, ShellKeys } from '../src/shell/keys.ts';
import type { KeyBinding } from '../src/shell/section.ts';

type Handler = (event: unknown) => void;

function setup(blocked = false) {
  const handlers: Record<string, Handler> = {};
  const target = { addEventListener: (type: string, handler: Handler) => (handlers[type] = handler) } as unknown as EventTarget;
  const state = { blocked };
  const keys = new ShellKeys(target, () => state.blocked);
  const log: string[] = [];
  const event = (code: string, target: unknown = null, extra: Record<string, unknown> = {}) => ({
    code, target, defaultPrevented: false, ctrlKey: false, metaKey: false, altKey: false, repeat: false, preventDefault(this: { defaultPrevented: boolean }) { this.defaultPrevented = true; }, ...extra,
  });
  const press = (code: string, target?: unknown, extra?: Record<string, unknown>) => handlers.keydown!(event(code, target, extra));
  const release = (code: string) => {
    const up = event(code);
    handlers.keyup!(up);
    return up;
  };
  /** Focus comes to an element from the keyboard (:focus-visible matches) or from a click. */
  const focus = (target: FakeElement, visible: boolean) => {
    target.visible = visible;
    handlers.focusin!({ target });
  };
  const click = () => handlers.pointerdown!({});
  const blur = () => handlers.blur!({});
  const binding = (name: string, codes: string[], more: Partial<KeyBinding> = {}): KeyBinding => ({ codes, label: name, down: () => void log.push(name), ...more });
  return { keys, log, press, release, focus, click, blur, binding, state };
}

interface FakeElement {
  tagName: string;
  type?: string;
  visible: boolean;
  clicks: number;
  click(): void;
  matches(selector: string): boolean;
  closest(selector: string): unknown;
}

/** An element as ShellKeys looks at it: its tag, what it stands in, and how focus came to it. */
function el(tagName: string, more: { type?: string; scroller?: { scrollHeight: number; clientHeight: number } } = {}): FakeElement {
  return {
    tagName,
    type: more.type,
    visible: false,
    clicks: 0,
    click() {
      this.clicks++;
    },
    matches(selector) {
      return selector === ':focus-visible' && this.visible;
    },
    closest(selector) {
      if (selector.includes('.panel-scroll')) return more.scroller ?? null;
      return selector.split(',').some((s) => s.trim().split('[')[0] === tagName.toLowerCase()) ? this : null;
    },
  };
}

const slider = { tagName: 'INPUT', type: 'range' };
const textField = { tagName: 'INPUT', type: 'text' };
const select = { tagName: 'SELECT' };
const button = { tagName: 'BUTTON' };

describe('ShellKeys', () => {
  it('asks the most specific context first, and the shell last', () => {
    const { keys, log, press, binding } = setup();
    keys.bind(SHELL_KEYS, [binding('shell 1', ['Digit1']), binding('shell esc', ['Escape'])]);
    keys.bind('engines', [binding('engines 1', ['Digit1'])]);
    keys.bind('engines/sump', [binding('sump 1', ['Digit1'])]);
    keys.use(['engines']);
    press('Digit1');
    keys.use(['engines/sump', 'engines']);
    press('Digit1');
    keys.use([]);
    press('Digit1');
    press('Escape');
    expect(log).toEqual(['engines 1', 'sump 1', 'shell 1', 'shell esc']);
  });

  it('passes a key on when the binding gives false', () => {
    const { keys, log, press, binding } = setup();
    keys.bind('engines', [binding('gas', ['Space'])]);
    keys.bind('engines/sump', [binding('lap', ['Space'], { down: () => false })]);
    keys.use(['engines/sump', 'engines']);
    press('Space');
    expect(log).toEqual(['gas']);
  });

  it('keeps text fields, sliders and an open overlay out of reach unless the binding says otherwise', () => {
    const { keys, log, press, binding, state } = setup();
    keys.bind('engines', [binding('page', ['KeyS']), binding('controls', ['Space'], { reach: 'controls' })]);
    keys.bind(SHELL_KEYS, [binding('always', ['Escape'], { reach: 'always' })]);
    keys.use(['engines']);
    for (const target of [slider, textField, select, button]) {
      press('KeyS', target);
      press('Space', target);
      press('Escape', target);
    }
    expect(log).toEqual(['controls', 'always', 'always', 'always', 'page', 'controls', 'always']);
    log.length = 0;
    state.blocked = true;
    press('KeyS');
    press('Space');
    press('Escape');
    expect(log).toEqual(['always']);
  });

  it('lets a slider keep its keys while a page below binds them with a wider reach', () => {
    const { keys, log, press, binding } = setup();
    keys.bind('engines', [binding('gas', ['Space'], { reach: 'controls' })]);
    keys.bind('engines/sump', [binding('lap', ['Space'])]);
    keys.use(['engines/sump', 'engines']);
    press('Space', slider);
    press('Space', button);
    expect(log).toEqual(['gas', 'lap']);
  });

  it('ignores keys with modifiers and keys already handled', () => {
    const { keys, log, press, binding } = setup();
    keys.bind('engines', [binding('s', ['KeyS'])]);
    keys.use(['engines']);
    press('KeyS', null, { ctrlKey: true });
    press('KeyS', null, { metaKey: true });
    press('KeyS', null, { altKey: true });
    press('KeyS', null, { defaultPrevented: true });
    expect(log).toEqual([]);
  });

  it('lets only the binding that took a key hear its release, wherever the page has gone since', () => {
    const { keys, log, press, release, binding, state } = setup();
    keys.bind('engines', [binding('gas', ['Space'], { up: () => void log.push('gas up') })]);
    keys.bind('engines/sump', [binding('lap', ['Space'], { up: () => void log.push('lap up') })]);
    keys.use(['engines/sump', 'engines']);
    press('Space');
    release('Space');
    expect(log).toEqual(['lap', 'lap up']);
    log.length = 0;
    // Another page, or a table opened, while the key is down: the gas still closes.
    keys.use(['engines']);
    press('Space');
    keys.use(['engines/sump']);
    state.blocked = true;
    release('Space');
    release('Space');
    expect(log).toEqual(['gas', 'gas up']);
  });

  it('lets every held key go as the window loses focus: its release comes elsewhere', () => {
    const { keys, log, press, blur, release, binding } = setup();
    keys.bind('engines', [binding('gas', ['ArrowUp'], { up: () => void log.push('gas up') }), binding('brake', ['KeyB'], { up: () => void log.push('brake up') })]);
    keys.use(['engines']);
    press('ArrowUp');
    press('KeyB');
    blur();
    release('KeyB');
    expect(log).toEqual(['gas', 'brake', 'gas up', 'brake up']);
  });

  it('leaves Space to a checkbox, which nothing else can switch, and gives the page the rest', () => {
    const { keys, log, press, binding } = setup();
    keys.bind('engines', [binding('gas', ['Space', 'ArrowUp'], { reach: 'controls' })]);
    keys.use(['engines']);
    press('Space', el('INPUT', { type: 'checkbox' }));
    expect(log).toEqual([]);
    press('ArrowUp', el('INPUT', { type: 'checkbox' }));
    expect(log).toEqual(['gas']);
  });

  it('leaves Space to a button the keyboard has reached, and takes it after a click', () => {
    const { keys, log, press, focus, click, binding } = setup();
    keys.bind('engines', [binding('gas', ['Space'], { reach: 'controls' })]);
    keys.use(['engines']);
    for (const tag of ['BUTTON', 'A', 'SUMMARY']) {
      log.length = 0;
      const button = el(tag);
      focus(button, true);
      press('Space', button);
      expect(log, `${tag} reached with Tab`).toEqual([]);
      // Clicked: focus stays on it, and Space is the gas again.
      click();
      press('Space', button);
      focus(button, false);
      press('Space', button);
      expect(log, `${tag} clicked`).toEqual(['gas', 'gas']);
    }
  });

  it('follows a link the keyboard has reached with Space, once, and pages down in an article that scrolls', () => {
    const { keys, log, press, focus, binding, state } = setup();
    keys.bind('engines', [binding('gas', ['Space'], { reach: 'controls' })]);
    keys.use(['engines']);
    const link = el('A');
    focus(link, true);
    press('Space', link);
    press('Space', link, { repeat: true });
    expect(link.clicks).toBe(1);
    // A button is the browser's to press, and a link in the text or in the table's list scrolls them.
    const button = el('BUTTON');
    focus(button, true);
    press('Space', button);
    const inText = el('A', { scroller: { scrollHeight: 2000, clientHeight: 500 } });
    focus(inText, true);
    press('Space', inText);
    state.blocked = true;
    focus(link, true);
    press('Space', link);
    expect([button.clicks, inText.clicks, link.clicks]).toEqual([0, 0, 1]);
    // Clicked with the mouse, it leaves Space to the gas.
    state.blocked = false;
    focus(link, false);
    press('Space', link);
    expect([log, link.clicks]).toEqual([['gas'], 1]);
  });

  it('does not let the browser press a button with a Space the page took, and does with one it left', () => {
    const { keys, press, release, focus, binding } = setup();
    keys.bind('engines', [binding('gas', ['Space'], { down: (event) => event.preventDefault() })]);
    keys.use(['engines']);
    const button = el('BUTTON');
    focus(button, false);
    press('Space', button);
    expect(release('Space').defaultPrevented).toBe(true);
    focus(button, true);
    press('Space', button);
    expect(release('Space').defaultPrevented).toBe(false);
  });

  it('leaves the arrows up and down to an article that scrolls, not to one that fits', () => {
    const { keys, log, press, focus, binding } = setup();
    keys.bind('engines', [binding('gas', ['ArrowUp', 'Space'], { reach: 'controls' })]);
    keys.use(['engines']);
    const long = el('DIV', { scroller: { scrollHeight: 2000, clientHeight: 500 } });
    const short = el('DIV', { scroller: { scrollHeight: 500, clientHeight: 500 } });
    focus(long, true);
    press('ArrowUp', long);
    press('Space', long);
    expect(log).toEqual([]);
    press('ArrowUp', short);
    expect(log).toEqual(['gas']);
  });

  it('refuses a code bound twice in one context, and removes bindings on request', () => {
    const { keys, log, press, binding } = setup();
    const unbind = keys.bind('engines', [binding('a', ['KeyA', 'KeyB'])]);
    expect(() => keys.bind('engines', [binding('b', ['KeyB'])])).toThrow(/KeyB/);
    expect(() => keys.bind('engines/sump', [binding('b', ['KeyB'])])).not.toThrow();
    expect(keys.bindings().map((b) => `${b.context}:${b.binding.label}`)).toEqual(['engines:a', 'engines/sump:b']);
    keys.use(['engines']);
    unbind();
    press('KeyA');
    expect(log).toEqual([]);
  });

  it('opens the help with ? wherever the layout puts it, and leaves Shift+7 of an English layout to the 7', () => {
    const { keys, log, press, binding } = setup();
    keys.bind(SHELL_KEYS, [binding('help', ['Slash'])]);
    keys.bind('engines', [binding('air', ['Digit7'])]);
    keys.use(['engines']);
    // English layout: Shift+/ types '?'. Ukrainian layout: Shift+7 types '?', and must not toggle the air layer.
    press('Slash', null, { key: '?', shiftKey: true });
    press('Digit7', null, { key: '?', shiftKey: true });
    // English layout: Shift+7 types '&' and stays the 7.
    press('Digit7', null, { key: '&', shiftKey: true });
    expect(log).toEqual(['help', 'help', 'air']);
  });
});
