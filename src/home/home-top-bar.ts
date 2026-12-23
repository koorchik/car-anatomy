// The home page's top bar: the shell's own (src/shell/top-bar.ts) with its menu, its sheet of sections on a phone, «?»
// and the language, so the front door has the bar every other screen has. The shell is not loaded here (the home page
// comes without Three.js, src/main.ts), so the page wires the bar itself, with the shell's ShellMenu for the menu and
// the sheet. Its ids carry a prefix: the shell's skeleton is in the document too once a section has been opened.

import { t } from '../i18n/t.ts';
import { helpHtml, keyHelp } from '../shell/key-help.ts';
import { SHELL_KEYS, shellBindings } from '../shell/keys.ts';
import { ShellMenu } from '../shell/menu.ts';
import { keepFocusInModals } from '../shell/modal.ts';
import { SECTIONS } from '../shell/registry.ts';
import { router } from '../shell/router.ts';
import { keysHelpHtml, sectionsSheetHtml, topBarHtml, wireLanguages } from '../shell/top-bar.ts';
import { HOME_ROUTE } from './home-cards.ts';

const PREFIX = 'home-';

export function homeTopBarHtml(): string {
  return topBarHtml({ prefix: PREFIX, home: true });
}

/** The sheet of sections and the help of the keys, at the end of the page so that they cover it. */
export function homeOverlaysHtml(): string {
  return `${sectionsSheetHtml(PREFIX)}
  ${keysHelpHtml(PREFIX)}`;
}

/**
 * The help «?» of the home page: the keys every page of a section has. They do nothing here, where there is no model,
 * so the help says where they work; the page's own keys are «?» and Esc.
 */
export function homeHelpHtml(): string {
  const none = (): void => {};
  const bindings = shellBindings({ close: none, view: none, currentView: () => 'xray', help: none });
  return `<p class="keys-help-lead">${t('Ці клавіші працюють на сторінках розділів, де є модель.')}</p>${helpHtml(keyHelp([SHELL_KEYS], () => bindings))}`;
}

export class HomeTopBar {
  private readonly root: HTMLElement;
  private readonly menu: ShellMenu;
  private readonly help: HTMLElement;
  private readonly helpClose: HTMLElement;
  private focusBeforeHelp: HTMLElement | null = null;

  /** Wires the bar and its overlays inside `root`, the home page, after their markup has been put in it. */
  constructor(root: HTMLElement) {
    this.root = root;
    const $ = <T extends HTMLElement = HTMLElement>(id: string): T => root.querySelector<T>(`#${PREFIX}${id}`)!;
    this.menu = new ShellMenu(
      {
        nav: $('sections-nav'),
        // The home page has no tabs over a page's name and no way back to a car: the menu writes those to nowhere.
        tabs: document.createElement('nav'),
        back: document.createElement('a'),
        sheet: $('sections-sheet'),
        sheetBody: $('sections-sheet-body'),
        sheetOpen: $('sections-open'),
        sheetClose: $('sections-close'),
      },
      SECTIONS,
      router,
    );
    this.menu.update(HOME_ROUTE);
    const bar = root.querySelector<HTMLElement>('.topbar')!;
    wireLanguages(bar);
    this.help = $('keys-help');
    this.helpClose = $('keys-help-close');
    $('keys-open').addEventListener('click', () => this.showHelp(true));
    this.helpClose.addEventListener('click', () => this.showHelp(false));
    this.help.addEventListener('click', (event) => {
      if (event.target === this.help) this.showHelp(false);
    });
    window.addEventListener('keydown', (event) => this.key(event));
    keepFocusInModals();
  }

  /** «?» opens the help and Esc closes what is open, while the home page is shown. */
  private key(event: KeyboardEvent): void {
    if (this.root.hidden || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape') {
      if (!this.help.hidden) this.showHelp(false);
      else if (this.menu.sheetOpen) this.menu.openSheet(false);
      return;
    }
    const target = event.target as HTMLElement | null;
    if (event.key === '?' && !(target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable)) this.showHelp(true);
  }

  private showHelp(on: boolean): void {
    if (on === !this.help.hidden) return;
    if (on) {
      this.root.querySelector<HTMLElement>(`#${PREFIX}keys-help-body`)!.innerHTML = homeHelpHtml();
      this.focusBeforeHelp = document.activeElement as HTMLElement | null;
    }
    this.help.hidden = !on;
    if (on) this.helpClose.focus();
    else this.focusBeforeHelp?.focus?.();
  }

  /** Closes the sheet and the help: a link of the page has been followed. */
  close(): void {
    this.showHelp(false);
    this.menu.openSheet(false);
  }
}
