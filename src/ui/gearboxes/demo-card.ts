// The gearbox pages' demonstrations and labs in the shell's DemoMenu and DemoCard (stage U5c, the plan of one layout):
// every page offers its list through ctx.demos.offer, the shell draws 'Demonstrations: N ▾' and one light card under
// the TitleBlock with the step's name and words, 'Back / Again / Next / Close', ← → and Esc, and keeps ?demo=<id> in
// the address. A page plays the step it is told (DemoEntry.run) and puts what the step shows besides its words (a
// chart, a result, a lab's controls) into the card's place under the text.
//
// GEARBOX_DEMOS lists them all, by page: the pages take their names from it, and the tests and scripts/ux-walk.ts walk
// it for the addresses (demoAddress).

import { t } from '../../i18n/t.ts';
import type { DemoStep } from '../../shell/section.ts';
import { PageScope, type PageLookup } from './page-scope.ts';

/** A demonstration or a lab a gearbox page offers: the address's ?demo=<id> and its name in the menu. */
export interface GearboxDemoName {
  id: string;
  title: () => string;
  /** The manual pages' mode it plays in: the car's or the table's. */
  mode?: 'table' | 'drive';
}

/**
 * Every gearbox page's demonstrations and labs, by the page's id in the address (#/gearboxes/<page>); 'manual' stands for
 * every manual page whose box has the table's demonstrations (TableLayout.demo).
 */
export const GEARBOX_DEMOS = {
  manual: [
    { id: 'always-turning', title: () => t('Чому шестерні крутяться завжди'), mode: 'table' },
    { id: 'synchro', title: () => t('Синхронізатор у повільному русі'), mode: 'table' },
    { id: 'teeth', title: () => t('Зроби шестерню'), mode: 'table' },
    { id: 'pull-away', title: () => t('Рушаємо'), mode: 'drive' },
    { id: 'shifting', title: () => t('Перемикання і оберти'), mode: 'drive' },
    { id: 'dmf', title: () => t('Навіщо двомасовий маховик'), mode: 'drive' },
    { id: 'shunt', title: () => t('Відчути ривок'), mode: 'drive' },
    { id: 'gear-sound', title: () => t('Звук зубців'), mode: 'drive' },
    { id: 'smg', title: () => t('Робот і механіка'), mode: 'drive' },
  ],
  automatic: [
    { id: 'matrix', title: () => t('Матриця перемикань') },
    { id: 'converter', title: () => t('Лабораторія гідротрансформатора') },
    { id: 'shift', title: () => t('Якість перемикання') },
  ],
  cvt: [{ id: 'belt', title: () => t('Ремінь без ступенів') }],
  dct: [
    { id: 'next', title: () => t('Наступна передача вже крутиться') },
    { id: 'lab', title: () => t('Якість перемикання') },
  ],
  'power-split': [{ id: 'split', title: () => t('Двигун, який не залежить від швидкості') }],
  sequential: [{ id: 'dogs', title: () => t('Кулачки й барабан') }],
  awd: [{ id: 'ice', title: () => t('Повний привід на льоду') }],
  differential: [
    { id: 'diff', title: () => t('Диференціал у повороті') },
    { id: 'cardan', title: () => t('Кардан і ШРУС') },
  ],
} as const satisfies Record<string, readonly GearboxDemoName[]>;

export type GearboxDemoPage = keyof typeof GEARBOX_DEMOS;

/**
 * The address of a demonstration: on the first manual page for the manual's, and the robot's on the E46 variant, whose
 * box has an actuator (manual-rwd-e46.ts).
 */
export function demoAddress(page: GearboxDemoPage, id: string): string {
  const path = page !== 'manual' ? page : id === 'smg' ? 'manual-rwd/bmw-m3-e46' : 'manual-rwd';
  return `#/gearboxes/${path}?demo=${id}`;
}

/** A demonstration's name in the menu and on its card. */
export function demoTitle(page: GearboxDemoPage, id: string): string {
  const entry = (GEARBOX_DEMOS[page] as readonly GearboxDemoName[]).find((d) => d.id === id);
  if (!entry) throw new Error(`No demonstration ${id} on ${page}`);
  return entry.title();
}

/** The words on the card while a step's chunk or run is on its way: a lab's steps come with its module. */
export const loadingStep = (): DemoStep => ({ title: t('Завантажую…'), text: '' });

/**
 * A piece of a page that a demonstration shows in the card (a lab's controls and figures, a chart): moved into the
 * card's place under the step's text as a step plays, and back to where it lives on the page, hidden, as the card
 * closes. The page's scope (page-scope.ts) forgets an element that leaves the document, which the card's redrawing
 * does between steps, so the piece is recorded in it again each time it moves: the page's lookups find it in both
 * places. A step's run moves it first, before it looks anything up inside it.
 */
export class CardBody {
  readonly el: HTMLElement;
  private readonly home: HTMLElement | null;
  private readonly scope: PageLookup;

  constructor(el: HTMLElement, scope: PageLookup) {
    this.el = el;
    this.home = el.parentElement;
    this.scope = scope;
  }

  /** Into the card's place under the step's text. */
  into(extra: HTMLElement): void {
    if (this.el.parentElement !== extra) extra.append(this.el);
    this.el.hidden = false;
    this.own();
  }

  /** Back to the page, hidden. */
  back(): void {
    this.el.hidden = true;
    if (this.home && this.el.parentElement !== this.home) this.home.append(this.el);
    this.own();
  }

  private own(): void {
    const scope = this.scope;
    if (scope instanceof PageScope && !scope.contains(this.el)) scope.own(this.el);
  }
}

/** The shell's card on the screen, for a page that frames its stage beside it; null when it is closed. */
export function demoCardRect(): DOMRect | null {
  const card = document.getElementById('demo-card');
  return card && !card.hidden ? card.getBoundingClientRect() : null;
}

/**
 * Where the stage's model is framed beside the open card on a desktop: the card stands at the left of the stage, 18 px
 * right of the left panel (tools.css, .demo-card). `leftW` is the left panel's width as the page is laid out, which the
 * shell sets only after the page's layout(). None on a phone, where the card is a sheet over the dash.
 */
export function demoCardCover(leftW: number, small: boolean): { cover: { left: number } } | Record<string, never> {
  const card = small ? null : demoCardRect();
  return card && card.width > 0 ? { cover: { left: Math.round(leftW + 18 + card.width + 8) } } : {};
}

/** A step's result line under its words, in the card's place for it: empty and hidden until the step says something. */
export function resultLine(extra: HTMLElement): HTMLElement {
  const el = document.createElement('p');
  el.className = 'gbx-demo-result';
  el.hidden = true;
  extra.append(el);
  return el;
}

/** Writes a result line, hidden while it is empty. */
export function showResult(el: HTMLElement | null, text: string): void {
  if (!el) return;
  if (el.textContent !== text) el.textContent = text;
  el.hidden = !text;
}
