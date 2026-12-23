// The block over the stage on every page (the plan of one layout, TitleBlock): Crumbs, the page's h1, the line under
// it, ItemNav, VariantList, ModeTabs and PageActions, always in that order; a row with nothing to show takes no room.
// The section gives its name, line, modes and actions (ctx.title.set); the shell adds the rest from the section's
// catalogue in the registry, so no section draws navigation of its own. titleBlockHtml() is pure for the tests;
// TitleBlock puts it on the page, rewriting only the rows that changed.

import { t } from '../i18n/t.ts';
import type { PageKind } from './catalogue.ts';
import type { MenuTab } from './menu-model.ts';
import { tabsHtml } from './menu.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A mode of the page (ModeTabs): the engine's 'Overview / Dyno', the car's 'Overview / On the lift / Drive / Lap'. */
export interface PageMode {
  key: string;
  label: string;
  href: string;
  current: boolean;
  /** Why the mode cannot be chosen now; the tab is shown inactive with this as its hint. */
  disabled?: string;
  /**
   * The mode changes the page in place and makes no history entry (Router.swap), as in a designer, whose edits make
   * none: Back leaves the page instead of bringing back the design an older entry holds.
   */
  replace?: boolean;
}

/** A button of the page's own (PageActions): the demonstrations' menu (key 'demos', D opens it), a page's window. */
export interface PageAction {
  key: string;
  label: string;
  run(): void;
  pressed?: boolean;
  /** The page's main action, drawn orange (.btn.primary): a designer's 'Put in the car'. */
  primary?: boolean;
  /** The id of the menu the button opens (the demonstrations'): a screen reader hears that it opens one, and whether it is open. */
  menu?: string;
  /**
   * Drawn as a chip (the shared .chip), in one row with the chips next to it that carry the same name: the row's name
   * for a screen reader ('Car systems'). Left out, the action is a button.
   */
  chips?: string;
}

/** A neighbour on a page's own list (TitleState.walk). */
export interface WalkLink {
  /** `#/…`, through formatRoute. */
  href: string;
  title: string;
}

/** What a page calls the neighbours of its own list (TitleState.walk) where they are not the catalogue's items: a route's steps. */
export interface WalkWords {
  /** On the buttons: 'Previous' and 'Next' in the word's own gender. */
  prev: string;
  next: string;
  /** For a screen reader and the buttons' hints: 'Previous step'. */
  prevItem: string;
  nextItem: string;
  /** What ← → do, in the help «?», and in the line of hints over the stage. */
  either: string;
  other: string;
}

/** What a section says about the page it shows (SectionContext.title). */
export interface TitleState {
  title: string;
  /** Markup allowed: the engine's link in the line under a gearbox's name. */
  sub?: string;
  modes?: PageMode[];
  /** What the modes are called when they become a list: 'Scene'. */
  modeLabel?: string;
  actions?: PageAction[];
  /**
   * The page's own list, which ItemNav's '‹ Previous / Next ›' and ← → walk in place of the catalogue's: the oil on
   * track goes through its engines in their cars, the comparison of drives through the cars it races. A list with ends
   * (a route's steps) leaves out the side that leads nowhere, and `words` name neighbours that are not the section's items.
   */
  walk?: { prev?: WalkLink; next?: WalkLink; words?: WalkWords };
}

/** ItemNav as drawn: the neighbours on a catalogue page, 'All …: N' on every page, the designer where there is one. */
export interface ItemNavModel {
  kind: PageKind;
  /** The group's name for a screen reader: 'Engines: previous and next'. */
  label: string;
  prev?: { href: string; text: string; label: string };
  next?: { href: string; text: string; label: string };
  all: { text: string };
  designer?: { href: string };
}

export interface VariantModel {
  href: string;
  title: string;
  current: boolean;
}

/** Everything the block shows, for titleBlockHtml(). */
export interface TitleBlockModel {
  crumbs?: { back?: { href: string; label: string }; tabs: MenuTab[] };
  title: string;
  sub?: string;
  nav?: ItemNavModel;
  variants?: { label: string; list: VariantModel[] };
  modes?: PageMode[];
  modeLabel?: string;
  actions?: PageAction[];
}

/** More modes than this become a list behind one button. */
export const MAX_MODE_TABS = 6;

/** How long the reason for an inactive mode tapped stays under the tabs, ms (as the speeds' reason, time.ts). */
const MODE_WHY_MS = 6000;

export const REGIONS = ['crumbs', 'title', 'sub', 'item-nav', 'variants', 'modes', 'actions'] as const;
export type Region = (typeof REGIONS)[number];

export function crumbsHtml(crumbs: NonNullable<TitleBlockModel['crumbs']>): string {
  const back = crumbs.back ? `<a class="back-to-car" href="${esc(crumbs.back.href)}">${esc(crumbs.back.label)}</a>` : '';
  const tabs = crumbs.tabs.length > 1 ? `<nav class="subtabs" aria-label="${esc(t('Сторінки розділу'))}">${tabsHtml({ tabs: crumbs.tabs })}</nav>` : '';
  return back || tabs ? `<div class="title-nav" data-region="crumbs">${back}${tabs}</div>` : '';
}

export function itemNavHtml(nav: ItemNavModel): string {
  const step = (side: 'prev' | 'next', link: NonNullable<ItemNavModel['prev']>): string =>
    `<a class="btn item-${side}" href="${esc(link.href)}" rel="${side}" aria-label="${esc(link.label)}" title="${esc(link.label)}">${side === 'prev' ? '‹ ' : ''}<span class="item-word">${esc(link.text)}</span>${side === 'next' ? ' ›' : ''}</a>`;
  const parts = [
    nav.prev ? step('prev', nav.prev) : '',
    `<button class="btn btn-catalogue item-all" type="button" data-open-table aria-haspopup="dialog" aria-controls="table-overlay">${esc(nav.all.text)}</button>`,
    nav.next ? step('next', nav.next) : '',
    nav.designer ? `<a class="btn link item-designer" href="${esc(nav.designer.href)}">${esc(t('✎ Змінити в конструкторі'))}</a>` : '',
  ];
  return `<nav class="item-nav" data-region="item-nav" aria-label="${esc(nav.label)}">${parts.join('')}</nav>`;
}

export function variantsHtml(variants: NonNullable<TitleBlockModel['variants']>): string {
  if (variants.list.length < 2) return '';
  const chips = variants.list.map((v) => `<a class="chip" href="${esc(v.href)}"${v.current ? ' aria-current="true"' : ''}>${esc(v.title)}</a>`).join('');
  return `<nav class="variant-chips" data-region="variants" aria-label="${esc(variants.label)}">${chips}</nav>`;
}

export function modesHtml(modes: readonly PageMode[], label = t('Режим')): string {
  if (modes.length < 2) return '';
  const link = (m: PageMode, attrs = ''): string =>
    m.disabled
      ? `<a role="link" aria-disabled="true" tabindex="0" title="${esc(m.disabled)}"${attrs}>${esc(m.label)}</a>`
      : `<a href="${esc(m.href)}"${m.current ? ' aria-current="page"' : ''}${m.replace ? ' data-replace' : ''}${attrs}>${esc(m.label)}</a>`;
  if (modes.length <= MAX_MODE_TABS) return `<div class="segmented mode-tabs" data-region="modes" role="group" aria-label="${esc(label)}">${modes.map((m) => link(m)).join('')}</div>`;
  const current = modes.find((m) => m.current) ?? modes[0]!;
  const options = modes.map((m) => `<li role="option" aria-selected="${m.current}">${link(m)}</li>`).join('');
  return `<div class="mode-menu" data-region="modes"><button class="btn mode-menu-open" type="button" aria-haspopup="listbox" aria-expanded="false">${esc(label)}: ${esc(current.label)} ▾</button><ul class="mode-menu-list" role="listbox" aria-label="${esc(label)}" hidden>${options}</ul></div>`;
}

export function actionsHtml(actions: readonly PageAction[]): string {
  if (!actions.length) return '';
  const button = (a: PageAction): string =>
    `<button class="${a.chips === undefined ? `btn${a.primary ? ' primary' : ''}` : 'chip'}" type="button" data-action="${esc(a.key)}"${a.pressed === undefined ? '' : ` aria-pressed="${a.pressed}"`}${a.menu ? ` aria-haspopup="menu" aria-expanded="false" aria-controls="${esc(a.menu)}"` : ''}>${esc(a.label)}</button>`;
  // Chips next to each other under one name go into one row of their own.
  const parts: string[] = [];
  for (let i = 0; i < actions.length; ) {
    const row = actions[i]!.chips;
    if (row === undefined) {
      parts.push(button(actions[i++]!));
      continue;
    }
    let j = i;
    while (j < actions.length && actions[j]!.chips === row) j++;
    parts.push(`<div class="action-chips" role="group" aria-label="${esc(row)}">${actions.slice(i, j).map(button).join('')}</div>`);
    i = j;
  }
  return `<div class="page-actions" data-region="actions">${parts.join('')}</div>`;
}

/** Each row's markup, '' for a row with nothing to show. */
export function regionsHtml(model: TitleBlockModel): Record<Region, string> {
  return {
    crumbs: model.crumbs ? crumbsHtml(model.crumbs) : '',
    title: `<h1 data-region="title">${esc(model.title)}</h1>`,
    sub: model.sub ? `<p class="title-sub" data-region="sub">${model.sub}</p>` : '',
    'item-nav': model.nav ? itemNavHtml(model.nav) : '',
    variants: model.variants ? variantsHtml(model.variants) : '',
    modes: model.modes ? modesHtml(model.modes, model.modeLabel) : '',
    actions: model.actions ? actionsHtml(model.actions) : '',
  };
}

/** The whole block, its rows in their fixed order. */
export function titleBlockHtml(model: TitleBlockModel): string {
  const rows = regionsHtml(model);
  return `<div class="title-block" data-region="title-block">${REGIONS.map((r) => rows[r]).join('')}</div>`;
}

/**
 * A row that scrolls brings the one shown into sight: a phone's chips and modes go sideways, to the start of the row,
 * and a desktop's chips that wrap onto more rows than are shown go down.
 */
function showCurrent(row: Element): void {
  const current = row.querySelector('[aria-current]');
  if (!current) return;
  if (row.scrollHeight > row.clientHeight) {
    row.scrollTop = Math.max(0, row.scrollTop + current.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom);
  }
  if (row.scrollWidth <= row.clientWidth) return;
  row.scrollLeft = Math.max(0, row.scrollLeft + current.getBoundingClientRect().left - row.getBoundingClientRect().left - 8);
}

/**
 * Which of a row's links and buttons has focus, to find its like in the row written again: an action by its key, a
 * neighbour by its side, anything else (a chip, a mode, 'All …') by its place, since its address follows the page's.
 */
export interface FocusKey {
  action?: string;
  rel?: string;
  at: number;
}

/** What focusKey and focusAgain need of an element, for the tests. */
type FocusItem = Pick<HTMLElement, 'dataset' | 'getAttribute'>;

export function focusKey(items: readonly FocusItem[], focused: unknown): FocusKey | null {
  const at = items.findIndex((el) => el === focused);
  if (at < 0) return null;
  return { action: items[at]!.dataset.action, rel: items[at]!.getAttribute('rel') ?? undefined, at };
}

/** The like of what had focus among the row's new items; a list's end has no neighbour on that side, so the other one. */
export function focusAgain<T extends FocusItem>(items: readonly T[], key: FocusKey): T | undefined {
  if (key.action !== undefined) return items.find((el) => el.dataset.action === key.action);
  if (key.rel !== undefined) return items.find((el) => el.getAttribute('rel') === key.rel) ?? items.find((el) => el.getAttribute('rel') !== null);
  return items[Math.min(key.at, items.length - 1)];
}

const itemsOf = (row: Element | null | undefined): HTMLElement[] => (row ? [...row.querySelectorAll<HTMLElement>('a, button')] : []);

/**
 * The block on the page: the rows after the Crumbs (which the menu keeps, menu.ts) in a container of the skeleton. Only
 * a row whose markup changed is written again, so a link under the pointer or in focus stays put when another row
 * changes. Clicks on the actions and the list of modes are handled here.
 */
export class TitleBlock {
  private readonly el: HTMLElement;
  private readonly drawn = new Map<Region, { html: string; node: Element | null }>();
  private actions: readonly PageAction[] = [];
  /** The reason shown under the tabs for an inactive mode tapped, and the timer that takes it away. */
  private why: { node: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;
  /** The focus a row taken away had, for the same row of the page that comes in its place (a section's pages change). */
  private lostFocus: { region: Region; key: FocusKey } | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    el.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const action = target.closest<HTMLElement>('[data-action]');
      if (action) {
        this.actions.find((a) => a.key === action.dataset.action)?.run();
        return;
      }
      // An inactive mode says why under the tabs: its hint shows only under a mouse, never on a phone.
      const off = target.closest<HTMLElement>('.mode-tabs a[aria-disabled="true"]');
      if (off) {
        this.explainMode(off);
        return;
      }
      const open = target.closest<HTMLButtonElement>('.mode-menu-open');
      if (open) this.openModes(open.getAttribute('aria-expanded') !== 'true');
      else if (target.closest('.mode-menu-list a')) {
        this.openModes(false);
        this.el.querySelector<HTMLElement>('.mode-menu-open')?.focus();
      }
    });
    // An inactive tab stays reachable from the keyboard, and Enter or Space says why, as a tap does. The list of modes
    // is a listbox: ↑ ↓ go through it, Esc closes it back onto its button. Both are taken here, before the shell's keys
    // (on the window) would give Space and ↑ to the gas and Esc to the part's card.
    el.addEventListener('keydown', (event) => {
      const off = (event.target as HTMLElement).closest?.<HTMLElement>('.mode-tabs a[aria-disabled="true"]');
      if (off && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        this.explainMode(off);
        return;
      }
      const list = this.el.querySelector<HTMLElement>('.mode-menu-list');
      if (!list || list.hidden || !list.contains(event.target as Node)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        this.openModes(false);
        this.el.querySelector<HTMLElement>('.mode-menu-open')?.focus();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const links = [...list.querySelectorAll<HTMLElement>('a[href]')];
        const at = links.indexOf(event.target as HTMLElement);
        links[(at + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
      }
    });
    // Tabbing out of the list closes it, as the demonstrations' menu does.
    el.addEventListener('focusout', (event) => {
      const to = event.relatedTarget as Element | null;
      if (to && (event.target as Element).closest('.mode-menu') && !to.closest('.mode-menu')) this.openModes(false);
    });
    // A click anywhere else closes the list, as a menu does.
    el.ownerDocument.addEventListener('pointerdown', (event) => {
      this.lostFocus = null;
      if (!(event.target as Element).closest?.('.mode-menu')) this.openModes(false);
    });
  }

  /** Draws the rows from h1 on; null clears the block, for a page that draws its own name still. */
  render(model: TitleBlockModel | null): void {
    this.el.hidden = model === null;
    this.actions = model?.actions ?? [];
    const rows = model ? regionsHtml({ ...model, crumbs: undefined }) : null;
    // A reason shown for an inactive mode belongs to the tabs it was shown under: tabs written again take it away.
    if ((this.drawn.get('modes')?.html ?? '') !== (rows?.modes ?? '')) this.explainMode(null);
    let after: Element | null = null;
    for (const region of REGIONS) {
      if (region === 'crumbs') continue;
      const html = rows?.[region] ?? '';
      const was = this.drawn.get(region);
      if (was && was.html === html) {
        after = was.node ?? after;
        continue;
      }
      // What was pressed from the keyboard keeps the focus when its row is written again: a chip toggled, the next
      // engine, a mode. A row that goes with its page leaves it to the same row of the next one, unless focus has moved on.
      const key = focusKey(itemsOf(was?.node), document.activeElement);
      if (key) this.lostFocus = { region, key };
      else if (this.lostFocus && document.activeElement !== document.body) this.lostFocus = null;
      was?.node?.remove();
      let node: Element | null = null;
      if (html) {
        const holder = document.createElement('div');
        holder.innerHTML = html;
        node = holder.firstElementChild;
        if (node) {
          if (after) after.after(node);
          else this.el.prepend(node);
          if (region === 'variants' || region === 'modes') showCurrent(node);
          if (this.lostFocus?.region === region) {
            focusAgain(itemsOf(node), this.lostFocus.key)?.focus();
            this.lostFocus = null;
          }
        }
      }
      this.drawn.set(region, { html, node });
      after = node ?? after;
    }
    // A row written again after the tabs went in between them and the reason under them.
    if (this.why) this.drawn.get('modes')?.node?.after(this.why.node);
  }

  /** Runs the action under `key` (D runs the demonstrations'); false when the page has none. */
  run(key: string): boolean {
    const action = this.actions.find((a) => a.key === key);
    action?.run();
    return action !== undefined;
  }

  /** Shows why inactive mode `tab` cannot be chosen under the tabs, for a few seconds; null takes the reason away. */
  private explainMode(tab: HTMLElement | null): void {
    if (this.why) {
      clearTimeout(this.why.timer);
      this.why.node.remove();
      this.why = null;
    }
    const tabs = tab?.closest('.mode-tabs');
    if (!tab?.title || !tabs) return;
    const node = document.createElement('p');
    node.className = 'mode-why';
    node.setAttribute('role', 'status');
    node.textContent = tab.title;
    tabs.after(node);
    this.why = { node, timer: setTimeout(() => this.explainMode(null), MODE_WHY_MS) };
  }

  private openModes(open: boolean): void {
    const button = this.el.querySelector<HTMLButtonElement>('.mode-menu-open');
    const list = this.el.querySelector<HTMLElement>('.mode-menu-list');
    if (!button || !list) return;
    button.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
    if (open) {
      // The list scrolls inside the screen however low it is (regions.css), and on a phone held sideways, whose row of
      // navigation scrolls, it stands over the page at the button's place (phone.css).
      const box = button.getBoundingClientRect();
      list.style.setProperty('--mode-menu-top', `${Math.round(box.bottom + 4)}px`);
      list.style.setProperty('--mode-menu-left', `${Math.round(Math.max(8, Math.min(box.left, window.innerWidth - list.offsetWidth - 8)))}px`);
    }
    // The mode shown takes focus, else the first: a selector list would give whichever comes first in the list.
    if (open) (list.querySelector<HTMLElement>('[aria-selected="true"] a[href]') ?? list.querySelector<HTMLElement>('a[href]'))?.focus();
  }
}
