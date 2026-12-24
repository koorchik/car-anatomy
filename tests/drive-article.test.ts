// The article beside the car's drive (src/ui/car/drive-article.ts): closed on the first visit, open again for a visitor
// who opened it there, and the other pages' panel left as it was.

import { describe, expect, it } from 'vitest';
import type { PanelControl } from '../src/shell/section.ts';
import { DriveArticle, type ChoiceStore } from '../src/ui/car/drive-article.ts';

function page(open = true, kept = new Map<string, string>()) {
  const state = { open };
  const panels = { isOpen: () => state.open, setOpen: (_: string, on: boolean) => void (state.open = on), relayout: () => undefined } as unknown as PanelControl;
  const store: ChoiceStore = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
  const article = new DriveArticle(panels, store);
  /** The visitor's press: the shell moves the panel, then the page hears of it. */
  const press = (on: boolean): void => {
    state.open = on;
    article.pressed();
  };
  return { article, state, kept, press };
}

describe("the article beside the car's drive", () => {
  it('is closed on a first visit, and the other pages get their panel back', () => {
    const { article, state } = page();
    article.set(true, true);
    expect(state.open).toBe(false);
    article.set(false, true);
    expect(state.open).toBe(true);
  });

  it('opens the next time for a visitor who opened it in the drive, and closes again for one who closed it', () => {
    const first = page();
    first.article.set(true, true);
    first.press(true);
    const second = page(false, first.kept);
    second.article.set(true, true);
    expect(second.state.open).toBe(true);
    second.press(false);
    second.article.set(false, true);
    // The visitor's own choice stands on the next page too.
    expect(second.state.open).toBe(false);
    const third = page(true, second.kept);
    third.article.set(true, true);
    expect(third.state.open).toBe(false);
  });

  it("opens for a system's card and closes with it, but not over the visitor's own choice", () => {
    const { article, state, press } = page();
    article.set(true, true);
    state.open = true;
    article.card(true);
    article.card(false);
    expect(state.open).toBe(false);
    state.open = true;
    article.card(true);
    press(true);
    article.card(false);
    expect(state.open).toBe(true);
  });

  it('leaves a phone, whose pages start with their panels closed, and the other pages alone', () => {
    const { article, state, kept, press } = page();
    article.set(true, false);
    expect(state.open).toBe(true);
    press(false);
    press(true);
    article.card(false);
    expect([state.open, kept.size]).toEqual([true, 0]);
  });
});
