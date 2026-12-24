// The view control (ViewControl in section.ts): the whole model, the X-ray, or only the mechanism. A page may refuse a
// view that would show nothing of what it speaks of: the button keeps its place, inactive, with the reason in its hint,
// and a click or a tap says it over the buttons, as with a speed the page lacks (time.ts).

import type { ViewMode } from '../scene/model-types.ts';
import { onSegment, setSegment } from './segmented.ts';
import type { ViewControl, ViewRefusals } from './section.ts';

/** The order V goes through the views. */
const VIEWS: readonly ViewMode[] = ['solid', 'xray', 'mechanism'];
/** How long the reason for a view that cannot be chosen stays over the buttons, ms: as long as a speed's (time.ts). */
const WHY_MS = 6000;

export class ShellView implements ViewControl {
  mode: ViewMode = 'xray';
  /** The view asked for last, which a page that refuses it only sets aside. */
  private chosen: ViewMode = 'xray';
  private refused: ViewRefusals = {};
  private readonly group: HTMLElement;
  private readonly listeners = new Set<(mode: ViewMode) => void>();
  private note: HTMLElement | null = null;
  private whyTimer: ReturnType<typeof setTimeout> | null = null;

  /** `group` is the segmented control with a button per view (data-v). */
  constructor(group: HTMLElement) {
    this.group = group;
    onSegment(group, (value) => this.set(value as ViewMode));
  }

  set(mode: ViewMode): boolean {
    const why = this.refused[mode as keyof ViewRefusals];
    this.explain(why ?? null);
    if (why !== undefined) return false;
    this.chosen = mode;
    this.apply(mode);
    return true;
  }

  /** The next view the page takes, for the key V. */
  next(): void {
    const at = VIEWS.indexOf(this.mode);
    const on = [1, 2].map((k) => VIEWS[(at + k) % VIEWS.length]!).find((mode) => !(mode in this.refused));
    if (on) this.set(on);
  }

  refuse(views: ViewRefusals | null): void {
    this.refused = views ?? {};
    this.explain(null);
    for (const button of this.group.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
      const why = this.refused[button.dataset.v as keyof ViewRefusals];
      if (why === undefined) {
        button.removeAttribute('aria-disabled');
        button.removeAttribute('title');
      } else {
        button.setAttribute('aria-disabled', 'true');
        button.title = why;
      }
    }
    const mode = this.chosen in this.refused ? 'xray' : this.chosen;
    if (mode !== this.mode) this.apply(mode);
  }

  private apply(mode: ViewMode): void {
    this.mode = mode;
    setSegment(this.group, mode);
    for (const listener of this.listeners) listener(mode);
  }

  /** Why a view asked for cannot be chosen, for a few seconds; null takes the words away. */
  private explain(why: string | null): void {
    if (this.whyTimer !== null) clearTimeout(this.whyTimer);
    this.whyTimer = null;
    if (why === null) {
      if (this.note) this.note.hidden = true;
      return;
    }
    if (!this.note) {
      this.note = document.createElement('span');
      this.note.className = 'time-note why';
      this.note.setAttribute('role', 'status');
      this.group.after(this.note);
    }
    this.note.textContent = why;
    this.note.hidden = false;
    this.whyTimer = setTimeout(() => this.explain(null), WHY_MS);
  }

  onChange(listener: (mode: ViewMode) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Names the first view as the section shown calls it (Section.solidLabel). */
  name(solid: string): void {
    const button = this.group.querySelector<HTMLElement>('button[data-v="solid"]');
    if (button && button.textContent !== solid) button.textContent = solid;
  }
}
