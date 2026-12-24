// The live cards of state over the stage (the plan of one layout, StatusCards): the oil live, 'On the lift', a
// warning, a lap counter. One style for all of them: a column at the top right of the stage on a desktop, and on a
// phone one collapsed strip over the tool row that a tap opens. A section asks for a card by id (ctx.status.card) and
// fills it; the shell keeps the column and the strip.
//
// statusCardHtml() and statusStripText() are pure for the tests; ShellStatus works them on the page.

import { t } from '../i18n/t.ts';
import { titleRows } from './stage-words.ts';
import type { StatusAction, StatusCard, StatusCardContent, StatusControl, StatusTone } from './section.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const buttonHtml = (a: StatusAction): string => `<button class="btn${a.primary ? ' primary' : ''}" type="button" data-status-action="${esc(a.key)}">${esc(a.label)}</button>`;

/** A card's inside: its title, its rows, its line and its buttons, in the card's tone. */
export function statusCardHtml(content: StatusCardContent): string {
  const title = content.title ? `<h3 class="status-title">${esc(content.title)}</h3>` : '';
  const text = content.text ? `<p class="status-text">${esc(content.text)}</p>` : '';
  const lines = content.lines?.length ? `<ul class="status-lines">${content.lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
  const actions = content.actions?.length ? `<div class="status-actions shared-ui">${content.actions.map(buttonHtml).join('')}</div>` : '';
  return title + lines + text + actions;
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

/** The rows and the buttons a card shows, to tell whether they changed. */
const partsOf = (c: StatusCardContent): string => (c.lines || c.actions ? JSON.stringify([c.lines ?? [], (c.actions ?? []).map((a) => [a.key, a.label, a.primary])]) : '[[],[]]');

class Card implements StatusCard {
  readonly el: HTMLElement;
  content: StatusCardContent = {};
  private readonly changed: () => void;

  private readonly asked: () => void;

  constructor(el: HTMLElement, changed: () => void, asked: () => void) {
    this.asked = asked;
    this.el = el;
    this.changed = changed;
    el.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-status-action]');
      if (button) this.content.actions?.find((a) => a.key === button.dataset.statusAction)?.run();
    });
  }

  set(content: StatusCardContent): void {
    // A live card may be written every frame: the page and the strip change only when what it says does.
    const was = this.content;
    if (was.title === content.title && was.text === content.text && (was.tone ?? 'info') === (content.tone ?? 'info') && partsOf(was) === partsOf(content)) {
      // The same buttons may do something else now.
      if (content.actions) this.content = { ...content };
      return;
    }
    this.content = { ...content };
    this.el.dataset.tone = content.tone ?? 'info';
    this.el.innerHTML = statusCardHtml(content);
    this.changed();
  }

  show(on: boolean): void {
    if (this.el.hidden === on) {
      this.el.hidden = !on;
      this.changed();
    }
    if (on && this.content.actions?.length) this.asked();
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
  /** What the phone's strip says of the cards shown. */
  private said = '';
  /** The strip was opened by a card with buttons, not by the visitor: it folds again once no card asks. */
  private opened = false;
  /** The page's title block, which the column keeps clear of (keepClear). */
  private title: HTMLElement | null = null;

  constructor(el: StatusElements) {
    this.el = el;
    el.strip.addEventListener('click', () => this.expand(!this.expanded));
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
      card = new Card(
        el,
        () => this.refresh(),
        () => this.openForAnswer(),
      );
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
    const under = a.width > 0 ? titleRows(this.title).filter((row) => a.left < row.right && row.left < a.right) : [];
    const clear = under.length ? `${Math.ceil(Math.max(...under.map((row) => row.bottom)))}px` : '';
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
    this.said = strip.text;
    this.el.strip.dataset.tone = strip.tone;
    if (!shown.length || (this.opened && !shown.some((c) => c.actions?.length))) this.expand(false);
    else this.writeStrip();
  }

  private get expanded(): boolean {
    return this.el.strip.getAttribute('aria-expanded') === 'true';
  }

  private openForAnswer(): void {
    if (this.expanded) return;
    this.expand(true);
    this.opened = true;
  }

  private expand(open: boolean): void {
    this.opened = false;
    this.el.strip.setAttribute('aria-expanded', String(open));
    this.el.box.classList.toggle('expanded', open);
    this.writeStrip();
  }

  /**
   * Folded, the strip says what the cards do; open, they stand right over it, and it only folds them. Neither the arrow
   * nor a figure's percent sign starts a line of its own.
   */
  private writeStrip(): void {
    this.el.strip.textContent = this.expanded ? `${t('Сховати')} ▴` : `${this.said.replace(/(\d) %/g, '$1\u00a0%')}\u00a0▾`;
  }
}
