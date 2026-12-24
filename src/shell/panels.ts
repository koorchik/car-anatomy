// The side panels in one frame for every page (the plan of one layout, PanelFrame): the right panel is 380 px and holds
// what can be read or changed, the left one 320 px and holds what the page shows (its numbers and charts, under
// 'Performance'). On a catalogue page the right panel has two tabs, about the item and its settings; in a designer it
// holds the parameters. The buttons that open them on a phone are always named the same way. A section that has moved
// onto the frame says which panels its page has (ctx.panels.frame); its panel bodies carry data-panel-tab="about" or
// "settings". A section that has not keeps its own sizes and names (Section.layout).

import { t } from '../i18n/t.ts';
import type { CatalogueWords } from './catalogue.ts';
import type { PanelSizes } from './section.ts';

export const PANEL_RIGHT_W = 380;
export const PANEL_LEFT_W = 320;

/** What panels a page has. */
export interface PanelFrameSpec {
  /** A catalogue page: 'About …' with 'Setup' beside it when the page has settings. A designer: 'Parameters'. */
  kind: 'catalogue' | 'designer';
  /** The catalogue page has a settings tab. */
  settings?: boolean;
  /**
   * The page has a left panel, 'Performance'. 'phone': only where the section's layout asks for one (PanelSizes.left
   * above 0), such as a phone, whose dash has no room for the page's numbers.
   */
  left?: boolean | 'phone';
  /**
   * What 'About …' is about on this page, through t(), when it is not the section's item: a tool page's 'About oil'.
   * Left out, the section's words name it ('About the engine').
   */
  about?: string;
  /** The tab a page opens on before the visitor has chosen one; 'about' when left out. */
  first?: PanelTab;
}

export type PanelTab = 'about' | 'settings';

/** The right panel's tabs: none in a designer or on a page without settings, else 'About …' and 'Setup'. */
export function panelTabs(spec: PanelFrameSpec, words: Pick<CatalogueWords, 'about'>): Array<{ tab: PanelTab; label: string }> {
  if (spec.kind !== 'catalogue' || !spec.settings) return [];
  return [
    { tab: 'about', label: spec.about ?? words.about() },
    { tab: 'settings', label: t('Налаштувати') },
  ];
}

/** The left panel's heading and its button on a phone, on every framed page. */
export const leftLabel = (): string => t('Показники');

/** The right panel's heading and its button on a phone: 'About the transmission', or 'Parameters' in a designer. */
export const rightLabel = (spec: PanelFrameSpec, words: Pick<CatalogueWords, 'about'>): string => (spec.kind === 'designer' ? t('Параметри') : (spec.about ?? words.about()));

/** The sizes and names of a framed page, over what its section asked for (the dash, a card over the stage). */
export function framedSizes(spec: PanelFrameSpec, asked: PanelSizes, words: Pick<CatalogueWords, 'about'>): PanelSizes {
  const left = spec.left === true || (spec.left === 'phone' && asked.left > 0);
  return { ...asked, right: PANEL_RIGHT_W, left: left ? PANEL_LEFT_W : 0, rightLabel: rightLabel(spec, words) };
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Marks the chosen tab: selected, and the one Tab stops at (the arrows go between the tabs). */
export function choosePanelTab(buttons: Iterable<Pick<HTMLElement, 'dataset' | 'setAttribute' | 'tabIndex'>>, chosen: PanelTab): void {
  for (const button of buttons) {
    const on = button.dataset.panelTabButton === chosen;
    button.setAttribute('aria-selected', String(on));
    button.tabIndex = on ? 0 : -1;
  }
}

/** The tabs' markup, the chosen one selected (a tab takes aria-selected, not aria-pressed). */
export function panelTabsHtml(tabs: ReadonlyArray<{ tab: PanelTab; label: string }>, chosen: PanelTab): string {
  return tabs.map((x) => `<button type="button" role="tab" data-panel-tab-button="${x.tab}" aria-selected="${x.tab === chosen}">${esc(x.label)}</button>`).join('');
}
