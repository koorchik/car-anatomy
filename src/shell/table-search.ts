// The search and the line of groups at the head of a table 'All …' (catalogue-table.ts), which stay in sight as the
// table scrolls. The shell offers them on every table longer than a screenful, and draws the cards again as the visitor
// types: a card whose own name matches stays whole, another one keeps only its links that match. The matching is pure,
// so the tests search every section's table in Node.

import { t } from '../i18n/t.ts';
import type { CatalogueCardData, CatalogueTableData } from './catalogue.ts';
import { cardGroups, catalogueBodyHtml } from './catalogue-table.ts';
import type { TableView } from './router.ts';

/** A table with more things in it than this (things below) gets the search and the groups. */
export const SEARCH_FROM = 12;

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The Cyrillic letters whose capitals look like Latin ones (a ve ie i ka em en o er es te u kha), and those: I4 and M3 typed on a Ukrainian layout are found. */
const CYRILLIC = '\u0430\u0432\u0435\u0456\u043a\u043c\u043d\u043e\u0440\u0441\u0442\u0443\u0445';
const LATIN = 'abeikmhopctyx';

/** Words as they are compared: no case, no apostrophes, no accents on Latin letters (Citroën), no punctuation between them, a space before each. */
function plain(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[\u00c0-\u024f]/g, (c) => c.normalize('NFD')[0]!)
    .replace(/['’ʼ`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(new RegExp(`[${CYRILLIC}]`, 'g'), (c) => LATIN[CYRILLIC.indexOf(c)]!);
  return ` ${words.trim()}`;
}

/** Whether `text` (plain) has every word. A short one must begin a word, or 'i4' would be found inside others. */
const hasAll = (text: string, words: readonly string[]): boolean => words.every((word) => text.includes(word.length < 4 ? ` ${word}` : word));

/** The things cards hold: the links in them, and a card without links is one itself. */
const things = (cards: readonly CatalogueCardData[]): number => cards.reduce((n, card) => n + Math.max(1, card.links?.length ?? 0), 0);

/** Whether a table is long enough to be searched. */
export const searchable = (data: Pick<CatalogueTableData, 'cards'>): boolean => things(data.cards) > SEARCH_FROM;

/**
 * The cards that answer a query by their name, the line under it, their group or their links; every card for an empty
 * one. A card found by its own words keeps all its links, one found by a link ('BMW', 'S65') only those that match.
 */
export function findCards(cards: readonly CatalogueCardData[], query: string): CatalogueCardData[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (!words.length) return [...cards];
  return cards.flatMap((card) => {
    const own = plain([card.title, card.sub, card.group].filter(Boolean).join(' '));
    if (hasAll(own, words)) return [card];
    const links = (card.links ?? []).filter((link) => hasAll(own + plain(`${link.title} ${link.sub ?? ''}`), words));
    return links.length ? [{ ...card, links }] : [];
  });
}

/** The line of groups: a button for each, with the number of its cards. Empty when the cards have one group or none. */
export function groupsHtml(cards: readonly CatalogueCardData[]): string {
  const groups = cardGroups(cards).filter((g) => g.title);
  if (groups.length < 2) return '';
  return groups.map((g, i) => `<button class="chip" type="button" data-cat-group="${i}">${esc(g.title!)} <span>${g.cards.length}</span></button>`).join('');
}

/** The tools of a table: the search field, what it found, and the line of groups. */
export function tableToolsHtml(data: Pick<CatalogueTableData, 'cards'>): string {
  const name = t('Знайти в таблиці');
  return `<div class="table-search"><input type="search" id="table-search" placeholder="${name}" aria-label="${name}" autocomplete="off" spellcheck="false" enterkeyhint="search"><output id="table-found" for="table-search"></output></div>
      <div class="table-groups" id="table-groups" role="group" aria-label="${t('Групи таблиці')}">${groupsHtml(data.cards)}</div>`;
}

/** What a table shows for a query: the cards found under their groups, without the lines around them, or that there are none. */
export function foundHtml(cards: readonly CatalogueCardData[], query: string, current: Parameters<typeof catalogueBodyHtml>[1]): string {
  if (cards.length) return catalogueBodyHtml({ intro: '', cards }, current);
  return `<div class="cat-nothing"><p>${esc(t('За запитом «{query}» нічого немає.', { query: query.trim() }))}</p><button class="btn" type="button" data-cat-all>${t('Показати всі')}</button></div>`;
}

/** How many were found, as the table counts itself in 'All …: N' (`count`): its cards (the cars), or the examples in them. */
export const foundCount = (found: readonly CatalogueCardData[], all: readonly CatalogueCardData[], count: number): number =>
  count === all.length ? found.length : things(found);

export class TableSearch {
  private readonly tools: HTMLElement;
  private readonly body: HTMLElement;
  /** The table's box, which scrolls, and its head, which stays. */
  private readonly overlay: HTMLElement;
  private data: CatalogueTableData | null = null;
  private current: Parameters<typeof catalogueBodyHtml>[1] = null;
  private count = 0;
  private query = '';

  constructor(tools: HTMLElement, body: HTMLElement) {
    this.tools = tools;
    this.body = body;
    this.overlay = body.parentElement!;
    const head = tools.parentElement!;
    // What a group's button or the keyboard's focus brings into sight stops under the head, whatever lines it takes.
    new ResizeObserver(() => (this.overlay.style.scrollPaddingTop = `${head.offsetHeight + 8}px`)).observe(head);
    tools.addEventListener('input', () => this.find(this.input!.value));
    tools.addEventListener('keydown', (event) => this.key(event));
    tools.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-cat-group]');
      if (button) this.goTo(Number(button.dataset.catGroup));
    });
    body.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[data-cat-all]')) this.clear();
    });
  }

  /** A table has just been drawn (`count` is what its head says): its tools, and the query and the place it was left at. */
  fill(data: CatalogueTableData, count: number, current: Parameters<typeof catalogueBodyHtml>[1], view?: TableView): void {
    this.data = data;
    this.count = count;
    this.current = current;
    this.query = '';
    this.tools.hidden = !searchable(data);
    this.tools.innerHTML = this.tools.hidden ? '' : tableToolsHtml(data);
    if (view?.query && this.input) {
      this.input.value = view.query;
      this.find(view.query);
    }
    if (view) this.overlay.scrollTop = view.top;
  }

  /** What is typed and how far the table is scrolled, for Back to return to. */
  get view(): TableView {
    return { query: this.query, top: Math.round(this.overlay.scrollTop) };
  }

  private get input(): HTMLInputElement | null {
    return this.tools.querySelector('input');
  }

  private find(query: string): void {
    const { data } = this;
    if (!data) return;
    this.query = query;
    const cards = findCards(data.cards, query);
    const asked = query.trim() !== '';
    this.body.innerHTML = asked ? foundHtml(cards, query, this.current) : catalogueBodyHtml(data, this.current);
    this.tools.querySelector('#table-groups')!.innerHTML = groupsHtml(cards);
    this.tools.querySelector('#table-found')!.textContent = asked ? t('Знайдено: {n}', { n: foundCount(cards, data.cards, this.count) }) : '';
    this.overlay.scrollTop = 0;
  }

  private clear(): void {
    const { input } = this;
    if (!input) return;
    input.value = '';
    this.find('');
    input.focus();
  }

  /** In the search: Esc clears what is typed before it closes the table, Enter goes to the first thing found. */
  private key(event: KeyboardEvent): void {
    if (event.target !== this.input) return;
    if (event.key === 'Escape' && this.input!.value) {
      event.preventDefault();
      this.clear();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const { data } = this;
      const first = data && findCards(data.cards, this.query)[0];
      // A card found by its links: the first of them, and not the card, which opens its own example.
      const byLink = first && !data.cards.includes(first);
      this.body.querySelector<HTMLElement>(byLink || !first?.href ? 'a.cat-card-link' : 'a.cat-card-head')?.focus();
    }
  }

  private goTo(group: number): void {
    const heading = this.body.querySelectorAll<HTMLElement>('.cat-group')[group];
    if (!heading) return;
    // The keyboard goes on from the group, not from the line of buttons.
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
  }
}
