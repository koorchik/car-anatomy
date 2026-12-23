// A designer's parameters on a phone: a sheet over the lower half of the screen, so the model stays in sight above it
// while the controls move. Its head drags it, up to the whole height and down to close it, and a tap on the head goes
// between the half and the whole. Under the head stands a line with the page's few main figures (TitleState.figures),
// which the title block leaves to the sheet while it is open. The shell asks for the sheet on every page whose panels
// are a designer's (panels.ts) and frames the model above it; on a desktop and on the other pages the right panel is
// as it was.

import { t } from '../i18n/t.ts';

export type SheetSize = 'half' | 'full';

/** The least height with the head, the figures and a few controls in sight, px: a phone lying on its side gives the sheet more than half. */
const LEAST_PX = 300;

/** How far a finger goes before it drags the head instead of tapping it, px. */
const DRAG_PX = 6;

/** The sheet's height in a window `viewport` px high. */
export const sheetHeight = (size: SheetSize, viewport: number): number => (size === 'full' ? viewport : Math.min(viewport, Math.max(LEAST_PX, Math.round(viewport / 2))));

/** Where a sheet let go of at `height` px comes to rest: at the nearer size, or closed when little of the half is left. */
export function settleSheet(height: number, viewport: number): SheetSize | 'closed' {
  const half = sheetHeight('half', viewport);
  if (height < half * 0.6) return 'closed';
  return half < viewport && height < (half + viewport) / 2 ? 'half' : 'full';
}

export interface SheetHost {
  /** The sheet came to another size: lays the page out again. */
  resized(): void;
  /** The sheet was dragged down. */
  close(): void;
}

export class ParamsSheet {
  private readonly panel: HTMLElement;
  private readonly head: HTMLElement;
  private readonly host: SheetHost;
  /** The strip that shows the head can be dragged, a button for the keyboard and a screen reader. */
  private readonly grip = document.createElement('button');
  private readonly line = document.createElement('p');
  private on = false;
  private open = false;
  private size: SheetSize = 'half';
  private viewport = 0;
  private drag: { id: number; y: number; height: number; moved: boolean } | null = null;

  constructor(panel: HTMLElement, head: HTMLElement, host: SheetHost) {
    this.panel = panel;
    this.head = head;
    this.host = host;
    this.grip.type = 'button';
    this.grip.className = 'sheet-grip';
    this.line.className = 'panel-figures title-figures';
    this.line.hidden = true;
    head.addEventListener('pointerdown', (event) => this.grab(event));
    head.addEventListener('pointermove', (event) => this.move(event));
    head.addEventListener('pointerup', (event) => this.letGo(event));
    head.addEventListener('pointercancel', (event) => this.letGo(event));
    this.grip.addEventListener('click', () => this.toggle());
  }

  /** The page's figures, as the title block writes them (figuresHtml); '' takes the line away. */
  figures(html: string): void {
    if (this.line.innerHTML !== html) this.line.innerHTML = html;
    this.line.hidden = html === '';
  }

  /**
   * Makes the right panel a sheet (`on`) or an ordinary panel, in a window `viewport` px high. Returns how much of the
   * window's bottom an open sheet covers, 0 when there is none: at the whole height still the half, so that the model
   * behind it keeps its place.
   */
  layout(on: boolean, open: boolean, viewport: number): number {
    if (on !== this.on) this.become(on);
    // Opened anew it takes the half: the model is what the visitor wants to see change.
    if (open && !this.open) this.size = 'half';
    this.open = open;
    this.viewport = viewport;
    document.body.classList.toggle('params-sheet', on && open);
    if (!on) return 0;
    // A closing sheet keeps the height it was let go of at: growing back to the half on its way down, it would rise first.
    if (open || !this.panel.style.getPropertyValue('--sheet-h')) this.panel.style.setProperty('--sheet-h', `${sheetHeight(this.size, viewport)}px`);
    this.panel.classList.toggle('sheet-full', this.size === 'full');
    this.grip.setAttribute('aria-expanded', String(this.size === 'full'));
    this.grip.setAttribute('aria-label', this.size === 'full' ? t('Параметри на пів екрана') : t('Параметри на весь екран'));
    return open ? sheetHeight('half', viewport) : 0;
  }

  /** The keyboard's place once the button that opened the sheet has gone under it. */
  focus(): void {
    this.grip.focus({ preventScroll: true });
  }

  private become(on: boolean): void {
    this.on = on;
    this.size = 'half';
    this.drag = null;
    // A closed panel waits at the right edge, a closed sheet under the bottom one: it must not slide from one to the other.
    this.panel.classList.add('no-slide');
    requestAnimationFrame(() => requestAnimationFrame(() => this.panel.classList.remove('no-slide')));
    this.panel.classList.toggle('sheet', on);
    if (on) {
      this.head.prepend(this.grip);
      this.head.after(this.line);
      return;
    }
    this.grip.remove();
    this.line.remove();
    this.panel.classList.remove('sheet-full');
    this.panel.style.removeProperty('--sheet-h');
  }

  private toggle(): void {
    this.size = this.size === 'full' ? 'half' : 'full';
    this.host.resized();
  }

  private grab(event: PointerEvent): void {
    const button = (event.target as Element).closest('button');
    if (!this.on || !event.isPrimary || event.button !== 0 || (button && button !== this.grip)) return;
    this.drag = { id: event.pointerId, y: event.clientY, height: this.panel.offsetHeight, moved: false };
  }

  private move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const up = drag.y - event.clientY;
    if (!drag.moved) {
      if (Math.abs(up) < DRAG_PX) return;
      drag.moved = true;
      // From here on the head hears the finger wherever it goes, and the tap that began on the grip is no tap.
      this.head.setPointerCapture(event.pointerId);
      this.panel.classList.add('dragging');
    }
    this.panel.style.setProperty('--sheet-h', `${Math.min(this.viewport, Math.max(0, drag.height + up))}px`);
  }

  private letGo(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    this.drag = null;
    this.panel.classList.remove('dragging');
    if (!drag.moved) {
      // A tap on the grip is its own click; anywhere else on the head it does the same.
      if (event.type === 'pointerup' && !this.grip.contains(event.target as Node)) this.toggle();
      return;
    }
    const rest = event.type === 'pointerup' ? settleSheet(this.panel.offsetHeight, this.viewport) : this.size;
    if (rest === 'closed') {
      this.host.close();
      return;
    }
    this.size = rest;
    this.host.resized();
  }
}
