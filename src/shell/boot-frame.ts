// The page on its way: what stands on the screen from the loader's first moment until the shell and the section are
// here, which on a slow connection is many seconds. The top bar with the menu, the page's name, and still places where
// the stage, the panels and the dash will be, in the page's own sizes and styles (frame.css), so that the page comes
// without a jump. Then the page's text, as soon as its small chunk is here (SectionEntry.text, first-text.ts of a
// section), long before Three.js. A line of progress says how much of the code has come (boot-progress.ts).
//
// The loader carries this file, so it knows of a page only what the menu knows: no record of an engine or a car. What
// it draws lives in #boot beside the shell's #app and goes from the document in the same moment the shell stands, so
// nothing of the page ever finds it.

import { t } from '../i18n/t.ts';
import { percentText } from '../i18n/units.ts';
import { onePanel } from './phone.ts';
import { stageShort, stageTight } from './stage-words.ts';
import { backLabel, backToCar, crumbTabs, menuItems, onCar, sectionLabel, tabLabel } from './menu-model.ts';
import type { SectionEntry } from './registry.ts';
import { sectionQuery, type Route } from './routes.ts';

/** What a section tells of a route without its 3D: a chunk of its own with no styles (SectionEntry.text). Plain text but `sub` and `html`. */
export interface FirstText {
  title: string;
  /** Markup allowed, as in the shell's own title block (TitleState.sub): the engine's link under a gearbox's name. */
  sub?: string;
  /** The right panel: its heading, whether its tabs stand under it, the note about the models and the page's own article. */
  panel?: { heading: string; tabs: boolean; note: string; html: string };
  /** The card the page opens with over the stage. */
  card?: { count: string; title: string; text: string };
}

/** The panels and the dash of a page, px, as its section lays them out on a desktop. */
export interface FramePlace {
  right: number;
  left: number;
  dash: number;
}

/** The dash of a phone (src/ui/widgets/dash-size.ts, which the tests hold this to). */
const PHONE_DASH = 176;
/** The top bar over the stage, px: --top-h of base.css. */
const TOP_BAR = 52;

/**
 * Where the panels of a route's page will stand. A section's own layout says it, but comes with its code; this is the
 * little the frame needs of it, and a page it is wrong about only moves its edges once when it comes. `narrow` is a
 * computer's window too narrow for both side panels (onePanel), where one of them folds.
 */
export function framePlace(route: Route, small = false, narrow = false): FramePlace {
  const place = desktopPlace(route);
  if (small) return { right: 0, left: 0, dash: place.dash ? PHONE_DASH : 0 };
  if (!narrow || !place.left || !place.right) return place;
  return keepsFigures(route) ? { ...place, right: 0 } : { ...place, left: 0 };
}

/** Pages whose one panel in a narrow window is the figures on the left, not the article: they shut the right one themselves. */
const keepsFigures = ({ section, page, path }: Route): boolean =>
  (section === 'brakes' && page === 'catalogue') ||
  (section === 'drivetrains' && (page === 'catalogue' || page === 'pair')) ||
  (section === 'gearboxes' && page === 'catalogue' && ['automatic', 'power-split', 'differential'].includes(path[0] ?? ''));

function desktopPlace({ section, page, path, query }: Route): FramePlace {
  const designer = page === 'designer';
  const right = 380;
  if (section === 'car') {
    if (page === 'how') return { right: 0, left: 0, dash: 0 };
    const { m } = sectionQuery('car', query);
    if (designer && m !== 'drive') return { right, left: 320, dash: 0 };
    // The drive opens with the panel closed.
    if (m === 'drive') return { right: 0, left: 0, dash: 168 };
    return { right, left: 0, dash: m === 'lap' ? 212 : m === 'lift' ? 168 : 0 };
  }
  if (section === 'engines') return { right, left: designer ? 320 : 0, dash: page === 'cylinder' || sectionQuery('engines', query).m === 'dyno' ? 300 : 212 };
  if (section === 'suspensions') {
    if (designer) return { right, left: 320, dash: 0 };
    // The bump, which a page opens on, has the low dash; an axle that is one piece has no such scene.
    const bump = (sectionQuery('suspensions', query).s ?? 'bump') === 'bump' && !['twist-beam', 'live-axle', 'de-dion'].includes(path[0] ?? '');
    return { right, left: 0, dash: bump ? 168 : 212 };
  }
  if ((section === 'drivetrains' && (page === 'compare' || page === 'pair')) || (section === 'brakes' && page === 'stop')) return { right, left: 320, dash: 168 };
  // An address nobody knows gets a card over the whole window.
  if (section === 'not-found') return { right: 0, left: 0, dash: 0 };
  return { right, left: 320, dash: 212 };
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

/** The page's name as far as the menu knows it: its tab's, or its section's on the first page of a catalogue. */
export function frameName(route: Route, sections: readonly SectionEntry[]): string {
  const entry = sections.find((s) => s.id === route.section);
  if (!entry) return t('Анатомія авто');
  const tab = entry.tab?.(route) ?? route.page;
  const label = tab === 'catalogue' || tab === 'overview' ? undefined : tabLabel(`${entry.id}/${tab}`);
  return label ?? sectionLabel(entry.id);
}

/** The links the bar and the row over the name need: the address of a page, with the visitor's context kept. */
type Link = (hash: string) => string;

const here = (current: boolean): string => (current ? ' class="current" aria-current="page"' : '');

function barHtml(route: Route, sections: readonly SectionEntry[], link: Link): string {
  const items = menuItems(sections, route, link)
    .filter((item) => item.href !== null)
    .map((item) => `<a href="${esc(item.href!)}"${here(item.current)}>${esc(item.label)}</a>`);
  return `<header class="topbar"><a class="brand" href="#/">${t('Анатомія авто')}</a><nav class="sections" aria-label="${t('Розділи')}">${items.join('')}</nav></header>`;
}

/** The row over the name: the way back to the car, or on to it, and the section's tabs, as ShellMenu draws them. */
function crumbsHtml(route: Route, sections: readonly SectionEntry[], link: Link): string {
  const back = backToCar(route);
  const on = back === null ? onCar(route) : null;
  const way = back !== null ? { href: back, label: backLabel(route) } : on ? { href: on.href, label: t('На авто: {car}', { car: on.name }) } : null;
  const tabs = crumbTabs(menuItems(sections, route, link).find((item) => item.current)?.tabs ?? []);
  const row = tabs.length > 1 ? tabs.map((tab) => `<a href="${esc(tab.href)}"${here(tab.current)}>${esc(tab.label)}</a>`).join('') : '';
  return `<div class="title-nav">${way ? `<a class="back-to-car" href="${esc(way.href)}">${esc(way.label)}</a>` : ''}<nav class="subtabs">${row}</nav></div>`;
}

const cardHtml = (card: NonNullable<FirstText['card']>): string => `<section class="boot-card"><p class="boot-card-count">${esc(card.count)}</p><h2>${esc(card.title)}</h2><p>${esc(card.text)}</p></section>`;

const panelHtml = (panel: FirstText['panel']): string =>
  `<aside class="panel">${panel ? `<div class="panel-head"><h2>${esc(panel.heading)}</h2></div>${panel.tabs ? '<div class="boot-tabs"></div>' : ''}<div inert>${panel.note}</div><div class="panel-scroll" tabindex="0">${panel.html}</div>` : ''}</aside>`;

/** The line of progress. The words are the status a screen reader hears once; the bar has the number. */
const progressHtml = (): string =>
  `<div class="boot-progress"><p><span role="status">${t('Завантажую сторінку…')}</span> <span class="boot-share" aria-hidden="true"></span></p><div class="boot-bar" role="progressbar" aria-label="${t('Завантажую сторінку…')}" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>`;

/** The whole frame of a route's page, with its text once that is here. */
export function bootFrameHtml(route: Route, sections: readonly SectionEntry[], link: Link, small: boolean, text: FirstText | null = null, narrow = false): string {
  const bar = barHtml(route, sections, link);
  if (route.section === 'home') {
    return `${bar}<main class="home-main"><section class="home-hero"><div class="hero-text"><p class="hero-kicker">${t('Інтерактивна база знань')}</p><h1>${t('Як влаштований автомобіль')}</h1><p class="hero-lead">${t('Каталог двигунів, коробок передач, приводів, підвісок, шин, гальм і цілих авто в 3D: покрути, запусти, послухай, поміряй. Переходь від типу до типу й порівнюй, а в конструкторах збери власне авто.')}</p><div class="boot-actions"></div></div></section></main>${progressHtml()}`;
  }
  const place = framePlace(route, small, narrow);
  const name = text?.title ?? frameName(route, sections);
  return [
    bar,
    `<main><div class="engine-name">${crumbsHtml(route, sections, link)}<h1>${esc(name)}</h1>${text?.sub ? `<p class="boot-sub">${text.sub}</p>` : ''}</div>`,
    text?.card ? cardHtml(text.card) : small && text?.panel ? `<section class="boot-card boot-article" tabindex="0">${text.panel.html}</section>` : '',
    `${progressHtml()}</main>`,
    place.left ? '<div class="boot-left"></div>' : '',
    place.right ? panelHtml(text?.panel) : '',
    place.dash ? '<div class="boot-dash"></div>' : '',
  ].join('');
}

/** An article on the screen this long is being read. */
const READING_MS = 2000;

/** The frame in the document. */
export class BootFrame {
  private readonly el: HTMLElement;
  private readonly sections: readonly SectionEntry[];
  private readonly link: Link;
  private readonly isSmall: () => boolean;
  private route: Route | null = null;
  private words: FirstText | null = null;
  private small = false;
  private narrow = false;
  private share: number | null = null;
  /** When the article came to stand before the visitor, ms of performance.now(). */
  private articleAt: number | null = null;

  constructor(doc: Document, sections: readonly SectionEntry[], link: Link, isSmall: () => boolean) {
    this.el = doc.createElement('div');
    this.el.id = 'boot';
    this.sections = sections;
    this.link = link;
    this.isSmall = isSmall;
  }

  get shown(): boolean {
    return this.el.isConnected;
  }

  /** Puts the frame of a route's page on the screen, after everything else in the document. */
  draw(route: Route, text: FirstText | null = null): void {
    this.route = route;
    this.words = text;
    this.articleAt = null;
    const small = (this.small = this.isSmall());
    const narrow = (this.narrow = onePanel());
    const place = framePlace(route, small, narrow);
    const el = this.el;
    el.className = route.section === 'home' ? 'boot home' : 'boot';
    for (const [name, px] of [['--panel-w', place.right], ['--left-w', place.left], ['--dash-h', place.dash]] as const) el.style.setProperty(name, `${px}px`);
    const width = el.ownerDocument.documentElement.clientWidth || 1;
    el.style.setProperty('--stage-x', `${((place.left + (width - place.left - place.right) / 2) / width) * 100}%`);
    const { clientHeight, clientWidth } = el.ownerDocument.documentElement;
    // The page's name is as large as the page will have it: smaller on a stage with little room.
    const stage = { width: clientWidth - place.left - place.right, height: clientHeight - place.dash - TOP_BAR };
    el.classList.toggle('stage-tight', !small && stageTight(stage));
    el.classList.toggle('stage-short', !small && stageShort(stage));
    el.innerHTML = bootFrameHtml(route, this.sections, this.link, small, text, narrow);
    if (!el.isConnected) el.ownerDocument.body.append(el);
    this.progress(this.share);
  }

  /**
   * Shows the text of `route`, unless the visitor has gone on to another page. The bar and the line of progress stay the
   * elements they are: a link in focus keeps it, and a screen reader does not hear the status again.
   */
  text(route: Route, text: FirstText | null): void {
    if (!text || !this.shown || this.route !== route) return;
    this.words = text;
    if (text.panel && !this.small) this.articleAt ??= performance.now();
    const next = this.el.ownerDocument.createElement('div');
    next.innerHTML = bootFrameHtml(route, this.sections, this.link, this.small, text, this.narrow);
    const progress = this.el.querySelector('.boot-progress');
    if (progress) next.querySelector('.boot-progress')!.replaceWith(progress);
    else next.querySelector('.boot-progress')!.remove();
    const bar = this.el.querySelector('.topbar')!;
    next.querySelector('.topbar')!.remove();
    for (const old of [...this.el.children]) if (old !== bar) old.remove();
    this.el.append(...next.children);
  }

  /** The window turned into a phone's or a one-panel one, or out of it: the frame takes the other layout, as the page will. */
  resized(): void {
    if (this.shown && this.route && (this.isSmall() !== this.small || onePanel() !== this.narrow)) this.draw(this.route, this.words);
  }

  /** The visitor has the article before them long enough to be reading it: the page keeps it open (Shell.start). */
  get reading(): boolean {
    return this.shown && this.articleAt !== null && performance.now() - this.articleAt >= READING_MS;
  }

  /** How much of the page's code has come, 0 to 1; null while nobody can tell. */
  progress(share: number | null): void {
    this.share = share;
    const bar = this.el.querySelector<HTMLElement>('.boot-bar');
    if (!bar) return;
    bar.hidden = share === null;
    if (share === null) return;
    const percent = Math.floor(share * 100);
    bar.style.setProperty('--done', String(share));
    bar.setAttribute('aria-valuenow', String(percent));
    this.el.querySelector('.boot-share')!.textContent = percentText(percent);
  }

  /** The download failed: the frame stays, and no longer says that the page is coming (bootNotice says what became of it). */
  stop(): void {
    this.el.querySelector('.boot-progress')?.remove();
  }

  /** Takes the frame away: the page stands. What was read of the article stays read: the page's panel goes on from there. */
  remove(): void {
    const read = this.el.querySelector('.panel-scroll')?.scrollTop ?? 0;
    const doc = this.el.ownerDocument;
    this.el.remove();
    if (!read) return;
    // An article that is a chunk of its own is written a moment after the page stands.
    const goOn = (frames: number): void => {
      const article = [...doc.querySelectorAll<HTMLElement>('#panel .panel-scroll')].find((el) => el.offsetParent !== null);
      if (article) article.scrollTop = read;
      if (frames && !article?.scrollTop) requestAnimationFrame(() => goOn(frames - 1));
    };
    goOn(10);
  }
}
