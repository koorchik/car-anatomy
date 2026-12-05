// The speed of the car on a dash (the plan of one layout, dash widgets): big figures in km/h, the gear under them.
// Written only when a figure changes, as the other instruments are.

import { t } from '../../i18n/t.ts';
import './widgets.css';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The speed as the instrument prints it: whole km/h, never below zero (reverse shows its speed too). */
export function speedText(kmh: number): string {
  return String(Math.round(Math.abs(kmh)));
}

/** The instrument's markup. `gear` adds the line of the gear engaged under the speed. */
export function speedoHtml(id: string, gear = false): string {
  const line = gear ? `<p class="speedo-gear">${esc(t('Передача'))} <b class="speedo-gear-now">N</b></p>` : '';
  return `<section class="dash-col speedo-col" id="${esc(id)}"><p class="speedo"><span class="visually-hidden">${esc(t('Швидкість'))} </span><b class="speedo-value">0</b> <span class="speedo-unit">${esc(t('км/год'))}</span></p>${line}</section>`;
}

export class Speedo {
  private readonly value: HTMLElement;
  private readonly gear: HTMLElement | null;
  private shown = '';
  private shownGear = '';

  /** Works the instrument of speedoHtml that is `root`. */
  constructor(root: HTMLElement) {
    this.value = root.querySelector<HTMLElement>('.speedo-value')!;
    this.gear = root.querySelector<HTMLElement>('.speedo-gear-now');
  }

  update(kmh: number, gear?: string): void {
    const text = speedText(kmh);
    if (text !== this.shown) this.value.textContent = this.shown = text;
    if (this.gear && gear !== undefined && gear !== this.shownGear) this.gear.textContent = this.shownGear = gear;
  }
}
