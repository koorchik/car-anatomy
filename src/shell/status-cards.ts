// The live cards of state over the stage (the plan of one layout, StatusCards): the oil live, 'On the lift', a
// warning, a lap counter. One style for all of them: a column at the top right of the stage on a desktop, and on a
// phone one collapsed strip over the tool row that a tap opens. A section asks for a card by id (ctx.status.card) and
// fills it; the shell keeps the column and the strip.
//
// statusCardHtml() and statusStripText() are pure for the tests; ShellStatus works them on the page.

import { t } from '../i18n/t.ts';
import type { StatusCard, StatusCardContent, StatusControl, StatusTone } from './section.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A card's inside: its title, its line, in the card's tone. */
export function statusCardHtml(content: StatusCardContent): string {
  const title = content.title ? `<h3 class="status-title">${esc(content.title)}</h3>` : '';
  const text = content.text ? `<p class="status-text">${esc(content.text)}</p>` : '';
  return title + text;
}

/** How bad a tone is, for the strip that shows the worst. */
const WEIGHT: Record<StatusTone, number> = { info: 0, warn: 1, bad: 2 };

/**
 * What the collapsed strip on a phone says: the worst card's title, then how many more there are. Empty with no card.
 */
export function statusStripText(cards: readonly StatusCardContent[]): { text: string; tone: StatusTone } {
  if (!cards.length) return { text: '', tone: 'info' };
  const first = cards.reduce((a, b) => (WEIGHT[b.tone ?? 'info'] > WEIGHT[a.tone ?? 'info'] ? b : a));
  const name = first.title || first.text || '';
  const more = cards.length - 1;
  return { text: more ? t('{name} · ще {count}', { name, count: more }) : name, tone: first.tone ?? 'info' };
}

export interface StatusElements {
  /** The column, whose class says whether the strip is open. */
  box: HTMLElement;
  /** The phone's strip. */
  strip: HTMLButtonElement;
  /** Where the cards go. */
  list: HTMLElement;
}

class Card implements StatusCard {
  readonly el: HTMLElement;
  content: StatusCardContent = {};
  private readonly changed: () => void;

  constructor(el: HTMLElement, changed: () => void) {
    this.el = el;
    this.changed = changed;
  }

  set(content: StatusCardContent): void {
    // A live card may be written every frame: the page and the strip change only when what it says does.
    const was = this.content;
    if (was.title === content.title && was.text === content.text && (was.tone ?? 'info') === (content.tone ?? 'info')) return;
    this.content = { ...content };
    this.el.dataset.tone = content.tone ?? 'info';
    this.el.innerHTML = statusCardHtml(content);
    this.changed();
  }

  show(on: boolean): void {
    if (this.el.hidden === !on) return;
    this.el.hidden = !on;
    this.changed();
  }

  get shown(): boolean {
    return !this.el.hidden && !this.el.hasAttribute('data-section-away');
  }
}

export class ShellStatus implements StatusControl {
  private readonly el: StatusElements;
  /** Each section's cards by id: a section shown again gets its own back (section-dom.ts hides the others'). */
  private readonly cards = new Map<string, Card>();
  private shown: string | null = null;
  /** The page's title block, which the column keeps clear of (keepClear). */
  private title: HTMLElement | null = null;

  constructor(el: StatusElements) {
    this.el = el;
    el.strip.addEventListener('click', () => this.expand(el.strip.getAttribute('aria-expanded') !== 'true'));
  }

  /** The section `id` is shown; called before it mounts. */
  show(id: string): void {
    this.shown = id;
    this.expand(false);
    this.refresh();
  }

  card(id: string): StatusCard {
    const key = `${this.shown}/${id}`;
    let card = this.cards.get(key);
    if (!card) {
      const el = document.createElement('section');
      el.className = 'status-card';
      el.dataset.card = id;
      el.dataset.tone = 'info';
      el.hidden = true;
      this.el.list.append(el);
      card = new Card(el, () => this.refresh());
      this.cards.set(key, card);
    }
    return card;
  }

  /**
   * Keeps the column off the page's title block (its name, the line under it, its buttons): where the stage is too
   * narrow for both side by side (a small laptop beside the open panel), the column steps down under the block instead
   * of covering it. Called again whenever either may have moved; a phone's strip stands at the bottom and ignores it.
   */
  keepClear(title: HTMLElement | null): void {
    if (title) this.title = title;
    const box = this.el.box;
    if (!this.title || box.hidden) return;
    const a = box.getBoundingClientRect();
    const b = this.title.getBoundingClientRect();
    const covers = a.width > 0 && b.width > 0 && b.height > 0 && a.left < b.right && b.left < a.right;
    const clear = covers ? `${Math.ceil(b.bottom)}px` : '';
    if (box.style.getPropertyValue('--status-clear') === clear) return;
    if (clear) box.style.setProperty('--status-clear', clear);
    else box.style.removeProperty('--status-clear');
  }

  /** The strip follows the cards shown; again once the shell has shown the section's elements. */
  refresh(): void {
    const shown = [...this.cards.values()].filter((c) => c.shown).map((c) => c.content);
    const strip = statusStripText(shown);
    const was = this.el.box.hidden;
    this.el.box.hidden = shown.length === 0;
    if (was && !this.el.box.hidden) this.keepClear(null);
    this.el.strip.textContent = `${strip.text} ▾`;
    this.el.strip.dataset.tone = strip.tone;
    if (!shown.length) this.expand(false);
  }

  private expand(open: boolean): void {
    this.el.strip.setAttribute('aria-expanded', String(open));
    this.el.box.classList.toggle('expanded', open);
  }
}
