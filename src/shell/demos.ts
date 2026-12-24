// The page's demonstrations and labs (the plan of one layout, DemoMenu and DemoCard). A section offers its list
// (ctx.demos.offer); the shell puts 'Demonstrations: N ▾' among the TitleBlock's actions (D opens it) and shows one card
// for the step: a light card under the TitleBlock, so that the page's name stays in sight, with 'Back / Again / Next
// / Close' and '2 of 6'; a sheet over the dash on a phone. While it is open ← → go through the steps and Esc closes
// it. The address carries the demonstration open (?demo=<id>), so a link opens it and Back closes it. What the page
// gives up for the card's sake while it is open is demo-room.ts.
//
// The functions before ShellDemos are pure for the tests.

import { plural, t } from '../i18n/t.ts';
import type { Router } from './router.ts';
import type { Route } from './routes.ts';
import type { DemoEntry, DemoStep, DemosControl } from './section.ts';
import type { PageAction } from './title-block.ts';

export type { DemoEntry };

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** What the card does on a button or a key. */
export type DemoMove = 'prev' | 'next' | 'again' | 'close';

/**
 * The step after a move, from step `at` of `count`; null closes the card. Back and Next stop at the ends, Again plays the
 * same step from its start.
 */
export function demoStepAfter(at: number, count: number, move: DemoMove): number | null {
  if (move === 'close') return null;
  if (move === 'again') return at;
  return Math.max(0, Math.min(count - 1, at + (move === 'next' ? 1 : -1)));
}

/** The move a key makes while the card is open: ← Back, → Next, Esc closes. Null for any other key. */
export function demoKeyMove(code: string): DemoMove | null {
  return code === 'ArrowLeft' ? 'prev' : code === 'ArrowRight' ? 'next' : code === 'Escape' ? 'close' : null;
}

/** The counter on the card: '2 of 6'. */
export function demoCountLabel(at: number, count: number): string {
  return t('{n} з {count}', { n: at + 1, count });
}

/** The menu button among the TitleBlock's actions: 'Demonstrations: 4 ▾'. */
export function demoMenuLabel(count: number): string {
  return t('Демонстрації: {count}', { count }) + ' ▾';
}

/** The address's query with a demonstration open, or with none; the page's other keys (?m=, car=) stay. */
export function demoQuery(query: Readonly<Record<string, string>>, id: string | null): Record<string, string | null> {
  return { ...query, demo: id };
}

/** '6 steps', for the menu. */
export function stepsLabel(count: number): string {
  return plural(count, { one: t('{count} крок', { count }), few: t('{count} кроки', { count }), many: t('{count} кроків', { count }) });
}

/** Which offered demonstration the address asks for, or null. */
export function demoFromRoute(route: Pick<Route, 'query'>, offered: readonly Pick<DemoEntry, 'id'>[]): string | null {
  const id = route.query.demo;
  return id !== undefined && offered.some((d) => d.id === id) ? id : null;
}

/** The list of the menu: each with its steps, but a lab of one step with controls of its own (or not loaded yet) without. */
export function demoMenuHtml(list: readonly Pick<DemoEntry, 'id' | 'title' | 'steps'>[]): string {
  return list
    .map((d) => {
      const steps = d.steps.length > 1 ? ` <small>${esc(stepsLabel(d.steps.length))}</small>` : '';
      return `<li role="none"><button type="button" role="menuitem" data-demo="${esc(d.id)}">${esc(d.title)}${steps}</button></li>`;
    })
    .join('');
}

/** A way on from the last step of a card. */
export interface OnwardLink {
  /** `#/…`, with whatever way back it carries. */
  href: string;
  label: string;
}

/** What a card of a step shows: a demonstration's, or a page whose steps are the page itself («How a car works»). */
export interface StepCard {
  /** Over the step: the demonstration's name, the route's. */
  name: string;
  /** The step's place, from 0, of `count`. */
  at: number;
  count: number;
  /** '2 of 6'; a page may say 'Step 2 of 6'. */
  counter: string;
  title: string;
  text: string;
  /** Markup between what the step brings to try and the buttons: the route's ways to other kinds of the part. */
  more?: string;
  /** Where the last step leads on, in place of a Next with nowhere to go; the first is the main one. */
  onward?: readonly OnwardLink[];
  /** The buttons besides Back and Next: Close in the head, Again between them. A page's own steps have neither. */
  close?: boolean;
  again?: boolean;
  /** The counter stands between Back and Next as well, for a card too low to keep its name (.demo-card-foot-count). */
  footCounter?: boolean;
  /** The step's words and what it brings stand in one box, which a card too tall for its window lays out in two columns. */
  body?: boolean;
}

/** The card of a step, one look for every kind: the head with its name and counter, the step, the buttons. */
export function stepCardHtml(card: StepCard): string {
  const { at, count } = card;
  const button = (move: DemoMove, label: string, off = false): string => `<button class="btn" type="button" data-demo-move="${move}"${off ? ' disabled' : ''}>${esc(label)}</button>`;
  const onward = at === count - 1 ? card.onward : undefined;
  const next = onward
    ? onward.map(({ href, label }, i) => `<a class="btn${i === 0 ? ' primary' : ''}" href="${esc(href)}">${esc(label)}</a>`).join('')
    : button('next', t('Далі'), at === count - 1);
  return `<header class="demo-card-head"><span class="demo-card-name">${esc(card.name)}<span class="demo-card-of"> · <span class="demo-card-count">${esc(card.counter)}</span></span></span>${card.close ? button('close', t('Закрити')) : ''}</header>
      ${card.body ? '<div class="demo-card-body">' : ''}<h3 class="demo-card-title">${esc(card.title)}</h3>
      <p class="demo-card-text">${esc(card.text)}</p>
      <div class="demo-card-extra"></div>${card.body ? '</div>' : ''}
      ${card.more ?? ''}<footer class="demo-card-foot${onward ? ' onward' : ''}">${button('prev', t('Назад'), at === 0)}${card.again ? button('again', t('Ще раз')) : ''}${card.footCounter ? `<span class="demo-card-foot-count" aria-hidden="true">${esc(card.counter)}</span>` : ''}${next}</footer>`;
}

/** The card for step `at` of a demonstration. */
export function demoCardHtml(entry: Pick<DemoEntry, 'title' | 'steps'>, at: number): string {
  const step = entry.steps[at]!;
  const count = entry.steps.length;
  return stepCardHtml({ name: entry.title, at, count, counter: demoCountLabel(at, count), title: step.title, text: step.text, close: true, again: true, footCounter: true, body: true });
}

export interface DemoElements {
  card: HTMLElement;
  menu: HTMLElement;
}

export class ShellDemos implements DemosControl {
  private readonly el: DemoElements;
  private readonly router: Router;
  /** Each section's demonstrations. */
  private readonly offers = new Map<string, readonly DemoEntry[]>();
  private shown: string | null = null;
  current: { id: string; step: number } | null = null;
  /** The entry open: its close() is called even when a new list without it has replaced the one it came in. */
  private entry: DemoEntry | null = null;
  /** Where focus was before the menu opened. */
  private opener: HTMLElement | null = null;
  /** Called when the list or the card changes: the TitleBlock, the panels and the keys' names follow. */
  private readonly changed: () => void;
  /** Called once a step is on the page, or the card is off it: the page is laid out for the room it has now. */
  private readonly settled: () => void;

  constructor(el: DemoElements, router: Router, changed: () => void, settled: () => void = () => undefined) {
    this.el = el;
    this.router = router;
    this.changed = changed;
    this.settled = settled;
    el.card.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-demo-move]');
      if (button && !button.disabled) this.move(button.dataset.demoMove as DemoMove);
    });
    el.menu.addEventListener('click', (event) => {
      const item = (event.target as Element).closest<HTMLElement>('[data-demo]');
      if (!item) return;
      this.showMenu(false);
      this.open(item.dataset.demo!);
    });
    // The menu is a menu: ↑ ↓ go through it, Esc closes it back onto its button.
    el.menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.showMenu(false);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const items = [...el.menu.querySelectorAll<HTMLElement>('[data-demo]')];
        const at = items.indexOf(event.target as HTMLElement);
        items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        // A list going down has no left or right: the arrows must not walk the catalogue to another page under it.
        event.preventDefault();
        event.stopPropagation();
      }
    });
    // Tabbing out of the menu closes it, as a menu does.
    el.menu.addEventListener('focusout', (event) => {
      const to = event.relatedTarget as Element | null;
      if (to && !el.menu.contains(to) && !to.closest?.('[data-action="demos"]')) this.showMenu(false);
    });
    el.menu.ownerDocument.addEventListener('pointerdown', (event) => {
      const target = event.target as Element;
      if (!el.menu.hidden && !el.menu.contains(target) && !target.closest?.('[data-action="demos"]')) this.showMenu(false);
    });
  }

  /** The demonstrations of the section shown. */
  private get list(): readonly DemoEntry[] {
    return (this.shown && this.offers.get(this.shown)) || [];
  }

  /** The section `id` is shown; called before it mounts. Another section's card closes. */
  show(id: string): void {
    // The page is laid out for the section that comes: the one that has left is asked for nothing more.
    if (this.shown !== id) this.closeCard(false, false);
    this.showMenu(false);
    this.shown = id;
  }

  offer(list: readonly DemoEntry[]): void {
    if (!this.shown) return;
    this.offers.set(this.shown, list);
    const same = this.current && list.find((d) => d.id === this.current!.id);
    if (same) this.entry = same;
    else if (this.current) this.closeCard(false);
    this.changed();
    this.fromRoute(this.router.current);
  }

  open(id: string | null, step = 0): void {
    if (id === null) {
      this.closeCard(true);
      return;
    }
    const entry = this.list.find((d) => d.id === id);
    if (!entry) return;
    if (this.current?.id !== id) this.router.replace({ query: demoQuery(this.router.current.query, id) });
    this.play(entry, Math.max(0, Math.min(entry.steps.length - 1, step)));
  }

  /** The address changed in the section shown: a demonstration it names opens, Back past it closes it. */
  fromRoute(route: Route): void {
    const id = demoFromRoute(route, this.list);
    if (id && this.current?.id !== id) this.open(id);
    else if (!id && this.current) this.closeCard(false);
  }

  /** The TitleBlock's action for the menu, or none when the page has no demonstrations. */
  action(): PageAction | null {
    const list = this.list;
    if (!list.length) return null;
    return { key: 'demos', label: demoMenuLabel(list.length), menu: this.el.menu.id, run: () => this.showMenu(this.el.menu.hidden !== false) };
  }

  get isOpen(): boolean {
    return this.current !== null;
  }

  /** Whether the step shown sends the visitor to the dash (DemoStep.dash). */
  get usesDash(): boolean {
    return (this.current && this.entry?.steps[this.current.step]?.dash) ?? false;
  }

  follow(step: number, words?: DemoStep): void {
    const entry = this.entry;
    if (!this.current || !entry) return;
    const count = entry.steps.length;
    const at = Math.max(0, Math.min(count - 1, step));
    const shown = words ?? entry.steps[at];
    this.current = { id: entry.id, step: at };
    const card = this.el.card;
    // A lab's steps come with its chunk: the card drawn for the one step meanwhile gets its counter and arrows now.
    card.classList.toggle('one-step', count < 2);
    const write = (selector: string, text: string): void => {
      const el = card.querySelector<HTMLElement>(selector);
      if (el && el.textContent !== text) el.textContent = text;
    };
    write('.demo-card-count', demoCountLabel(at, count));
    write('.demo-card-foot-count', demoCountLabel(at, count));
    if (shown) {
      write('.demo-card-title', shown.title);
      write('.demo-card-text', shown.text);
    }
    const prev = card.querySelector<HTMLButtonElement>('[data-demo-move="prev"]');
    const next = card.querySelector<HTMLButtonElement>('[data-demo-move="next"]');
    if (prev) prev.disabled = at === 0;
    if (next) next.disabled = at === count - 1;
    this.settled();
  }

  /** A key while the card is open: ← → step, Esc closes. False when the card is closed or the key is not one of them. */
  key(code: string): boolean {
    const move = this.current ? demoKeyMove(code) : null;
    if (!move) return false;
    this.move(move);
    return true;
  }

  /** Closes the card without touching the address: the page is left for a cover (the home page, a lost address). */
  dismiss(): void {
    this.showMenu(false);
    this.closeCard(false);
  }

  /** Closes the menu if it is open: Esc. */
  closeMenu(): boolean {
    if (this.el.menu.hidden) return false;
    this.showMenu(false);
    return true;
  }

  private move(move: DemoMove): void {
    const current = this.current;
    const entry = current && this.list.find((d) => d.id === current.id);
    if (!current || !entry) return;
    const next = demoStepAfter(current.step, entry.steps.length, move);
    if (next === null) this.closeCard(true);
    else this.play(entry, next);
  }

  private play(entry: DemoEntry, step: number): void {
    const card = this.el.card;
    const focusIn = card.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.demoMove : undefined;
    // Another demonstration from the menu while one is open: the section puts the page back from the first.
    const before = this.entry;
    if (before && before.id !== entry.id) {
      this.entry = null;
      before.close?.();
    }
    this.current = { id: entry.id, step };
    this.entry = entry;
    card.innerHTML = demoCardHtml(entry, step);
    card.classList.toggle('one-step', entry.steps.length < 2);
    card.setAttribute('aria-label', entry.title);
    card.hidden = false;
    document.body.classList.add('demo-open');
    // A button pressed keeps the focus across the card's redrawing, or the next one when it has gone inactive.
    if (focusIn) (card.querySelector<HTMLButtonElement>(`[data-demo-move="${focusIn}"]:not(:disabled)`) ?? card.querySelector<HTMLButtonElement>('[data-demo-move="again"]'))?.focus();
    // The title folds and the panel closes before the section lays its page out for the step.
    this.changed();
    entry.run(step, card.querySelector<HTMLElement>('.demo-card-extra')!);
    this.settled();
  }

  /**
   * Closes the card; `write` takes the demonstration out of the address too (not when the address closed it), `settle`
   * lays the page out again.
   */
  private closeCard(write: boolean, settle = true): void {
    const current = this.current;
    const entry = this.entry;
    if (!current) return;
    this.current = null;
    this.entry = null;
    const focused = this.el.card.contains(document.activeElement);
    document.body.classList.remove('demo-open');
    // The title and the panels are back before the section lays its page out again.
    this.changed();
    // The section first, while what it lent the card is still in the page: it takes it back.
    entry?.close?.();
    this.el.card.hidden = true;
    this.el.card.replaceChildren();
    if (write && this.router.current.query.demo === current.id) this.router.replace({ query: demoQuery(this.router.current.query, null) });
    this.changed();
    if (settle) this.settled();
    // Closed from the keyboard, the card hands the focus to the button that opens it again.
    if (write && focused) document.querySelector<HTMLElement>('[data-action="demos"]')?.focus({ preventScroll: true });
  }

  private showMenu(open: boolean): void {
    const menu = this.el.menu;
    if (open === !menu.hidden) return;
    if (!open) {
      menu.hidden = true;
      document.querySelector('[data-action="demos"]')?.setAttribute('aria-expanded', 'false');
      if (menu.contains(document.activeElement)) this.opener?.focus?.();
      return;
    }
    const button = document.querySelector<HTMLElement>('[data-action="demos"]');
    this.opener = (document.activeElement as HTMLElement | null) ?? button;
    menu.innerHTML = demoMenuHtml(this.list);
    // Under the button, inside the window; a list longer than the room below scrolls (tools.css). D while a card is open,
    // whose title has folded the button away: over the card.
    const rect = button?.getBoundingClientRect();
    const card = this.el.card.getBoundingClientRect();
    menu.hidden = false;
    menu.style.left = `${Math.max(8, Math.min(rect?.left ?? card.left, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.setProperty('--menu-top', `${rect ? rect.bottom + 4 : card.top}px`);
    button?.setAttribute('aria-expanded', 'true');
    menu.querySelector<HTMLElement>('[data-demo]')?.focus();
  }
}
