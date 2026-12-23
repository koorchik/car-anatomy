// The article beside the car's drive. The road needs the stage, so on a wide screen the drive opens with the right
// panel closed, one button away («About the car»). A visitor who opens it there finds it open the next time, and the
// other pages keep the panel as they left it. A system put in focus shows its card in the panel, which opens for that
// card and closes with it. On a phone every page starts with its panels closed already.

import type { PanelControl } from '../../shell/section.ts';

const KEY = 'car-anatomy.drive-article';

/** Where the choice is kept: the browser's storage, or a stand-in in the tests. */
export interface ChoiceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const browserStore = (): ChoiceStore | null => {
  try {
    return localStorage;
  } catch {
    // Storage can be blocked: the drive then opens with the article closed every time.
    return null;
  }
};

export class DriveArticle {
  private readonly panels: PanelControl;
  private readonly store: ChoiceStore | null;
  /** The panel as the page before the drive had it; null while the drive is not on. */
  private before: boolean | null = null;
  /** The visitor opened or closed the panel in this drive. */
  private chosen = false;
  /** The panel is open only for the card of the system in focus. */
  private forCard = false;

  constructor(panels: PanelControl, store = browserStore()) {
    this.panels = panels;
    this.store = store;
  }

  /** Into the drive or out of it; `wide`: the panel stands beside the stage, not over it. */
  set(on: boolean, wide: boolean): void {
    if (on === (this.before !== null)) return;
    if (on) {
      if (!wide) return;
      this.before = this.panels.isOpen('right');
      this.chosen = false;
      this.forCard = false;
      this.panels.setOpen('right', this.kept() === 'open');
    } else {
      // A window made narrow meanwhile has its panels closed (app.ts).
      if (!this.chosen && wide) this.panels.setOpen('right', this.before!);
      this.before = null;
    }
    this.panels.relayout();
  }

  /** The visitor pressed the panel's own button. */
  pressed(): void {
    if (this.before === null) return;
    this.chosen = true;
    this.forCard = false;
    try {
      this.store?.setItem(KEY, this.panels.isOpen('right') ? 'open' : 'closed');
    } catch {
      // As above.
    }
  }

  /** A system came into focus and its card opened the closed panel, or the focus is gone and the panel goes with it. */
  card(on: boolean): void {
    if (this.before === null) return;
    if (!on && this.forCard) this.panels.setOpen('right', false);
    this.forCard = on;
  }

  private kept(): string | null {
    try {
      return this.store?.getItem(KEY) ?? null;
    } catch {
      return null;
    }
  }
}
