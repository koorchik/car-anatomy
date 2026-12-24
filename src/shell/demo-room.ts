// The room an open demonstration has (demos.ts). A step is read and looked at, so while its card is open the page keeps
// only what the step needs: the TitleBlock folds to the page's name (title-block.ts), the right panel closes, and on a
// phone the dash folds too, unless the step sends the visitor to it (DemoStep.dash). The model is framed in what is left
// beside the card, or over it on a phone. Everything comes back as it stood when the card closes. The shell does this for
// every section, so none closes a panel or makes room for the card itself.

import type { PanelSide } from './section.ts';

type Panels = Record<PanelSide, boolean>;
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** How far the card and the page's name reach over the stage, from the window's edges, px (as PanelSizes.cover). */
export interface DemoCover {
  top: number;
  left: number;
  bottom: number;
}

/** The model keeps this far from the card beside it, px. */
const BESIDE_PX = 8;

/** The sheet of a phone changes its height by less than this without the model being framed anew, px. */
const SAME_PX = 4;

/** Whether the dash folds under the card: on a phone, whose sheet and dash would take the stage between them. */
export const dashFolds = (open: boolean, small: boolean, usesDash: boolean): boolean => open && small && !usesDash;

/** What the card and the name over the stage cover: a card at the stage's left, or a phone's sheet across its foot. */
export function demoCover(card: Box, title: Pick<Box, 'bottom'>, window: { width: number; height: number }): DemoCover {
  const top = Math.round(title.bottom);
  if (card.right <= card.left) return { top, left: 0, bottom: 0 };
  const sheet = card.right - card.left >= window.width - 1;
  return sheet ? { top, left: 0, bottom: Math.round(window.height - card.top) } : { top, left: Math.round(card.right + BESIDE_PX), bottom: 0 };
}

export class DemoRoom {
  /** While a card is open: whether the right panel comes back with its closing, and whether the left one stood open. */
  private after: Panels | null = null;
  /** The step the model is framed for, and how much of a phone's stage its sheet took at the most. */
  private step = '';
  private sheet = 0;
  /** What the page was last laid out for. */
  private laid: { step: string; folded: boolean; cover: DemoCover | null } = { step: '', folded: false, cover: null };

  /**
   * A card opened or closed: closes the right panel, and brings it back; a left one the demonstration opened for its
   * figures closes again. Changes `open`, for the next layout.
   */
  panels(isOpen: boolean, open: Panels, small: boolean): void {
    if (isOpen === (this.after !== null)) return;
    if (isOpen) {
      // On a phone the panel is a sheet the visitor left for the card: it does not come back over the page.
      this.after = { left: open.left, right: open.right && !small };
      open.right = false;
      return;
    }
    open.right = this.after!.right;
    if (!this.after!.left) open.left = false;
    this.after = null;
  }

  /**
   * A section sets its page's panels (it arrives, with the card its address asks for open already): the right one waits
   * for the card to close. True when it does, and is not to be opened now.
   */
  holds(side: PanelSide, open: boolean): boolean {
    if (!this.after || side !== 'right') return false;
    this.after.right = open;
    return true;
  }

  /** The visitor opened or closed a panel beside the card: it stays so once the card closes. */
  chosen(side: PanelSide, open: boolean): void {
    if (this.after) this.after[side] = open;
  }

  /** The window crossed a phone's width with a card open: both panels come back as that width has them. */
  crossed(open: Panels): void {
    if (!this.after) return;
    this.after = { ...open };
    open.right = false;
  }

  /** The cover to frame the model by at `step` ('' for no card). While a step's words change, its sheet only grows. */
  frame(step: string, folded: boolean, cover: DemoCover | null): DemoCover | null {
    const now = this.fitted(step, cover);
    this.sheet = now?.bottom ?? 0;
    this.step = step;
    this.laid = { step, folded, cover: now };
    return now;
  }

  /** Whether the page is laid out for another room than the card takes now. */
  stale(step: string, folded: boolean, cover: DemoCover | null): boolean {
    const { laid } = this;
    if (folded !== laid.folded || (cover === null) !== (laid.cover === null)) return true;
    const now = this.fitted(step, cover);
    if (!now || !laid.cover) return false;
    return (['top', 'left', 'bottom'] as const).some((side) => Math.abs(now[side] - laid.cover![side]) > SAME_PX);
  }

  private fitted(step: string, cover: DemoCover | null): DemoCover | null {
    return cover && { ...cover, bottom: step === this.step ? Math.max(cover.bottom, this.sheet) : cover.bottom };
  }
}
