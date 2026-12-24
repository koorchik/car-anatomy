// The view control of the shell (src/shell/view.ts): a page may refuse a view that shows nothing of what it speaks of,
// and the visitor reads why instead of looking at a wall; the view they chose waits for a page that takes it.

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ViewMode } from '../src/scene/model-types.ts';
import { ShellView } from '../src/shell/view.ts';

/** The segmented control as the skeleton has it, as much of it as the control touches. */
function setup() {
  const buttons = (['solid', 'xray', 'mechanism'] as const).map((v) => {
    const attrs = new Map<string, string>();
    return { dataset: { v }, attrs, setAttribute: (k: string, value: string) => attrs.set(k, value), removeAttribute: (k: string) => attrs.delete(k), set title(value: string) { attrs.set('title', value); } };
  });
  const notes: Array<{ textContent: string; hidden: boolean }> = [];
  const group = { addEventListener: () => undefined, querySelectorAll: () => buttons, after: (note: (typeof notes)[number]) => notes.push(note) };
  vi.stubGlobal('document', { createElement: () => ({ textContent: '', hidden: true, setAttribute: () => undefined }) });
  const view = new ShellView(group as unknown as HTMLElement);
  const heard: ViewMode[] = [];
  view.onChange((mode) => heard.push(mode));
  const pressed = () => buttons.filter((b) => b.attrs.get('aria-pressed') === 'true').map((b) => b.dataset.v);
  return { view, buttons, notes, heard, pressed };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ShellView', () => {
  it('gives the X-ray for a view the page refuses, and that view back once it is taken again', () => {
    const { view, heard, pressed } = setup();
    expect(view.set('solid')).toBe(true);
    view.refuse({ solid: 'it is inside' });
    expect([view.mode, pressed()]).toEqual(['xray', ['xray']]);
    // Refused still on the next step: nothing is laid on anew.
    view.refuse({ solid: 'it is inside', mechanism: 'no wheel' });
    expect(heard).toEqual(['solid', 'xray']);
    view.refuse(null);
    expect([view.mode, pressed()]).toEqual(['solid', ['solid']]);
  });

  it('says why over the buttons and in the hint of the inactive one', () => {
    vi.useFakeTimers();
    const { view, buttons, notes } = setup();
    view.refuse({ solid: 'it is inside' });
    expect(buttons.map((b) => [b.attrs.get('aria-disabled'), b.attrs.get('title')])).toEqual([['true', 'it is inside'], [undefined, undefined], [undefined, undefined]]);
    expect(view.set('solid')).toBe(false);
    expect(view.mode).toBe('xray');
    expect(notes).toMatchObject([{ textContent: 'it is inside', hidden: false }]);
    vi.advanceTimersByTime(10_000);
    expect(notes[0]!.hidden).toBe(true);
    view.set('solid');
    view.set('mechanism');
    expect(notes).toMatchObject([{ hidden: true }]);
  });

  it('goes with V through the views the page takes', () => {
    const { view } = setup();
    view.refuse({ solid: 'it is inside' });
    const seen = [1, 2, 3].map(() => (view.next(), view.mode));
    expect(seen).toEqual(['mechanism', 'xray', 'mechanism']);
    view.refuse({ solid: 'it is inside', mechanism: 'no wheel' });
    view.next();
    expect(view.mode).toBe('xray');
  });
});
