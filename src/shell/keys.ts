// The site's keys (KeyMap in section.ts). Each context binds a key once; the section says which of its contexts
// listen, and the shell's own come last. The help «?» lists what listens now (key-help.ts).

import { t } from '../i18n/t.ts';
import type { ViewMode } from '../scene/model-types.ts';
import type { KeyBinding, KeyMap, KeyReach } from './section.ts';

/** The shell's own context: keys that mean the same on every page. */
export const SHELL_KEYS = 'shell';

/** The order V goes through the views. */
const VIEWS: readonly ViewMode[] = ['solid', 'xray', 'mechanism'];

/** What the shell's keys do; the shell wires them to its overlays and the view. */
export interface ShellKeyActions {
  /** Closes what is on top: the help, the sheet, the table, the part's card. */
  close(): void;
  view(mode: ViewMode): void;
  /** The view chosen now, for V to go on from. */
  currentView(): ViewMode;
  help(): void;
}

/**
 * The keys of every page. The first view's key comes first: its label is the section's name for the model whole
 * (Section.solidLabel), which the shell sets on it when another section shows.
 */
export function shellBindings(actions: ShellKeyActions): KeyBinding[] {
  return [
    { codes: ['Digit1'], label: t('Двигун'), down: () => actions.view('solid') },
    { codes: ['Escape'], label: t('Закрити'), reach: 'always', down: () => actions.close() },
    { codes: ['Digit2'], label: t('Рентген'), down: () => actions.view('xray') },
    { codes: ['Digit3'], label: t('Механізм'), down: () => actions.view('mechanism') },
    { codes: ['KeyV'], label: t('Наступний вигляд'), down: () => actions.view(VIEWS[(VIEWS.indexOf(actions.currentView()) + 1) % VIEWS.length]!) },
    { codes: ['Slash'], label: t('Усі клавіші'), down: () => actions.help() },
  ];
}

/** What has focus: a slider, a checkbox, something Space presses, a text field, or none of them. */
type Focus = 'page' | 'slider' | 'checkbox' | 'button' | 'text';

/** What Space presses once the keyboard has reached it, as a keyboard expects. */
const PRESSED = 'button, a[href], summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"]';

const inside = (el: Element, selector: string): boolean => typeof el.closest === 'function' && el.closest(selector) !== null;

/** Whether `target` stands in a panel's article or list with more text than it shows: the arrows scroll it. */
function scrolls(target: EventTarget | null): boolean {
  const el = target as Element | null;
  const box = typeof el?.closest === 'function' ? el.closest('.panel-scroll') : null;
  return box !== null && box.scrollHeight > box.clientHeight;
}

/**
 * The link Space follows, or null. A browser follows a link on Enter alone, but the site's links are its tabs, chips
 * and neighbours and look like its buttons, so Space on one the keyboard has reached must not be a dead key. In a text
 * that scrolls it pages down, as it does natively.
 */
function linkOf(target: EventTarget | null): HTMLElement | null {
  return scrolls(target) ? null : (target as Element).closest<HTMLElement>('a[href]');
}

function focusOf(target: EventTarget | null): Focus {
  const el = target as HTMLInputElement | null;
  if (!el || !el.tagName) return 'page';
  if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable) return 'text';
  if (el.tagName === 'INPUT') return el.type === 'range' ? 'slider' : el.type === 'checkbox' ? 'checkbox' : 'text';
  return inside(el, PRESSED) ? 'button' : 'page';
}

/**
 * Whether the element in focus keeps the key from the page. A text field keeps every key and a checkbox its Space. A
 * button, a link, a heading that opens and a menu's item keep Space only once the keyboard has reached them
 * (`byKeyboard`): after a click the button has focus too, and Space is still the page's (the gas). A text that scrolls
 * keeps its arrows up and down, so that ↑ does not rev the engine where ↓ scrolls, and its Space on the same terms as a
 * button.
 */
function keeps(target: EventTarget | null, focus: Focus, code: string, byKeyboard: boolean): boolean {
  if (focus === 'text') return true;
  if (focus === 'checkbox') return code === 'Space';
  if (focus === 'button' && code === 'Space') return byKeyboard;
  if (focus === 'slider' || !scrolls(target)) return false;
  if (code === 'Space') return byKeyboard;
  // A button clicked in the panel leaves the arrows to the page, as it does Space.
  return (code === 'ArrowUp' || code === 'ArrowDown') && (focus === 'page' || byKeyboard);
}

/**
 * The code a binding answers to. '?' is matched by what it types, not by where it sits: it is Shift+/ on an English
 * layout but Shift+7 on the Ukrainian one, where the code alone would toggle the air layer instead of the help.
 */
function codeOf(event: KeyboardEvent): string {
  return event.key === '?' ? 'Slash' : event.code;
}

function reaches(reach: KeyReach, focus: Focus, blocked: boolean, kept: boolean): boolean {
  if (reach === 'always') return true;
  if (blocked || kept) return false;
  return (focus !== 'slider' && focus !== 'checkbox') || reach === 'controls';
}

export class ShellKeys implements KeyMap {
  private readonly contexts = new Map<string, KeyBinding[]>();
  private active: readonly string[] = [];
  /** Whether a page has put its keys in use yet: the hint over the stage stays empty till then. */
  used = false;
  private readonly changed: Array<() => void> = [];
  /** True while an overlay such as the table is open: only keys that reach 'always' work. */
  private readonly blocked: () => boolean;
  /**
   * The keys held down and the binding that took each: only that one hears the release, wherever focus or the page has
   * gone since. A key the page did not take stays the browser's: Space presses a focused button as it comes up.
   */
  private readonly held = new Map<string, { binding: KeyBinding; prevented: boolean }>();
  /** Whether the element in focus got it from the keyboard (:focus-visible as it came), not from a click. */
  private byKeyboard = false;

  /** Listens on `target`, the window. */
  constructor(target: EventTarget, blocked: () => boolean) {
    this.blocked = blocked;
    target.addEventListener('keydown', (event) => this.down(event as KeyboardEvent));
    target.addEventListener('keyup', (event) => this.up(event as KeyboardEvent));
    // Measured as focus comes: by the time a key goes down after a click, the browser already calls the button visible.
    target.addEventListener('focusin', (event) => {
      const el = event.target as Element | null;
      this.byKeyboard = typeof el?.matches === 'function' && el.matches(':focus-visible');
    });
    target.addEventListener('pointerdown', () => (this.byKeyboard = false));
    // The window loses focus with a key down, and its release goes elsewhere: every pedal held comes up.
    target.addEventListener('blur', (event) => {
      for (const code of [...this.held.keys()]) this.release(code, event);
    });
  }

  bind(context: string, bindings: readonly KeyBinding[]): () => void {
    const list = this.contexts.get(context) ?? [];
    for (const binding of bindings) {
      for (const code of binding.codes) {
        if (list.some((b) => b.codes.includes(code))) throw new Error(`Key ${code} is bound twice in ${context}`);
      }
      list.push(binding);
    }
    this.contexts.set(context, list);
    return () => this.contexts.set(context, (this.contexts.get(context) ?? []).filter((b) => !bindings.includes(b)));
  }

  use(contexts: readonly string[]): void {
    this.active = [...contexts];
    this.used = true;
    for (const listener of this.changed) listener();
  }

  /** Called after every use(): the hint over the stage follows the keys in use. */
  onUse(listener: () => void): void {
    this.changed.push(listener);
  }

  bindings(): ReadonlyArray<{ context: string; binding: KeyBinding }> {
    return [...this.contexts].flatMap(([context, list]) => list.map((binding) => ({ context, binding })));
  }

  /** The contexts that listen now, in the order a key is offered to them: the section's, then the shell's. */
  get stack(): readonly string[] {
    return [...this.active.filter((c) => c !== SHELL_KEYS), SHELL_KEYS];
  }

  /** The bindings of one context, in the order they were bound. */
  of(context: string): readonly KeyBinding[] {
    return this.contexts.get(context) ?? [];
  }

  /** The bindings that listen now, in the order they are asked. */
  private listening(): KeyBinding[] {
    return this.stack.flatMap((context) => this.of(context));
  }

  private down(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const focus = focusOf(event.target);
    const blocked = this.blocked();
    const code = codeOf(event);
    const kept = keeps(event.target, focus, code, this.byKeyboard);
    const link = kept && !blocked && focus === 'button' ? linkOf(event.target) : null;
    if (link && code === 'Space') {
      event.preventDefault();
      if (!event.repeat) link.click();
      return;
    }
    for (const binding of this.listening()) {
      if (!binding.codes.includes(code) || !reaches(binding.reach ?? 'page', focus, blocked, kept)) continue;
      if (binding.down(event) === false) continue;
      const before = this.held.get(event.code);
      if (before && before.binding !== binding) this.release(event.code, event);
      this.held.set(event.code, { binding, prevented: event.defaultPrevented });
      return;
    }
  }

  private up(event: KeyboardEvent): void {
    // The browser presses a button as Space comes up: not when the page has taken that Space.
    if (this.held.get(event.code)?.prevented) event.preventDefault();
    this.release(event.code, event);
  }

  /** The binding that took `code` hears that it is up. */
  private release(code: string, event: Event): void {
    const held = this.held.get(code);
    if (!held) return;
    this.held.delete(code);
    held.binding.up?.(event);
  }
}
