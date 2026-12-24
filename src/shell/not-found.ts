// The card for an address nobody shows: 'no such page' (no section claims it, or its section has no such item: a mistyped
// engine, lacksPage), or, for a section still in the making, that it is coming. It never quietly shows the section's
// first page instead, and it leads to every section of the menu, the address's own first.

import { t } from '../i18n/t.ts';
import { itemHtml, tabsHtml } from './menu.ts';
import { MENU_ORDER, type MenuItem } from './menu-model.ts';
import type { Route } from './routes.ts';

export class NotFound {
  private readonly root: HTMLElement;
  /** The page's parts the card has taken out of the keyboard's reach. */
  private covered: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
  }

  /** Shows the card for `route` with the menu's items as its links; null hides it. */
  show(route: Route | null, items: readonly MenuItem[] = []): void {
    this.cover(route !== null);
    this.root.hidden = route === null;
    this.root.querySelector('.not-found-retry')?.remove();
    if (!route) return;
    const own = (MENU_ORDER as readonly string[]).includes(route.section) ? items.find((item) => item.id === route.section) : undefined;
    const coming = own !== undefined && own.href === null;
    const $ = (id: string): HTMLElement => this.root.querySelector<HTMLElement>(`#${id}`)!;
    $('not-found-title').textContent = coming ? t('Цей розділ ще готуємо') : t('Такої сторінки немає');
    // The tab would otherwise keep the name of the page left behind the card.
    document.title = coming ? t('Цей розділ ще готуємо. Анатомія авто') : t('Такої сторінки немає. Анатомія авто');
    $('not-found-text').textContent = coming
      ? t('Сторінки цього розділу ще не готові. Поки що можна подивитися інші:')
      : t('За цією адресою нічого немає: можливо, посилання застаріло або в ньому помилка. Ось що є на сайті:');
    $('not-found-links').innerHTML = (own ? [own, ...items.filter((item) => item !== own)] : [...items])
      .filter((item) => item !== own || !coming)
      .map((item) => `<div class="not-found-item">${itemHtml(item)}${item.tabs.length > 1 ? `<div class="not-found-tabs">${tabsHtml(item)}</div>` : ''}</div>`)
      .join('');
    this.root.querySelector<HTMLElement>('.not-found-links a')?.focus({ preventScroll: true });
  }

  /** The page under the card takes no focus and is not read out, as under the home page. */
  private cover(on: boolean): void {
    for (const el of this.covered) el.inert = false;
    this.covered = on ? [...(this.root.parentElement?.children ?? [])].filter((el): el is HTMLElement => el !== this.root && !(el as HTMLElement).inert) : [];
    for (const el of this.covered) el.inert = true;
  }

  /** The same card for the home page that did not come: a button that tries again, and the links that work without it. */
  showFailed(route: Route, items: readonly MenuItem[], retry: () => void): void {
    this.show(route, items);
    document.title = t('Анатомія авто');
    this.root.querySelector('#not-found-title')!.textContent = t('Головна сторінка не завантажилася');
    const text = this.root.querySelector('#not-found-text')!;
    text.textContent = t('Перевір з’єднання й спробуй ще раз або відкрий іншу сторінку:');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn not-found-retry';
    button.textContent = t('Спробувати ще раз');
    button.addEventListener('click', retry);
    text.after(button);
    button.focus({ preventScroll: true });
  }
}
