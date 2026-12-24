// The menu on the page: the sections in the top bar, the pages of the section shown over its page's name, 'Back to the
// car' when the visitor came from a car, and on a phone the sheet 'Sections' with all of them and the modes of a page.
// What it shows comes from menu-model.ts; this module only draws it (Tab stays in the open sheet: modal.ts).

import { t } from '../i18n/t.ts';
import { backForms, backLabel, backToCar, crumbTabs, menuItems, onCar, type CarPages, type MenuItem } from './menu-model.ts';
import { keepFocusInModals } from './modal.ts';
import type { SectionEntry } from './registry.ts';
import type { Router } from './router.ts';
import type { Route } from './routes.ts';
import type { MenuElements } from './skeleton.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

/** A section's item: a link, or its name with 'coming soon' while it has no page. */
export function itemHtml(item: MenuItem): string {
  if (item.href === null) return `<span class="soon">${esc(item.label)} <small>${t('готуємо')}</small></span>`;
  const current = item.current ? ' class="current" aria-current="page"' : '';
  return `<a href="${esc(item.href)}"${current} data-menu>${esc(item.label)}</a>`;
}

export function tabsHtml(item: Pick<MenuItem, 'tabs'>): string {
  return item.tabs.map((tab) => `<a href="${esc(tab.href)}"${tab.current ? ' class="current" aria-current="page"' : ''} data-menu>${esc(tab.label)}</a>`).join('');
}

/** A row that scrolls sideways (the section's tabs, a phone's chips or modes) brings the one shown to its start, unless it is in sight. */
export function showCurrent(row: Element): void {
  const current = row.querySelector('[aria-current], [aria-pressed="true"]');
  if (!current) return;
  if (row.scrollWidth <= row.clientWidth) return;
  const at = current.getBoundingClientRect();
  const box = row.getBoundingClientRect();
  if (at.left >= box.left && at.right <= box.right) return;
  row.scrollLeft = Math.max(0, row.scrollLeft + at.left - box.left - 8);
}

export class ShellMenu {
  private readonly el: MenuElements;
  private readonly sections: readonly SectionEntry[];
  private readonly router: Router;
  private readonly carPages: CarPages | undefined;
  /** What the menu was last drawn from, so that a route that changes nothing in it draws nothing. */
  private drawn = '';
  /** What the way back may say, from its whole label to the shortest. */
  private back: readonly string[] = [];
  items: MenuItem[] = [];

  constructor(el: MenuElements, sections: readonly SectionEntry[], router: Router, carPages?: CarPages) {
    this.el = el;
    this.sections = sections;
    this.router = router;
    this.carPages = carPages;
    el.back.textContent = t('← До авто');
    // The menu stands on every page, the home page's too, so Tab is kept inside every overlay from here.
    keepFocusInModals();
    el.sheetOpen.addEventListener('click', () => this.openSheet(true));
    // A page rewrites its own address without a route's change (a designer's code): the links are drawn from the address
    // of the moment as the pointer comes to them, and the sheet as it opens.
    for (const links of [el.nav, el.tabs]) links.addEventListener('pointerenter', () => this.update(this.router.current));
    el.sheetClose.addEventListener('click', () => this.openSheet(false));
    // A link to the page already shown changes no route, and the sheet must still close.
    el.sheetBody.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('a')) this.openSheet(false);
    });
  }

  get sheetOpen(): boolean {
    return !this.el.sheet.hidden;
  }

  /** Draws the menu for the route shown: which item and tab are current, the visitor's context on every link. */
  update(route: Route): void {
    const items = menuItems(this.sections, route, (hash) => this.router.link(hash, 'menu'), this.carPages);
    const back = backToCar(route);
    const on = back === null ? onCar(route) : null;
    const home = route.section === 'home';
    const key = JSON.stringify([items, back, on, home]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.items = items;
    const el = this.el;
    el.nav.innerHTML = items.map(itemHtml).join('');
    const here = items.find((item) => item.current);
    const crumbs = crumbTabs(here?.tabs ?? []);
    el.tabs.innerHTML = crumbs.length > 1 ? tabsHtml({ tabs: crumbs }) : '';
    el.tabs.hidden = el.tabs.innerHTML === '';
    // The same place says 'Back to the car' to a visitor who came from one, and 'On the car' on a page of a car's part.
    el.back.hidden = back === null && on === null;
    this.back = on ? [t('На авто: {car} · ціле авто', { car: on.name }), t('На авто: {car}', { car: on.name })] : backForms(route);
    if (back !== null) el.back.href = back;
    else if (on) el.back.href = on.href;
    el.sheetBody.innerHTML = [
      // The way home first, an item like the others: the top bar has no room for the site's name on a narrow phone.
      `<div class="sheet-section${home ? ' current' : ''}"><a class="sheet-home" href="#/"${home ? ' aria-current="page"' : ''}>${t('Головна')}</a></div>`,
      back !== null
        ? `<a class="sheet-back" href="${esc(back)}">${esc(backLabel(route))}</a>`
        : on
          ? `<a class="sheet-back" href="${esc(on.href)}">${esc(t('На авто: {car} · ціле авто', { car: on.name }))}</a>`
          : '',
      ...items.map((item) => `<div class="sheet-section${item.current ? ' current' : ''}">${itemHtml(item)}${item.tabs.length > 1 ? `<div class="sheet-tabs">${tabsHtml(item)}</div>` : ''}</div>`),
    ].join('');
    this.fit();
  }

  /**
   * Keeps the tabs of the section whole: where the row has no room for them and the way back, the way back takes fewer
   * words, with all of them in its tooltip. Between two panels too narrow for the tabs alone it is at its shortest and
   * the tabs scroll, with the current one in sight. Again when the row's width changes.
   */
  fit(): void {
    const { back, tabs } = this.el;
    const fits = (el: HTMLElement): boolean => el.scrollWidth <= el.clientWidth + 1;
    if (!back.hidden) {
      const whole = this.back[0]!;
      back.removeAttribute('data-shortest');
      for (const words of this.back) {
        back.textContent = words;
        if (fits(tabs) && fits(back)) break;
        back.toggleAttribute('data-shortest', words === this.back.at(-1));
      }
      if (back.textContent === whole) {
        back.removeAttribute('title');
        back.removeAttribute('aria-label');
      } else {
        back.title = whole;
        back.setAttribute('aria-label', whole);
      }
    }
    showCurrent(tabs);
  }

  /** Opens or closes the sheet of sections. Focus goes into it, and back to its button when it closes. */
  openSheet(open: boolean): void {
    const el = this.el;
    if (open === this.sheetOpen) return;
    if (open) {
      this.update(this.router.current);
      this.offerTable();
    }
    el.sheet.hidden = !open;
    el.sheetOpen.setAttribute('aria-expanded', String(open));
    // Focus goes to the page shown: its tab, else its section, else the first link. One selector list would take
    // whichever comes first in the sheet, and that is the section above its tabs.
    const body = el.sheetBody;
    if (open) (body.querySelector<HTMLElement>('.sheet-tabs a.current') ?? body.querySelector<HTMLElement>('a.current') ?? body.querySelector<HTMLElement>('a') ?? el.sheetClose).focus();
    else el.sheetOpen.focus();
  }

  /**
   * The page's table of everything its section has ("All engines: 132"), at the head of the sheet: a phone's top bar may
   * have no room for its button (shell.css), and the sheet is where a phone looks for the way elsewhere. The button
   * of the page shown is the one that is rendered: another section's or page's is hidden (section-dom.ts).
   */
  private offerTable(): void {
    const body = this.el.sheetBody;
    body.querySelector('.sheet-table')?.remove();
    // The top bar's, or the ItemNav's on a page on the shared regions (title-block.ts).
    const page = this.el.nav.closest?.('#app') ?? this.el.nav.closest?.('.topbar');
    const source = Array.from(page?.querySelectorAll<HTMLButtonElement>('.topbar .btn-catalogue, .item-all') ?? []).find((b) => !b.hidden && b.closest('[hidden]') === null);
    if (!source) return;
    const offer = document.createElement('button');
    offer.type = 'button';
    offer.className = 'btn btn-catalogue sheet-table';
    offer.textContent = source.textContent;
    offer.addEventListener('click', () => {
      this.openSheet(false);
      source.click();
    });
    const after = body.querySelector('.sheet-back') ?? body.querySelector('.sheet-home')?.parentElement;
    if (after) after.after(offer);
    else body.prepend(offer);
  }
}
