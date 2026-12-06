// The frame every gearbox page shares (the plan of one layout, its page regions): the page says what it is
// through the shell's TitleBlock (ctx.title.set): h1 the gearbox's type, the line under it the gearbox, its car and a
// link to the car's engine, the modes 'On the table / In the car' (?m=table|drive) and the menu of its demonstrations. The
// shell adds the way back to the car, ItemNav over the section's catalogue (GEARBOX_PAGES_SHOWN) and the real
// gearboxes of the page (VariantList). The right panel holds 'About the transmission' and 'Setup', the left one
// 'Performance': what the page computes and shows (GEARBOX_FRAME).
//
// The demonstrations' menu here stands in for the shell's DemoMenu until the demonstrations become steps of the
// shell's DemoCard (stage U5c): it is opened the same way (the TitleBlock's 'Demonstrations: N ▾', D) and looks the same.

import { t } from '../../i18n/t.ts';
import { demoMenuLabel } from '../../shell/demos.ts';
import { CONTEXT_KEYS, formatRoute, type Route } from '../../shell/routes.ts';
import type { PanelControl, PanelFrameSpec, Slot } from '../../shell/section.ts';
import type { PageAction, PageMode } from '../../shell/title-block.ts';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A gearbox page in the shared panels: the article and the settings on the right, the page's figures on the left. */
export const GEARBOX_FRAME: PanelFrameSpec = { kind: 'catalogue', settings: true, left: true };

/** The engine the line under the name links to. */
export interface SubEngine {
  href: string;
  name: string;
  powerHp: number | null;
}

/**
 * The line under a gearbox page's name: 'Getrag 265/5 · in the BMW M3 (E30) · S14B23 engine, 200 hp', the engine a
 * link to its page; the gearbox alone when it has no car. Markup.
 */
export function gearboxSubHtml(gearbox: string, car: string | null, engine: SubEngine | null, num: (v: number) => string): string {
  if (!car) return esc(gearbox);
  const link = engine ? `<a href="${esc(engine.href)}">${esc(t('двигун {name}, {hp} к.с.', { name: engine.name, hp: num(engine.powerHp ?? 0) }))}</a>` : '';
  return t('{gearbox} · на авто {car} · {engine}', { gearbox: esc(gearbox), car: esc(car), engine: link });
}

export type GearboxMode = 'table' | 'drive';

/** The address of a mode of the page: ?m=drive for the car, none for the table; a demonstration open is left behind. */
export function modeHref(route: Route, mode: GearboxMode): string {
  return queryModeHref(route, 'm', mode === 'drive' ? 'drive' : null);
}

/**
 * The address of a page's mode kept in its own key of the query (the differential's bench, ?v=cardan): the key set to
 * `value`, or dropped for the page's first mode; a demonstration open is left behind.
 */
export function queryModeHref(route: Route, name: string, value: string | null): string {
  const query: Record<string, string> = {};
  // The visitor's context (car=, ret=) is the router's to add, as for every link of a page.
  for (const [key, v] of Object.entries(route.query)) if (key !== name && key !== 'demo' && !(CONTEXT_KEYS as readonly string[]).includes(key)) query[key] = v;
  if (value !== null) query[name] = value;
  return formatRoute({ ...route, query });
}

/** The modes 'On the table / In the car', the one shown marked; none for a page whose box no car drives. */
export function tableDriveModes(route: Route, mode: GearboxMode, drive: boolean): PageMode[] {
  if (!drive) return [];
  return [
    { key: 'table', label: t('На столі'), href: modeHref(route, 'table'), current: mode === 'table' },
    { key: 'drive', label: t('В авто'), href: modeHref(route, 'drive'), current: mode === 'drive' },
  ];
}

/** What a mode of the page means, for the card over the stage. */
export function modeText(mode: GearboxMode): string {
  return mode === 'drive' ? t('двигун через зчеплення й коробку везе авто, зчеплення працює саме') : t('двигун крутить первинний вал, вихід вільний');
}

/** A demonstration or a lab of the page, as its menu offers it. */
export interface GearboxDemo {
  id: string;
  title: string;
  run(): void;
}

/** The menu of a page's demonstrations under the TitleBlock's 'Demonstrations: N ▾' (D opens it). */
export class GearboxDemoMenu {
  private readonly el: HTMLUListElement;
  private list: readonly GearboxDemo[] = [];
  private opener: HTMLElement | null = null;

  constructor(slot: Slot, id: string) {
    const el = document.createElement('ul');
    el.className = 'demo-menu gbx-demo-menu';
    el.id = id;
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', t('Демонстрації'));
    el.hidden = true;
    this.el = el;
    slot.add(el);
    el.addEventListener('click', (event) => {
      const item = (event.target as Element).closest<HTMLElement>('[data-demo]');
      const demo = item && this.list.find((d) => d.id === item.dataset.demo);
      if (!demo) return;
      this.open(false);
      demo.run();
    });
    // A menu: ↑ ↓ go through it, Esc closes it back onto its button, and ← → must not walk the catalogue under it.
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.open(false);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const items = [...el.querySelectorAll<HTMLElement>('[data-demo]')];
        const at = items.indexOf(event.target as HTMLElement);
        items[(at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    el.addEventListener('focusout', (event) => {
      const to = event.relatedTarget as Element | null;
      if (to && !el.contains(to) && !to.closest?.('[data-action="demos"]')) this.open(false);
    });
    el.ownerDocument.addEventListener('pointerdown', (event) => {
      const target = event.target as Element;
      if (!el.hidden && !el.contains(target) && !target.closest?.('[data-action="demos"]')) this.open(false);
    });
  }

  /** The page's demonstrations now; an empty list takes the button away. */
  set(list: readonly GearboxDemo[]): void {
    this.list = list;
    if (!list.length) this.open(false);
  }

  /** The TitleBlock's button, or none. */
  action(): PageAction | null {
    if (!this.list.length) return null;
    return { key: 'demos', label: demoMenuLabel(this.list.length), menu: this.el.id, run: () => this.open(this.el.hidden !== false) };
  }

  /** Opens the menu under its button, focus on the first entry, or closes it. */
  open(on: boolean): void {
    const el = this.el;
    if (on === !el.hidden) return;
    const button = document.querySelector<HTMLElement>('[data-action="demos"]');
    if (!on) {
      el.hidden = true;
      button?.setAttribute('aria-expanded', 'false');
      if (el.contains(document.activeElement)) this.opener?.focus?.();
      return;
    }
    this.opener = (document.activeElement as HTMLElement | null) ?? button;
    el.innerHTML = this.list.map((d) => `<li role="none"><button type="button" role="menuitem" data-demo="${esc(d.id)}">${esc(d.title)}</button></li>`).join('');
    const rect = button?.getBoundingClientRect();
    el.style.left = `${Math.max(8, rect?.left ?? 18)}px`;
    el.style.top = `${(rect?.bottom ?? 120) + 4}px`;
    el.hidden = false;
    button?.setAttribute('aria-expanded', 'true');
    el.querySelector<HTMLElement>('[data-demo]')?.focus();
  }
}

/**
 * A page with a section of its own (automatic, CVT, DCT, hybrid, sequential, AWD, differential) in the shared panels: its
 * article under 'About …' on the right, what it computes and shows ('Performance': the nomogram, the chart, the figures)
 * on the left. Its own settings stay in its dash, so the right panel has no second tab. `about` names the article when
 * the page shows something other than a gearbox ('About the axle').
 */
export function ownPageFrame(about?: string): PanelFrameSpec {
  return about ? { kind: 'catalogue', left: true, about } : { kind: 'catalogue', left: true };
}

/** The TitleBlock's button that brings 'Performance' back on a desktop (a phone has it in the top bar). */
export function figuresAction(panels: PanelControl, bothPanels: number): PageAction {
  return {
    key: 'gbx-figures',
    label: t('Показники'),
    run: () => {
      const open = !panels.isOpen('left');
      panels.setOpen('left', open);
      // A narrow desktop has room for one side panel beside the stage.
      if (open && window.innerWidth < bothPanels) panels.setOpen('right', false);
      panels.relayout();
    },
  };
}

/**
 * Keeps --tools-h at the height the row of view tools takes above the dash while the page is shown, so that the
 * first-visit callout and the scale bar stand above the row (shell.css) when 'Take apart' wraps it onto a second line;
 * the value found on start() is given back on stop(), for the page that comes next.
 */
export class ToolsHeight {
  private readonly row: HTMLElement;
  /** The value before start(); null while the page is not shown. */
  private before: string | null = null;

  constructor(row: HTMLElement) {
    this.row = row;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.measure()).observe(row);
  }

  start(): void {
    if (this.before === null) this.before = document.documentElement.style.getPropertyValue('--tools-h');
    this.measure();
  }

  stop(): void {
    if (this.before === null) return;
    const root = document.documentElement.style;
    if (this.before) root.setProperty('--tools-h', this.before);
    else root.removeProperty('--tools-h');
    this.before = null;
  }

  private measure(): void {
    if (this.before === null || !this.row.offsetHeight) return;
    const style = getComputedStyle(this.row);
    const above = parseFloat(style.bottom) - parseFloat(style.getPropertyValue('--dash-h'));
    document.documentElement.style.setProperty('--tools-h', `${Math.round(this.row.offsetHeight + (Number.isFinite(above) ? above : 12))}px`);
  }
}
