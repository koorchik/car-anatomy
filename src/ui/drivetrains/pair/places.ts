// The shell's shared places as both pages of two cars take them (page.ts, motion.ts): the panel's title, the body's class,
// the dash's height, the stage's fit and shadows. What was there before goes back when the page leaves.

import { t } from '../../../i18n/t.ts';
import type { SectionContext } from '../../../shell/section.ts';

/** The shell's own width of a phone, px (base.css). */
export const PHONE = 860;
/** A desktop narrower than this has room for one side panel: between two, the tools wrap and cover the cars compared here. */
export const BOTH_PANELS = 1420;
const BODY_CLASS = 'section-drive-pair';
const PANEL_CLOSED = 'panel-closed';

export class PairPlaces {
  private readonly ctx: SectionContext;
  private readonly back: Array<() => void> = [];

  constructor(ctx: SectionContext) {
    this.ctx = ctx;
  }

  /** @param dashPx The height of the page's dash now. */
  take(dashPx: number): void {
    const { slots, audio, stage } = this.ctx;
    // Two cars at once would say nothing by their sound: the pages are silent.
    audio.suspend();
    const results = slots.results.parent;
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    const { body } = document;
    this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про пару'));
    this.borrow(() => results.hidden, (v) => (results.hidden = v), false);
    this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники'));
    // The body's classes are another section's modes but for the shell's own.
    this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' '));
    this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${dashPx}px`);
    this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale);
    this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false);
    // No floor shadow on a phone: the shadow pass would draw every big body a second time.
    this.borrow(() => stage.shadows, (v) => stage.setShadows(v), window.innerWidth > PHONE);
    if (hint) this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true);
    if (toggle) this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про пару'));
  }

  /** The two panels: both on a wide desktop, the figures alone on a narrow one, none on a phone. */
  openPanels(): void {
    const { panels } = this.ctx;
    const small = window.innerWidth <= PHONE;
    panels.frame({ kind: 'catalogue', settings: true, left: true, about: t('Про пару') });
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
  }

  /** Done as the page leaves, the last given first. */
  onLeave(act: () => void): void {
    this.back.push(act);
  }

  giveBack(): void {
    for (const act of this.back.reverse()) act();
    this.back.length = 0;
  }

  /** Puts `value` in a shared place, to give back on leaving what was there. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): void {
    const before = get();
    set(value);
    this.back.push(() => set(before));
  }
}
