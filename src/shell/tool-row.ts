// The row of tools under the stage (the plan of one layout, ToolRow): 'View', 'Speed', 'Take apart', then the
// section's own switches (systems, forces, lasers, the power's path, vibrations), always in that order, on a backing of
// its own so that no label lies on the model. On a phone the three groups are three menu buttons in one row:
// 'View ▾', 'Speed ▾', '⋯ Tools' (.menus), and so they are on a computer beside a demonstration's card that needs the
// row's height (demo-room.ts), or where a low stage has no room for the model over a row of more than one line: first the
// section's tools go behind '⋯ Tools' (.more-menu), then all three groups (stage-words.ts, chooseFold). On a page where the model stands still the speed is one line of words instead of its
// buttons (time.ts), on a phone in the row itself, with no menu to open.
//
// The shell owns the first three: the view (view.ts), the time (time.ts) and the explode slider, which a section asks
// for with ctx.tools.explode(onChange) and which keeps each section's value. The section's switches go in through
// ctx.tools.add, into the third group. A section not on the shared regions yet still writes into the title slot's
// sibling, slots.tools, which puts its markup after the three groups.
//
// toolRowHtml() is pure for the tests; ShellToolRow works it on the page.

import { t } from '../i18n/t.ts';
import { isAway } from './section-dom.ts';
import { chooseFold, type ToolFold } from './stage-words.ts';
import type { ToolsControl } from './section.ts';
import { timeButtonsHtml, type TimeButtonState } from './time.ts';

/** The groups in their fixed order. */
export const TOOL_GROUPS = ['view', 'time', 'more'] as const;
export type ToolGroup = (typeof TOOL_GROUPS)[number];

export interface ToolRowModel {
  /** The first view's name on the section shown (Section.solidLabel). */
  solid: string;
  /** The four time buttons (time.ts, timeButtons). */
  time: readonly TimeButtonState[];
}

/** The name of each group, as its label on a desktop and its menu button on a phone says it. */
export function toolGroupLabel(group: ToolGroup): string {
  return { view: t('Вигляд'), time: t('Швидкість'), more: t('Інструменти') }[group];
}

/** A phone's menu button of a group: 'View ▾', 'Speed ▾', '⋯ Tools'. */
function menuButtonHtml(group: ToolGroup): string {
  const text = group === 'more' ? `⋯ ${toolGroupLabel(group)}` : `${toolGroupLabel(group)} ▾`;
  return `<button class="btn tool-menu-open" type="button" data-tool-menu="${group}" aria-expanded="false" aria-controls="tool-${group}">${text}</button>`;
}

/** The whole row. The ids are those the page has always had (#view, #speed, #slowdown-factor, #time-clock, #explode). */
export function toolRowHtml(model: ToolRowModel): string {
  const view = t('Вигляд');
  return `<div class="view-tools tool-row" data-region="tool-row">
    <div class="tool tool-group" data-group="view">${menuButtonHtml('view')}
      <div class="tool-group-body" id="tool-view">
        <span class="tool-label">${view}</span>
        <div class="segmented" role="group" aria-label="${view}" id="view"><button type="button" data-v="solid" aria-pressed="false">${model.solid}</button><button type="button" data-v="xray" aria-pressed="true">${t('Рентген')}</button><button type="button" data-v="mechanism" aria-pressed="false">${t('Механізм')}</button></div>
      </div>
    </div>
    <div class="tool tool-group" data-group="time">${menuButtonHtml('time')}
      <div class="tool-group-body" id="tool-time">
        <div class="tool tool-speed">
          <span class="tool-label">${toolGroupLabel('time')}</span>
          <div class="time-row">
            <div class="segmented" role="group" aria-label="${toolGroupLabel('time')}" id="speed">${timeButtonsHtml(model.time)}</div>
            <select class="slowdown-factor" id="slowdown-factor" aria-label="${t('Уповільнення')}" hidden></select>
            <span class="time-clock" id="time-clock" hidden></span>
            <span class="time-note" id="time-note" role="status" hidden></span>
          </div>
          <p class="time-what" id="time-what" hidden></p>
        </div>
        <div class="tool-speed-extra" id="tool-speed-extra"></div>
      </div>
    </div>
    <div class="tool tool-group" data-group="more">${menuButtonHtml('more')}
      <div class="tool-group-body" id="tool-more">
        <label class="tool tool-explode-shared" id="explode-tool" hidden>
          <span class="tool-label">${t('Розібрати')}</span>
          <input type="range" id="explode" min="0" max="1" step="0.01" value="0" />
        </label>
        <div class="tool-section" id="tool-section"></div>
      </div>
    </div>
    </div>`;
}

/**
 * The row's items as its flex layout places them: the groups and the section's box dissolve into the row on a desktop
 * (display: contents), so what wraps is each tool. For what measures whether the row keeps to one line.
 */
export function rowItems(row: HTMLElement): HTMLElement[] {
  return [...row.children].flatMap((child) => {
    if (!(child instanceof HTMLElement)) return [];
    return getComputedStyle(child).display === 'contents' ? rowItems(child) : [child];
  });
}

/** What the row needs of the page. */
export interface ToolRowElements {
  row: HTMLElement;
  explodeTool: HTMLElement;
  explode: HTMLInputElement;
  /** Where ctx.tools.add puts a section's switches. */
  section: HTMLElement;
  /** Where ctx.tools.addSpeed puts a section's controls of its speed, in the speed's group. */
  speedExtra: HTMLElement;
}

/**
 * Whether an element is a section's that is shown now: section-dom.ts marks another section's away, and a section
 * hides its own switches where its page has none.
 */
const present = (el: Element): boolean => !isAway(el) && !(el as HTMLElement).hidden;

export class ShellToolRow implements ToolsControl {
  private readonly el: ToolRowElements;
  /** The section shown, whose explode slider and switches the row has. */
  private shown: string | null = null;
  private readonly explodes = new Map<string, { onChange: (x: number) => void; value: number }>();

  /** `resized`: the row takes another height than it had, a line more or less. */
  constructor(el: ToolRowElements, resized: () => void = () => undefined) {
    this.el = el;
    el.explode.addEventListener('input', () => {
      const entry = this.shown ? this.explodes.get(this.shown) : undefined;
      if (!entry) return;
      entry.value = Number(el.explode.value);
      entry.onChange(entry.value);
    });
    el.row.addEventListener('click', (event) => {
      const target = event.target as Element;
      const button = target.closest<HTMLElement>('[data-tool-menu]');
      if (button) {
        const group = button.dataset.toolMenu as ToolGroup;
        this.openMenu(this.openGroup === group ? null : group);
        return;
      }
      // A choice of view closes its menu; one the page refuses leaves it open for the reason under the buttons. The
      // tools' menu stays open for its sliders, and the speed's for the words under its buttons, which say what the mode
      // just chosen does or why one cannot be, and for that mode's control.
      if (this.openGroup === 'view' && target.closest('.segmented button:not([aria-disabled])')) this.openMenu(null);
    });
    // What stands over the row (the status strip, a demonstration's sheet) or beside it keeps clear of it.
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        this.measure();
        resized();
      }).observe(el.row);
    }
    // A tap anywhere else closes the menu, as a menu does.
    el.row.ownerDocument.addEventListener('pointerdown', (event) => {
      if (this.openGroup && !el.row.contains(event.target as Node)) this.openMenu(null);
    });
  }

  /** Tells the page the row's size. Its mark can change that size, so the first one is not left to the observer. */
  measure(): void {
    this.markSpeedLine();
    const css = document.documentElement.style;
    css.setProperty('--tool-row-h', `${this.el.row.offsetHeight}px`);
    css.setProperty('--tool-row-w', `${this.el.row.offsetWidth}px`);
  }

  /**
   * Whether the speed stands on the row's last line on a desktop: the words under its buttons then need room of their
   * own at the row's foot (tools.css), while above another line they stand in the gap between the two.
   */
  private markSpeedLine(): void {
    const speed = this.el.row.querySelector<HTMLElement>('.tool-speed');
    if (!speed) return;
    const foot = (item: HTMLElement): number => item.offsetTop + item.offsetHeight;
    const lowest = Math.max(...rowItems(this.el.row).filter((item) => item.offsetParent === this.el.row).map(foot));
    this.el.row.classList.toggle('speed-last', foot(speed) >= lowest - 4);
  }

  /** The section `id` is shown: its explode slider (or none) and its switches. Called before the section mounts. */
  show(id: string): void {
    const was = this.shown ? this.explodes.get(this.shown) : undefined;
    // A section may set the slider itself (back to assembled for a layer): its value is what the slider says.
    if (was) was.value = Number(this.el.explode.value);
    this.shown = id;
    this.openMenu(null);
    this.refresh();
  }

  explode(onChange: ((x: number) => void) | null): void {
    const id = this.shown;
    if (!id) return;
    if (onChange) this.explodes.set(id, { onChange, value: this.explodes.get(id)?.value ?? 0 });
    else this.explodes.delete(id);
    this.refresh();
  }

  add(...content: Array<string | Node>): void {
    this.put(this.el.section, content);
  }

  addSpeed(...content: Array<string | Node>): void {
    this.put(this.el.speedExtra, content);
  }

  private put(box: HTMLElement, content: ReadonlyArray<string | Node>): void {
    for (const item of content) {
      if (typeof item === 'string') box.insertAdjacentHTML('beforeend', item);
      else box.append(item);
    }
    this.refresh();
  }

  /** The groups as menu buttons on one line, the section's tools alone behind theirs ('more'), or all spread out. */
  fold(to: ToolFold): void {
    const { classList } = this.el.row;
    const was = this.folded;
    classList.toggle('menus', to === 'all');
    classList.toggle('more-menu', to === 'more');
    if (was !== to) this.openMenu(null);
    this.tighten();
  }

  /** A row spread over several lines takes closer, smaller buttons where that saves it a line: the model gets the room. */
  private tighten(): void {
    const { classList } = this.el.row;
    classList.remove('compact');
    if (this.folded === 'all') return;
    const lines = this.lines;
    if (lines <= 1) return;
    classList.add('compact');
    if (this.lines >= lines) classList.remove('compact');
  }

  get folded(): ToolFold {
    const { classList } = this.el.row;
    return classList.contains('menus') ? 'all' : classList.contains('more-menu') ? 'more' : 'none';
  }

  /** Folds the row as little as leaves the model room between the title and the tools, `between` px high without them. */
  foldFor(between: number): void {
    const { row } = this.el;
    // A menu the visitor has open stays open where the row ends up folded as it was: the trials are not shown.
    const open = this.openGroup;
    const was = this.folded;
    const now = chooseFold(between, (fold) => {
      row.classList.toggle('menus', fold === 'all');
      row.classList.toggle('more-menu', fold === 'more');
      this.tighten();
      return { lines: this.lines, height: row.offsetHeight };
    });
    if (now !== was && open) this.openMenu(null);
  }

  /** How many lines the row's items take now. */
  private get lines(): number {
    const { row } = this.el;
    const items = rowItems(row).filter((item) => item.offsetParent === row && getComputedStyle(item).position !== 'fixed');
    const feet = items.map((item) => item.offsetTop + item.offsetHeight).sort((a, b) => a - b);
    return feet.reduce((n, foot, i) => (i === 0 || foot - feet[i - 1]! > 12 ? n + 1 : n), 0);
  }

  /** The group whose menu is open, or null. */
  get openGroup(): ToolGroup | null {
    return (this.el.row.querySelector<HTMLElement>('.tool-group.open')?.dataset.group as ToolGroup | undefined) ?? null;
  }

  /** Opens one group's menu and closes the others; null closes them all. */
  openMenu(group: ToolGroup | null): void {
    for (const box of this.el.row.querySelectorAll<HTMLElement>('.tool-group')) {
      const open = box.dataset.group === group;
      box.classList.toggle('open', open);
      box.querySelector('[data-tool-menu]')?.setAttribute('aria-expanded', String(open));
    }
  }

  /** Closes an open menu: Esc. False when none was open. */
  closeMenu(): boolean {
    if (!this.openGroup) return false;
    this.openMenu(null);
    return true;
  }

  /** The slider and the tools' group as the section shown has them; again once the shell has shown its elements. */
  refresh(): void {
    const entry = this.shown ? this.explodes.get(this.shown) : undefined;
    this.el.explodeTool.hidden = !entry;
    if (entry) this.el.explode.value = String(entry.value);
    // The tools' menu is offered only where there is something in it: a page may hide the section's switches (the oil
    // on track), and then calls explode() or add(), which come here.
    const more = this.el.row.querySelector<HTMLElement>('.tool-group[data-group="more"]');
    if (more) more.classList.toggle('empty', !entry && !Array.from(this.el.section.children).some((el) => present(el) && !(el as HTMLElement).hidden));
  }
}
