// The dash's column of the drive modes in «The drive» (stage W10), on a car or a build whose gearbox has them: its switch,
// what a mode changes, and in words the shift the mark on the tachometer stands for. The mode is the driver's, sent as the
// load's command, so both threads drive in it; the marks are the load's own (VehicleFrame.mode), so they move with the
// pedal and with the mode.

import type { Drive } from '../../audio/drive.ts';
import type { DriveModeSet } from '../../data/drive-modes.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import { modeButtonsHtml, modeSentence } from '../drive-modes/words.ts';
import type { Tacho } from '../widgets/tacho.ts';
import './mode-dash.css';

const FORMAT = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });
/** The marks in words go by hundreds: they follow a foot that is never still. */
const hundreds = (v: number): number => Math.round(v / 100) * 100;
const rpm = (v: number): string => FORMAT.format(hundreds(v));

/** Where the box shifts at the pedal of this moment, in words. NaN for a shift there is not. Pure, for the tests. */
export function shiftWords(up: number, down: number): string {
  if (!Number.isNaN(up) && !Number.isNaN(down)) return t('На цьому газі: вища передача на {rpm}, нижча на {down} об/хв', { rpm: rpm(up), down: rpm(down) });
  if (!Number.isNaN(up)) return t('На цьому газі: вища передача на {rpm} об/хв', { rpm: rpm(up) });
  return Number.isNaN(down) ? t('Риска на тахометрі покаже, на яких обертах коробка перемкне сама') : t('На цьому газі вищої передачі немає');
}

export class ModeDash {
  /** The column, for the mode's dash; hidden on a car without modes. */
  readonly column: HTMLElement;
  private readonly drive: () => Drive | null;
  private readonly tacho: Tacho;
  private readonly group: HTMLElement;
  private readonly says: HTMLElement;
  private readonly shift: HTMLElement;
  private set: DriveModeSet | null = null;
  private mode = '';
  /** The words shown now, by the hundreds they say; null: none yet. */
  private shown: readonly [number, number] | null = null;

  constructor(id: string, tacho: Tacho, drive: () => Drive | null) {
    this.tacho = tacho;
    this.drive = drive;
    const el = document.createElement('section');
    el.className = 'dash-col mode-col shared-ui';
    el.id = id;
    el.hidden = true;
    el.innerHTML = `<h3 class="mode-title">${t('Режим')}</h3><div class="segmented" role="group" aria-label="${t('Режим')}"></div><p class="mode-shift"></p><p class="mode-says"></p>`;
    this.group = el.querySelector('.segmented')!;
    this.shift = el.querySelector('.mode-shift')!;
    this.says = el.querySelector('.mode-says')!;
    onSegment(this.group, (mode) => this.pick(mode));
    this.column = el;
  }

  /** Another car on the crank, in its first mode; null puts the column and the marks away. */
  setCar(set: DriveModeSet | null): void {
    this.set = set;
    this.column.hidden = !set;
    this.tacho.setShift(Number.NaN, Number.NaN);
    if (!set) return;
    this.mode = set.modes[0]!.id;
    this.group.innerHTML = modeButtonsHtml(set, this.mode);
    this.says.textContent = modeSentence(set);
    this.shown = null;
  }

  /** The driver's mode again, for a new load of the same car. */
  resend(): void {
    if (this.set && this.mode !== this.set.modes[0]!.id) this.send();
  }

  frame(v: VehicleFrame): void {
    if (!this.set || !v.mode) return;
    const { upRpm, downRpm } = v.mode;
    this.tacho.setShift(upRpm, downRpm);
    const [up, down] = [hundreds(upRpm), hundreds(downRpm)];
    if (this.shown && Object.is(up, this.shown[0]) && Object.is(down, this.shown[1])) return;
    this.shown = [up, down];
    this.shift.textContent = shiftWords(upRpm, downRpm);
  }

  private pick(mode: string): void {
    this.mode = mode;
    setSegment(this.group, mode);
    this.send();
  }

  private send(): void {
    this.drive()?.loadCommand({ kind: 'vehicle', action: 'driveMode', mode: this.mode });
  }
}
