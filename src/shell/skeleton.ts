// The page's skeleton: the top bar, the stage, the panels and the overlays every page has, with the places sections
// fill (ShellSlots). The ids and classes are the ones the page has always had, and the snapshots of the engine pages
// compare the DOM exactly, whitespace included: a section's markup carries the whitespace up to the next element of
// the skeleton, which is why some closing tags here look indented one step too far. The menu, its tabs and the sheet
// of sections on a phone are empty here: menu.ts fills them from the sections' registry.

import { LANGUAGE_GROUP_LABEL, LANGUAGE_LABELS } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { modelNoteHtml, modelsAboutHtml } from './model-note.ts';
import { timeButtons } from './time.ts';
import { toolRowHtml } from './tool-row.ts';
import type { ShellSlots, Slot, TableOverlay } from './section.ts';

export function skeletonHtml(): string {
  return `
  <div class="backdrop"></div>
  <canvas class="stage-canvas" id="stage" aria-label="${t('Тривимірна модель. Перетягуй, щоб обертати, коліщатком наближай.')}"></canvas>

  <header class="topbar">
    <a class="brand" href="#/">${t('Анатомія авто')}</a>
    <button class="btn" id="sections-open" type="button" aria-haspopup="dialog" aria-controls="sections-sheet" aria-label="${t('Розділи')}"><svg class="menu-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3.5h12M2 8h12M2 12.5h12" /></svg><span class="menu-word">${t('Розділи')}</span></button>
    <nav class="sections" id="sections-nav" aria-label="${t('Розділи')}"></nav>
    <div class="grow"></div>
    <div class="lang-switch" role="group" aria-label="${LANGUAGE_GROUP_LABEL}">
      <button type="button" data-lang="uk" lang="uk">${LANGUAGE_LABELS.uk}</button>
      <button type="button" data-lang="en" lang="en">${LANGUAGE_LABELS.en}</button>
    </div>
    <button class="btn btn-catalogue" id="open-table" type="button" aria-haspopup="dialog" aria-controls="table-overlay" hidden><span class="btn-word"></span><span class="btn-count"></span></button>
    <button class="btn" id="results-open" type="button" hidden>${t('Показники')}</button>
    <button class="btn" id="panel-open" type="button" hidden>${t('Про двигун')}</button>
  </header>

  <div class="engine-name" data-region="title-block"><div class="title-nav" data-region="crumbs"><a class="back-to-car" id="back-to-car" hidden></a><nav class="subtabs" id="subtabs" aria-label="${t('Сторінки розділу')}"></nav></div><div class="title-shared shared-ui" id="title-shared" hidden></div><div class="section-loading" id="section-loading" role="status" hidden></div></div>

  ${toolRowHtml({ solid: t('Двигун'), time: timeButtons({ modes: ['slow', 'readable', 'real'] }, 'readable') })}

  <div class="hint" id="hint"></div>
  <div class="stage-loading" id="stage-loading" hidden>${t('Завантажую…')}</div>
  <div class="scale-bar" title="${t('У межах однієї сторінки всі двигуни показано в однаковому масштабі')}">
    <span class="scale-line" id="scale-line"></span>
    <span id="scale-label"></span>
  </div>
  <div class="status-cards" id="status-cards" data-region="status-cards" hidden><button class="status-strip" id="status-strip" type="button" aria-expanded="false" aria-controls="status-list"></button><div class="status-list" id="status-list"></div></div>
  <section class="demo-card" id="demo-card" data-region="demo-card" role="region" aria-live="polite" hidden></section>
  <ul class="demo-menu" id="demo-menu" role="menu" aria-label="${t('Демонстрації')}" hidden></ul>
  <div class="part-card" id="part-card" hidden></div>
  <div class="part-tip" id="part-tip" hidden></div>
  <div class="parts-callout" id="parts-callout" hidden></div>
  <div class="tooltip" id="tooltip" hidden></div>

  <button class="btn panel-toggle" id="panel-toggle-closed" type="button" hidden>${t('Про двигун')}</button>
  <aside class="panel" id="panel" aria-label="${t('Про двигун')}">
    <div class="panel-head">
      <h2 id="panel-title"></h2>
      <button class="btn" id="panel-close" type="button">${t('Сховати')}</button>
    </div>
    <div class="segmented panel-tabs shared-ui" id="panel-tabs" role="tablist" hidden></div>
    <div class="panel-loading" id="panel-loading" hidden><h2 id="panel-loading-title"></h2></div>
    ${modelNoteHtml()}
    </aside>

  <aside class="results-panel" id="results-panel" aria-label="${t('Показники двигуна')}" hidden>
    <div class="panel-head results-head">
      <h2>${t('Показники')}</h2>
      <button class="btn" id="results-close" type="button">${t('Закрити')}</button>
    </div>
    </aside>

  <footer class="dash"></footer>

  <div class="table-overlay" id="table-overlay" hidden role="dialog" aria-modal="true" aria-label="${t('Усі двигуни')}">
    <div class="table-head">
      <div class="cat-head-text" id="table-head-text"></div>
      <button class="btn" id="table-close" type="button">${t('Закрити')}</button>
    </div>
    <div class="table-scroll" id="table-body"></div>
  </div>

  <div class="sections-sheet" id="sections-sheet" hidden role="dialog" aria-modal="true" aria-labelledby="sections-sheet-title">
    <div class="sheet-head">
      <h2 id="sections-sheet-title">${t('Розділи')}</h2>
      <button class="btn" id="sections-close" type="button">${t('Закрити')}</button>
    </div>
    <nav class="sheet-body" id="sections-sheet-body" aria-labelledby="sections-sheet-title"></nav>
  </div>

  <div class="keys-help" id="keys-help" hidden role="dialog" aria-modal="true" aria-labelledby="keys-help-title">
    <div class="keys-help-card">
      <div class="sheet-head">
        <h2 id="keys-help-title">${t('Клавіші')}</h2>
        <button class="btn" id="keys-help-close" type="button">${t('Закрити')}</button>
      </div>
      <div class="keys-help-body" id="keys-help-body"></div>
    </div>
  </div>

  <div class="keys-help models-about" id="models-about" hidden role="dialog" aria-modal="true" aria-labelledby="models-about-title">
    <div class="keys-help-card models-about-card">
      <div class="sheet-head">
        <h2 id="models-about-title">${t('Як влаштовані моделі на сайті')}</h2>
        <button class="btn" id="models-about-close" type="button">${t('Закрити')}</button>
      </div>
      <div class="models-about-body">${modelsAboutHtml()}
      </div>
    </div>
  </div>

  <div class="not-found" id="not-found" hidden>
    <div class="not-found-card">
      <a class="brand" href="#/">${t('Анатомія авто')}</a>
      <h1 id="not-found-title"></h1>
      <p id="not-found-text"></p>
      <nav class="not-found-links" id="not-found-links" aria-label="${t('Розділи')}"></nav>
    </div>
  </div>
`;
}

/** Content goes into `parent` before `before`, or at its end. */
class Place implements Slot {
  readonly parent: HTMLElement;
  private readonly before: Element | null;

  constructor(parent: HTMLElement, before: Element | null = null) {
    this.parent = parent;
    this.before = before;
  }

  add(...content: Array<string | Node>): void {
    for (const item of content) {
      if (typeof item !== 'string') this.parent.insertBefore(item, this.before);
      else if (this.before) this.before.insertAdjacentHTML('beforebegin', item);
      else this.parent.insertAdjacentHTML('beforeend', item);
    }
  }
}

/** The skeleton's elements the shell itself works with. */
export interface SkeletonElements {
  canvas: HTMLCanvasElement;
  /** The 'All …' button of the top bar, for a section still drawing its own name (nav.ts). */
  openTable: HTMLButtonElement;
  titleBlock: HTMLElement;
  /** The TitleBlock's rows after the Crumbs, drawn by the shell (title-block.ts). */
  titleShared: HTMLElement;
  tableHeadText: HTMLElement;
  hint: HTMLElement;
  sectionLoading: HTMLElement;
  stageLoading: HTMLElement;
  panelLoading: HTMLElement;
  panelLoadingTitle: HTMLElement;
  panelTabs: HTMLElement;
  view: HTMLElement;
  speed: HTMLElement;
  tools: HTMLElement;
  panel: HTMLElement;
  panelOpen: HTMLElement;
  panelClose: HTMLElement;
  panelToggleClosed: HTMLElement;
  resultsPanel: HTMLElement;
  resultsOpen: HTMLElement;
  resultsClose: HTMLElement;
  tableClose: HTMLElement;
  scaleLine: HTMLElement;
  scaleLabel: HTMLElement;
  partTip: HTMLElement;
  partsCallout: HTMLElement;
  slowdownFactor: HTMLSelectElement;
  timeClock: HTMLElement;
  timeNote: HTMLElement;
  explodeTool: HTMLElement;
  explode: HTMLInputElement;
  toolSection: HTMLElement;
  speedExtra: HTMLElement;
  statusCards: HTMLElement;
  statusStrip: HTMLButtonElement;
  statusList: HTMLElement;
  demoCard: HTMLElement;
  demoMenu: HTMLElement;
  menu: MenuElements;
  keysHelp: HTMLElement;
  keysHelpBody: HTMLElement;
  keysHelpClose: HTMLElement;
  modelsAbout: HTMLElement;
  modelsAboutClose: HTMLElement;
  notFound: HTMLElement;
}

/** Where the menu goes: the top bar, the tabs over the page's name, the sheet on a phone. */
export interface MenuElements {
  nav: HTMLElement;
  tabs: HTMLElement;
  back: HTMLAnchorElement;
  sheet: HTMLElement;
  sheetBody: HTMLElement;
  sheetOpen: HTMLElement;
  sheetClose: HTMLElement;
}

/** Finds the skeleton's elements and places in `root`, after skeletonHtml() has been put in it. */
export function skeletonOf(root: HTMLElement): { slots: ShellSlots; elements: SkeletonElements } {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const overlay = $('#table-overlay');
  const tableClose = $('#table-close');
  const table: TableOverlay = {
    head: new Place($('.table-head'), tableClose),
    body: $('#table-body'),
    get isOpen() {
      return !overlay.hidden;
    },
    open(on) {
      overlay.hidden = !on;
      if (on) tableClose.focus();
    },
    show(label, html) {
      table.body.innerHTML = html;
      overlay.setAttribute('aria-label', label);
      overlay.scrollTop = 0;
      table.open(true);
    },
  };
  const slots: ShellSlots = {
    root,
    backdrop: new Place($('.backdrop')),
    actions: new Place($('.topbar'), $('#results-open')),
    title: new Place($('.engine-name')),
    tools: new Place($('.view-tools')),
    status: new Place(root, $('#part-card')),
    panelTitle: $('#panel-title'),
    panel: new Place($('#panel')),
    results: new Place($('#results-panel')),
    dash: new Place($('.dash')),
    afterDash: new Place(root, overlay),
    partCard: $('#part-card'),
    tooltip: $('#tooltip'),
    table,
  };
  const elements: SkeletonElements = {
    canvas: $<HTMLCanvasElement>('#stage'),
    openTable: $<HTMLButtonElement>('#open-table'),
    titleBlock: $('.engine-name'),
    titleShared: $('#title-shared'),
    tableHeadText: $('#table-head-text'),
    hint: $('#hint'),
    sectionLoading: $('#section-loading'),
    stageLoading: $('#stage-loading'),
    panelLoading: $('#panel-loading'),
    panelLoadingTitle: $('#panel-loading-title'),
    panelTabs: $('#panel-tabs'),
    view: $('#view'),
    speed: $('#speed'),
    tools: $('.view-tools'),
    panel: $('#panel'),
    panelOpen: $('#panel-open'),
    panelClose: $('#panel-close'),
    panelToggleClosed: $('#panel-toggle-closed'),
    resultsPanel: $('#results-panel'),
    resultsOpen: $('#results-open'),
    resultsClose: $('#results-close'),
    tableClose,
    scaleLine: $('#scale-line'),
    scaleLabel: $('#scale-label'),
    partTip: $('#part-tip'),
    partsCallout: $('#parts-callout'),
    slowdownFactor: $<HTMLSelectElement>('#slowdown-factor'),
    timeClock: $('#time-clock'),
    timeNote: $('#time-note'),
    explodeTool: $('#explode-tool'),
    explode: $<HTMLInputElement>('#explode'),
    toolSection: $('#tool-section'),
    speedExtra: $('#tool-speed-extra'),
    statusCards: $('#status-cards'),
    statusStrip: $<HTMLButtonElement>('#status-strip'),
    statusList: $('#status-list'),
    demoCard: $('#demo-card'),
    demoMenu: $('#demo-menu'),
    menu: {
      nav: $('#sections-nav'),
      tabs: $('#subtabs'),
      back: $<HTMLAnchorElement>('#back-to-car'),
      sheet: $('#sections-sheet'),
      sheetBody: $('#sections-sheet-body'),
      sheetOpen: $('#sections-open'),
      sheetClose: $('#sections-close'),
    },
    keysHelp: $('#keys-help'),
    keysHelpBody: $('#keys-help-body'),
    keysHelpClose: $('#keys-help-close'),
    modelsAbout: $('#models-about'),
    modelsAboutClose: $('#models-about-close'),
    notFound: $('#not-found'),
  };
  return { slots, elements };
}
