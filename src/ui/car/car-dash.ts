// The dash of the car on the lift and on the road (stage U9b; the plan of one layout, Dash), on the shared widgets:
// the action column (the mode's run or the start, the sound and its volume), the tachometer, the speed with the gear,
// the three pedals, the gear selector, then the mode's own column (its buttons and figures). The lift and the drive each
// build one and keep their state; the dash only draws it and hands the clicks back. Its columns go into the page while
// the mode is on (LiftMode.show, DriveMode.show), so the ids inside (#ignition, #pedal) stay unique.

import { t } from '../../i18n/t.ts';
import { keyMark } from '../../shell/key-words.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { GearSelector, gearSelectorHtml, type GearSelectorModel } from '../widgets/gear-selector.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { Speedo, speedoHtml, speedText } from '../widgets/speedo.ts';
import { Tacho } from '../widgets/tacho.ts';

export interface CarDashHandlers {
  ignition(): void;
  mute(muted: boolean): void;
  volume(value: number): void;
  gear(name: string): void;
  throttle(value: number): void;
  /** The gas pedal was touched: a silent engine starts. */
  press(): void;
  /** The mode's own run (CarDashOptions.run) asked for, or given up while it goes. */
  run?(): void;
}

export interface CarDashOptions {
  /** The prefix of the ids inside: 'lift' or 'drive'. */
  id: string;
  /** A line under the speed ('if the wheels touched the road'). */
  speedNote?: string;
  /**
   * What the mode does by itself: its button is the dash's one orange action, with `note` under its words, and the
   * engine's start stands under it as a plain button. Left out, the start is the orange one.
   */
  run?: { id: string; label: string; note: string };
  /** The mode's own column: its buttons and figures. */
  extra: string;
}

/** The gate for the car's gears: the manual's R N 1…n, whatever the box, since its buttons pick a gear each. */
export const carGearModel = (forward: number, current = 'N'): GearSelectorModel => ({ variant: 'manual', gears: forward, current });

const fromHtml = (html: string): HTMLElement => {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild as HTMLElement;
};

/** The clutch and the brake pedals beside the gas: pressed and held, their fill shows how far. */
const footPedal = (id: string, cls: string, label: string, name: string, key: string): string =>
  `<div class="pedal ${cls}" id="${id}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="pedal-fill" id="${id}-fill"></div>
        <div class="pedal-text">${name}<small id="${id}-key">${key}</small></div>
      </div>`;

export class CarDash {
  /** The columns, in the dash's order; the mode puts them in and takes them out. */
  readonly columns: HTMLElement[];
  readonly action: ActionColumn;
  readonly tacho = new Tacho();
  readonly pedal: Pedal;
  private readonly speedo: Speedo;
  private readonly handlers: CarDashHandlers;
  /** The engine's start: the column's orange button, or the plain one under the mode's run. */
  private readonly ignition: HTMLElement;
  private readonly run: HTMLElement | null;
  /** The phone's readout as last written: the speed and the gear. */
  private now = '';
  private gearCol: HTMLElement;
  private selector: GearSelector;
  private forward = -1;
  private running = false;

  constructor(options: CarDashOptions, handlers: CarDashHandlers) {
    this.handlers = handlers;
    const p = options.id;
    const { run } = options;
    const start = t('Запустити двигун');
    const column = { id: `${p}-control`, sound: true, volume: 0.8, now: true };
    // The start keeps the id the checks in the browser click (CLAUDE.md, checks in the browser).
    const action = fromHtml(
      actionColumnHtml(run ? { ...column, label: run.label, note: run.note, primaryId: run.id, more: [{ id: 'ignition', label: start }] } : { ...column, label: start, primaryId: 'ignition' }),
    );
    this.ignition = action.querySelector<HTMLElement>('#ignition')!;
    this.run = run ? action.querySelector<HTMLElement>('.action-primary')! : null;
    if (run) this.ignition.addEventListener('click', () => handlers.ignition());
    this.action = new ActionColumn(action, {
      primary: () => (run ? handlers.run?.() : handlers.ignition()),
      mute: (muted) => handlers.mute(muted),
      volume: (value) => handlers.volume(value),
    });
    const tacho = fromHtml(`<section class="dash-col tacho-wrap car-dash-tacho" id="${p}-tacho"></section>`);
    tacho.append(this.tacho.element);
    const speedo = fromHtml(speedoHtml(`${p}-speedo`, true));
    if (options.speedNote) speedo.querySelector('.speedo')!.insertAdjacentHTML('afterend', `<p class="speedo-note">${options.speedNote}</p>`);
    this.speedo = new Speedo(speedo);
    const pedals = fromHtml(`<section class="dash-col pedal-col car-dash-pedals" id="${p}-pedals">
      ${footPedal(`${p}-clutch`, 'car-clutch', t('Педаль зчеплення'), t('Зчеплення'), t('авто'))}${pedalHtml()}
      ${footPedal(`${p}-brake`, 'car-brake', t('Педаль гальма'), t('Гальма'), keyMark('KeyB'))}
    </section>`);
    this.pedal = new Pedal(pedals, { setThrottle: (value) => handlers.throttle(value), press: () => handlers.press() });
    this.gearCol = fromHtml(gearSelectorHtml(carGearModel(5), `${p}-gears`));
    this.selector = new GearSelector(this.gearCol, { select: (gear) => handlers.gear(gear) });
    const extra = fromHtml(`<section class="dash-col car-dash-extra shared-ui" id="${p}-extra">${options.extra}</section>`);
    this.columns = [action, tacho, speedo, pedals, this.gearCol, extra];
  }

  /** The gate for a box with `forward` gears; drawn again only when the count changes. */
  setGears(forward: number): void {
    if (forward === this.forward) return;
    this.forward = forward;
    const col = fromHtml(gearSelectorHtml(carGearModel(forward), this.gearCol.id));
    this.selector = new GearSelector(col, { select: (gear) => this.handlers.gear(gear) });
    this.gearCol.replaceWith(col);
    this.columns[this.columns.indexOf(this.gearCol)] = col;
    this.gearCol = col;
  }

  /** The columns with more of them before the mode's own, as the mode puts them in the page, and maybe one beside the tachometer. */
  columnsWith(more: readonly HTMLElement[], byTacho?: HTMLElement): HTMLElement[] {
    return [...this.columns.slice(0, 2), ...(byTacho ? [byTacho] : []), ...this.columns.slice(2, -1), ...more, ...this.columns.slice(-1)];
  }

  /** The gear the lever asks for, pressed on the gate. */
  gear(selected: string): void {
    this.selector.set(selected);
  }

  /**
   * The speed and the gear engaged, in words ('3→4' while it shifts). `result`: what the mode's run has just shown, which
   * a phone's readout gives in their place while the car stands, as its own column is past the edge there.
   */
  speed(kmh: number, gear: string, result = ''): void {
    this.speedo.update(kmh, gear);
    const now = result || `${speedText(kmh)}|${gear}`;
    if (now === this.now) return;
    this.now = now;
    this.action.setNow(result || `${speedText(kmh)} ${t('км/год')}\n${gear}`);
  }

  /** Whether the engine runs, as the start button shows it. */
  engine(on: boolean): void {
    this.running = on;
    const label = on ? t('Заглушити') : t('Запустити двигун');
    if (!this.run) {
      this.action.setLabel(label, on);
      return;
    }
    this.ignition.textContent = label;
    this.ignition.classList.toggle('on', on);
  }

  /** Whether the mode's run can be asked for here; without it (the drive's lap) the engine's start is the orange action. */
  offerRun(on: boolean): void {
    if (!this.run) return;
    this.run.hidden = !on;
    this.ignition.classList.toggle('primary', !on);
    this.ignition.classList.toggle('action-primary', !on);
  }

  /** The mode's run goes, and its button gives it up (`label`), or it waits to be asked for. */
  setRun(label: string, on: boolean): void {
    this.action.setLabel(label, on);
  }

  get engineOn(): boolean {
    return this.running;
  }

  muted(muted: boolean): void {
    if (muted !== this.action.muted) this.action.setMuted(muted);
  }

  volume(value: number): void {
    this.action.setVolume(value);
  }
}
