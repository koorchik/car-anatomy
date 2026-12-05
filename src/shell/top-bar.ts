// The top bar of every screen (the plan of one layout, TopBar): the site's name, the menu of sections, which becomes the
// button ☰ 'Sections' and its sheet where the bar has no room, '?' for the keys and the language. The shell's skeleton
// and the home page draw it from here, so both have the same bar; ShellMenu (menu.ts) fills the menu and the sheet from
// the sections' registry. The home page lives in the document beside the shell, so its copy names its ids with a prefix
// and the styles go by classes.

import './shell.css';
import './top-bar.css';
import { LANGUAGE_GROUP_LABEL, LANGUAGE_LABELS, locale, switchLocale, type Locale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';

export interface TopBarOptions {
  /** Put before every id: the home page's bar is in the document while the shell's is. */
  prefix?: string;
  /** The home page is shown: the site's name is the page. */
  home?: boolean;
  /** The page's own buttons at the bar's end: the shell's 'All …' and its panels' buttons. */
  end?: string;
}

/** The bar's markup. Without options it is the shell's, with the ids its code and the snapshots know. */
export function topBarHtml({ prefix = '', home = false, end = '' }: TopBarOptions = {}): string {
  return `<header class="topbar">
    <a class="brand" href="#/"${home ? ' aria-current="page"' : ''}>${t('Анатомія авто')}</a>
    <button class="btn sections-open" id="${prefix}sections-open" type="button" aria-haspopup="dialog" aria-controls="${prefix}sections-sheet" aria-label="${t('Розділи')}"><svg class="menu-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5h12M2 8h12M2 12.5h12" /></svg><span class="menu-word">${t('Розділи')}</span></button>
    <nav class="sections" id="${prefix}sections-nav" aria-label="${t('Розділи')}"></nav>
    <div class="grow"></div>
    <button class="btn keys-open" id="${prefix}keys-open" type="button" aria-haspopup="dialog" aria-controls="${prefix}keys-help" aria-label="${t('Усі клавіші')}" title="${t('Усі клавіші')} (?)">?</button>
    <div class="lang-switch" role="group" aria-label="${LANGUAGE_GROUP_LABEL}">
      <button type="button" data-lang="uk" lang="uk">${LANGUAGE_LABELS.uk}</button>
      <button type="button" data-lang="en" lang="en">${LANGUAGE_LABELS.en}</button>
    </div>${end}
  </header>`;
}

/** The sheet of sections a phone opens from ☰ 'Sections'; ShellMenu fills its body. */
export function sectionsSheetHtml(prefix = ''): string {
  return `<div class="sections-sheet" id="${prefix}sections-sheet" hidden role="dialog" aria-modal="true" aria-labelledby="${prefix}sections-sheet-title">
    <div class="sheet-head">
      <h2 id="${prefix}sections-sheet-title">${t('Розділи')}</h2>
      <button class="btn" id="${prefix}sections-close" type="button">${t('Закрити')}</button>
    </div>
    <nav class="sheet-body" id="${prefix}sections-sheet-body" aria-labelledby="${prefix}sections-sheet-title"></nav>
  </div>`;
}

/** The help of the keys '?'; the page fills its body (key-help.ts). */
export function keysHelpHtml(prefix = ''): string {
  return `<div class="keys-help" id="${prefix}keys-help" hidden role="dialog" aria-modal="true" aria-labelledby="${prefix}keys-help-title">
    <div class="keys-help-card">
      <div class="sheet-head">
        <h2 id="${prefix}keys-help-title">${t('Клавіші')}</h2>
        <button class="btn" id="${prefix}keys-help-close" type="button">${t('Закрити')}</button>
      </div>
      <div class="keys-help-body" id="${prefix}keys-help-body"></div>
    </div>
  </div>`;
}

/** Marks the language shown in the bar's switch and makes the other one switch to itself. */
export function wireLanguages(bar: ParentNode): void {
  for (const button of bar.querySelectorAll<HTMLButtonElement>('.lang-switch button')) {
    const language = button.dataset.lang as Locale;
    button.classList.toggle('active', language === locale);
    button.setAttribute('aria-pressed', String(language === locale));
    if (language !== locale) button.addEventListener('click', () => switchLocale(language));
  }
}
