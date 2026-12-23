// The box on the table before its engine was ever started: the shafts turn gently, so that the page is not dead on
// arrival, but the tachometer and the shafts' figures read what the engine gives them, nothing. One rule for every page
// whose table is turned by an engine (the manual boxes, the designer's, the automatic).

import { t } from '../../i18n/t.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import type { TimeMode } from '../../shell/section.ts';

/** The gear column's line that says so, over the shafts' figures (on a phone instead of them). */
export const showNoteHtml = (id: string): string => `<p class="gbx-show-note" id="${id}">${t('показ без двигуна, вали крутяться повільно')}</p>`;

/** Shows the line of showNoteHtml while the page only shows the box. */
export class ShowNote {
  private readonly el: HTMLElement;
  private on = true;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.el.hidden = !on;
  }
}

export interface TableEngine {
  /** Nobody has started the engine yet: the page only shows the box. */
  show: boolean;
  running: boolean;
  rpm: number;
  idleRpm: number;
  redlineRpm: number;
  /** The revs the slow mode holds the engine at. */
  slowRpm: number;
}

/** The revs the tachometer shows, those the shafts' figures are for, and those the box is seen turning at. */
export interface TableRevs {
  tacho: number;
  figures: number;
  seen: number;
}

export function tableRevs(mode: TimeMode, e: TableEngine): TableRevs {
  const readable = (rpm: number): number => readableDegreesPerSecond(rpm, e.idleRpm, e.redlineRpm) / 6;
  if (e.show) return { tacho: 0, figures: 0, seen: mode === 'slow' ? e.slowRpm : readable(e.idleRpm) };
  if (mode === 'slow') return { tacho: e.rpm, figures: e.running ? e.slowRpm : e.rpm, seen: e.running ? e.slowRpm : 0 };
  return { tacho: e.rpm, figures: e.rpm, seen: mode === 'readable' ? readable(e.rpm) : e.rpm };
}
