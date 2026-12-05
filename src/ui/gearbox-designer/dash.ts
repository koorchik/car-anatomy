// The gearbox designer's dash on the shared widgets (the plan of one layout, Dash; stage U6): the action column with
// the start, the sound and its volume first, then the section's tachometer and pedal, then one gear selector, then the
// shafts' figures. The table's state stays the section's (src/ui/gearboxes/section.ts): it calls engine(), muted() and
// gears() as its own buttons change, and the widgets hand their clicks back through the handlers. The columns are in
// the dash only while the designer is shown, since a dash with the widgets' columns is laid out by widgets.css.
//
// selectorModel() is pure for the tests.

import { t } from '../../i18n/t.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { GearSelector, gearSelectorHtml, type GearSelectorModel } from '../widgets/gear-selector.ts';

export interface DesignerDashHandlers {
  ignition(): void;
  mute(muted: boolean): void;
  volume(value: number): void;
  gear(name: string): void;
}

/**
 * The selector for the table's gears (its states' names): the manual's gate R N 1…n for a box with reverse, and the
 * sequential's Q ▼ / E ▲ for the dog box, whose drum has only neutral and the forward gears.
 */
export function selectorModel(names: readonly string[], current: string): GearSelectorModel {
  const forward = names.filter((n) => /^\d+$/.test(n)).length;
  return names.includes('R') ? { variant: 'manual', gears: forward, current } : { variant: 'sequential', gears: forward, current };
}

/** The dog box's next gear up (1) or down (-1) from `current`, through neutral below first. */
export function sequentialStep(names: readonly string[], current: string, direction: 1 | -1): string {
  const order = ['N', ...names.filter((n) => /^\d+$/.test(n))];
  const at = Math.max(0, order.indexOf(current));
  return order[Math.max(0, Math.min(order.length - 1, at + direction))]!;
}

const fromHtml = (html: string): HTMLElement => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
};

export class GearboxDesignerDash {
  private readonly dash: HTMLElement;
  private readonly handlers: DesignerDashHandlers;
  private readonly actionEl: HTMLElement;
  private readonly action: ActionColumn;
  private gearEl: HTMLElement | null = null;
  private selector: GearSelector | null = null;
  private drawnGears = '';
  private names: readonly string[] = [];
  private current = 'N';
  /** The columns are in the dash, and where the selector goes: before the shafts' figures. */
  private shown = false;
  private before: Element | null = null;

  /** `dash` is the dash slot's element; `volume` the volume the section plays at. */
  constructor(dash: HTMLElement, handlers: DesignerDashHandlers, volume: number) {
    this.dash = dash;
    this.handlers = handlers;
    this.actionEl = fromHtml(actionColumnHtml({ id: 'gbd-action', label: t('Запустити двигун'), sound: true, volume }));
    this.action = new ActionColumn(this.actionEl, {
      primary: () => handlers.ignition(),
      mute: (muted) => handlers.mute(muted),
      volume: (value) => handlers.volume(value),
    });
  }

  /** Puts the columns into the dash (the selector before `before`, the shafts' figures) or takes them out. */
  show(on: boolean, before: Element | null): void {
    this.shown = on;
    this.before = before;
    if (!on) {
      this.actionEl.remove();
      this.gearEl?.remove();
      return;
    }
    this.dash.prepend(this.actionEl);
    this.placeSelector();
  }

  private placeSelector(): void {
    if (!this.shown || !this.gearEl) return;
    const before = this.before && this.before.parentElement === this.dash ? this.before : null;
    this.dash.insertBefore(this.gearEl, before);
  }

  /** Whether the engine runs, as the start button shows it. */
  engine(on: boolean): void {
    this.action.setLabel(on ? t('Заглушити') : t('Запустити двигун'), on);
  }

  muted(muted: boolean): void {
    if (muted !== this.action.muted) this.action.setMuted(muted);
  }

  /** The table's gears and the one engaged: the selector is drawn again only when the gears change. */
  gears(names: readonly string[], current: string): void {
    this.names = names;
    this.current = current;
    const model = selectorModel(names, current);
    const key = `${model.variant}:${model.gears}`;
    if (key !== this.drawnGears) {
      this.drawnGears = key;
      this.gearEl?.remove();
      this.gearEl = fromHtml(gearSelectorHtml(model, 'gbd-gears'));
      this.selector = new GearSelector(this.gearEl, {
        select: (gear) => this.handlers.gear(gear),
        shift: (direction) => this.shift(direction),
      });
      this.placeSelector();
    }
    this.gear(current);
  }

  /** Whether the selector is the dog box's Q ▼ / E ▲, whose keys the section then puts in use. */
  get sequential(): boolean {
    return this.drawnGears.startsWith('sequential:');
  }

  /** A gear up (1) or down (-1) on the dog box's drum: its taps and its keys E and Q. */
  shift(direction: 1 | -1): void {
    if (this.sequential) this.handlers.gear(sequentialStep(this.names, this.current, direction));
  }

  /** The volume the section plays at, set elsewhere too (the table's own slider on a catalogue page). */
  volume(value: number): void {
    this.action.setVolume(value);
  }

  /** The gear engaged. */
  gear(name: string): void {
    this.current = name;
    this.selector?.set(name);
  }
}
