// The address of a design in a designer: it holds the design's code, so Back, a shared link, a reload and the switch of
// the language bring the design as the visitor left it. While a slider is dragged every step is another design, and a
// browser allows only so many writes of the address in a while, so the code goes in a moment after the last change
// (URL_DELAY_MS) and at once when the gesture ends: the slider let go, a button pressed, a key released. Whatever the
// visitor does next, the address already holds their last change.
//
// The address is written only while it is still the designer's own (Router.replaceOwn): once the visitor has gone
// somewhere else, that page's address stays, and the change is kept in the browser's storage alone.

import type { Router, RouteTarget } from '../../shell/router.ts';

export const URL_DELAY_MS = 300;

export interface DesignAddressOptions {
  /** The designer's address for the design as it stands now. */
  target: () => RouteTarget;
  /** Keeps the design for the next visit (local storage); the target it is written under, whose path has its code. */
  keep?: (target: RouteTarget) => void;
  /** False while the address, though of the same page, belongs to something else of it: the drive of a build. */
  allowed?: () => boolean;
}

/** The window's events the end of a gesture is read from. */
export type GestureWindow = Pick<Window, 'addEventListener' | 'setTimeout' | 'clearTimeout'>;

/** Whether the visitor is typing here: the address then waits for a pause or for the field to be left. */
const typing = (target: EventTarget | null): boolean => {
  const el = target as HTMLInputElement | null;
  return el?.tagName === 'TEXTAREA' || (el?.tagName === 'INPUT' && (el.type === 'text' || el.type === 'search' || el.type === 'number'));
};

export class DesignAddress {
  private readonly router: Pick<Router, 'replaceOwn'>;
  private readonly options: DesignAddressOptions;
  private readonly win: GestureWindow;
  private timer: number | null = null;
  /** A key is down: a slider moved by a held arrow changes thirty times a second, and its release ends the gesture. */
  private keyDown = false;

  constructor(router: Pick<Router, 'replaceOwn'>, options: DesignAddressOptions, win: GestureWindow = window) {
    this.router = router;
    this.options = options;
    this.win = win;
    // On the window, after the page's own handlers have changed the design and scheduled its address.
    const ended = (): void => {
      if (!this.keyDown) this.commit();
    };
    win.addEventListener('change', ended);
    win.addEventListener('click', ended);
    win.addEventListener('keydown', () => (this.keyDown = true), true);
    win.addEventListener('keyup', (event) => {
      this.keyDown = false;
      if (!typing(event.target)) this.commit();
    });
    win.addEventListener('blur', () => (this.keyDown = false));
    win.addEventListener('pagehide', () => this.commit());
  }

  /** The design changed: its address goes in once the changes pause or the gesture ends. */
  schedule(): void {
    if (this.timer !== null) this.win.clearTimeout(this.timer);
    this.timer = this.win.setTimeout(() => this.commit(), URL_DELAY_MS);
  }

  /** Writes a change not written yet, now: before the page itself leads somewhere else. */
  commit(): void {
    if (this.timer === null) return;
    this.win.clearTimeout(this.timer);
    this.timer = null;
    const target = this.options.target();
    if (this.options.allowed?.() !== false) this.router.replaceOwn(target);
    this.options.keep?.(target);
  }

  /** The page is left: the address is another page's by now, and the last change is only kept for coming back. */
  leave(): void {
    if (this.timer === null) return;
    this.win.clearTimeout(this.timer);
    this.timer = null;
    this.options.keep?.(this.options.target());
  }
}
