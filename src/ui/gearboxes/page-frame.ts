// The frame every gearbox page shares (the plan of one layout, its page regions): the page says what it is
// through the shell's TitleBlock (ctx.title.set): h1 the gearbox's type, the line under it the gearbox, its car and a
// link to the car's engine, the modes 'On the table / In the car' (?m=table|drive) and the menu of its demonstrations. The
// shell adds the way back to the car, ItemNav over the section's catalogue (GEARBOX_PAGES_SHOWN) and the real
// gearboxes of the page (VariantList). The right panel holds 'About the transmission' and 'Setup', the left one
// 'Performance': what the page computes and shows (GEARBOX_FRAME). The demonstrations are the shell's DemoMenu and
// DemoCard (demo-card.ts).

import { t } from '../../i18n/t.ts';
import { CONTEXT_KEYS, formatRoute, type Route, type QueryKey, type QueryOf } from '../../shell/routes.ts';
import type { PanelControl, PanelFrameSpec } from '../../shell/section.ts';
import type { PageAction, PageMode } from '../../shell/title-block.ts';
import { oneOf } from '../../shared/parse.ts';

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
  const link = engine ? `<a href="${esc(engine.href)}">${esc(t('двигун {name}, {hp} к. с.', { name: engine.name, hp: num(engine.powerHp ?? 0) }))}</a>` : '';
  return t('{gearbox} · в авто {car} · {engine}', { gearbox: esc(gearbox), car: esc(car), engine: link });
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
export function queryModeHref<K extends QueryKey & keyof QueryOf<'gearboxes'>>(route: Route, name: K, value: NonNullable<QueryOf<'gearboxes'>[K]> | null): string {
  const query: Record<string, string> = {};
  // The visitor's context (car=, ret=) is the router's to add, as for every link of a page.
  for (const [key, v] of Object.entries(route.query)) if (key !== name && key !== 'demo' && oneOf(CONTEXT_KEYS, key) === null) query[key] = v;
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

/** What a mode of the page means, over the figures of 'Performance'. */
export function modeText(mode: GearboxMode): string {
  return mode === 'drive' ? t('Двигун везе авто через зчеплення й коробку, а зчеплення працює саме.') : t('Двигун крутить первинний вал, а вихід вільний.');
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
